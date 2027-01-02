# SGPC Ledger 6.0 — Security & Adversarial Penetration Audit

- **Branch:** `qa/sgpc-ledger-6-0-audit` (`main` untouched at `954cece2`)
- **Date:** 2 January 2027
- **Scope:** Defensive source-code audit of **141** App Router pages, **219** API routes, Server Actions (`src/app/actions.ts`), `firestore.rules`, payments, auth/2FA, uploads, and `npm audit` dependencies. Zero offensive traffic sent to production or external hosts.

## Vulnerability Matrix

| ID | Severity | Attack Class | Affected Endpoint / Component | Root Cause | Status |
|---|---|---|---|---|---|
| **SEC-01** | **P0 CRITICAL** | Unauthenticated Privilege Escalation / Account Takeover | `src/app/api/setup/route.ts` | No auth check, no one-time guard, and called `auth.updateUser` allowing any caller to create or hijack `superadmin` accounts. | **FIXED** (`5a522e3a`) |
| **SEC-02** | **P0 CRITICAL** | Unauthenticated Firestore Write / Broken Access Control | `src/app/api/banking/sync/route.ts` | No authentication or branch check; any caller could overwrite `users/{branchId}/bank_details/{id}`. | **FIXED** (`5a522e3a`) |
| **ADV-01** | **P0 CRITICAL** | OTP Replay, Brute Force, Expired Code Acceptance & Broken 2FA Regex | `src/app/api/auth/otp_fallback/route.ts` | `reset_password` accepted `verified === true` forever without expiry check or deletion; no `attempts` lockout; `===` comparison; double-escaped `/^\\d{6}$/` regex rejected real 6-digit 2FA OTPs. | **FIXED** (Batch 2) |
| **ADV-02** | **P1 HIGH** | Weak CSPRNG (Predictable OTPs, Password Salts & POS API Keys) | `src/app/actions.ts` (4 sites), `src/app/api/auth/otp_fallback/route.ts` (2 sites), `src/app/api/pos/devices/route.ts` | `Math.random()` used for 6-digit OTPs, password hashing salts, SMTP Message-IDs, and POS device API keys. | **FIXED** (Batch 2) |
| **ADV-03** | **P1 HIGH** | Stored XSS in Authenticated Portals | `email-attachment-desk.tsx`, `gmail-communication-hub.tsx`, `workflow-smtp-control.tsx`, `letter-editor.tsx` | Raw external email HTML / letter HTML rendered into `dangerouslySetInnerHTML` / `innerHTML` without sanitization. | **FIXED** (Batch 2 via `src/lib/safe-html.ts`) |
| **SEC-03** | **P1 HIGH** | Payment Session Spoofing / Cross-Branch QR | `src/app/api/banking/dynamic-qr/route.ts` | Unbounded caller-supplied `amount` and no student-to-branch verification. | **FIXED** (`5a522e3a`) |
| **SEC-04** | **P1 HIGH** | Unauthenticated Admin Account Enumeration | `src/app/api/v1/admin/upi-accounts/route.ts` | Missing `getAdminRequestContext` on `GET` listing receiving UPI account metadata. | **FIXED** (`5a522e3a`) |
| **DEP-01** | **P1 HIGH** | Dependency SQL Injection (`GHSA-f763-mv98-7rv9`) | `package.json` / `package-lock.json` (`mysql2 <= 3.24.6`) | Outdated `mysql2` vulnerable under `NO_BACKSLASH_ESCAPES`. | **FIXED** (`5a522e3a`) |
| **ADV-04** | **P2 MEDIUM** | Webhook Secret Timing Side-Channel | `src/app/api/coupi/bank-webhook/route.ts` | `suppliedWebhookSecret !== expectedWebhookSecret` non-constant-time comparison. | **FIXED** (Batch 2 via `timingSafeEqual`) |
| **ADV-05** | **P2 MEDIUM** | Public Branch ID Enumeration (Low Impact) | `src/app/api/auth/branch-lookup/route.ts` | Intentional unauthenticated login helper; resolves active branch IDs to emails. | **OPEN** (Recommend rate limiting) |
| **ADV-06** | **P2 MEDIUM** | Payment Session Lookup PII Exposure | `src/app/api/v1/payments/[id]/route.ts` | Public lookup returns `studentName` / `admissionNo` if `orderId` or `paymentId` is known. | **OPEN** (Review against public checkout UX) |

## Verified Safe Controls
- **`src/app/api/biometric/sql-webhook/route.ts`**: Uses `quoteMysqlIdentifier(...)` + private IPv4/localhost SSRF check.
- **`src/app/api/coupi/bank-webhook/route.ts` Mode 1**: Rejects untrusted manual UTR claims; requires `bank_credit_observations` from trusted sources.
- **`src/app/api/coupi/bank-webhook/route.ts` Mode 2**: Fails closed when `BANK_WEBHOOK_SECRET` is unset (`503`) or mismatched (`401`).
- **`src/app/api/auth/principal-signup/route.ts`**: SHA-256 hashed 48h single-use invite code + exact email & Staff Master verification.
- **`src/app/api/auth/delete-user/route.ts`**, **`salary/draft-workbook`**, **`branch/principal-invite`**, **`documents/audit`**, **`pos/devices`**: Verified protected by `getAdminRequestContext` / `authenticatePosRequest`.
- **`firestore.rules`**: Passes `scripts/test-firestore-rules.js` syntax, bracket balance, and isolation checks.
