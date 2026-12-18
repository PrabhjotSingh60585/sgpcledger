# SGPC Ledger — Role & Tenant Permission Matrix (Enterprise Stable 1.0)

**Baseline Branch:** `chore/enterprise-stable-1-baseline`  
**Source of Truth:** `src/lib/portal-registry.ts`, `src/lib/permission-presets.ts`, `src/lib/approval-policy.ts`, `src/lib/canonical-workflow-engine.ts`

## 1. Portal Roles (`PortalId`) & Authority Scope

| PortalId | Scope | Operational Financial Authority | Cross-Tenant Read | Academic Management |
|---|---|---|---|---|
| `developer` | System / Config | **None (0)** — explicitly blocked in `workflow-submissions` & `approval-requests` | Config/Diagnostics only | No |
| `secretary_education` | Executive Network | Final sanction above threshold (`>= ₹5,000` / mandatory modules) | Aggregated / Governance | No |
| `assistant_director` | Academic Oversight | **None (0)** | Academic oversight only | Oversight |
| `auditor` | Central Audit / Admin | Central review stage (`admin`/`auditor`), no self-approval | Authorized audit scope | Removed from Admin/Auditor |
| `head_office` | Central Office | **None** for operational financial sanction | Authorized governance | No |
| `principal` | Assigned `branchId` | Institution-level first approval (`principal` stage) | **Denied** (`403`) | Yes |
| `branch` | Assigned `branchId` | Local desk operations & submission; **never** central approval | **Denied** (`403`) | Yes |
| `staff` | Self / Assigned `branchId` | Self-service requests & assigned duties only | **Denied** (`403`) | Assigned classes |
| `student` | Self / Assigned `branchId` | Read-only own fee/academic portal; denied procurement/admin APIs | **Denied** (`403`) | Own records |

## 2. Hardened Server-Side Enforcement Checkpoints (`G03` / `G04`)
- `POST /api/workflow-submissions`: Rejects `developer` (`403`), enforces `validateWorkflowOnBehalfScope()` fail-closed on missing/mismatched `branchId`, and enforces `validateSourceRecordPathScope()`.
- `POST /api/approval-requests/action`: Blocks self-approval, blocks `developer`/`super_admin`/`assistant_director`/`head_office`, enforces stage order and `principal` `branchId` match.
- `GET/POST /api/super-admin/database`, `/api/super-admin/smtp-root-control`, `/api/super-admin/workflow-smtp`, `POST /api/settings/smtp`: Require verified `getRequestPrincipal(req)` (`401`) and verified admin/super-admin claim (`403`), never trusting client-supplied `requester*` fields.
- `GET/POST /api/accounting/d1-sync`: Requires `getRequestPrincipal(req)` (`401`) and `isAuthorizedForBranch()` (`403`).
- `POST /api/email/dispatch`, `POST /api/communication/notify`, `POST /api/procurement/market-rate`: Require `getRequestPrincipal(req)` (`401`); `market-rate` blocks `student` (`403`).
