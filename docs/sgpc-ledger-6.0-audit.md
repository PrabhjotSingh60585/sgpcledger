# SGPC Ledger 6.0 modernization audit

## Baseline

- Checkout: `codex/sgpc-5-2-integration-stability`, audited head `614e563f` (pushed).
- Repository metadata: `package.json` and `version.json` both identify the app as 5.1.0. The current branch history includes 5.2 integration and reporting changes, so metadata and checked-out source are not yet aligned.
- Canonical portal registry: 9 portals (`developer`, `secretary_education`, `assistant_director`, `auditor`, `head_office`, `principal`, `branch`, `staff`, `student`) in `src/lib/portal-registry.ts`.
- App Router inventory: 142 `page.tsx` entries and 176 `route.ts` handlers under `src/app`.
- Existing test inventory: 135 `*.test.*` files under `scripts`; package scripts invoke only a subset. See `package.json` before treating `npm test` as complete coverage.
- Route/API/function ledger: [`sgpc-ledger-6.0-function-audit.csv`](./sgpc-ledger-6.0-function-audit.csv). Most route rows remain unverified; daily closing and salary deletion are partial, and one daily-operations expense KPI is source-reviewed.

## Verification checkpoint

- `npm run typecheck`: passed after the cash custody API, legacy BRS redirect, and bill approval policy changes.
- `npm test`: passed, 293 tests with 1 skipped (292 passed; 0 failures), including financial source readiness, cash custody retry/idempotency, and daily-closing guards.
- `npm run build`: passed after the legacy BRS redirect and bill approval policy changes; Next compiled and generated all 181 static pages. Next's build configuration skips type validation, so the separate typecheck result above remains required.
- `npm run test:rules`: passed static Firestore rule syntax, bracket-balance, and isolation checks; it did not run an emulator-backed mutation test.
- `npm run audit:gate`: passed its configured dependency gate. Its output still reports 4 critical and 15 actionable high vulnerabilities for triage.
- `npm run electron:build:msi`: passed on 2026-12-04 and committed as `32c82417`; branding assets were regenerated from `build/sgpc-desktop-crest-2025.png`. The MSI was 201,197,310 bytes with SHA-256 `d10b0927b96dad6301157e57d2b8b798b0634348b93dbe4e0ec50af4465f2b49`. The MSI itself is unsigned; packaged application executables were signed by the existing local signing workflow. The MSI is Git LFS managed. It predates the subsequent cash custody fix in `2e41eedb` and must be rebuilt before distributing that source revision.
- `node --test 'scripts/**/*.test.*'`: 679 tests, 649 passed, 29 failed, 1 skipped. Failures remain in legacy communication/report assertions, portal-to-desktop registry coverage, Electron smoke startup, and missing manual artifacts/test dependencies. These are release blockers to triage, not evidence that the full application is verified.
- Current focused cash custody tests: `npm run test:cash-custody` passes 10/10. They verify custody math and source-level retry/atomicity invariants; they do not emulate concurrent Firestore transactions.
- Current approval and integration checks: 19/19 offline workflow tests and 10/10 policy/integration checks pass. Bill requests without a module now resolve from `entityType`, the bill alias uses the existing purchase-bill threshold, and workflow tests assert Principal → Auditor → Secretary Education. The old `/dashboard/banking/reconciliation` URL redirects to the canonical `/dashboard/brs` workspace; its source check confirms access to posted accounting journals.
- The daily-closing math/reopen checks and new source-scope tests included by `npm test` passed. No emulator-backed test currently exercises the new API persistence and role transitions, so the workflow remains only typechecked and source-reviewed.

## PR #64 review gate

PR #64 (`upgrade/institutional-dashboard-closing-6` → `main`) was rechecked through GitHub on the current audit pass: it remains open, draft, unmerged, with head `493c6249100f04f9cb03fdbb73f0a8313535eaf7` and eight changed files. Its current description still says not to merge until release blockers are resolved. Stated blockers include authoritative server reconstruction and reconciliation of ledger/cash/custody sources; canonical branch alias validation; per-counter and per-bank reconciliation; principal approval chain; application-wide closed-date write guards; report integrations; and build, emulator, role-isolation, and concurrent-write regression checks.

The PR changes daily-closing Firestore writes to server-only and adds input validation and archived revisions. These are promising existing-function refinements, but the draft's own limitations say the balances remain previews and locking does not lock the underlying books. The PR head is unchanged at its original implementation; this checkout has since added explicit branch `draft`/`submitted` and Principal/Auditor `locked` transitions, so that specific blocker is corrected locally but is not present in PR #64. Branch identity comparison is exact-string based and therefore needs the canonical alias mapping the PR itself lists as unresolved. Treat its code as review material only; do not duplicate or merge it until each blocker has been independently checked against this checkout and resolved.

## Master plan progress

