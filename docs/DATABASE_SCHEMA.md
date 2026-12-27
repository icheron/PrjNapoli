# NAPOLI-01A — Database Schema & Data Dictionary

## 1. Schema Principles
- **Relational Integrity**: Foreign key constraints and cascade actions are explicitly defined.
- **Audit Immutability**: Historical audit records and published test definitions are protected against deletion and in-place mutation.
- **Hybrid Relational + JSONB**: Structured relationship models govern users, groups, assignments, attempts, and scoring metadata. JSONB is utilized for test definition schemas, question definitions, dynamic conditional logic trees, and computed norm breakdowns, maintaining indexing and query flexibility.

---

## 2. Table Specifications

### 2.1 Identity & Access Control
- `users`: Core account table covering SuperAdmin, Admin, Scoring Professional, and Client.
  - `id` (UUID, PK)
  - `username` (VARCHAR(100), UNIQUE, nullable for admin/scorers who authenticate via email)
  - `email` (VARCHAR(255), UNIQUE, nullable for clients without email)
  - `password_hash` (TEXT, Argon2id hash with salt)
  - `role` (ENUM: `SUPER_ADMIN`, `ADMIN`, `SCORING_PROFESSIONAL`, `CLIENT`)
  - `first_name` (VARCHAR(100))
  - `last_name` (VARCHAR(100))
  - `status` (ENUM: `PENDING_ACTIVATION`, `ACTIVE`, `INACTIVE`, `SUSPENDED`)
  - `preferred_language` (ENUM: `en`, `nl`, `pap`, `es`, DEFAULT `en`)
  - `activation_token` (VARCHAR(255), NULL)
  - `activation_expires_at` (TIMESTAMPTZ, NULL)
  - `password_reset_token` (VARCHAR(255), NULL)
  - `password_reset_expires_at` (TIMESTAMPTZ, NULL)
  - `last_login_at` (TIMESTAMPTZ, NULL)
  - `created_at` (TIMESTAMPTZ, DEFAULT NOW())
  - `updated_at` (TIMESTAMPTZ, DEFAULT NOW())

- `sessions`: Server-side stateful sessions.
  - `id` (UUID, PK)
  - `user_id` (UUID, FK -> `users.id`, ON DELETE CASCADE)
  - `token_hash` (VARCHAR(64), UNIQUE, indexed)
  - `ip_address` (INET)
  - `user_agent` (TEXT)
  - `is_revoked` (BOOLEAN, DEFAULT FALSE)
  - `expires_at` (TIMESTAMPTZ)
  - `created_at` (TIMESTAMPTZ, DEFAULT NOW())

- `two_factor_settings`: 2FA configuration per user.
  - `id` (UUID, PK)
  - `user_id` (UUID, FK -> `users.id`, UNIQUE, ON DELETE CASCADE)
  - `method` (ENUM: `TOTP`, `EMAIL_OTP`)
  - `secret_encrypted` (TEXT)
  - `is_enabled` (BOOLEAN, DEFAULT FALSE)
  - `temp_email_code_hash` (VARCHAR(64), NULL)
  - `temp_email_code_expires_at` (TIMESTAMPTZ, NULL)

### 2.2 Groups & Institutional Membership
- `groups`: Institutional client clusters.
  - `id` (UUID, PK)
  - `code` (VARCHAR(50), UNIQUE)
  - `name` (VARCHAR(255))
  - `description` (TEXT, NULL)
  - `is_active` (BOOLEAN, DEFAULT TRUE)
  - `created_by` (UUID, FK -> `users.id`)
  - `created_at` (TIMESTAMPTZ, DEFAULT NOW())
  - `updated_at` (TIMESTAMPTZ, DEFAULT NOW())

- `group_members`: Client-group associations.
  - `id` (UUID, PK)
  - `group_id` (UUID, FK -> `groups.id`, ON DELETE CASCADE)
  - `user_id` (UUID, FK -> `users.id`, ON DELETE CASCADE)
  - `joined_at` (TIMESTAMPTZ, DEFAULT NOW())
  - UNIQUE(`group_id`, `user_id`)

### 2.3 Dynamic Test Engine & Definitions
- `test_definitions`: Test catalog headers.
  - `id` (UUID, PK)
  - `code` (VARCHAR(100), UNIQUE, indexed)
  - `category` (VARCHAR(100))
  - `publisher` (VARCHAR(255), NULL)
  - `created_by` (UUID, FK -> `users.id`)
  - `is_active` (BOOLEAN, DEFAULT TRUE)
  - `created_at` (TIMESTAMPTZ, DEFAULT NOW())
  - `updated_at` (TIMESTAMPTZ, DEFAULT NOW())

- `test_versions`: Versioned immutable test definitions.
  - `id` (UUID, PK)
  - `test_definition_id` (UUID, FK -> `test_definitions.id`, ON DELETE RESTRICT)
  - `version_string` (VARCHAR(20))
  - `status` (ENUM: `DRAFT`, `VALIDATED`, `PUBLISHED`, `RETIRED`)
  - `schema_json` (JSONB)
  - `supported_languages` (TEXT[])
  - `published_at` (TIMESTAMPTZ, NULL)
  - `published_by` (UUID, FK -> `users.id`, NULL)
  - `is_immutable` (BOOLEAN, DEFAULT FALSE)
  - `created_at` (TIMESTAMPTZ, DEFAULT NOW())
  - UNIQUE(`test_definition_id`, `version_string`)

