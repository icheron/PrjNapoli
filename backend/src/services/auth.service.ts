import crypto from 'crypto';
import { memoryStore } from '../db/datastore.js';
import { PostgresSync } from '../db/postgres-sync.js';
import { UserRole, UserStatus } from '../common/types.js';
import { BadRequestError, UnauthorizedError, ForbiddenError, NotFoundError } from '../common/errors.js';
import { SecurityService } from './security.service.js';
import { AuditService } from './audit.service.js';
import { UserService, UserRecord } from './user.service.js';

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  ipAddress: string | null;
  userAgent: string | null;
  isRevoked: boolean;
  expiresAt: Date;
  createdAt: Date;
}

export class AuthService {
  private static readonly SESSION_DURATION_HOURS = 24;
  private static failedAttempts = new Map<string, { count: number; lockedUntil?: Date }>();

  /**
   * Activates a user account (e.g. bootstrapped super admin) using invitation token
   */
  public static async activateAccount(params: {
    token: string;
    newPassword: string;
    firstName?: string;
    lastName?: string;
  }): Promise<{ user: Omit<UserRecord, 'passwordHash' | 'activationToken'> }> {
    const cleanToken = params.token.trim();
    const hashedToken = SecurityService.sha256(cleanToken);
    const user = Array.from(memoryStore.users.values()).find(
      u => (u.activationToken === hashedToken || u.activationToken === cleanToken) && u.status === UserStatus.PENDING_ACTIVATION
    );

    if (!user) {
      throw new BadRequestError('Invalid or expired activation invitation');
    }

    if (user.activationExpiresAt && user.activationExpiresAt < new Date()) {
      throw new BadRequestError('Activation invitation has expired. Contact system administrator.');
    }

    const strength = SecurityService.validatePasswordStrength(params.newPassword);
    if (!strength.valid) {
      throw new BadRequestError(strength.reason || 'Password does not meet complexity standards');
    }

    user.passwordHash = await SecurityService.hashPassword(params.newPassword);
    user.status = UserStatus.ACTIVE;
    user.activationToken = null;
    user.activationExpiresAt = null;
    if (params.firstName) user.firstName = params.firstName;
    if (params.lastName) user.lastName = params.lastName;
    user.updatedAt = new Date();

    await PostgresSync.saveUser(user);
    memoryStore.saveToFile();

    await AuditService.log({
      userId: user.id,
      role: user.role,
      action: 'AUTH_ACCOUNT_ACTIVATION',
      targetType: 'User',
      targetId: user.id,
      metadata: { email: user.email, role: user.role }
    });

    const { passwordHash, activationToken, ...safeUser } = user;
    return { user: safeUser };
  }

