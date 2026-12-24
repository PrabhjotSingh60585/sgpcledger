# EduLedger 2.0 — Master Upgrade Specification

**Version:** 2.0.0-draft  
**Product:** EduLedger (Multi-Society Institutional Governance, Accounting & Automation Platform)  
**Target Stack:** Next.js 15 · React · TypeScript · Firebase Auth & Firestore · Firebase App Hosting / Vercel · Genkit + Vercel AI Gateway  
**Status:** Specification ready for Sprint 1 execution

> **Non-Negotiable Safety Rule:**  
> **No AI-generated financial posting, salary modification, period unlock, or operational approval may execute without explicit, authenticated, role-authorised human sign-off and an immutable audit log entry.**

---

## 1. Strategic Architecture: What Changes in 2.0

EduLedger transitions from a single-organization multi-branch School ERP into a **multi-society, multi-institution, multi-branch governance platform**.

```mermaid
flowchart TD
    S["Society / Trust (societyId)"] --> I["Institution / School / College (institutionId)"]
    I --> B["Branch / Campus (branchId)"]
    B --> D["Department / Cost Centre (departmentId)"]
    D --> T["Transaction / Source Event (txId)"]
```

### Design Invariants
1. **Strict Tenant Isolation:** Every new and migrated operational document carries `societyId`, `institutionId`, and `branchId`. Queries and Firestore rules enforce `societyId` first, then `branchId`.
2. **Single Source of Truth:** Every financial event writes one immutable source record (`accounting_source_events`) and posts balanced double-entry journals (`∑ Debit = ∑ Credit`) server-side via `POST /api/accounting/post`.
3. **Human-in-the-Loop AI:** AI features (built on Genkit + Vercel AI Gateway via `/api/ai-connect` and `src/ai/`) are strictly read/suggest/draft-only.
4. **Platform vs. Operational Separation:** `developer` / `superadmin` manages societies, licensing, AI gateway, SMTP, and system telemetry — **never** operational approvals, salary overrides, or journal postings.
5. **Backwards Compatibility:** Existing single-society branches migrate lazily to a default `societyId` (`default_society`) with zero downtime.

---

## 2. Five-Release Delivery Roadmap

| Release | Theme | Core Deliverables | Exit Gate |
| --- | --- | --- | --- |
| **EduLedger 2.0** | **Foundation** | `societies` & `institutions` hierarchy, tenant isolation rules, licensing/subscription engine, EduLedger Command Centre (drill-down) | RBAC & Firestore tenant-isolation tests pass |
| **EduLedger 2.1** | **Intelligence** | AI Command Assistant (read-only NLQ), discrepancy/anomaly detection, predictive fee collection, AI-assisted audit observations & monthly briefs | Human-approval guard test + AI routing tests pass |
| **EduLedger 2.2** | **Automation** | Autonomous timetable & substitute-teacher engine, biometric→leave→payroll end-to-end automation, central PO→GRN→3-way match→asset QR | End-to-end workflow integration tests pass |
| **EduLedger 2.3** | **Mobility** | Dedicated Parent, Student & Staff mobile/PWA experiences, push notifications, online receipts, digital leave & salary slips | Lighthouse PWA + mobile auth/isolation tests pass |
| **EduLedger 2.4** | **Enterprise** | Automated cloud backups & DR drill, Document Vault, Data Migration Studio, API Integration Hub, Smart Admission CRM, Library 2.0, Hostel, Safety Centre | Full security audit, DR restore proof, production SLA |

---

## 3. Database Architecture (Firestore Collections & Schema)

### 3.1 New Root Collections (EduLedger 2.0 Foundation)

#### `societies/{societyId}`
```ts
interface SocietyRecord {
  id: string;
  code: string;                  // e.g., "SOC-001"
  name: string;
  legalRegistrationNo?: string;
  branding: {
    logoUrl?: string;
    primaryColor?: string;
    letterheadHeader?: string;
    displayName?: string;
  };
  defaultFinancialYear: string;  // e.g., "2026-27"
  currency: 'INR';
  status: 'active' | 'suspended' | 'trial';
  licenseId: string;
  createdAt: string;
  updatedAt: string;
}
```

