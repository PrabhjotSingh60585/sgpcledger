# SGPC Ledger 6.0 — Full Application Bug Register

| ID | Severity | Portal | Module | File & Function | Status | Verification |
|---|---|---|---|---|---|---|
| **SEC-01** | P0 Critical | Developer / All | Bootstrap Setup | `src/app/api/setup/route.ts` (`POST`) + `src/app/setup/page.tsx` | Fixed | `qa-security-repairs.test.js` |
| **SEC-02** | P0 Critical | Branch / Finance | Bank Sync | `src/app/api/banking/sync/route.ts` (`POST`) + 2 callers | Fixed | `qa-security-repairs.test.js` |
| **ADV-01** | P0 Critical | All Portals | OTP / 2FA Fallback | `src/app/api/auth/otp_fallback/route.ts` (`POST`) | Fixed | `adversarial-security.test.js` |
| **ADV-02** | P1 High | All / POS | Crypto RNG | `src/app/actions.ts`, `otp_fallback/route.ts`, `pos/devices/route.ts` | Fixed | `adversarial-security.test.js` |
| **ADV-03** | P1 High | Admin / Branch / Comm | Email / Letter HTML Preview | `src/lib/safe-html.ts` + 4 components | Fixed | `adversarial-security.test.js` |
| **SEC-03** | P1 High | Student / Parent / Branch | Dynamic UPI QR | `src/app/api/banking/dynamic-qr/route.ts` (`POST`) | Fixed | `qa-security-repairs.test.js` |
| **SEC-04** | P1 High | Admin / Developer | UPI Accounts API | `src/app/api/v1/admin/upi-accounts/route.ts` (`GET`) | Fixed | `qa-security-repairs.test.js` |
| **DEP-01** | P1 High | Platform | `mysql2` Dependency | `package.json`, `package-lock.json` | Fixed | `npm run audit:gate` (`0/0`) |
| **LINT-01** | P1 | Biometric | RealTime FKWeb | `src/app/api/biometric/realtime-fkweb/route.ts:317` | Fixed | Targeted ESLint (`0 errors`) |
| **ADV-04** | P2 Medium | Payments | Bank Webhook | `src/app/api/coupi/bank-webhook/route.ts` (`POST`) | Fixed | `adversarial-security.test.js` |
| **CE-01..04** | P1 | Branch / CMS | Content Editor Studio | `src/app/dashboard/content-editor/page.tsx`, `video-editor-workspace.tsx`, `graphics-studio.tsx`, `audio-studio.tsx`, `storyboard-studio.tsx` | Fixed (Phases 1–4) | `test:content-editor` (**16/16**) |
| **TEST-01** | P2 Medium | Desktop UI | Stabilization Test | `scripts/desktop-6-0-stabilization.test.js:122` (`DialogOverlay` token changed in `c81f7b12`) | Open (stale assertion) | Documented |
| **TEST-02** | P2 Medium | Developer / AI | AI Routing Test | `scripts/ai-routing.test.js:350` (registry grew `10 -> 17`) | Open (stale assertion) | Documented |
| **TEST-03** | P2 Medium | Admin Nav | Navigation Test | `scripts/admin-dashboard-navigation.test.js:29` (deleted `schools-directory` `20a89a90`) | Open (stale assertion) | Documented |
| **TEST-04** | P2 Medium | Biometric | ADMS / Separation Tests | `scripts/biometric-adms.test.js:210`, `biometric-separation.test.js` (deleted `desktop-direct-biometric-hub.tsx` `418249b3`) | Open (stale assertion) | Documented |
| **TEST-05** | P2 Medium | Budgets | Budget Reorg Test | `scripts/budget-workflow-reorganisation.test.js:103` (`BudgetBuilderGrid` check) | Open (stale assertion) | Documented |
| **ADV-05** | P2 Medium | Branch Login | Branch Lookup | `src/app/api/auth/branch-lookup/route.ts` (no rate limit) | Open | Recommend middleware/rate limit |
| **ADV-06** | P2 Medium | Public Payments | Payment Lookup | `src/app/api/v1/payments/[id]/route.ts` (returns student fields) | Open | Review against checkout UX |
