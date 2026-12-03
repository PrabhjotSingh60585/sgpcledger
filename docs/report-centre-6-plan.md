# SGPC Ledger Report Centre and Document Preview 6.0

The upgrade covers the Report Centre, Report Designer, portal and module reports, and the documents they produce. Advanced Summary, Salary Desk, and Accounting Management retain their official layouts. Release remains gated on reconciliation, authorization, artifact verification, and independent review.

## Report generation

```mermaid
flowchart LR
    U[Portal user] --> P[Report and institution permissions]
    P --> S[Operational provider]
    S --> F[Financial year and report filters]
    F --> R[Rows, provenance and report-specific totals]
    R --> V[Immutable snapshot and integrity status]
    V --> T[Report table]
    V --> D[PDF bytes]
    V --> X[XLSX workbook]
    D --> DP[PDF canvas, save and print]
    X --> XP[Workbook preview and Excel]
    X --> G[Google Sheets handoff]
    DP --> E[Labelled edited copy or extract]
    XP --> E
```

An absent provider, unverified scope, or missing required data must produce an explicit unavailable or incomplete state. Search, zero-balance filtering and sorting belong before the snapshot. PDF and workbook formatting consume the snapshot, including its timestamp, row order, totals and source reference. Page and worksheet subsets need a distinct extract label. A new retrieval or change to a data filter creates a new snapshot.

## Workspace layout

```text
 REPORT CENTRE                                 Period     Institution
 Search reports                                Report group
 ┌─────────────────────────┬────────────────────┬──────────┬────────────┐
 │ Report                  │ Source module      │ Status   │ Actions    │
 │ Name and description    │ Operational link   │ Ready    │ Open       │
 └─────────────────────────┴────────────────────┴──────────┴────────────┘

 DOCUMENT PREVIEW                       File      View      Layout      Print
 ┌──────────────┬────────────────────────────────────┬───────────────────┐
 │ Pages /      │ Actual PDF pages or workbook grid  │ Page / sheet      │
 │ worksheets   │ Search and jump to record          │ layout and scope  │
 └──────────────┴────────────────────────────────────┴───────────────────┘
 Snapshot reference       Records or pages       Integrity / extract status
```

## Execution and release gates

| Step | Work and acceptance evidence |
| --- | --- |
| 1 | Enumerate registry, standalone routes, embedded report components and export call sites. Machine-readable inventory identifies gaps explicitly. |
| 2 | Trace each entry to its route, accepted tab or action, authoritative dataset, template and permissions. Verify route discovery and source behavior. |
| 3 | Classify each entry as retain, repair, merge or remove. Record why, including all inactive definitions and overlaps with dedicated reports. |
| 4 | Remove fabricated financial, academic, staff and procurement values. Check real source values and missing-value behavior with fixtures. |
| 5 | Replace arbitrary record limits and unrelated fallbacks. Verify 501 and 10,000 rows and wide worksheets. |
| 6 | Remove unsupported providers from production navigation and block direct requests. Preserve operational functions. |
| 7 | Implement immutable snapshots with source IDs, generated time, template version, data hash, validation and completeness. |
| 8 | Reuse one snapshot for ordering, FY, filters and totals. Test signed monetary amounts in paise and ratio, balance and identifier handling. |
| 9 | Apply role, institution and report permission checks at portal entry, provider reads, preview/export and print. Exercise refused requests. |
| 10 | Display actual PDF bytes, window worksheet rows and columns, and retain full print/export access. Verify all sheets and range edits. |
| 11 | Generate actual PDF and XLSX files. Read both back and reconcile row order, filters, totals, text, dates, metadata and sign-off status. |
| 12 | Add document layout, navigation, formatting, printing, template history, draft protection and edited copies. Exercise browser and desktop entry points. |
| 13 | Resolve production duplicates and verify surviving destinations, including the three official report families. |
| 14 | Exercise exact source navigation and matching template resolution with stored settings and apply-once overrides. |
| 15 | Measure cold/cached opening, first page rendering, scrolling, memory and large exports on a reference machine. Verify invalidation and interruption recovery. |
| 16 | Run every retained report against controlled fixtures or authorized records for empty, single, large and edge-case datasets. |
| 17 | Exercise every portal, including assigned-institution boundaries and personal records. Verify cross-institution denies at the data boundary. |
| 18 | Reconcile artifacts and obtain independent review. Resolve critical discrepancies and record evidence before release. |

An item is complete when its acceptance evidence exists. The regression suite must cover zero and single records, 501 and 10,000 rows, more than 100 columns, multiple years and institutions, search, zero balances, reversals, Punjabi text, wrapping, missing records, multiple sheets, formula errors, multipage PDFs, print cancellation, denied access, network failures and source updates. Use fixture values with independent expected totals. Compare official templates to preserved layouts and inspect actual generated pages and workbook cells. Performance targets are under 2 seconds for the Report Centre, under 1 second for a cached report, under 3 seconds for a standard first PDF page, and 60 FPS workbook scrolling under documented reference conditions.
