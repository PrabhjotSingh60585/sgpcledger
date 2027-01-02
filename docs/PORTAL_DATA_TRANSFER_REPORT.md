# SGPC Ledger 6.0 — Portal-to-Portal Data Transfer Report

- **Last Run ID:** `DEMO_RUN_1798894289132_83E439`
- **Data Integrity Check:** `payloadHash` (SHA-256) verified invariant across every hop from Branch → Principal → Auditor → Secretary Education → Final Approved.
- **Notifications Emitted in Run:** **28** deterministic role-targeted transition events (synthetic in-memory channel — zero messages sent to real users).
- **Cleanup Guarantee:** Every record tagged with `testRunId`; `harness.cleanup()` confirmed `0` residual demo records after completion.

## Transferred Demo Records
| Code | Module | Amount (INR) | Hop Count | Final Status | Branch / Payload Fidelity |
|---|---|---:|---:|---|---|
| `DEMO_BILL_001` | `purchase bill` | ₹4,999 | 4 | `approved` | **PASS** (hash + branch exact) |
| `DEMO_BILL_002` | `purchase bill` | ₹5,000 | 5 | `approved` | **PASS** (hash + branch exact) |
| `DEMO_ADVANCE_001` | `advance` | ₹15,000 | 4 | `approved` | **PASS** (hash + branch exact) |
| `DEMO_PURCHASE_001` | `purchase order` | ₹28,500 | 5 | `approved` | **PASS** (hash + branch exact) |
| `DEMO_SALARY_001` | `salary` | ₹4,200 | 5 | `approved` | **PASS** (hash + branch exact) |
| `DEMO_BUDGET_001` | `budget` | ₹1,25,000 | 5 | `approved` | **PASS** (hash + branch exact) |

## Integrity Unit Checks (`portal-data-transfer.test.js`)
- Single-paisa tampering (`+1 paisa`) flips SHA-256 `payloadHash`: **PASS**.
- Cross-branch tampering (`DEMO_BRANCH_A` → `DEMO_BRANCH_B`) flips `payloadHash`: **PASS**.
- Floating-point drift (`0.1 + 0.2`) normalized deterministically to integer `30` paise: **PASS**.