- `scoring_definitions`: Versioned scoring configurations linked to test versions.
  - `id` (UUID, PK)
  - `test_version_id` (UUID, FK -> `test_versions.id`, UNIQUE, ON DELETE RESTRICT)
  - `scoring_type` (ENUM: `AUTOMATIC`, `MANUAL`, `HYBRID`)
  - `algorithm_version` (VARCHAR(50))
  - `rules_json` (JSONB)
  - `requires_approval` (BOOLEAN, DEFAULT FALSE)
  - `created_at` (TIMESTAMPTZ, DEFAULT NOW())

### 2.4 Assignments & Assessment Execution
- `test_assignments`: Assignments linking a client to a specific immutable test version.
  - `id` (UUID, PK)
  - `client_id` (UUID, FK -> `users.id`, ON DELETE RESTRICT)
  - `test_version_id` (UUID, FK -> `test_versions.id`, ON DELETE RESTRICT)
  - `group_id` (UUID, FK -> `groups.id`, NULL)
  - `assigned_by` (UUID, FK -> `users.id`)
  - `priority` (ENUM: `LOW`, `NORMAL`, `HIGH`, `URGENT`, DEFAULT `NORMAL`)
  - `due_date` (TIMESTAMPTZ, NULL)
  - `status` (ENUM: `PENDING`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`, `EXPIRED`, DEFAULT `PENDING`)
  - `assigned_at` (TIMESTAMPTZ, DEFAULT NOW())
  - `completed_at` (TIMESTAMPTZ, NULL)

- `assessment_attempts`: Assessment test-taking sessions.
  - `id` (UUID, PK)
  - `assignment_id` (UUID, FK -> `test_assignments.id`, UNIQUE)
  - `client_id` (UUID, FK -> `users.id`)
  - `test_version_id` (UUID, FK -> `test_versions.id`)
  - `assessment_status` (ENUM: `NEW`, `IN_PROGRESS`, `COMPLETED`, DEFAULT `NEW`)
  - `scoring_status` (ENUM: `PENDING_SCORING`, `STARTED`, `IN_PROGRESS`, `DONE`, DEFAULT `PENDING_SCORING`)
  - `current_section_index` (INT, DEFAULT 0)
  - `current_page_index` (INT, DEFAULT 0)
  - `started_at` (TIMESTAMPTZ, NULL)
  - `submitted_at` (TIMESTAMPTZ, NULL)
  - `last_saved_at` (TIMESTAMPTZ, DEFAULT NOW())
  - `is_locked` (BOOLEAN, DEFAULT FALSE)

- `assessment_answers`: Question responses persisted per attempt.
  - `id` (UUID, PK)
  - `attempt_id` (UUID, FK -> `assessment_attempts.id`, ON DELETE CASCADE)
  - `question_id` (VARCHAR(100))
  - `section_id` (VARCHAR(100))
  - `answer_value` (JSONB)
  - `revision` (INT, DEFAULT 1)
  - `created_at` (TIMESTAMPTZ, DEFAULT NOW())
  - `updated_at` (TIMESTAMPTZ, DEFAULT NOW())
  - UNIQUE(`attempt_id`, `question_id`)

### 2.5 Scoring, Approval & Reports
- `scoring_records`: Evaluated metrics, clinical notes, and approval history.
  - `id` (UUID, PK)
  - `attempt_id` (UUID, FK -> `assessment_attempts.id`, UNIQUE)
  - `scorer_id` (UUID, FK -> `users.id`, NULL)
  - `auto_scores_json` (JSONB, NULL)
  - `manual_scores_json` (JSONB, NULL)
  - `final_scores_json` (JSONB, NULL)
  - `clinical_notes` (TEXT, NULL)
  - `is_approved` (BOOLEAN, DEFAULT FALSE)
  - `approved_by` (UUID, FK -> `users.id`, NULL)
  - `approved_at` (TIMESTAMPTZ, NULL)
  - `completed_at` (TIMESTAMPTZ, NULL)

- `result_access_policies`: Hierarchical permission overrides.
  - `id` (UUID, PK)
  - `scope_type` (ENUM: `GLOBAL`, `TEST`, `GROUP`, `CLIENT`, `ASSIGNMENT`)
  - `target_id` (UUID, NULL)
  - `can_view_results` (BOOLEAN, DEFAULT FALSE)
  - `can_download_pdf` (BOOLEAN, DEFAULT FALSE)
  - `requires_professional_approval` (BOOLEAN, DEFAULT TRUE)
  - `access_window_days` (INT, NULL)

- `result_reports`: Formal generated PDF files and checksums.
  - `id` (UUID, PK)
  - `report_number` (VARCHAR(50), UNIQUE)
  - `scoring_record_id` (UUID, FK -> `scoring_records.id`)
  - `attempt_id` (UUID, FK -> `assessment_attempts.id`)
  - `generated_by` (UUID, FK -> `users.id`)
  - `file_path` (TEXT)
  - `file_hash` (VARCHAR(64))
  - `download_count` (INT, DEFAULT 0)
  - `created_at` (TIMESTAMPTZ, DEFAULT NOW())

### 2.6 Cryptographic Audit Logs
- `audit_events`: Tamper-evident ledger.
  - `id` (UUID, PK)
  - `sequence_number` (BIGSERIAL, UNIQUE)
  - `user_id` (UUID, NULL)
  - `role` (VARCHAR(50))
  - `action` (VARCHAR(100), indexed)
  - `target_type` (VARCHAR(100))
  - `target_id` (VARCHAR(100), indexed)
  - `ip_address` (TEXT)
  - `correlation_id` (VARCHAR(100))
  - `metadata` (JSONB)
  - `status` (ENUM: `SUCCESS`, `FAILURE`)
  - `prev_hash` (VARCHAR(64))
  - `current_hash` (VARCHAR(64), indexed)
  - `created_at` (TIMESTAMPTZ, DEFAULT NOW())
