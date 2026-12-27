import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import { config } from '../config/index.js';

export class SecurityService {
  private static readonly BCRYPT_SALT_ROUNDS = 12;
  private static readonly ALGORITHM = 'aes-256-gcm';

  /**
   * Hashes a password using secure salt and multiple rounds
   */
  public static async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, this.BCRYPT_SALT_ROUNDS);
  }

  /**
   * Verifies password against hash with constant-time comparison
   */
  public static async verifyPassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  /**
   * Generates a secure, cryptographically random hex token
   */
  public static generateSecureToken(bytes = 32): string {
    return crypto.randomBytes(bytes).toString('hex');
  }

  /**
   * Computes a SHA-256 hash of a string
   */
  public static sha256(value: string): string {
    return crypto.createHash('sha256').update(value).digest('hex');
  }

  /**
   * Encrypts plaintext using AES-256-GCM authenticated encryption
   */
  public static encrypt(plainText: string, keyHex = config.MASTER_ENCRYPTION_KEY): string {
    const key = Buffer.from(keyHex.padEnd(64, '0').slice(0, 64), 'hex');
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(this.ALGORITHM, key, iv);
    
    let encrypted = cipher.update(plainText, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');

    return `${iv.toString('hex')}:${authTag}:${encrypted}`;
  }

  /**
   * Decrypts ciphertext using AES-256-GCM
   */
  public static decrypt(cipherData: string, keyHex = config.MASTER_ENCRYPTION_KEY): string {
    const key = Buffer.from(keyHex.padEnd(64, '0').slice(0, 64), 'hex');
    const parts = cipherData.split(':');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted payload format');
    }

    const [ivHex, authTagHex, encryptedHex] = parts;
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const decipher = crypto.createDecipheriv(this.ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  /**
   * Generates a new TOTP secret and QR code URI
   */
  public static generateTotpSecret(accountName: string, issuer = 'NAPOLI'): { secret: string; otpauthUrl: string } {
    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(accountName, issuer, secret);
    return { secret, otpauthUrl };
  }

  /**
   * Verifies a 6-digit TOTP code
   */
  public static verifyTotp(token: string, secret: string): boolean {
    return authenticator.check(token, secret);
  }

  /**
   * Validates password strength according to enterprise security policy
   */
  public static validatePasswordStrength(password: string): { valid: boolean; reason?: string } {
    if (password.length < 10) {
      return { valid: false, reason: 'Password must be at least 10 characters long' };
    }
    if (!/[A-Z]/.test(password)) {
      return { valid: false, reason: 'Password must contain at least one uppercase letter' };
    }
    if (!/[a-z]/.test(password)) {
      return { valid: false, reason: 'Password must contain at least one lowercase letter' };
    }
    if (!/[0-9]/.test(password)) {
      return { valid: false, reason: 'Password must contain at least one numeric digit' };
    }
    if (!/[^A-Za-z0-9]/.test(password)) {
      return { valid: false, reason: 'Password must contain at least one special character' };
    }
    return { valid: true };
  }
}
