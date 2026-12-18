# SGPC Ledger — Enterprise Stable 1.0 Phase 0 Baseline & Risk Register

- **Baseline Commit SHA:** `dcdc87df189b2100efff03264dc73445b09449e9`
- **Branch:** `chore/enterprise-stable-1-baseline`
- **Toolchain:** Node `v24.20.0`, npm `11.19.0`

## 1. Baseline Verification Status (Phase 0)
| Check | Status | Notes |
|---|---|---|
| Repository & route/API/env inventory (`G01`) | `VERIFIED-PASS` | 150 `page.tsx`, 183 `route.ts`, 181 `scripts/*.test.*`, 9 `PortalId` roles |
| TypeScript (`npm run typecheck`) | `VERIFIED-PASS` | Verified in current session |
| Dependency audit (`npm run audit:gate`) | `VERIFIED-PASS` | Critical: 0, Actionable High: 0 (verified on `fix/stable-1-deep-cleanup`) |
| 6.0 & Data Integrity / Release suites (`npm run test:release-additional`) | `VERIFIED-PASS` | All included suites + `audit:gate` (`Critical: 0, Actionable High: 0`) pass |
| Production Next build (`npm run build`) | `VERIFIED-PASS` | `189/189` static pages + standalone assets built (`eslint.ignoreDuringBuilds: true` in `next.config.ts`) |
| Full ESLint (`npm run lint`) (`G02` blocker) | `VERIFIED-FAIL` | `10,104` problems (`5,379` errors, `4,725` warnings; top: `5,002` `no-explicit-any`, `4,532` `no-unused-vars`, `17` `rules-of-hooks` fixed in `sidebar.tsx` & `import-party-advances-dialog.tsx`) |
| E03 `NEXT_PUBLIC_*` credential guard (`scripts/e03-secret-governance.test.js`) | `VERIFIED-PASS` | Removed `NEXT_PUBLIC_*` SMTP/Gmail credential aliases from `src/lib/smtp.ts` |
| Multi-tenant emulator & cross-tenant penetration (`G03`, `G12`) | `NOT-RUN` | Pending Firebase Emulator & independent security assessor |
| Financial golden oracle datasets (`G05`) | `NOT-RUN` | Pending accountant-reviewed independent oracle fixtures |
| 49-institution / 100k-student load & 168h soak (`G13`–`G16`) | `NOT-RUN` | Pending approved staging infrastructure & load budget |
| Windows clean MSI install/upgrade/signing (`G19`) | `BLOCKED` | Pending Windows clean VM & code-signing provenance |

## 2. Critical Unknowns & Immediate Security/Tenancy Findings (E01–E03)
1. **Client-Prefixed Credential Env Names:** `NEXT_PUBLIC_GMAIL_APP_PASSWORD`, `NEXT_PUBLIC_SMTP_PASS`, `NEXT_PUBLIC_SMTP_USER` were detected in `src/` during the Phase 0 `process.env` scan and must be audited/removed under `E03` if any client bundle references them.
2. **Legacy Namespace & Tenant Membership:** Legacy `branches` / `users` / `workflow_submissions` vs `approval_requests` require staging backfill and deterministic tenant membership separation (`E01`) before production rollout.
3. **Owner Decision Points (Section 15 Required Before Phase 2+):**
   - Confirm commercial ownership, branding, and legal/IP review scope.
   - Approve staging infrastructure budget, RTO/RPO targets, and 49-institution / 100k-student load scope.
   - Appoint independent financial reviewer, security assessor, and 2–3 pilot institutions.
