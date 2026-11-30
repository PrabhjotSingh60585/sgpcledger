# SGPC Ledger functional source audit — 2026-11-30

This is an initial read-only source audit. It inventories operational surfaces and flags review candidates; it does not claim that a text match proves a runtime defect.

## Inventory

| Surface | Count |
| --- | ---: |
| Source files scanned | 1,067 |
| Route pages | 138 |
| API route files | 156 |
| Forms | 222 |
| Buttons | 4,069 |
| Event handlers | 6,917 |
| Suspicious empty click handlers | 0 |
| Review candidates | 264 |

The scan covers `src/app`, `src/components`, and `src/lib`, excluding test and fixture directories from the findings. Review candidates include placeholder language and sample/mock references that may be legitimate template/import examples.

## Current implementation

The repeatable scanner is [functional-erp-audit.mjs](../scripts/functional-erp-audit.mjs). Run it with:

```text
node scripts/functional-erp-audit.mjs
```

It emits JSON suitable for the Developer maintenance workflow and performs no writes or Firebase operations.

## Required next audit phases

1. Runtime-test each operational route and its primary create/edit/submit/approve/execute actions.
2. Trace each form submission to its API or Firestore write and verify branch ownership and permissions.
3. Validate approval, reversal, period-lock, document, and audit-history behavior for financial workflows.
4. Check cross-module source-record reuse for admissions, fees, attendance, salary, purchasing, inventory, grants, and examination results.
5. Repeat the audit on Windows and Android entrypoints after web findings are repaired.
