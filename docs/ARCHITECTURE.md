# NAPOLI-01A — System Architecture Documentation

## 1. Architectural Philosophy & Design Principles
NAPOLI is architected as a robust modular monolith in TypeScript, designed to eliminate distributed system complexity while maintaining absolute architectural boundaries between presentation, business rules, persistence, and external services.

Core principles:
- **Zero Trust Enforcement**: Frontend portals are pure projection layers. Every API endpoint acts as an authoritative boundary, executing authentication, RBAC checks, tenant isolation, and input schema validation before invoking domain services.
- **Dynamic Extensibility**: Standardized psychological tests are dynamic domain models defined in validated JSON schemas. The engine ingests, displays, validates, and stores responses without requiring code recompilation or backend deployment.
- **Data Confidentiality by Design**: Psychological assessment results and raw answers are treated as high-sensitivity personal health data. Sensitive fields are never exposed in error responses, server logs, or client-side bundles.
- **Deterministic & Traceable Calculations**: Psychological score computations (raw sums, subscale aggregates, norm table lookups, Z/T-score standardization) are strictly deterministic mathematical functions. Every scored assessment permanently records the algorithm version and rule configuration used.
- **ISO 9001 / ISO/IEC 27001 Alignment**: An append-only cryptographic hash chain records all state-changing activities, providing tamper-evident traceability.

---

## 2. Component Topology

```
+-----------------------------------------------------------------------------------+
|                                Client Portals (Next.js)                           |
|  +--------------------+   +---------------------------+   +--------------------+  |
|  |   Client Portal    |   |    Admin Portal (SPA)     |   |   Scoring Portal   |  |
|  | - Test taking      |   | - Test Library / Publish  |   | - Answer review    |  |
|  | - Autosave engine  |   | - Client & Group Ops      |   | - Manual rating    |  |
|  | - Result access    |   | - Assignments & Policies  |   | - Clinical notes   |  |
|  | - i18n switcher    |   | - Audit log explorer      |   | - Sign-off approval|  |
|  +--------------------+   +---------------------------+   +--------------------+  |
+------------------------------------------+----------------------------------------+
                                           | HTTPS / JSON API
                                           v
+-----------------------------------------------------------------------------------+
|                        Nginx Reverse Proxy & Edge Gateway                         |
|  - TLS 1.3 Termination (Let's Encrypt Certbot)                                    |
|  - Security Headers (HSTS, CSP, X-Frame-Options, X-Content-Type-Options)           |
|  - Rate Limiting (Brute-force protection on auth endpoints)                       |
+------------------------------------------+----------------------------------------+
                                           | Internal Proxy
                                           v
+-----------------------------------------------------------------------------------+
|                           NestJS Application Core                                 |
|  +-----------------------------------------------------------------------------+  |
|  | Security & Auth: Argon2id, Session Manager, TOTP 2FA, RBAC Guards           |  |
|  +-----------------------------------------------------------------------------+  |
|  | Domain Modules:                                                             |  |
|  |  [User & Group]    [Test Library]    [Assignments]    [Scoring Engine]      |  |
|  |  [Dynamic Engine]  [Result Policies] [Notifications]  [Audit Chain Logger]  |  |
|  +-----------------------------------------------------------------------------+  |
|  | Data Access Layer: Prisma ORM (Type-safe models, Transactions)              |  |
+------------------------------------------+----------------------------------------+
                                           | Private Network
                                           v
+-----------------------------------------------------------------------------------+
|                             Storage & Persistence                                 |
|  - PostgreSQL 16 (Relational Schema, Indexes, JSONB for dynamic definitions)      |
|  - Encrypted Local / Private Storage (Generated PDFs, Export bundles)             |
|  - Automated Daily Backup Worker (AES-256 encrypted pg_dump + rotation)           |
+-----------------------------------------------------------------------------------+
```

---

## 3. Communication Protocols & Boundaries
- All communication between frontend and backend is over HTTPS using JSON payloads.
- Authentication relies on HTTP-only, Secure, SameSite=Strict cookies carrying encrypted session identifiers, backed by server-side Redis or PostgreSQL session records for instant revocation.
- Real-time autosave uses idempotent HTTP `PUT /api/v1/assessments/:attemptId/answers` requests with sequential revision numbers to guarantee write ordering and eliminate race conditions.
