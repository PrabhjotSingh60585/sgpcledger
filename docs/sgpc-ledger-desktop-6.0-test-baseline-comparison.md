# Desktop 6.0 full-suite baseline comparison

**Pinned baseline:** `a7dcc7872b1fd258825b3a0bf8bc57db74f8c25d`  
**Implementation worktree:** `codex/desktop-6-0-ui` at the same source baseline plus current uncommitted changes  
**Runtime:** Node 24.14.1; repository `npm test` script  
**Captured:** 2026-12-05

| Run | Tests | Passed | Failed |
| --- | ---: | ---: | ---: |
| Pinned baseline | 285 | 261 | 24 |
| Implementation worktree before P05 | 302 | 278 | 24 |
| Implementation worktree after P05 | 304 | 280 | 24 |
| Implementation worktree after P06 | 306 | 282 | 24 |
| Implementation worktree after P07 | 309 | 285 | 24 |
| Implementation worktree after report-pagination refinement (interim) | 311 | 287 | 24 |
| Implementation worktree after P08 fee/payroll | 314 | 290 | 24 |
| Implementation worktree after P09 budget matrix | 317 | 293 | 24 |
| Implementation worktree after P10 attendance/transport/inventory | 320 | 296 | 24 |
| Implementation worktree after P11 academic/examination | 323 | 299 | 24 |
| Implementation worktree after P12 nine-portal launcher | 326 | 302 | 24 |

The 41 additional implementation-worktree tests after P12 are the focused P00/P01/P02/P03/P04/P05/P06/P07/P08/P09/P10/P11/P12 and report-pagination checks, including the 2,048-row acceptance-register preservation audit. All pass. The same 24 existing test names fail in both runs:

- `institutional Admin role is not blocked by Internal Auditor display-name heuristics`
- `Admin Salary Desk exposes attendance matrix, salary locks, and structure locks`
- `scripts\attendance-log-import.test.js` (Node 24 TypeScript loader error)
- `2. Finance Data Integration: Fetches 7 required finance streams without re-entry`
- `4. Official Budget Proforma: Contains all 11 required institutional fields and schedules`
- `6. Critical Safeguard: Creating a proposal or revision never overwrites approved budget records`
- `purchase requisition requires an uploaded form, OCR result, and explicit human confirmation`
- `committee assignment requires member email and notifies the assigned recipients`
- `committee invoice OCR requires review before saving extracted tax values`
- `store receipt requires two OCR-reviewed scans and a mapped transactional ledger post`
- `6. Adaptive Header Controls: Secondary buttons hidden on smaller screens while preserving full access in dropdown`
- `7. Mobile Touch Safety: Floating action buttons hidden on < md to prevent collision with MobileNavDock`
- `Salary Desk 3.0: remove explicitly flagged demo revisions and claims without deleting genuine records`
- `Tally Budget Control: Two account display modes (COA vs Tally) connect to the same approved head`
- `Tally Budget Control: Bank selection for data fetching preserves unselected bank transactions`
- `Tally Advance Management: Institutional Funding Bank selection rejects FDR accounts and validates balance`
- `Tally Advance Management: Dual Signatory workflow strictly requires two distinct authorized users`
- `Tally Advance Management: Final voucher posting blocked if either signature is missing`
- `2. Disable an account -> New entries strictly blocked`
- `3. Issue an advance -> Outstanding advance increases`
- `4. Settle an advance -> Outstanding advance decreases`
- `5. Receive student fees -> Correct bank and fee accounting`
- `6. Pay salary -> Salary payable is cleared correctly`
- `7. Reverse transaction -> Original history remains intact with offset entry`

The failure-name sets were compared programmatically and are identical: zero baseline-only and zero implementation-only failures. These are existing release blockers on the pinned baseline, not evidence of regression from the current UI changes. Their fixes remain outside the current UI-only batch unless later work demonstrates a direct dependency. Full suite is not green, so acceptance and release gates remain open.

**P04 full-suite rerun (2026-12-05):** 302 total, 278 passed, 24 failed. The extracted failure-name set exactly matches the 24 names above. This run includes route-specific workspace-year initialization, related-record inspection, and dashboard widget preferences; it adds no new suite failures.


**P05 full-suite rerun (2026-12-05):** 304 tests observed by adding the 2 focused P05 checks to the prior 302-test run; the failure-line sets exactly match the prior run (49 reported failure lines, including nested subtest summaries; 24 distinct failed tests as listed above). P05 focused checks pass. The 24 existing distinct failures remain unchanged.


**P06 full-suite rerun (2026-12-05):** 306 total, 282 passed, 24 failed. The 24 distinct failing test names match the P05 run exactly. The P06 focused checks pass; the four adjacent purchase OCR workflow failures also remain in the established baseline set.


**P07 full-suite rerun (2026-12-05):** 309 total, 285 passed, 24 failed. The 24 distinct failed test names match the P06 run exactly; there are zero new or resolved failures. All 3 focused P07 checks and 33 adjacent Tally mapping, preflight, reconciliation, and import checks pass.

**Interim report-pagination full-suite run (2026-12-05):** 311 total, 287 passed, 24 failed. The 24 distinct failed test names match the P07 run exactly. This was recorded before P08 was correctly aligned to the fee/payroll roadmap surface.

**P08 fee/payroll full-suite rerun (2026-12-05):** 314 total, 290 passed, 24 failed. The 24 distinct failed test names match the P07 run exactly; there are zero new or resolved failures. All 3 focused P08 fee/payroll checks pass, as do the 2 cross-cutting report-pagination checks.

**P09 budget-matrix full-suite rerun (2026-12-05):** 317 total, 293 passed, 24 failed. The 24 distinct failed test names match the P07 run exactly; there are zero new or resolved failures. All 3 focused P09 matrix checks pass. Two transient extra failures caused by a UTF-8 BOM introduced while editing `package.json` were removed by restoring the file from pinned HEAD and reapplying only the test-list additions; focused MSI/version tests then passed, and the final full-suite run contains only the baseline-matching 24 failures.

**P10 attendance/transport/inventory full-suite rerun (2026-12-05):** 320 total, 296 passed, 24 failed. The 24 distinct failed test names match the P07 run exactly; there are zero new or resolved failures. All 3 focused P10 checks pass.

**P11 academic/examination full-suite rerun (2026-12-05):** 323 total, 299 passed, 24 failed. The 24 distinct failed test names match the P07 run exactly; there are zero new or resolved failures. All 3 focused P11 checks pass.

**P12 nine-portal launcher full-suite rerun (2026-12-05):** 326 total, 302 passed, 24 failed. The 24 distinct failed test names match the P07 run exactly; there are zero new or resolved failures. All 3 focused P12 checks pass.