  /**
   * Authenticates user credentials with brute-force protection
   */
  public static async login(params: {
    credential: string;
    password: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<{
    user: Omit<UserRecord, 'passwordHash' | 'activationToken' | 'passwordResetToken'>;
    sessionToken?: string;
    requires2fa?: boolean;
    temp2faToken?: string;
  }> {
    const term = params.credential.toLowerCase().trim();

    // Check brute-force lockout
    const attemptKey = `${params.ipAddress || 'unknown'}:${term}`;
    const attemptRecord = this.failedAttempts.get(attemptKey);
    if (attemptRecord?.lockedUntil && attemptRecord.lockedUntil > new Date()) {
      const waitSeconds = Math.ceil((attemptRecord.lockedUntil.getTime() - Date.now()) / 1000);
      throw new ForbiddenError(`Too many failed login attempts. Please wait ${waitSeconds} seconds.`);
    }

    const user = UserService.findByCredential(term);
    if (!user) {
      this.recordFailedAttempt(attemptKey);
      await AuditService.log({
        userId: null,
        role: 'ANONYMOUS',
        action: 'AUTH_LOGIN_FAILED',
        targetType: 'User',
        targetId: term,
        ipAddress: params.ipAddress,
        metadata: { reason: 'User not found', credential: term }
      });
      throw new UnauthorizedError('Invalid credentials');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenError(`Account is not active (current status: ${user.status})`);
    }

    const isMatch = await SecurityService.verifyPassword(params.password, user.passwordHash);
    if (!isMatch) {
      this.recordFailedAttempt(attemptKey);
      await AuditService.log({
        userId: user.id,
        role: user.role,
        action: 'AUTH_LOGIN_FAILED',
        targetType: 'User',
        targetId: user.id,
        ipAddress: params.ipAddress,
        metadata: { reason: 'Password mismatch' }
      });
      throw new UnauthorizedError('Invalid credentials');
    }

    // Clear failed attempts upon successful password check
    this.failedAttempts.delete(attemptKey);

    // Check if 2FA is enabled
    const twoFactor = memoryStore.twoFactorSettings.get(user.id);
    if (twoFactor && twoFactor.isEnabled) {
      const temp2faToken = SecurityService.generateSecureToken(32);
      // Store temp token in session or cache for 5 minutes
      twoFactor.temp2faToken = SecurityService.sha256(temp2faToken);
      twoFactor.temp2faExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
      await PostgresSync.saveTwoFactor(twoFactor);

      const { passwordHash, activationToken, passwordResetToken, ...safeUser } = user;
      return {
        user: safeUser,
        requires2fa: true,
        temp2faToken
      };
    }

    // Create session
    const sessionToken = await this.createSession(user.id, params.ipAddress, params.userAgent);
    user.lastLoginAt = new Date();
    await PostgresSync.saveUser(user);

    await AuditService.log({
      userId: user.id,
      role: user.role,
      action: 'AUTH_LOGIN_SUCCESS',
      targetType: 'User',
      targetId: user.id,
      ipAddress: params.ipAddress
    });

    const { passwordHash, activationToken, passwordResetToken, ...safeUser } = user;
    return { user: safeUser, sessionToken };
  }

  /**
   * Verifies 2FA TOTP code and issues session
   */
  public static async verify2faAndCompleteLogin(params: {
    temp2faToken: string;
    totpCode: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<{ user: Omit<UserRecord, 'passwordHash' | 'activationToken'>; sessionToken: string }> {
    const hashedTemp = SecurityService.sha256(params.temp2faToken);
    const twoFactorSetting = Array.from(memoryStore.twoFactorSettings.values()).find(
      tf => tf.temp2faToken === hashedTemp && tf.temp2faExpiresAt && tf.temp2faExpiresAt > new Date()
    );

    if (!twoFactorSetting) {
      throw new UnauthorizedError('Invalid or expired 2FA verification challenge');
    }

    const user = memoryStore.users.get(twoFactorSetting.userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    const decryptedSecret = SecurityService.decrypt(twoFactorSetting.secretEncrypted);
    const isValid = SecurityService.verifyTotp(params.totpCode, decryptedSecret);

    if (!isValid) {
      await AuditService.log({
        userId: user.id,
        role: user.role,
        action: 'AUTH_2FA_FAILED',
        targetType: 'User',
        targetId: user.id,
        ipAddress: params.ipAddress
      });
      throw new UnauthorizedError('Invalid two-factor authentication code');
    }

    // Invalidate temp challenge
    twoFactorSetting.temp2faToken = null;
    twoFactorSetting.temp2faExpiresAt = null;
    await PostgresSync.saveTwoFactor(twoFactorSetting);

    const sessionToken = await this.createSession(user.id, params.ipAddress, params.userAgent);
    user.lastLoginAt = new Date();
    await PostgresSync.saveUser(user);

    await AuditService.log({
      userId: user.id,
      role: user.role,
      action: 'AUTH_2FA_SUCCESS',
      targetType: 'User',
      targetId: user.id,
      ipAddress: params.ipAddress
    });

    const { passwordHash, activationToken, passwordResetToken, ...safeUser } = user;
    return { user: safeUser, sessionToken };
  }

  /**
   * Creates a stateful session record
   */
  public static async createSession(userId: string, ipAddress?: string, userAgent?: string): Promise<string> {
    const rawToken = SecurityService.generateSecureToken(32);
    const tokenHash = SecurityService.sha256(rawToken);
    const expiresAt = new Date(Date.now() + this.SESSION_DURATION_HOURS * 60 * 60 * 1000);

    const session: SessionRecord = {
      id: crypto.randomUUID(),
      userId,
      tokenHash,
      ipAddress: ipAddress || null,
      userAgent: userAgent || null,
      isRevoked: false,
      expiresAt,
      createdAt: new Date()
    };

    memoryStore.sessions.set(session.id, session);
    await PostgresSync.saveSession(session);
    return rawToken;
  }

  /**
   * Validates session token and retrieves user
   */
  public static validateSession(rawToken: string): { user: UserRecord; session: SessionRecord } {
    const tokenHash = SecurityService.sha256(rawToken);
    const session = Array.from(memoryStore.sessions.values()).find(
      s => s.tokenHash === tokenHash && !s.isRevoked && s.expiresAt > new Date()
    );

    if (!session) {
      throw new UnauthorizedError('Session invalid, expired or revoked');
    }

    const user = memoryStore.users.get(session.userId);
    if (!user || user.status !== UserStatus.ACTIVE) {
      session.isRevoked = true;
      void PostgresSync.saveSession(session).catch(() => {});
      throw new UnauthorizedError('User account is inactive or disabled');
    }

    return { user, session };
  }

  /**
   * Revokes a specific session
   */
  public static async revokeSession(rawToken: string, userId: string): Promise<void> {
    const tokenHash = SecurityService.sha256(rawToken);
    const session = Array.from(memoryStore.sessions.values()).find(s => s.tokenHash === tokenHash);
    if (session) {
      session.isRevoked = true;
      await PostgresSync.saveSession(session);
      await AuditService.log({
        userId,
        role: 'USER',
        action: 'AUTH_LOGOUT',
        targetType: 'Session',
        targetId: session.id
      });
    }
  }

  /**
   * Revokes all active sessions for a user (Global Logout)
   */
  public static async revokeAllUserSessions(userId: string): Promise<void> {
    for (const session of memoryStore.sessions.values()) {
      if (session.userId === userId) {
        session.isRevoked = true;
        await PostgresSync.saveSession(session);
      }
    }
    await AuditService.log({
      userId,
      role: 'USER',
      action: 'AUTH_LOGOUT_ALL_DEVICES',
      targetType: 'User',
      targetId: userId
    });
  }

  private static recordFailedAttempt(key: string) {
    const entry = this.failedAttempts.get(key) || { count: 0 };
    entry.count += 1;
    if (entry.count >= 5) {
      // 5 failed attempts -> 15 minute progressive lockout
      entry.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
    }
    this.failedAttempts.set(key, entry);
  }
}
