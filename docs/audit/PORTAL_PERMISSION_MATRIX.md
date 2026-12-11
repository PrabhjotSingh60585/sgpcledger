# Portal Permission Matrix

Portal and route inventory is sourced from `src/app/dashboard` and authentication/API modules.

| Portal | Audit boundary | Evidence status |
|---|---|---|
| Institutional | Operational modules and branch isolation | Pending runtime verification |
| Principal | Approval and supervision | Pending runtime verification |
| Auditor | Branch selection and financial approval | Pending runtime verification |
| Secretary Education | Executive approval authority | Pending runtime verification |
| Assistant Director | Assigned academic authority | Pending runtime verification |
| Head Office | Department-scoped access | Pending runtime verification |
| Staff | Personal and attendance data | Pending runtime verification |
| Student | Fees and academic records | Pending runtime verification |
| Developer | Diagnostics only; no operational approvals | Baseline source tests pending runtime verification |

Developer access must not bypass server-side approval thresholds or immutable financial controls.
