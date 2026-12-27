# NAPOLI-01A — RESTful API Specification (v1)

## 1. General Principles
- Base URL: `/api/v1`
- Content-Type: `application/json`
- Standard Status Codes:
  - `200 OK` / `201 Created`
  - `400 Bad Request` (Validation errors via Zod)
  - `401 Unauthorized` (Missing or invalid session)
  - `403 Forbidden` (RBAC violation)
  - `404 Not Found`
  - `409 Conflict` (Duplicate record / concurrency error)
  - `429 Too Many Requests` (Rate limit exceeded)
  - `500 Internal Server Error` (Masked, logged with correlation ID)

---

## 2. API Endpoints Catalog

### 2.1 Authentication & Profile (`/api/v1/auth`)
- `POST /auth/login`: Authenticate with username/email and password. Returns session cookie or `2FA_REQUIRED`.
- `POST /auth/2fa/verify`: Submit TOTP or email OTP code.
- `POST /auth/logout`: Revoke current session.
- `POST /auth/logout-all`: Revoke all active sessions for current user.
- `POST /auth/activate`: Submit initial bootstrap invitation token & choose password.
- `POST /auth/forgot-password`: Request password reset token.
- `POST /auth/reset-password`: Complete password reset with token.
- `GET  /auth/me`: Fetch authenticated user profile, permissions, and language.
- `PUT  /auth/profile`: Update name, language preference, notification settings.
- `PUT  /auth/2fa/setup`: Generate TOTP secret and QR code.
- `PUT  /auth/2fa/enable`: Enable TOTP after verifying test token.
- `PUT  /auth/2fa/disable`: Disable 2FA.

### 2.2 User Administration (`/api/v1/admin/users`) [SUPER_ADMIN, ADMIN]
- `GET    /admin/users`: List users (filtered by role, status, group, search).
- `POST   /admin/users`: Create client or scoring professional (or admin if SUPER_ADMIN).
- `GET    /admin/users/:id`: Get user profile and assignment history.
- `PUT    /admin/users/:id`: Update user information.
- `PATCH  /admin/users/:id/status`: Activate, deactivate, or suspend user.
- `POST   /admin/users/:id/reset-password`: Administrator-initiated credential reset.

### 2.3 Group Management (`/api/v1/admin/groups`) [SUPER_ADMIN, ADMIN]
- `GET    /admin/groups`: List groups with member counts and active assignments.
- `POST   /admin/groups`: Create new group.
- `GET    /admin/groups/:id`: Get group details, members, and group policy.
- `PUT    /admin/groups/:id`: Update group metadata and default policies.
- `PATCH  /admin/groups/:id/status`: Activate or deactivate group (enforces member access policy).
- `POST   /admin/groups/:id/members`: Add client(s) to group.
- `DELETE /admin/groups/:id/members/:userId`: Remove client from group.

### 2.4 Test Library & Engine (`/api/v1/tests`) [SUPER_ADMIN, ADMIN]
- `GET    /tests`: List test definitions (with published versions, draft indicators).
- `POST   /tests/validate`: Validate JSON definition against schema v1.0 without saving.
- `POST   /tests/import`: Import validated JSON test definition into draft version.
- `GET    /tests/:id/versions/:version`: Retrieve full test definition and sections.
- `POST   /tests/:id/versions/:version/publish`: Publish test version (SUPER_ADMIN only; locks to immutable).
- `POST   /tests/:id/versions/:version/retire`: Retire published version.
- `GET    /tests/:id/versions/:version/export`: Export authorized test JSON.

### 2.5 Assignments (`/api/v1/assignments`) [SUPER_ADMIN, ADMIN]
- `GET    /assignments`: List assignments with filters (client, group, status, priority, dates).
- `POST   /assignments`: Create assignment for an individual client.
- `POST   /assignments/group`: Assign a test to an entire group (materializes individual records).
- `PATCH  /assignments/:id/cancel`: Cancel an active assignment.
- `PATCH  /assignments/:id/reassign`: Authorize a new attempt for a client.

### 2.6 Client Assessment Runner (`/api/v1/client/assessments`) [CLIENT]
- `GET    /client/assessments`: List client's assigned tests and status.
- `GET    /client/assessments/:attemptId`: Retrieve active assessment schema, questions, and saved answers.
- `PUT    /client/assessments/:attemptId/answers`: Autosave answer batch (idempotent, with revision lock).
- `POST   /client/assessments/:attemptId/submit`: Validate mandatory questions, finalize, and lock assessment.
- `GET    /client/assessments/:attemptId/result`: Retrieve authorized client-facing score (subject to policy).
- `GET    /client/assessments/:attemptId/report.pdf`: Download authorized client PDF report.

### 2.7 Scoring Professional Workspace (`/api/v1/scoring`) [SCORING_PROFESSIONAL, SUPER_ADMIN]
- `GET    /scoring/queue`: List assessments pending evaluation, started, or in review.
- `GET    /scoring/:attemptId`: Retrieve submitted answers, auto-calculated metrics, and evaluation rubric.
- `POST   /scoring/:attemptId/start`: Mark scoring status as `STARTED`.
- `PUT    /scoring/:attemptId/manual-scores`: Save intermediate qualitative ratings.
- `PUT    /scoring/:attemptId/notes`: Save professional clinical observations.
- `POST   /scoring/:attemptId/submit`: Submit scoring evaluation for approval or mark as `DONE`.
- `POST   /scoring/:attemptId/approve`: Approve scoring sign-off (by designated senior reviewer).

### 2.8 Dashboards & Reports (`/api/v1/analytics`) [SUPER_ADMIN, ADMIN, SCORER]
- `GET    /analytics/admin/overview`: Summary counters, completion rates, overdue totals, workload.
- `GET    /analytics/admin/trends`: Time-series completion metrics for charts.
- `GET    /analytics/group/:id`: Group progress and completion statistics.
- `GET    /analytics/scoring/workload`: Evaluator queue distribution.

### 2.9 Cryptographic Audit Explorer (`/api/v1/audit`) [SUPER_ADMIN]
- `GET    /audit/events`: Search and filter tamper-evident audit records.
- `GET    /audit/verify`: Verify SHA-256 hash chain integrity across all records.
- `GET    /audit/export`: Export signed audit log for compliance inspection.
