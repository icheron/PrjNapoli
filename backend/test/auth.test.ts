import { describe, it, expect, beforeEach } from 'vitest';
import { SecurityService } from '../src/services/security.service.js';
import { UserService } from '../src/services/user.service.js';
import { AuthService } from '../src/services/auth.service.js';
import { memoryStore } from '../src/db/datastore.js';
import { UserRole, UserStatus } from '../src/common/types.js';

describe('Authentication & Security Unit Tests', () => {
  beforeEach(() => {
    memoryStore.clear();
  });

  it('validates password strength according to enterprise policy', () => {
    expect(SecurityService.validatePasswordStrength('short').valid).toBe(false);
    expect(SecurityService.validatePasswordStrength('alllowercase123!').valid).toBe(false);
    expect(SecurityService.validatePasswordStrength('ALLUPPERCASE123!').valid).toBe(false);
    expect(SecurityService.validatePasswordStrength('NoSpecialChar1234').valid).toBe(false);
    expect(SecurityService.validatePasswordStrength('ValidSecurePass123!').valid).toBe(true);
  });

  it('hashes passwords with salt and verifies correctly', async () => {
    const raw = 'ClinicalSecret2026!';
    const hash = await SecurityService.hashPassword(raw);

    expect(hash).not.toEqual(raw);
    expect(await SecurityService.verifyPassword(raw, hash)).toBe(true);
    expect(await SecurityService.verifyPassword('WrongPass123!', hash)).toBe(false);
  });

  it('encrypts and decrypts sensitive data using AES-256-GCM', () => {
    const secret = 'MY_AUTHENTICATOR_SEED_XYZ';
    const encrypted = SecurityService.encrypt(secret);
    expect(encrypted).not.toEqual(secret);
    const decrypted = SecurityService.decrypt(encrypted);
    expect(decrypted).toEqual(secret);
  });

  it('bootstraps initial Super Administrator accounts without hardcoded passwords', async () => {
    const invites = await UserService.bootstrapSuperAdmins();
    expect(invites.length).toBe(2);

    const constanciaInvite = invites.find(i => i.email.toLowerCase() === 'constanciai@gmail.com');
    expect(constanciaInvite).toBeDefined();
    expect(constanciaInvite?.activationToken).toBeDefined();

    // Verify account is pending activation
    const user = UserService.findByCredential('constanciai@gmail.com');
    expect(user).toBeDefined();
    expect(user?.status).toBe(UserStatus.PENDING_ACTIVATION);
    expect(user?.role).toBe(UserRole.SUPER_ADMIN);

    // Activate account
    const activated = await AuthService.activateAccount({
      token: constanciaInvite!.activationToken,
      newPassword: 'SuperSecretAdmin2026!',
      firstName: 'Ijolene',
      lastName: 'Constancia'
    });

    expect(activated.user.status).toBe(UserStatus.ACTIVE);
    expect(activated.user.firstName).toBe('Ijolene');

    // Login with new credentials
    const loginResult = await AuthService.login({
      credential: 'constanciai@gmail.com',
      password: 'SuperSecretAdmin2026!'
    });

    expect(loginResult.user.id).toBe(user?.id);
    expect(loginResult.sessionToken).toBeDefined();

    // Validate stateful session
    const sessionValidation = AuthService.validateSession(loginResult.sessionToken!);
    expect(sessionValidation.user.id).toBe(user?.id);

    // Logout and verify revocation
    await AuthService.revokeSession(loginResult.sessionToken!, user!.id);
    expect(() => AuthService.validateSession(loginResult.sessionToken!)).toThrow();
  });
});
