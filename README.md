# NAPOLI-01A: Psychological Assessment Management Platform

NAPOLI is a centralized, secure, multilingual platform for administering, scoring, and managing standardized psychological assessments. Built to enterprise and clinical standards, NAPOLI separates administrative governance, scoring professional evaluation, and patient/client test taking into dedicated, distraction-free portals.

---

## Key Capabilities

- **Dynamic Test Engine**: Ingests, validates, versions, and dynamically renders standardized psychological tests purely from declarative JSON definitions without changing application code or redeploying.
- **Multilingual Support**: First-class internationalization across English (`en`), Dutch (`nl`), Papiamentu (`pap`), and Spanish (`es`).
- **Independent Scoring Architecture**: Decoupled assessment status (`New`, `In Progress`, `Completed`) and scoring status (`Pending Scoring`, `Started`, `In Progress`, `Done`), supporting automated calculations, manual qualitative ratings, clinical notes, and multi-tier approval.
- **Hierarchical Result Permissions**: Five-tier policy precedence (Assignment -> Client -> Group -> Test Default -> Global Deny) to strictly guard psychological diagnostic data.
- **Tamper-Evident Audit Logging**: Cryptographically linked SHA-256 hash chains for immutable audit trails aligning with ISO 9001 and ISO/IEC 27001 compliance standards.
- **Enterprise Security**: Argon2id password hashing, TOTP/Email 2FA, session revocation, zero-trust RBAC, and OWASP Top 10 defenses.
- **Production-Ready VPS Deployment**: Turnkey Docker Compose orchestration optimized for Hostinger VPS with automated encrypted database backups and dry-run restore validation.

---

## Architecture Overview

```
napoli-platform/
├── backend/                  # NestJS / TypeScript Modular Monolith
│   ├── src/
│   │   ├── auth/             # Argon2id, Session Store, 2FA, Bootstrap Invitations
│   │   ├── users/            # SuperAdmin, Admin, Scorer, Client Accounts
│   │   ├── groups/           # Institutional Groups, Memberships, Cascade Policies
│   │   ├── tests/            # Test Library, JSON Schema Validation, Immutability
│   │   ├── engine/           # Dynamic Question Interpreter, Conditional Logic
│   │   ├── assignments/      # Individual & Group Test Distribution
│   │   ├── scoring/          # Scoring Algorithms, Norms, Approval Workflow
│   │   ├── results/          # Result Precedence, PDF Exporter, Access Checks
│   │   ├── audit/            # Cryptographic SHA-256 Hash Chained Audit Engine
│   │   ├── notifications/    # SMTP Mailer, Reminders, Retry Queue
│   │   ├── common/           # Guards, Interceptors, Filters, Types
│   │   └── config/           # Validated Environment Configurations
│   ├── prisma/               # Schema, Migrations, Seeders
│   └── test/                 # Unit, Integration & Security Tests
├── frontend/                 # Next.js 14+ App Router, React, TypeScript, Tailwind
│   ├── src/
│   │   ├── app/
│   │   │   ├── (auth)/       # Login, Activation, Password Reset, 2FA Verification
│   │   │   ├── client/       # Client Assessment Portal (Runner, Autosave, History)
│   │   │   ├── admin/        # Administrative Control Center & Dashboards
│   │   │   └── scoring/      # Scoring Professional Workspace & Clinical Review
│   │   ├── components/       # shadcn/ui and Dynamic Question Components
│   │   ├── lib/              # API Client, State Management, Validation
│   │   └── i18n/             # en, nl, pap, es Locale Dictionaries
├── docker/                   # Nginx reverse proxy, PostgreSQL, App Dockerfiles
├── docs/                     # Full Technical Architecture & Operations Guides
├── sample-tests/             # Validated JSON Psychological Assessment Definitions
├── README.md
├── CHANGELOG.md
└── IMPLEMENTATION_STATUS.md
```

---

## Quick Start (Development)

### Prerequisites
- Node.js >= 20.10.0 LTS
- npm >= 10.0.0
- Docker & Docker Compose (or local PostgreSQL 16)

### Installation
```bash
# Clone and enter directory
cd napoli-platform

# Install dependencies
npm install

# Configure environment variables
cp .env.example .env

# Initialize database migrations and seed default bootstrap accounts
npm run db:migrate
npm run db:seed

# Start development servers
npm run dev
```

The application will be accessible at:
- Client Portal: `http://localhost:3000/client`
- Admin Portal: `http://localhost:3000/admin`
- Scoring Portal: `http://localhost:3000/scoring`
- Backend API & Swagger: `http://localhost:4000/api/docs`

---

## Initial Super Administrator Bootstrap
Initial super administrator accounts (`Constanciai@gmail.com` and `i.constancia@rvrconsult.com`) are securely bootstrapped via single-use, time-limited cryptographic activation tokens sent via email or generated in console during first setup. No hardcoded or default passwords exist.

---

## License & Compliance
This software handles sensitive psychological data. Deployment must adhere to local health information protection legislation, GDPR, and ISO/IEC 27001 information security controls.