| Workstream | State | Evidence / next action |
| --- | --- | --- |
| Repository and release baseline | In progress | Counts and metadata recorded above; reconcile all version strings and release assets after feature work is validated. |
| PR #64 review | In progress | Current draft head and changed files were rechecked through GitHub. Its 8-file initial implementation and published blockers are recorded above; continue independent verification without merging the draft. |
| Portal and route inventory | Inventory generated | Expand route rows to the actual portal, authorized actions, data sources, and linked components. |
| Function-level audit | In progress | The ledger now records daily closing, salary deletion, and the daily-operations expense KPI; the wider route and component audit remains. |
| UI/design system and shell | Not started | Audit existing components and portals before standardizing shared UI. |
| Financial/data integrity | In progress | Daily closing persistence/approval and retry-safe cash handover improved; canonical branch aliases, source-of-truth calculations, reconciliation, and application-wide closed-period guards remain. |
| Reports/integrations | Not started | Verify shared-source parity across preview, PDF, Excel, print, and existing integrations. |
| Security/performance | In progress | Salary deletion policy extracted and regression-tested: owning-branch approved rows may be removed only before journal posting; locked state alone does not block recovery, while transaction archive and audit trail remain. Bill approval routing now uses canonical Principal/Auditor/Secretary stages and the inclusive ₹5,000 purchase-bill threshold. Validate the complete role matrix and concurrent flows. |
| Release validation | In progress | Typecheck and default tests pass; full test inventory has 29 failures. The current MSI predates the latest source and is not a release artifact for `614e563f`. |

## Initial completed refinement

Daily closing now persists through the authenticated server API, which enforces the existing server-side 2FA check. Direct Firestore writes to `daily_closings` are denied. Branches can save or submit; Principals and Auditors can approve and lock submitted records; reopening remains audited, requires an authorized role and reason, and archives the prior locked snapshot under `revisions`. The server validates and recomputes denomination totals and cash variance. Expense and advance preview rows are now branch/date/status scoped. Cash-book aggregation reads the current entry fields and excludes tagged bank imports; new BRS imports carry a payment mode. A new transactional check blocks creation of a journal entry when its exact branch/date daily closing is locked; retries for an already-posted journal remain idempotent and read-only. This does not yet reconstruct amounts from the source books, reconcile cash-book items with duplicated ERP/Tally events, include cash-book payments, prevent direct source-record edits after close, enforce guards across all financial modules, resolve branch aliases for the lock lookup, or reconcile bank statements. The UI does not yet expose revision inspection. Deploying the rule change will also prevent older clients from directly editing closings, so application and rules rollout must be coordinated. Do not present those preview values as verified accounting balances.

The daily-operations monitor now hides its branch-specific closing action in central oversight mode when no branch is selected. Its cash-book receipt KPI uses the shared selector to read current `entryType`/`entryDate`, apply branch/status/cash filters, and exclude tagged bank imports. The expense KPI also uses the shared selector, so it includes only approved rows for the selected branch and business date; this prevents a central monitor from counting unrelated branches or unapproved expenses. Labels distinguish approved expenditure and approved cash-mode expense previews from confirmed cash disbursements. Shared fee receipt summaries now exclude unassigned-branch receipts, pending/rejected states, and unverified online submissions; cheque receipts are broken out and explicitly not represented as settled bank funds. A shared readiness check now prevents branch dashboard totals, counter settlement, cash custody reconciliation, and daily-closing edits from treating loading/error states as zero; cash custody auto-adjustment pauses until fee receipts are ready.

Cash handover creation now requires a stable request key, uses that key as the custody document ID, and handles a matching retry without reserving the amount twice. Server-side receipt totals use the same branch/date/status/payment-mode rules as the fee counter preview. The new custody record, day reservation and audit entry commit in one Firestore transaction. The UI no longer reports an optimistic browser-only row as recorded: it keeps a retry key across reloads, waits for the server response, and labels older local-only rows as unconfirmed, excluding them from authoritative custody totals and deposit actions. Focused source-level tests pass, but concurrent transactions still need emulator-backed verification.

The reported React `removeChild` exception is not attributable from its minified stack alone and has not been reproduced in this environment. Repository search found no app-owned `removeChild` call. It found temporary print/export DOM and a content-editable letter editor, but no proven connection to the reconciler failure. A browser reproduction with route/action context is still needed to establish its cause.

The legacy `/dashboard/banking/reconciliation` entry now redirects to `/dashboard/brs`, preserving old deep links without duplicating the BRS workspace. The offline approval engine now falls back to `entityType` when a module is absent; `bill` and `bills` resolve to the existing purchase-bill approval policy, so Secretary Education is added at ₹5,000 and above instead of being required for every unrecognized `bill` request.

## Guardrails

- No new business modules, portals, or unrelated features.
- Preserve Firebase authentication, mandatory 2FA, Firestore data, approval policies, accounting rules, and existing working integrations.
- Never use demo data as institutional data or treat a preview/calculated figure as an authoritative ledger balance.
- Keep the current production branch untouched; complete work on a review branch and gate release on verified tests and artifacts.
