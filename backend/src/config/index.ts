import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4000),
  APP_DOMAIN: z.string().default('localhost:3000'),
  API_BASE_URL: z.string().default('http://localhost:4000/api/v1'),
  CLIENT_ORIGIN: z.string().default('http://localhost:3000'),
  DATABASE_URL: z.string().default('postgresql://napoli_user:napoli_secure_password@localhost:5432/napoli_db?schema=public'),
  SESSION_SECRET: z.string().min(16).default('napoli_super_secret_session_encryption_key_2026'),
  CSRF_SECRET: z.string().min(16).default('napoli_super_secret_csrf_encryption_key_2026'),
  MASTER_ENCRYPTION_KEY: z.string().default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  SMTP_HOST: z.string().default('smtp.rvrconsult.com'),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_SECURE: z.coerce.boolean().default(false),
  SMTP_USER: z.string().default('info@rvrconsult.com'),
  SMTP_PASS: z.string().default('placeholder_smtp_pass'),
  SMTP_FROM_NAME: z.string().default('NAPOLI Psychological Platform'),
  SMTP_FROM_EMAIL: z.string().default('info@rvrconsult.com'),
  INITIAL_SUPERADMIN_EMAILS: z.string().default('Constanciai@gmail.com,i.constancia@rvrconsult.com'),
  AUDIT_GENESIS_PREV_HASH: z.string().default('0000000000000000000000000000000000000000000000000000000000000000')
});

export const config = envSchema.parse(process.env);
export type Config = z.infer<typeof envSchema>;