#### `institutions/{institutionId}`
```ts
interface InstitutionRecord {
  id: string;
  societyId: string;
  code: string;
  name: string;
  type: 'school' | 'college' | 'trust_office' | 'hostel';
  financialYearStartMonth: number; // 4 = April
  branchIds: string[];
  status: 'active' | 'inactive';
  createdAt: string;
}
```

#### `tenant_licenses/{societyId}`
```ts
interface TenantLicenseRecord {
  societyId: string;
  plan: 'starter' | 'growth' | 'enterprise' | 'custom';
  status: 'active' | 'grace' | 'expired' | 'suspended';
  maxInstitutions: number;
  maxBranches: number;
  maxStudents: number;
  enabledModules: string[];      // e.g., ['accounting','payroll','inventory','transport','ai_connect']
  aiMonthlyTokenCap: number;
  validFrom: string;
  validUntil: string;
  updatedBy: string;
  updatedAt: string;
}
```

#### `tenant_audit_logs/{logId}` (immutable append-only)
Records every cross-branch action, license change, period lock/unlock, AI draft accepted by a human, and permission change.

### 3.2 Existing Collections Extended (Additive, Non-Breaking)

| Collection | New Optional Fields | Purpose |
| --- | --- | --- |
| `users/{uid}` | `societyId`, `institutionIds[]` | Tenant scoping in Auth, API & Firestore Rules |
| `branches/{branchId}` | `societyId`, `institutionId`, `departmentIds[]` | Connects branches into the 5-level drill-down |
| `accounting_journal_entries`, `accounting_source_events` | `societyId`, `institutionId` | Consolidated society balance sheets |
| `branch_accounting_store/{branchId}` | *(kept as-is; indexed by `societyId` on parent)* | Dual-mode CoA / Day Book sync |
| `branch_transport_store/{branchId}` | *(kept as-is; indexed by `societyId` on parent)* | Automated logbook & 13 transport registers |
| `branch_inventory_store/{branchId}` | *(kept as-is; indexed by `societyId` on parent)* | 18 inventory registers & blind-count verification |
| `approval_requests/{id}` | `societyId`, `institutionId` | Society-wide central approval inbox |
| `audit_objections/{id}` | `societyId`, `institutionId` | Society-wide audit objection monitoring |

### 3.3 Firestore Security Rule Contract
1. Helper `belongsToSociety(societyId)` checks `currentProfile().data.get('societyId', 'default_society') == societyId`.
2. Operational roles (`branch`, `principal`, `staff`) remain locked to `branchId` **and** `societyId`.
3. Central roles (`society_admin`, `auditor`, `secretary_education`, `head_office`) gain read/oversight **only within their own `societyId`**.
4. Only `developer` / platform root can create/suspend `societies` and mutate `tenant_licenses` — without inheriting financial posting or approval rights.

---

## 4. Slide-by-Slide Changes Matrix

