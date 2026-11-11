# SGPC Ledger Threat Model

## Document Control
- Version: 1.0
- Date: 2026-10-20
- Owner: SGPC IT Division
- Classification: Internal - Restricted

## 1. System Overview

SGPC Ledger is an institutional financial ledger ERP with:
- Web: Next.js (App Router) with Firebase Authentication and Firestore
- Backend: Next.js Server Actions / API routes + Firebase Admin SDK
- Offline: Browser IndexedDB cache, queued operations, and authorization leases

## 2. Assets to Protect

| Asset | Sensitivity | Location |
|-------|------------|----------|
| Firebase Admin service account private key | Critical | .env.local (server-side only) |
| Gmail app password | High | .env.local (server-side only) |
| Google OAuth client secret | High | src/firebase/config.ts (was client-side exposed!) |
| Student fee records | Critical | Firestore |
| Salary records | Critical | Firestore |
| Bank transaction records | Critical | Firestore + local encrypted cache |
| Branch isolation boundaries | Critical | Firestore rules + API auth |
| Local biometric database | High | local_biometric_db.json |

## 3. Threat Actors

| Actor | Motivation | Capability |
|-------|-----------|------------|
| Unauthorized staff member | Access other branches records | Valid credentials for own branch |
| Compromised employee account | Data exfiltration | Stolen session/token |
| Malicious browser extension | Data theft or session misuse | Access to an authenticated browser session |
| Man-in-the-middle | Credential interception | Network position |
| Supply chain attacker | Distribute malicious updates | Compromise build/CI |
| Disgruntled admin | Data destruction | Superadmin credentials |

## 4. Threat Scenarios and Mitigations

### T1: Client-side source inspection
Threat: An attacker inspects downloaded JavaScript and discovers implementation details or accidentally embedded credentials.
Impact: IP exposure, credential discovery, targeted attacks.
Mitigation:
- Remove source maps from production builds
- Never embed secrets in client-side code
- Keep proprietary algorithms on the server

### T2: Firebase Admin key exfiltration
Threat: .env.local containing the Firebase Admin private key is bundled into a client build or committed to version control.
Impact: Full administrative access to Firebase project - all Firestore data, Auth users, Storage files.
Mitigation:
- Remove all secret values from .env.local, .env, .env.example
- Add .env* to .gitignore
- Use Firebase App Check to prevent client-side misuse
- Rotate exposed service account key immediately

### T3: Cross-branch data access
Threat: A staff member at Branch A modifies a request to access Branch Bs student fee or salary records.
Impact: Unauthorized disclosure of sensitive financial data across branch boundaries.
Mitigation:
- Enforce branch isolation in Firestore Security Rules (not just UI)
- Validate branchId on every server-side API operation
- Use belongsToBranch() helper in rules for all financial collections
- Test with cross-branch access test cases

### T4: Client-side tampering
Threat: An attacker modifies browser requests or client state to bypass workflow checks.
Impact: Unauthorized data access or unapproved business actions.
Mitigation:
- Enforce authorization and validation in server routes and Firestore rules
- Treat browser state and request payloads as untrusted
- Record sensitive actions in audit logs

### T5: Offline license bypass
Threat: Device remains offline and uses expired/revoked license to access protected features.
Impact: Unauthorized use beyond license terms.
Mitigation:
- Short-lived signed authorization leases (24-hour default)
- Bounded offline capabilities (read-only cached data, draft queues)
- Revalidate all permissions on reconnection
- Server-confirmed results only; pending operations never authoritative

### T6: Biometric API key abuse
Threat: The hardcoded biometric API key SGPC_LOCAL_BIO_SECRET_2025 is discovered and used to inject false attendance records.
Impact: Falsified attendance data, payroll fraud.
Mitigation:
- Remove hardcoded fallback key
- Require Firestore-stored API keys with branch scoping
- IP allow-listing for biometric endpoints
- Rate limiting on biometric sync endpoints

### T7: Compromised administrator account
Threat: Superadmin credentials are stolen or a disgruntled admin acts maliciously.
Impact: Mass data deletion, unauthorized role changes, license revocation.
Mitigation:
- Step-up authentication for sensitive actions
- Audit logging for all admin operations
- Role-based access control at data layer
- Incident response procedure for key rotation and revocation

## 5. Risk Matrix

| Threat | Likelihood | Impact | Risk Level | Primary Mitigation |
|--------|-----------|--------|------------|-------------------|
| Firebase Admin key exposure | High | Critical | Critical | Remove from client bundles, rotate key |
| Cross-branch data access | Medium | High | High | Firestore rules branch isolation |
| Client-side tampering | Medium | High | High | Server-side authorization and validation |
| Offline license bypass | Medium | Medium | Medium | Short-lived leases, revalidation |
| Biometric key abuse | Medium | High | High | Remove hardcoded key, Firestore keys |
| Compromised admin account | Low | High | Medium | Audit logging, step-up auth |

## 6. Assumptions and Limitations

- Client-side code and data can be extracted by a determined attacker with physical device access
- Obfuscation increases analysis cost but does not guarantee secrecy
- Offline lease revocation cannot be enforced on a disconnected device
- Local device clock cannot be trusted for lease expiry
- The server is the ultimate authority for authorization, licensing, and financial transactions

## 7. Review Cycle

This threat model should be reviewed:
- Before every major release
- When new collections, roles, or workflows are added
- After any security incident
- At least quarterly
