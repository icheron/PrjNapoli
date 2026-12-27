import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { memoryStore } from '../db/datastore.js';
import { PostgresSync } from '../db/postgres-sync.js';
import { UserRole, UserStatus } from '../common/types.js';
import { BadRequestError, ForbiddenError, NotFoundError, ConflictError } from '../common/errors.js';
import { SecurityService } from './security.service.js';
import { AuditService } from './audit.service.js';
import { config } from '../config/index.js';

export interface UserRecord {
  id: string;
  username: string | null;
  email: string | null;
  passwordHash: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  status: UserStatus;
  preferredLanguage: string;
  activationToken: string | null;
  activationExpiresAt: Date | null;
  passwordResetToken: string | null;
  passwordResetExpiresAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class UserService {
  /**
   * Initializes initial super administrator invitations
   * Targets: Constanciai@gmail.com and i.constancia@rvrconsult.com
   * No hardcoded passwords. Activation requires invitation token and user chosen password.
   */
  public static async bootstrapSuperAdmins(): Promise<{ email: string; activationToken: string }[]> {
    const rawEmails = config.INITIAL_SUPERADMIN_EMAILS.split(',').map(e => e.trim().toLowerCase());
    const generatedInvitations: { email: string; activationToken: string }[] = [];
    const tokensFilePath = process.env.BOOTSTRAP_TOKENS_PATH
      ? path.resolve(process.env.BOOTSTRAP_TOKENS_PATH)
      : path.resolve(process.cwd(), '.bootstrap_tokens.json');

    let savedTokens: Record<string, string> = {};
    if (fs.existsSync(tokensFilePath)) {
      try {
        const raw = fs.readFileSync(tokensFilePath, 'utf8');
        savedTokens = JSON.parse(raw);
      } catch {}
    }

    for (const email of rawEmails) {
      if (!email) continue;

      const existing = Array.from(memoryStore.users.values()).find(u => u.email?.toLowerCase() === email);
      if (existing) {
        if (existing.status === UserStatus.PENDING_ACTIVATION && savedTokens[email]) {
          generatedInvitations.push({ email, activationToken: savedTokens[email] });
        }
        continue;
      }

      // Reuse saved token if available, else generate fresh secure token
      const activationToken = savedTokens[email] || SecurityService.generateSecureToken(32);
      savedTokens[email] = activationToken;

      const hashedToken = SecurityService.sha256(activationToken);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

      const superAdmin: UserRecord = {
        id: crypto.randomUUID(),
        username: email.split('@')[0],
        email,
        passwordHash: '',
        role: UserRole.SUPER_ADMIN,
        firstName: 'Super',
        lastName: 'Administrator',
        status: UserStatus.PENDING_ACTIVATION,
        preferredLanguage: 'en',
        activationToken: hashedToken,
        activationExpiresAt: expiresAt,
        passwordResetToken: null,
        passwordResetExpiresAt: null,
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      memoryStore.users.set(superAdmin.id, superAdmin);
      await PostgresSync.saveUser(superAdmin);

      await AuditService.log({
        userId: null,
        role: 'SYSTEM',
        action: 'BOOTSTRAP_SUPERADMIN_INVITE',
        targetType: 'User',
        targetId: superAdmin.id,
        metadata: { email, role: UserRole.SUPER_ADMIN }
      });

      generatedInvitations.push({ email, activationToken });
    }

    try {
      fs.mkdirSync(path.dirname(tokensFilePath), { recursive: true });
      fs.writeFileSync(tokensFilePath, JSON.stringify(savedTokens, null, 2), 'utf8');
    } catch {}

    memoryStore.saveToFile();
    return generatedInvitations;
  }

  /**
   * Creates a new user with RBAC enforcement
   */
  public static async createUser(
    creator: { id: string; role: UserRole },
    data: {
      username?: string;
      email?: string;
      password?: string;
      role: UserRole;
      firstName: string;
      lastName: string;
      preferredLanguage?: string;
    }
  ): Promise<UserRecord> {
    // RBAC validation
    if (data.role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenError('Super Administrator accounts can only be bootstrapped or promoted by Super Admins');
    }

    if (data.role === UserRole.ADMIN && creator.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenError('Only Super Administrators can create Administrator accounts');
    }

    if (creator.role !== UserRole.SUPER_ADMIN && creator.role !== UserRole.ADMIN) {
      throw new ForbiddenError('You do not have permission to create users');
    }

    // Check duplicate email or username
    if (data.email) {
      const emailLower = data.email.toLowerCase();
      const existingEmail = Array.from(memoryStore.users.values()).find(u => u.email?.toLowerCase() === emailLower);
      if (existingEmail) {
        throw new ConflictError('A user with this email address already exists');
      }
    }

    if (data.username) {
      const existingUsername = Array.from(memoryStore.users.values()).find(
        u => u.username?.toLowerCase() === data.username?.toLowerCase()
      );
      if (existingUsername) {
        throw new ConflictError('A user with this username already exists');
      }
    }

    let passwordHash = '';
    let activationToken: string | null = null;
    let activationExpiresAt: Date | null = null;
    let status = UserStatus.ACTIVE;

    if (data.password) {
      const strength = SecurityService.validatePasswordStrength(data.password);
      if (!strength.valid) {
        throw new BadRequestError(strength.reason || 'Password does not meet strength requirements');
      }
      passwordHash = await SecurityService.hashPassword(data.password);
    } else {
      // Create invitation token
      activationToken = SecurityService.generateSecureToken(32);
      status = UserStatus.PENDING_ACTIVATION;
      activationExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    }

    const newUser: UserRecord = {
      id: crypto.randomUUID(),
      username: data.username || null,
      email: data.email?.toLowerCase() || null,
      passwordHash,
      role: data.role,
      firstName: data.firstName,
      lastName: data.lastName,
      status,
      preferredLanguage: data.preferredLanguage || 'en',
      activationToken: activationToken ? SecurityService.sha256(activationToken) : null,
      activationExpiresAt,
      passwordResetToken: null,
      passwordResetExpiresAt: null,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    memoryStore.users.set(newUser.id, newUser);
    await PostgresSync.saveUser(newUser);

    await AuditService.log({
      userId: creator.id,
      role: creator.role,
      action: 'USER_CREATE',
      targetType: 'User',
      targetId: newUser.id,
      metadata: { role: newUser.role, email: newUser.email, username: newUser.username }
    });

    return newUser;
  }

  /**
   * Updates user status (deactivate / reactivate)
   * Deactivation NEVER deletes historical assessment records
   */
  public static async setUserStatus(
    actor: { id: string; role: UserRole },
    targetUserId: string,
    newStatus: UserStatus
  ): Promise<UserRecord> {
    const target = memoryStore.users.get(targetUserId);
    if (!target) {
      throw new NotFoundError('Target user not found');
    }

    // Protection: Normal admins cannot deactivate or modify Super Admins or Admins
    if (target.role === UserRole.SUPER_ADMIN && actor.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenError('Only Super Administrators can modify Super Administrator accounts');
    }

    if (target.role === UserRole.ADMIN && actor.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenError('Only Super Administrators can modify Administrator accounts');
    }

    const oldStatus = target.status;
    target.status = newStatus;
    target.updatedAt = new Date();
    await PostgresSync.saveUser(target);

    // If deactivated, revoke all active sessions for this user
    if (newStatus === UserStatus.INACTIVE || newStatus === UserStatus.SUSPENDED) {
      for (const session of memoryStore.sessions.values()) {
        if (session.userId === targetUserId) {
          session.isRevoked = true;
          await PostgresSync.saveSession(session);
        }
      }
    }

    await AuditService.log({
      userId: actor.id,
      role: actor.role,
      action: 'USER_STATUS_CHANGE',
      targetType: 'User',
      targetId: target.id,
      metadata: { oldStatus, newStatus, targetRole: target.role }
    });

    return target;
  }

  /**
   * Finds user by ID
   */
  public static findById(id: string): UserRecord | null {
    return memoryStore.users.get(id) || null;
  }

  /**
   * Finds user by username or email
   */
  public static findByCredential(credential: string): UserRecord | null {
    const term = credential.toLowerCase().trim();
    return (
      Array.from(memoryStore.users.values()).find(
        u => u.email?.toLowerCase() === term || u.username?.toLowerCase() === term
      ) || null
    );
  }

  /**
   * Queries users with filtering and pagination
   */
  public static listUsers(filters: {
    role?: UserRole;
    status?: UserStatus;
    search?: string;
    limit?: number;
    offset?: number;
  }): { users: Omit<UserRecord, 'passwordHash' | 'activationToken' | 'passwordResetToken'>[]; total: number } {
    let list = Array.from(memoryStore.users.values());

    if (filters.role) {
      list = list.filter(u => u.role === filters.role);
    }
    if (filters.status) {
      list = list.filter(u => u.status === filters.status);
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      list = list.filter(
        u =>
          u.username?.toLowerCase().includes(q) ||
          u.email?.toLowerCase().includes(q) ||
          u.firstName.toLowerCase().includes(q) ||
          u.lastName.toLowerCase().includes(q)
      );
    }

    const total = list.length;
    const offset = filters.offset || 0;
    const limit = filters.limit || 50;

    const safeList = list.slice(offset, offset + limit).map(u => {
      const { passwordHash, activationToken, passwordResetToken, ...safe } = u;
      return safe;
    });

    return { users: safeList, total };
  }
}
