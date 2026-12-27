# NAPOLI-01A — Role & Permission Matrix

## 1. Principles of Authorization
- **Authoritative Backend**: UI elements (tabs, action buttons, view routes) provide navigational ergonomics, but every API route independently enforces role and tenant boundaries.
- **Strict Horizontal Isolation**: A client can never query, read, update, or discover another client's records. Clients cannot see assignments or results belonging to any other user, even within the same institutional group.
- **Administrative Immutability**: Normal Administrators cannot delete administrator accounts or modify Super Administrator accounts. Audit records cannot be deleted or truncated by any user role (including Super Administrators).
- **Professional Clinical Scoping**: Scoring professionals can only access submitted assessments explicitly routed to their evaluation queue or group authority.

---

## 2. Comprehensive Role Hierarchy

```
[SUPER_ADMIN] (Full System Authority, System Config, Admin Management, Master Audit)
       │
       ├── [ADMIN] (Client/Group Ops, Assignments, Test Ops, Assessment Monitoring)
       │
       ├── [SCORING_PROFESSIONAL] (Assigned Assessment Scoring, Notes, Approval)
       │
       └── [CLIENT] (Assessment Taking, Autosave, Authorized Own Results)
```

---

## 3. Explicit Endpoint Permission Matrix

| Capability / API Domain | Super Admin | Admin | Scoring Professional | Client |
| :--- | :---: | :---: | :---: | :---: |
| **System Security & Settings** |
| Configure SMTP / Mailer | ✅ | ❌ | ❌ | ❌ |
| Configure Password & Session Policies | ✅ | ❌ | ❌ | ❌ |
| View Cryptographic Audit Log | ✅ | ❌ | ❌ | ❌ |
| Verify Audit Hash Chain Integrity | ✅ | ❌ | ❌ | ❌ |
| Export Audit Trail (JSON / CSV) | ✅ | ❌ | ❌ | ❌ |
| **User & Staff Governance** |
| Invite / Create Administrator | ✅ | ❌ | ❌ | ❌ |
| Deactivate / Reactivate Administrator | ✅ | ❌ | ❌ | ❌ |
| Create / Edit Scoring Professionals | ✅ | ✅ | ❌ | ❌ |
| Create / Edit / Deactivate Clients | ✅ | ✅ | ❌ | ❌ |
| Reset Client Password / Credentials | ✅ | ✅ | ❌ | ❌ (Own password only) |
| Manage Institutional Groups | ✅ | ✅ | ❌ | ❌ |
| **Test Management & Engine** |
| Import JSON Test Definition | ✅ | ❌ | ❌ | ❌ |
| Validate JSON Schema & Preview | ✅ | ✅ | ❌ | ❌ |
| Publish Test Version (Make Immutable) | ✅ | ❌ | ❌ | ❌ |
| Retire Test Version | ✅ | ❌ | ❌ | ❌ |
| Export Validated Test Schema | ✅ | ✅ | ❌ | ❌ |
| **Assessment Assignments** |
| Assign Test to Individual Client | ✅ | ✅ | ❌ | ❌ |
| Assign Test to Entire Group | ✅ | ✅ | ❌ | ❌ |
| Cancel / Reassign Assessment | ✅ | ✅ | ❌ | ❌ |
| View All Assignments / Status | ✅ | ✅ | ❌ | ❌ (Own assignments only) |
| **Assessment Execution (Client Portal)** |
| Start Assigned Assessment | ❌ | ❌ | ❌ | ✅ (Assigned to self) |
| Autosave Assessment Answers | ❌ | ❌ | ❌ | ✅ (Assigned to self) |
| Resume In-Progress Assessment | ❌ | ❌ | ❌ | ✅ (Assigned to self) |
| Submit Completed Assessment | ❌ | ❌ | ❌ | ✅ (Assigned to self) |
| **Scoring & Clinical Evaluation** |
| View Scoring Queue | ✅ | ✅ (Status only) | ✅ (Assigned tasks) | ❌ |
| Inspect Submitted Client Answers | ✅ | ❌ | ✅ (Assigned tasks) | ❌ |
| Execute / Recompute Auto-Scoring | ✅ | ❌ | ✅ (Assigned tasks) | ❌ |
| Record Manual Scores & Scales | ✅ | ❌ | ✅ (Assigned tasks) | ❌ |
| Add Professional Clinical Notes | ✅ | ❌ | ✅ (Assigned tasks) | ❌ |
| Approve / Sign Off Scoring | ✅ | ❌ | ✅ (If designated reviewer) | ❌ |
| **Results & Reporting** |
| Configure Result Access Policies | ✅ | ✅ | ❌ | ❌ |
| View Diagnostic Result Report | ✅ | ✅ (Authorized) | ✅ (Assigned tasks) | Conditional (Policy check) |
| Download Client PDF Report | ✅ | ✅ (Authorized) | ✅ (Assigned tasks) | Conditional (Policy check) |