| Slide / Module | Existing Route(s) | EduLedger 2.0 Changes | Phase |
| --- | --- | --- | --- |
| **1. EduLedger Command Centre** | `/dashboard` | Unified Society → Institution → Branch → Department → Transaction drill-down; consolidated KPIs (institutions, students, staff, fees, salary, pending approvals, budget utilization, attendance exceptions, audit alerts, AI insights) | 2.0 / 2.1 |
| **2. Multi-Society & Licensing** | `/dashboard/super-admin` | Society CRUD, Institution mapping, custom branding/logo manager, plan & module entitlements (`tenant_licenses`), AI token quota controls | 2.0 |
| **3. Financial Command Centre 2.0** | `/dashboard/accounts`, `/dashboard/brs`, `/dashboard/budgets`, `/dashboard/grant`, `/dashboard/reports` | Society-consolidated Balance Sheet / Trial Balance, FY closing automation, duplicate payment detection, grant unspent balance alerts, Tally master sync with `SVCURRENTCOMPANY` scoping (already hardened in `/api/tally`) | 2.0 / 2.1 |
| **4. HR, Payroll & Service Book** | `/dashboard/salary`, `/dashboard/staff-documents`, `/dashboard/leaves`, `/dashboard/hr-command-centre` | Biometric→leave→salary auto-run, arrears & increment calculator, document expiry alerts, staff transfer across branches within society, employee self-service slip portal | 2.2 |
| **5. Autonomous Timetable & Attendance** | `/dashboard/timetable`, `/dashboard/attendance` | Auto-timetable generator, conflict detector, biometric-linked absent teacher detector, automatic substitute allocation by free period & workload balance, class-wise attendance intelligence | 2.2 |
| **6. Digital Procurement & Inventory 3.0** | `/dashboard/inventory`, `/dashboard/bill-management` | Central requisition → multi-level approval → comparative quotation → PO → GRN → 3-way match, QR fixed-asset tags, inter-branch asset transfer, annual physical verification (builds on `branch_inventory_store`) | 2.2 |
| **7. Transport & 13 Registers** | `/dashboard/fleet` | Already upgraded with automated daily/monthly logbook generation, fuel/maintenance sync, and live route viability; extend with inter-branch shared fleet reporting & society fuel benchmarking | 2.2 |
| **8. Governance, Audit & Compliance** | `/dashboard/auditor`, `/dashboard/workflows`, `/dashboard/approvals` | Lazy-scoped listeners (already optimized), society-wide objection tracker, branch closing monitor, digital approval signatures, retention policies, compliance reminders | 2.0 / 2.1 |
| **9. AI Connect Centre** | `/dashboard/ai-connect`, `/api/ai-connect` | Read-only natural-language ERP queries (fees, salaries, accounts, attendance), monthly management brief drafts, anomaly/unusual-expense flags, draft audit observations (**human confirmation mandatory**) | 2.1 |
| **10. Parent, Student & Staff Apps** | `/dashboard/student`, `/pay`, `/dashboard/digital-diary`, `/dashboard/communication` | Unified PWA/mobile shell, online fee receipts, attendance & timetable cards, homework/results, digital circulars, leave requests, salary slips, push notifications | 2.3 |
| **11. Expansion Suite** | New modular routes | Document Vault, QR Student ID, E-Signature Workflow, Smart Admission CRM, Library 2.0, Hostel, School Safety Centre, Data Migration Studio, API Integration Hub | 2.4 |

---

## 5. API Contracts (New & Extended)

### New Endpoints (EduLedger 2.0 Foundation)
| Method & Path | Purpose | Authorized Roles |
| --- | --- | --- |
| `GET / POST /api/v1/societies` | List or create societies/trusts | `developer` (create), `society_admin` (read own) |
| `GET / PATCH /api/v1/societies/[societyId]` | Read or update society profile & branding | `developer`, `society_admin` |
| `GET / POST /api/v1/institutions` | List or create institutions under a society | `developer`, `society_admin` |
| `GET / PATCH /api/v1/licenses/[societyId]` | View or update plan, limits, enabled modules | `developer` (write), `society_admin` (read own) |
| `GET /api/v1/command-centre/summary` | Aggregated KPI snapshot for `Society → Institution → Branch` drill-down (supports `societyId`, `institutionId`, `branchId`, `fy`) | `society_admin`, `auditor`, `secretary_education`, `head_office`, `principal`, `branch` (scoped) |
| `POST /api/v1/ai/insights` | Generate read-only discrepancy flags, predictive fee collection, or monthly report **drafts** (never writes ledgers) | Authenticated non-student roles with `ai_connect` entitlement |
| `POST /api/v1/timetable/auto-substitute` | Detect absent teachers from biometric punches and propose conflict-free substitutes | `principal`, `branch`, `society_admin` |

### Existing Endpoints to Extend (Additive Only)
- `POST /api/accounting/post`: Attach `societyId` + `institutionId` resolved server-side from branch metadata.
- `GET/POST /api/accounting/periods`: Support society-wide FY closing status rollups.
- `GET/POST /api/tally`: Already hardened with `SVCURRENTCOMPANY`, `list_companies`, `tallyStats`, and `GET` capabilities; add `societyId` audit tagging.
- `POST /api/accounting/payroll-accrual`: Enforce tenant license check (`payroll` module active) and society scoping.

---

## 6. Permissions & RBAC Matrix

Extends `src/lib/portal-registry.ts` (keep existing aliases backwards-compatible):

