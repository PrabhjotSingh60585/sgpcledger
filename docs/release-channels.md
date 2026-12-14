# SGPC Ledger release channels

Established 14 December 2026 from main commit 9b9df49b26c97cf90fa2cba95e0c571547909f24. Both branches start as release candidates, not as certified or deployed builds.

## Branch responsibilities

- `beta`: development integration, experimental modules and opt-in testing using an isolated test environment and synthetic/anonymized fixtures.
- `stable`: release candidate for validated institutional workflows. All 15 current NextGen capabilities and AI Connect Centre are included in the Stable release scope by decision of the product owner on 14 December 2026. Each must satisfy its acceptance requirements; this is not permission to publish a failed release or bypass institutional activation controls.
- `main`: existing default/production wiring remains unchanged until a separately authorized migration, with an approved stable artifact.
- New work enters beta through reviewed PRs. Promote individual validated changes (dependency-complete PR or reviewed cherry-pick), not an unreviewed bulk beta merge. Fix urgent stable defects through a reviewed hotfix, then forward-port to beta.
- Neither branch name establishes production readiness. No branch-specific runtime filtering, database isolation, domain change or MSI release is performed by this document.

## Stable candidate scope (conditional on evidence)

| Area | Stable scope | Beta-only until acceptance |
|---|---|---|
| Accounting | Double entry, source-backed vouchers, period locking, manual journal, ledgers and reconciliation | Autonomous posting, new financial prediction and simulation |
| Fees | Fee masters, dues, concessions, payment recording, receipts, verified payment reconciliation and standard reports | New payment gateway automation, UTR/mail auto matching, unverified report changes |
| Payroll/HR | Approved staff records, leave, attendance, reviewed salary draft, human authorization and verified disbursement | Background draft automation, automatic leave classification and cross-module auto-processing pending pilot |
| Tally/BRS/banking | Supervised imports, mapping, read-only comparison, manual matching and reconciliation | Unattended push/pull, live bank sync and automatic matching/finalization |
| Budget/grants/advances/purchase | Standard approved budget, grants, advances, procurement and evidence workflows | Forecasting, market/RFQ, new OCR classification, automatic price suggestions |
| Inventory/transport | Existing registers, goods receipt, stock, fleet, fuel and logbook after reconciliation | Advanced QR custody, GPS and automatic lifecycle analytics |
| Academic/student | Enrolment, class management, certificates, conventional timetable, marks and reports | Autonomous substitution, new ranking and exam generation, e-learning/live class changes |
| Governance | Server-side role/branch scope, mandatory 2FA where policy requires it, approvals, audit trails | New customizable workflows and experimental automation |
| Reporting | Reports with independent source-total checks and preview/PDF/Excel parity | New benchmark/analytics, unverified custom fields |
| Desktop | Tested installation, standard navigation, printing and verified import/export | Experimental offline write paths, desktop copilot, new command/UI capabilities and auto-update changes until signed rollout evidence |

All stable candidates are conditional: no blanket claim that a listed workflow has passed live acceptance. The README, regression audit and release-readiness note contain historical evidence but do not establish current production certification. Mandatory financial human approvals must never be bypassed.

## Mandatory Stable NextGen and AI scope

All 15 registered NextGen capabilities (WF, NC, SIM, OCR, VOICE, MARKET, MAINT, ASSET, COMP, CONTRACT, PROJECT, BENCH, KNOW, COMM, ALUM) and the existing AI Connect Centre are required for the Stable release. The existing `docs/nextgen-15-feature-register.md` records partial implementations: resolve their remaining gaps, retain all source functionality, complete the 16 acceptance items in `docs/stable-1-pilot-evidence-template.md`, and do not declare them verified based solely on source presence. Existing administrator feature switches, explicit activation, dependency checks, role/branch scope, approvals and data protections remain in force. Beta is for future experimental changes to these same features, not an exclusion of the entire feature from Stable. The table above describes unverified extensions until their acceptance is met, not a ban on these 16 features.

## Promotion criteria

- Current commit passes dependency audit, typecheck, lint, rules, authorization, full regression and production build; fix issues rather than bypassing checks.
- Financial source reconciliation, no duplicate postings, approval policies, period locks and branch isolation verified against isolated fixtures.
- Preview/PDF/Excel totals independently reconciled.
- Current Windows MSI/OTA tested, signed where applicable, identity and hashes verified; installer rollback rehearsed.
- Institutional pilot approval using `docs/stable-1-pilot-evidence-template.md`, with no unresolved release blockers.

## Remaining channel wiring

- Configure protected branch rules, required checks and reviewer approval; no direct stable pushes.
- Use separate Firebase projects, credentials, storage, scheduled jobs and provider sandbox accounts; do not reuse live banking/biometric/financial integrations in beta.
- Adopt server-controlled release-channel capability allowlists and block future beta-only expansions while permitting the accepted Stable capabilities subject to existing institutional activation and permissions.
- Separate domains/build environments, version metadata, MSI product/upgrade identities where independent installs are required, OTA manifests, release records and rollback histories. Stable clients must never receive beta installers. Keep the present production branch and URL until explicitly cut over.
- `src/app/api/app-version/route.ts` reports a different version than `version.json`; unify version metadata during channel implementation. Desktop release records currently use a single current record; partition by channel before enabling beta publishing.
- Stable 1.0 label remains gated. Current upstream public version line is 6.0.1. Do not issue a lower installer semantic version as an automatic update to existing 6.x clients.

## Source evidence

- `docs/nextgen-15-feature-register.md`
- `docs/complete-system-regression-audit.md`
- `docs/phase10-12-release-readiness.md`
- `docs/stable-1-pilot-evidence-template.md`
- `.github/workflows/security-checks.yml`, `.github/workflows/sgpc-quality-gates.yml`
- `version.json`, `src/app/api/app-version/route.ts`, `src/app/api/desktop-releases/route.ts`
