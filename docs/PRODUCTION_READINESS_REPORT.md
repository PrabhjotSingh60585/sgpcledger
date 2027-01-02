# SGPC Ledger 6.0 — Production Readiness Report

**Assessment:** **READY FOR STAGING / OWNER REVIEW** (Do **NOT** merge blindly to `main` before staging smoke checks & stale-test alignment).

## Security & Quality Scorecard
| Criterion | Status | Evidence |
|---|---|---|
| Critical Unresolved Security Vulnerabilities (in audited code) | **0** | `SEC-01`, `SEC-02`, `ADV-01` all fixed & regression-tested |
| Dependency Vulnerability Gate (`audit:gate`) | **PASS** | `Critical: 0, Actionable High: 0` (`mysql2` patched) |
| TypeScript (`tsc --noEmit`) | **PASS** | `EXIT=0` after Batch 2 repairs |
| Production Build (`next build`) | **PASS** | Batch 1 `EXIT=0` (181/181 static pages); recommend quick re-run before release tag |
| Payment & Webhook Security | **PASS** | `test:payments` **21/21 PASS** + `timingSafeEqual` on `bank-webhook` |
| Staff Login & 2FA Eligibility | **PASS** | `test:staff-auth` **14/14 PASS** + `otp_fallback` regex/lockout/single-use fix |
| Firestore Rules Isolation | **PASS** | `test:rules` **PASS** |
| Stored XSS Protection (Email/Letter HTML) | **PASS** | `src/lib/safe-html.ts` applied to all 4 sinks; 10/10 payloads neutralized |
| Cryptographic Randomness (OTPs/Salts/API Keys) | **PASS** | Zero `Math.random()` in `actions.ts`, `otp_fallback`, `pos/devices` |
| Content Editor Studio (Phases 1–4) | **PASS** | `test:content-editor` **16/16 PASS** |

## Release Blockers / Owner Decisions Before Merging to `main`
1. **Configure `INITIAL_SETUP_TOKEN` (only if bootstrap is needed):** `/api/setup` now stays safely disabled (`403`) unless explicitly set.
2. **Staging Smoke Test with Dedicated Test Accounts:** Verify `/api/banking/sync` (with Bearer token), `/api/auth/otp_fallback` (real 6-digit 2FA OTP), email HTML preview, and `/dashboard/content-editor` in a real browser.
3. **Align 5 Stale Automated Tests** (`desktop-6-0-stabilization`, `ai-routing`, `admin-dashboard-navigation`, `biometric-adms`/`biometric-separation`, `budget-workflow-reorganisation`).
4. **Hardware & Live Provider Verification:** Biometric devices, live payment webhooks, Google OAuth, MSI clean-install (`G11`), and institutional pilot (`G12`).
5. **Consider Follow-Up Hardening:** Rate-limit `/api/auth/branch-lookup` (`ADV-05`) and review PII fields on public `/api/v1/payments/[id]` (`ADV-06`).