| Role / Portal | Scope | Operational Approvals | Journal Posting | Licensing / Tenant CRUD | AI Drafts |
| --- | --- | --- | --- | --- | --- |
| `developer` (`superadmin`) | Platform-wide | **Denied** | **Denied** | **Allowed** | Config Only |
| `society_admin` *(new)* | Own `societyId` | Policy-gated | Policy-gated | Read Own | Allowed (review-only) |
| `secretary_education` | Own `societyId` | High-value (≥ ₹5,000) | Adjustment / Period Lock | Read Own | Allowed |
| `auditor` (`admin`) | Own `societyId` | Audit Verification | Period Lock / Review | Read Own | Allowed |
| `head_office` | Own `societyId` | Read-Only Oversight | Read-Only | Read Own | Read-Only |
| `principal` | Own `branchId` | Branch Level (< ₹5,000) | Branch Review | No | Allowed |
| `branch` / `branch_manager` | Own `branchId` | Submission / Branch Ops | Via Server Engine | No | Allowed |
| `staff` | Own Records / Assigned Dept | No | No | No | Limited |
| `student` / `parent` | Self Only | No | No | No | No |

---

## 7. UI/UX Standards for EduLedger Command Centre

- **Breadcrumb Drill-Down Bar:** `All Societies / {Society} / {Institution} / {Branch} / {Department} / {Transaction}` pinned at top of Command Centre.
- **9 Core KPI Tiles (Zero Demo Data):**
  1. Institutions & Branches
  2. Total Students & Employees
  3. Consolidated Fee Collection (Demand vs. Realized)
  4. Total Salary Expenditure
  5. Pending Financial Approvals
  6. Branch-wise Budget Utilization
  7. Attendance Exceptions (Staff & Biometric)
  8. Audit & Compliance Alerts
  9. AI Management Insights (labelled **`Draft · Human Review Required`**)
- **Performance Rules:** Lazy-scope Firestore listeners by active tab (pattern already live in `auditor-control-centre-view.tsx`), memoize cross-branch aggregations, use `useDeferredValue` on search inputs, and paginate tables at 50 rows with CSV export.

---

## 8. Acceptance Tests & Release Gates

| Gate | Command / Test Suite | Pass Criterion |
| --- | --- | --- |
| **RBAC & Multi-Tenant Isolation** | `npm run test:rbac` + new `scripts/multi-society-rbac.test.js` | Society A user gets `403` on Society B records; `developer` cannot approve bills/salaries |
| **Accounting & Period Locking** | `npm run test:accounting` | `∑Dr = ∑Cr` enforced; closed period rejects direct postings; payroll accrual balances |
| **Bank Reconciliation (BRS)** | `npm run test:brs` | Server lock prevents edits; auto-match idempotent |
| **Firestore Security Rules** | `npm run test:rules` | Cross-society reads/writes denied; branch isolation verified |
| **AI Safety & Routing** | `scripts/ai-gateway-only.test.js`, `scripts/ai-routing.test.js` | AI routes never invoke `/api/accounting/post` or approve workflows automatically |
| **Transport & Inventory** | `scripts/transport-3-0.test.js`, `scripts/inventory-3-0.test.js`, `scripts/procurement-5-1.test.js` | All pass (5/5, 5/5, 4/4) |
| **Tally & Biometric** | `scripts/tally-*.test.js`, `scripts/biometric-*.test.js` | All pass; `SVCURRENTCOMPANY` scoping & DMY/epoch webhook parsing verified |
| **Static & Build Gates** | `npm run audit:gate`, `npm run typecheck`, `npm run build` | Exit code 0, zero blocking vulnerabilities |

---

## 9. Recommended First Sprint (EduLedger 2.0 Foundation)

1. Add `src/lib/tenancy/society-service.ts` defining `SocietyRecord`, `InstitutionRecord`, `TenantLicenseRecord`, and module-entitlement guard helpers (`hasModuleEntitlement`).
2. Extend `src/lib/portal-registry.ts` with `society_admin` role alias and capability flags (keeping `developer` strictly non-approving).
3. Add `/api/v1/societies`, `/api/v1/institutions`, `/api/v1/licenses/[societyId]`, and `/api/v1/command-centre/summary`.
4. Add `societies`, `institutions`, `tenant_licenses`, and `tenant_audit_logs` security rules in `firestore.rules`.
5. Build the **EduLedger Command Centre** drill-down header (`Society → Institution → Branch`) on `/dashboard` + Society/Licensing manager tab inside `/dashboard/super-admin`.
6. Write and run `scripts/multi-society-rbac.test.js` before onboarding the first external society.
