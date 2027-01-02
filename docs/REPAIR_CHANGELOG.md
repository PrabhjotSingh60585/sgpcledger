# SGPC Ledger 6.0 — Repair Changelog

Branch: `qa/sgpc-ledger-6-0-audit` (`main` untouched at `954cece2`)

## Batch 1 — Checkpoint `5a522e3a`
- `src/app/dashboard/content-editor/page.tsx` — Persistent cloud asset catalogue, version snapshots/restore, JSON package import/export, Graphics/Audio/Storyboard tabs.
- `src/components/content-editor/video-editor-workspace.tsx` — Unique `mediaKey`, atomic offline media save tracking, object URL cleanup, undo-safe delete, audio playbackRate/drift sync, timeline drag/scrub/trim, 1-click re-link, WebM seek/error guards, Keyframe Motion Engine.
- `src/components/content-editor/graphics-studio.tsx` — Real HTML5 Canvas poster/banner/thumbnail studio (5 presets, 5 themes, PNG/JPG export, IndexedDB save).
- `src/components/content-editor/audio-studio.tsx` — Real Web Audio API waveform/EQ/normalization studio + 16-bit PCM WAV export.
- `src/components/content-editor/storyboard-studio.tsx` — Per-project Script & Storyboard planner, Call Sheet `.txt`/`.json` export, timeline push.
- `src/app/api/setup/route.ts` & `src/app/setup/page.tsx` — Fail-closed `INITIAL_SETUP_TOKEN` + `timingSafeEqual` + no password overwrite (`SEC-01`).
- `src/app/api/banking/sync/route.ts`, `src/app/dashboard/bank-statement/page.tsx`, `src/app/dashboard/my-bank-details/page.tsx` — Auth + branch isolation + Bearer tokens (`SEC-02`).
- `src/app/api/banking/dynamic-qr/route.ts` — Amount cap (`₹1–₹5,00,000`) & student branch verification (`SEC-03`).
- `src/app/api/v1/admin/upi-accounts/route.ts` — Admin authentication & branch scoping (`SEC-04`).
- `package.json` / `package-lock.json` — Upgraded `mysql2` (`DEP-01`, `GHSA-f763-mv98-7rv9`) and added `"test:content-editor"`.
- `src/app/api/biometric/realtime-fkweb/route.ts` — Changed `let errorDetails` → `const errorDetails` (`LINT-01`).
- `scripts/content-editor-foundation.test.js` & `scripts/qa-security-repairs.test.js` — 21 tests passing.
- `docs/QA_AUDIT_REPORT.md` — Initial QA baseline report.

## Batch 2 — Adversarial Security Hardening
- `src/lib/safe-html.ts` — Added zero-dependency `sanitizeHtmlForDisplay` XSS sanitizer (`ADV-03`).
- `src/components/communication/email-attachment-desk.tsx` — Sanitized email HTML body preview.
- `src/components/gmail/gmail-communication-hub.tsx` — Sanitized Gmail HTML body preview.
- `src/components/super-admin/workflow-smtp-control.tsx` — Sanitized template & resend HTML previews.
- `src/app/dashboard/dispatch/letter-editor.tsx` — Sanitized initial letter HTML before `innerHTML`.
- `src/app/actions.ts` — Replaced all 4 `Math.random()` sites (2 OTPs, 2 password salts / Message-IDs) with `crypto.randomInt` / `crypto.randomBytes(16)` (`ADV-02`).
- `src/app/api/auth/otp_fallback/route.ts` — Fixed broken `/^\\d{6}$/` regex, replaced `Math.random()` OTP & salt, added `MAX_OTP_ATTEMPTS = 5`, `timingSafeEqual`, finite expiry, password length floor, and single-use deletion (`ADV-01`, `ADV-02`).
- `src/app/api/pos/devices/route.ts` — Upgraded `generateDeviceApiKey()` to `randomBytes(24).toString('base64url')` (`ADV-02`).
- `src/app/api/coupi/bank-webhook/route.ts` — Upgraded webhook secret check to `timingSafeEqual` (`ADV-04`).
- `scripts/adversarial-security.test.js` — Added executable XSS neutralization & CSPRNG/OTP regression suite.
