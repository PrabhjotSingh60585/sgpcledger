# SGPC Ledger 6.0 — Root Cause Analysis

## 1. Unauthenticated Privilege Escalation (`SEC-01` — `/api/setup`)
- **Root Cause:** First-run bootstrap route shipped without server-side authentication, environment token gating, or a check for existing Super Admin accounts, and reused `auth.updateUser` on matching emails.
- **Architectural Fix:** Enforced fail-closed bootstrap (`INITIAL_SETUP_TOKEN` with `timingSafeEqual`), Firestore existing-SuperAdmin `409` check, explicit refusal to overwrite existing Firebase Auth accounts, role allowlist, 10-char password floor, and audit logging.

## 2. Unauthenticated Bank Sync Write (`SEC-02` — `/api/banking/sync`)
- **Root Cause:** API route trusted caller-supplied `branchId` and wrote directly to `users/{branchId}/bank_details/{bankAccountId}` without verifying bearer identity.
- **Architectural Fix:** Added `getAdminRequestContext(req)` + strict central-or-branch-scope check and updated both authenticated dashboard callers (`bank-statement/page.tsx`, `my-bank-details/page.tsx`) to pass Firebase ID tokens.

## 3. OTP Replay, Missing Lockout & Double-Escaped Regex (`ADV-01` — `/api/auth/otp_fallback`)
- **Root Cause:** `verify_2fa_otp` had a double-escaped regex (`/^\\d{6}$/`), rejecting real 6-digit codes; verification never incremented/enforced `attempts`; successful verification set `expiresAt = 0` which `reset_password` treated as non-expiring; `reset_password` accepted `verified === true` permanently without deleting the OTP record; string comparison used `===`.
- **Architectural Fix:** Corrected regex to `/^\d{6}$/`, introduced `MAX_OTP_ATTEMPTS = 5`, replaced `===` with `crypto.timingSafeEqual`, set a finite 5-minute reset grace window, deleted memory + Firestore OTP records immediately on password reset, and enforced >= 8-char password minimum.

## 4. Non-Cryptographic Randomness (`ADV-02` — `actions.ts`, `otp_fallback`, `pos/devices`)
- **Root Cause:** Legacy helpers copied `Math.random()` for 6-digit OTPs, password hashing salts, SMTP Message-IDs, and POS device API keys — even where comments claimed "cryptographically random".
- **Architectural Fix:** Standardized on Node `crypto.randomInt(100000, 1000000)` for OTPs/IDs and `crypto.randomBytes(16|24)` for salts and POS API keys.

## 5. Unsanitized HTML Preview XSS (`ADV-03` — 4 Email / Letter Components)
- **Root Cause:** Untrusted HTML from Gmail/SMTP templates and saved dispatch letters flowed directly into `dangerouslySetInnerHTML` and `editorRef.current.innerHTML`.
- **Architectural Fix:** Built zero-dependency `src/lib/safe-html.ts` (`sanitizeHtmlForDisplay`) stripping blocked container/void tags (multi-pass to defeat nested obfuscation like `<scr<script>ipt>`), `on*` handlers, `srcdoc`, unsafe CSS directives, and dangerous URL protocols (`javascript:`, `vbscript:`, non-raster `data:`). Verified against 10 adversarial XSS payloads in `scripts/adversarial-security.test.js`.

## 6. Content Editor Ephemeral State & Storage Integrity (`CE-01..04`)
- **Root Cause:** Cloud upload URLs lived in React `useState`; `mediaKey` relied on `name::size::lastModified` and fire-and-forget `saveMediaBlob`; clip deletion purged IndexedDB blobs immediately, breaking Undo; `blob:` URLs leaked across project switches; no Graphics/Audio/Storyboard/Keyframe engines existed.
- **Architectural Fix:** Persisted cloud metadata catalogue (`sgpc_content_editor_cloud_assets_v1`), collision-free `makeMediaKey` + `mediaPersistState` atomic tracking, version snapshots & JSON import/export, `objectUrlsRef` lifecycle cleanup, undo-safe deletion, timeline drag/scrub/trim, re-link, Canvas export codec readiness, and built Graphics, Audio (16-bit WAV), Storyboard, and Keyframe Motion modules.
