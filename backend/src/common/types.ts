export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ADMIN = 'ADMIN',
  SCORING_PROFESSIONAL = 'SCORING_PROFESSIONAL',
  CLIENT = 'CLIENT'
}

export enum UserStatus {
  PENDING_ACTIVATION = 'PENDING_ACTIVATION',
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  SUSPENDED = 'SUSPENDED'
}

export enum TwoFactorMethod {
  TOTP = 'TOTP',
  EMAIL_OTP = 'EMAIL_OTP'
}

export enum TestVersionStatus {
  DRAFT = 'DRAFT',
  VALIDATED = 'VALIDATED',
  PUBLISHED = 'PUBLISHED',
  RETIRED = 'RETIRED'
}

export enum ScoringType {
  AUTOMATIC = 'AUTOMATIC',
  MANUAL = 'MANUAL',
  HYBRID = 'HYBRID'
}

export enum AssignmentPriority {
  LOW = 'LOW',
  NORMAL = 'NORMAL',
  HIGH = 'HIGH',
  URGENT = 'URGENT'
}

export enum AssignmentStatus {
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED'
}

export enum AssessmentClientStatus {
  NEW = 'NEW',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED'
}

export enum ScoringWorkflowStatus {
  PENDING_SCORING = 'PENDING_SCORING',
  STARTED = 'STARTED',
  IN_PROGRESS = 'IN_PROGRESS',
  DONE = 'DONE'
}

export enum PolicyScope {
  GLOBAL = 'GLOBAL',
  TEST = 'TEST',
  GROUP = 'GROUP',
  CLIENT = 'CLIENT',
  ASSIGNMENT = 'ASSIGNMENT'
}

export enum AuditStatus {
  SUCCESS = 'SUCCESS',
  FAILURE = 'FAILURE'
}

export interface AuthenticatedUser {
  id: string;
  username: string | null;
  email: string | null;
  role: UserRole;
  firstName: string;
  lastName: string;
  status: UserStatus;
  preferredLanguage: string;
}

export interface LocalizedString {
  en: string;
  nl?: string;
  pap?: string;
  es?: string;
  [key: string]: string | undefined;
}
