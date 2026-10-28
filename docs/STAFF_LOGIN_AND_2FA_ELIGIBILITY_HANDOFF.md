# Staff Login with Directory Accounts & 2FA Account Eligibility Hardening

## Overview
This update addresses two critical access control and security requirements:
1. **Staff Login via Existing User Directory & Staff IDs**:
   Staff accounts created in the User Directory (`users` or `teamMembers` collections) can now sign in seamlessly without being blocked by missing employee dossiers. Staff can sign in using their **Staff ID**, **Employee Code**, **Signup Code**, or **Username** in addition to their email.
2. **2FA & Password Reset Account Eligibility**:
   Before generating or dispatching any 2FA OTP codes or password reset links, the server strictly validates whether the email belongs to an active, eligible SGPC account. If the account is **not registered**, deactivated, suspended, or inactive, no OTP code is sent to the mail.

---

## Changes Implemented

### 1. Account Eligibility Verification Module (`src/lib/account-eligibility.ts`)
- Implemented `checkAccountEligibilityForEmail(email: string, options?: { isDiagnosticTest?: boolean })`:
  - Validates email formatting.
  - Queries Firebase Authentication (`adminAuth.getUserByEmail(email)`). Rejects disabled accounts.
  - Queries Firestore User Directory (`users`, `employees`, and `teamMembers` collections).
  - Validates account status: blocks accounts marked `deleted`, `suspended`, or `inactive`.
  - Rejects unregistered accounts that do not exist anywhere in Auth or the User Directory.
  - Returns `{ eligible: false, reason: "No registered SGPC account is linked to this email address. Verification code was not sent." }`.

### 2. Server-Side 2FA & Password Reset OTP Actions (`src/app/actions.ts`)
- In `sendTwoFactorGmailOtpAction`: Enforces `checkAccountEligibilityForEmail` before touching the OTP store or dispatching live email via SMTP/Gmail OAuth.
- In `sendPasswordResetOtpAction`: Replaced basic check with `checkAccountEligibilityForEmail`.

### 3. API Routes Hardened
- `src/app/api/auth/otp/route.ts`:
  - Calls `sendTwoFactorGmailOtpAction` and `sendPasswordResetOtpAction`.
  - Returns HTTP status `403` with `{ success: false, error: ... }` when an ineligible or unregistered account requests a code.
- `src/app/api/auth/otp_fallback/route.ts`:
  - Added `checkAccountEligibilityForEmail` pre-flight check before rate-limiting, OTP generation, and email dispatch.
- `src/app/api/auth/staff-lookup/route.ts`:
  - Resolves login identifiers (Staff ID, Employee Code, Signup Code, Username) across `employees`, `users`, and `teamMembers` collections to the registered account email.
  - Rejects inactive or suspended records with HTTP 403.
- `src/app/api/auth/staff-repair/route.ts`:
  - When a staff user exists in `users` or `teamMembers`, auto-backfills their linked employee dossier rather than returning 404.

### 4. Staff Login Portal UI (`src/app/login/staff/page.tsx`)
- Changed login input label to **"Staff Email or Staff ID"** and input `type` to `text` for login mode.
- In `handleAuth`, if the entered identifier does not contain `@`, automatically calls `/api/auth/staff-lookup` to resolve the Staff ID to the registered account email before signing in.
- Server-side authorization check allows users existing in the User Directory (`users` or `teamMembers`) even if an employee dossier document was not yet created, synthesizing active fallback dossier data.

---

## Test Verification

Test Suite: `scripts/staff-login-and-2fa-eligibility.test.js` (`npm run test:staff-auth`)
- `✔ checkAccountEligibilityForEmail rejects invalid and empty emails`
- `✔ checkAccountEligibilityForEmail bypasses check when isDiagnosticTest is true`
- `✔ checkAccountEligibilityForEmail rejects disabled Firebase Auth user`
- `✔ checkAccountEligibilityForEmail rejects unregistered email not found in Auth or User Directory`
- `✔ checkAccountEligibilityForEmail rejects user marked deleted or suspended in Firestore users`
- `✔ checkAccountEligibilityForEmail approves active user registered in Firestore users`
- `✔ POST /api/auth/staff-lookup returns email immediately when identifier contains @`
- `✔ POST /api/auth/staff-lookup returns 400 when identifier is empty`
- `✔ POST /api/auth/staff-lookup resolves Staff ID BAS01 to registered email`
- `✔ POST /api/auth/staff-lookup returns 403 when staff record is inactive`
- `✔ POST /api/auth/staff-lookup resolves staff from users User Directory by username`
- `✔ POST /api/auth/staff-repair backfills dossier when user exists in User Directory`
- `✔ POST /api/auth/otp rejects send_2fa_otp for unregistered email and returns 403`
- `✔ POST /api/auth/otp rejects send_reset_otp for unregistered email and returns 403`

**Result**: 14/14 tests passing.
Regression suites:
- `npm run test:payments` -> 21/21 passed.
- `npm run test:accounting` -> 13/13 passed.
- `npm run typecheck` (`tsc --noEmit`) -> 0 errors.
- `npm run audit:gate` -> passed.
