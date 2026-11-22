# SGPC Ledger — Accounting Integration as the Central Accounting Brain

**Scope:** all 15 Financial Management workspaces, institutional branch, Principal, Auditor, Secretary Education, Head Office and reporting portals.  
**Identity authority:** the currently approved Budget document for the branch and financial year.  
**Transaction authority:** original Tally voucher lines for imported history; posted, approved ERP transactions for new activity.  
**Non-negotiable:** changing a displayed name must never change a voucher amount, date, side, source ledger, identifier, balance, attachment or audit trail.

## 1. Three identities on every accounting line

1. **Source identity:** Tally company, import batch, voucher GUID/no, original ledger name, original debit/credit amount, original Tally date and original voucher text. Immutable.
2. **Approved accounting identity:** branch + FY + approved Budget version + stable head ID/code/name, linked only via reviewed account mapping.
3. **Posting identity:** balanced journal ID + journal line ID + accounting account ID + approval/reconciliation/period-lock references. Append-only; corrections by authorized reversal/adjustment.

The display head name is a projection of identity #2. **Never rewrite source identity #1** or derive new accounting amounts from a rename.

## 2. The two authoritative data sources

- **Budget:** approved active/registered branch Budget heads define institutional labels, codes, categories, ceilings and utilisation control. Draft Budget entries cannot rename official accounts.
- **Tally:** the as-imported historical vouchers and ledger names are retained. Different original Tally spellings can map to **one** Budget head, but one original ledger must never map to two heads within the same branch and financial year.
- **Accounting Integration:** owns the server-reviewed mapping registry, posting rules, exceptions, reconciliation, immutable logs, versioned mapping history, source precedence and export projections. It **does not** replace the Budget approval system or invent transactions.

## 3. Lifecycle and controls

1. Read raw Tally XML / Excel into staging; validate company, branch, FY, voucher identity, debit=credit, dates and duplicates.
2. Load the *approved* Budget snapshot for that branch + FY and show original Tally names next to approved Budget names.
3. Propose exact-ID/code matches; other matches are **suggestions** and require review. Block alias collisions. Allow multiple original names for a single approved head without editing Tally.
4. Save proposed mappings as pending. Only authorized central finance officers with accounting 2FA may approve. Do not permit status=approved in direct upsert/batch payloads. Lock/reconciled periods remain frozen.
5. Store mapping version and source voucher identity with each posted journal. Enforce branch isolation, amount balance, idempotency, source fingerprint and no post into locked FY.
6. Project data into all 15 financial workspaces. Budget name changes are rendered by stable head ID; they are **not** transaction mutations.
7. Track exceptions: no approved Budget, missing mapping, ambiguous alias, wrong branch/FY, stale mapping version, unbalanced voucher, duplicate, unapproved source, locked period. Each has a safe resolution/audit action.
8. On Budget revision, publish new version only after approval; preserve historical Budget names for prior FY, period reports and any original Tally re-export.

## 4. 15-workspace connectivity contract

- Financial Overview: reconciled posted data only; source provenance and mapping health.
- Chart of Accounts: stable account IDs with Budget preferred names, original Tally name retained as alias.
- Income: receipts credit approved income heads and update approved Budget utilisation.
- Expenses: approved payments/debits consume mapped expense heads, never double count.
- Fees: reconcile cash/online collection and bank deposits via single accounting event per business action.
- Bills: verified expense/payable plus settlement, quotations and authority chain.
- Advances: opening, disbursement, utilisation, settlement and recovery with payable/asset classification.
- Purchases: commitments, bills, stock capitalization where applicable, budget control.
- Salary: payroll accrual, deductions, salary liability and bank payment linked by IDs.
- Bank & Cash: retain real source bank/cash ledger names, verified BRS and deposit contra.
- Reconciliation: original source lines vs ERP posted lines and bank statement identity.
- Journal & Ledger: single balanced journal source of truth; mapping changes must not repost history.
- General Ledger: calculate balances once from approved posted entries, no double reading DayBook+JV.
- Reporting: render Budget names by default, audit drilldown shows original names and mapping history.
- Audit & Compliance: mapping approval, lock, reversal, export identity and source file trace.

**Important:** this table defines the target contract, not a claim that every integration is already implemented and validated.

## 5. Dual-name export policy

In each accounting export dialog offer:

- **Original Tally Ledger Names** (default, compatibility): use immutable original source name.
- **Approved Budget Head Names**: use the approved Budget name only for an unambiguously mapped source name for that branch/FY. Non-budget bank/party/asset names remain original; unmapped ledgers are disclosed.
- Export *the same* voucher IDs, references, dates, signed amounts, debit/credit sides and balanced journal lines in both modes. No write-back to posted records.
- Preview source/mapped name pair, branch, FY, Budget version, approval status, unmapped/conflict count. Block conflicting or unapproved mappings and cross-FY mixed-name exports.
- Tally XML import compatibility requires target ledger masters to exist under the selected exported names; show a readiness checklist. Renaming XML labels does **not** rename ledgers inside the customer's Tally company.
- Other PDF/Excel reports should eventually use the same shared projection service, not ad hoc per-slide string replacements.

## 6. Deployment checkpoints and regression tests

1. Approved head **A** + original Tally ledger **X** => same voucher amounts in both export modes, with names X vs A.
2. Two original names X/Y mapping to head A => both add once to A's actuals.
3. X mapped to two heads => approval/export blocked; no journal mutation.
4. Unmapped bank/cash, vendors, assets => original names unchanged.
5. Draft Budget, wrong branch, FY mismatch, no 2FA => do not rename/export as approved.
6. Imported 1-year history + current ERP posting => no duplicated expenditure or fee income.
7. Budget revision, closed periods, old report PDFs => preserve as-of identity and original values.
8. Re-import same Tally file, different whitespace, voucher GUID match => idempotent.
9. CSV/PDF/XML export totals reconcile to the journal, and optional original vs Budget naming changes **only** labels.
10. UI/TypeScript/build, API permission tests and branch-level acceptance test must pass before a full accounting brain rollout is called complete.

## 7. Current increment vs remaining scope

**Current code increment:** local Budget alias matching for read-only reporting, selected XML dual-name export, read-only server-approved Budget-name projection, and server-side mapping status/collision safeguards.

**Not yet delivered by this increment:** unified backend storage for all Budget alias updates, all 15-workspace adapter migration, fully versioned mapping snapshots on every journal, general PDF/Excel dual-name options, complete duplicate-safe utilisation recalculation, Tally master readiness validation and end-to-end production test sign-off.

**Rollout guard:** the existing financial modules/links and source transactions must remain intact while the new central registry becomes authoritative in phases.
