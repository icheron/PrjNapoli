# NAPOLI-01A — Security & ISO Compliance Architecture

## 1. Security Architecture Principles
Psychological assessment responses represent sensitive psychological health data. NAPOLI embeds multi-layered defense-in-depth:
- **Argon2id Password Hashing**: Time cost 3, memory cost 64MB (65536 KiB), parallelism 4. Resistant to GPU/ASIC cracking.
- **Stateful Revocable Sessions**: Server-side hashed session tokens stored in PostgreSQL. Supports instant global logout ("Logout from all devices").
- **Multi-Factor Authentication (2FA)**: RFC 6238 TOTP (Google Authenticator / standard authenticator apps) + fallback to time-limited Email OTP.
- **Strict Role-Based Access Control**: Server-enforced guards prevent vertical and horizontal privilege escalation.
- **Defenses against OWASP Top 10**:
  - SQL Injection: Fully parameterized queries enforced via Prisma ORM.
  - XSS: Strict output encoding, React JSX escaping, and Content Security Policy (`default-src 'self'`).
  - CSRF: SameSite=Strict cookies combined with anti-CSRF token verification on state-changing requests.
  - Rate Limiting: IP-based and user-based throttling on authentication endpoints.

---

## 2. Cryptographic Tamper-Evident Audit Logging

NAPOLI incorporates an append-only audit trail where each record contains a cryptographic SHA-256 hash chaining to the preceding entry:

```
[Genesis Block / Event 0] (prev_hash = "0000000000000000000000000000000000000000000000000000000000000000")
         │
         ▼
[AuditEvent 1] current_hash = SHA256(Seq#1 + Timestamp + UserID + Action + MetadataHash + prev_hash)
         │
         ▼
[AuditEvent 2] current_hash = SHA256(Seq#2 + Timestamp + UserID + Action + MetadataHash + hash_1)
         │
         ▼
[AuditEvent N] current_hash = SHA256(Seq#N + Timestamp + UserID + Action + MetadataHash + hash_N-1)
```

### Hash Formula
```typescript
import { createHash } from 'crypto';

export function computeAuditHash(
  sequenceNumber: bigint,
  timestamp: string,
  userId: string | null,
  action: string,
  targetType: string,
  targetId: string,
  metadata: any,
  prevHash: string
): string {
  const metadataCanonical = JSON.stringify(metadata || {});
  const payload = `${sequenceNumber}|${timestamp}|${userId || 'ANON'}|${action}|${targetType}|${targetId}|${metadataCanonical}|${prevHash}`;
  return createHash('sha256').update(payload).digest('hex');
}
```

### Audit Verification Mechanism
A verification worker can scan the entire ledger sequentially:
1. Recomputes `current_hash` for each record using its attributes and `prev_hash`.
2. Validates that `record[i].prev_hash === record[i-1].current_hash`.
3. If an attacker modifies or deletes any intermediate row in the database, the hash chain breaks immediately at the altered record.

---

## 3. ISO 9001 and ISO/IEC 27001 Alignment
> [!NOTE]
> Software alone does not establish legal ISO certification. The implementing organization must also maintain organizational policies, risk registers, and physical controls.

| Standard Clause | Platform Technical Control |
| :--- | :--- |
| **ISO/IEC 27001 A.9.1 / A.9.2** (User Access Management) | Role-Based Access Control, individual client isolation, Argon2id passwords, revocable sessions. |
| **ISO/IEC 27001 A.9.4.2** (Secure Log-on Procedures) | Rate limiting, brute-force lockout, TOTP 2FA. |
| **ISO/IEC 27001 A.10.1** (Cryptographic Controls) | TLS 1.3 in transit, Argon2id passwords, AES-256 encrypted backups, SHA-256 audit chaining. |
| **ISO/IEC 27001 A.12.4** (Logging and Monitoring) | Append-only audit logs capturing all authentications, test mutations, assignments, scoring sign-offs, and result downloads. |
| **ISO 9001:2015 Clause 8.5.2** (Identification & Traceability) | Immutable test versioning, deterministic scoring algorithm versions, traceability of scoring professional approvals. |
| **ISO 9001:2015 Clause 7.5.3** (Control of Documented Information) | Report numbering (`RPT-YYYY-NNNNNN`), SHA-256 PDF integrity verification hashes. |
