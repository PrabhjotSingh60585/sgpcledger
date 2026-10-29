# Delivery Plan: UDISE+ Preparation Centre and School Customization Centre

**Repository:** SGPC Ledger  
**Target branch:** `main` (proposed through this review branch)  
**Scope:** Feature 1 — UDISE+ Data Preparation; Feature 20 — School Customization  
**Status:** MVP implementation committed on `plan/udise-school-customization`; pending repository CI/typecheck/build, Firestore rules tests, official UDISE+ template confirmation, and document-renderer integration. This is not a production-readiness certification.

## Implementation status (current branch)\n\nImplemented in this branch:\n- `/dashboard/udise-preparation`: existing-student preview, academic-year filter, conditional completeness checks and a clearly labelled preparation CSV export. The export includes core identity/guardian/contact details plus UDISE+ fields for PEN/student national code, Aadhaar/name as per Aadhaar, social/minority category, BPL/AAY, EWS/disadvantaged group, CWSN/disability, nationality, out-of-school mainstreaming, blood group, previous-year progression/attendance, RTE, scholarships/facilities, medium of instruction, vocational subject and prior-school details.
- Student admission and edit dialogs now include a dedicated UDISE+ tab so staff can capture those fields in the canonical student record; the canonical `Student` type was extended with optional fields to keep legacy records compatible.
- Field list is based on the available 2025–26 Data Capture Format reference and must be reconciled with the official 2026–27 DCF and any state-specific fields before claiming portal-ready compliance. The CSV remains a preparation export, not an official portal submission.\n- `/dashboard/school-customization`: branch-scoped school identity/contact fields, logo HTTPS URL, theme selection, footer text, Firestore save/load and preview.\n- Operational sidebar navigation for both modules and display of saved branch identity.\n- Dedicated Firestore rule handling for customization documents, separated from the broad legacy system-settings grants.\n\nStill required before production: run typecheck/build and security-rule tests; verify role and branch isolation with test accounts; confirm the official reporting template; add export history; and integrate customization into receipt, report-card, certificate and other document renderers.\n\n## Executive decision

Deliver these as two separate modules that share the existing branch, student, school-profile, permission, audit and document-rendering infrastructure. The UDISE+ module must use the existing canonical student records and must not create duplicate students. The customization module must store branch-scoped preferences and must not change financial logic or allow one branch to affect another.

Do not start by adding new collections or pages blindly. First map the current repository implementation, data shapes, access controls and reusable components. Build only confirmed gaps.

## Definition of done

### UDISE+ Preparation Centre
An authorised user can select a branch and academic year, preview existing eligible records, see required-field errors, correct missing source data through the proper existing workflow, validate against a versioned official specification, download the exact required CSV format, and inspect an export audit record. The application never claims to upload or submit to the UDISE+ portal.

### School Customization Centre
An authorised user can update permitted school identity and visual settings for their own branch, preview the effect, save changes, and see those settings reflected in supported screens and document templates. Unauthorized cross-branch changes are rejected server-side. Missing or invalid settings fall back to safe defaults.

---

## Workstream 0 — Repository discovery and design (required before coding)

**Tasks**
1. Inspect current student schema and data access patterns, including student IDs, admission number, class/section references, academic year and branchId.
2. Inspect school/branch profile schemas and any existing branding, settings, letterhead, template or logo-upload facilities.
3. Trace authentication, 2FA, role checks, server actions/API routes, Firestore rules and Storage rules.
4. Locate existing CSV/export utilities, reports, document renderers, audit logs and test fixtures.
5. Build a file-by-file reuse/gap matrix before introducing any schema or navigation.
6. Obtain the applicable official UDISE+ specification/template and reporting year from an authoritative source. Create a field mapping only after that specification is confirmed.

**Deliverables**
- Current-state file map and reuse decisions.
- Data dictionary and permission matrix.
- Official UDISE+ template/version recorded with provenance.
- Migration decision: no migration unless a confirmed data gap requires one.

**Exit gate:** Reviewer approves the mapping and security design before feature code is written.

## Workstream 1 — UDISE+ Data Preparation Centre

### 1.1 User journey and UI
Add a school/academic navigation entry using the existing layout and permission conventions.

1. Select the authorised branch and reporting academic year.
2. Select the UDISE+ reporting section/profile supported by the confirmed official template.
3. Load existing students and school data using existing records; display source and completeness indicators.
4. Display a mapping preview: existing SGPC Ledger field → official destination field.
5. Display errors and warnings grouped by record, field and severity, with a direct link to the existing profile edit flow where possible.
6. Capture supplemental fields only if required by the official template and not represented in the canonical schema.
7. Re-run validation after corrections.
8. Show final record counts, excluded rows, warnings and a small preview of the output columns.
9. Let the authorised user explicitly generate and download the CSV.
10. Save a metadata-only export audit entry and provide export history.

### 1.2 Data model and field mapping
- Reuse the canonical Student and branch/school records. Never create a second student record for UDISE+.
- Use stable internal student IDs to join related data. Do not rely on names as unique keys.
- Resolve class/section from existing references; avoid uncontrolled free-text values.
- Scope any supplemental UDISE-specific values by branch, student ID, academic year and specification version.
- Keep field mapping in a versioned registry with: official field key, display label, source field or transformation, required flag, format/code set, validation function, privacy classification and template version.
- Keep transformations pure and unit-testable.
- Do not assume all UDISE+ data is student-only. Implement school, teacher, infrastructure or other sections only where supported by the confirmed reporting template and existing product scope.
- Do not invent official field names, codes, column order or mandatory fields. Never mark an export “officially compliant” until validated against the applicable official specification.

### 1.3 Validation
Implement layered validation:
- Required-field and missing-value checks.
- Data type, date, length, code-list and permitted-value checks.
- Duplicate/conflicting identifiers.
- Class/section and academic-year consistency.
- Cross-field dependencies specified by the official template.
- Branch ownership and record eligibility.
- Export-specific constraints such as required ordering and formatting.

Each issue must include record reference, field, severity, plain-language explanation and safe correction path. Warnings must be distinguishable from blocking errors. Never silently fabricate or overwrite student data to pass validation.

### 1.4 CSV generation and privacy
- Generate UTF-8 CSV with exact header names, order, quoting, delimiter and formats required by the selected official template.
- Preserve leading zeroes and identifiers where the specification requires them.
- Protect spreadsheet users against formula injection in free-text cells without corrupting valid official codes.
- Include only data needed by the selected export; exclude fees, internal notes, passwords, authentication fields and unrelated personal data.
- Generate downloads server-side or through an appropriately authorised mechanism. Do not expose unrestricted student collections to unauthenticated users.
- Audit metadata only: actor, branch, reporting year, template version, timestamp, row count and validation summary. Do not log complete student rows or CSV contents.
- Never automate login to, or submission on, the government portal.

### 1.5 Suggested module boundaries
Adapt names to repository conventions after the audit:
- Preparation centre UI and student preview.
- Versioned official mapping registry.
- Branch-authorised data loader.
- Validation service.
- CSV serializer/download handler.
- Export history and audit event.
- Optional supplemental-field persistence, only if required.

### 1.6 UDISE+ acceptance tests
- Uses existing students and produces no duplicate student profiles.
- Branch A cannot read, validate, export or download Branch B data, including through direct requests.
- Only students eligible for the selected branch and academic year are included.
- Missing/invalid fields produce actionable errors; correcting source data changes the next validation result.
- CSV headers, ordering, quoting, UTF-8, dates, codes and row counts match the confirmed official template.
- Leading-zero identifiers remain correct.
- Formula-injection payloads are safely handled.
- Large datasets do not freeze the UI or exceed configured request limits.
- Export history exists without storing the full sensitive payload.
- No government portal submission or external upload occurs.

---

## Workstream 2 — School Customization Centre

### 2.1 Scope for the first release
Implement the minimum coherent configuration set first:
- School display name and approved identity details.
- Address and approved contact details.
- School logo and, where authorised, seal/signature asset.
- Approved theme palette and light/dark preference where supported by the existing design system.
- Supported document header/footer and logo placement.
- Preview, save, cancel and reset-to-approved-default actions.

Do not promise arbitrary page-builder layouts, unlimited theme editing or a 100+ template library unless separately implemented and tested.

### 2.2 UI and workflow
1. Load settings for the user's currently authorised branch.
2. Show the effective value, source (platform, head office or branch) and whether it is editable.
3. Edit allowed values and validate them before saving.
4. Preview the dashboard identity and representative printable documents.
5. Save through an authorised server-side operation.
6. Show success/failure clearly; do not claim success before persistence is confirmed.
7. Provide reset-to-default with confirmation and audit history.

### 2.3 Configuration and inheritance
Use the existing branch/institution settings pattern if available. Avoid parallel sources of truth.

Recommended effective-setting order:
1. Platform-mandated security and legal controls (not overridable).
2. Centrally approved SGPC/institution defaults.
3. Branch overrides only for explicitly permitted fields.
4. User-only display preferences, where supported.

Store branch-specific values once, scoped to branchId. Do not copy logo/theme fields into every student or receipt. Use the active branch settings when rendering new documents. For issued financial/academic documents, follow existing retention requirements and preserve a stable historical snapshot or version where changing branding later must not rewrite the historical document.

### 2.4 Asset handling
- Reuse the existing secure upload/storage path if it meets requirements.
- Restrict allowed image MIME types and extensions, size and dimensions; verify file content rather than trusting filename alone.
- Use generated storage paths; avoid executable or HTML uploads.
- Enforce read/write access for each asset and branch.
- Use safe fallback branding if an asset is missing or cannot be loaded.
- Do not put sensitive signature assets in unrestricted public storage unless the existing approved access model explicitly permits it.

### 2.5 Permissions and audit
Enforce permissions in server-side operations and Firestore/Storage rules as appropriate. Hiding a button is not access control.

- Developer/platform authority: platform defaults and explicitly global controls.
- Head Office/authorised central role: centrally governed institution defaults within assigned permissions.
- Branch administrator: only editable branch-level settings for that branch.
- Staff/teacher: read approved settings for screens and printing unless separately granted write access.

Use the actual role names and permission model in the codebase. Do not create parallel roles or bypass current role/2FA checks. Audit actor, branch, timestamp, changed field names and safe before/after values. Never log secrets or raw asset contents.

### 2.6 Document integration
Integrate one renderer at a time, prioritising:
1. Fee receipts and payment receipts.
2. Report cards.
3. Transfer/bonafide certificates and ID cards.
4. Notices and letters.

For each renderer, test branch context, missing-settings fallback, screen preview, print/PDF output and historical-document behavior. Keep accounting calculations, receipt numbering, payment status and financial records unchanged.

### 2.7 Customization acceptance tests
- Branch A can change only Branch A's permitted settings.
- Branch A cannot change Branch B settings through UI, API, Firestore or Storage.
- Centrally locked fields cannot be overridden by branch users.
- Invalid or missing logos fall back safely.
- Theme and logo changes appear only in supported views and documents.
- Existing documents render correctly when no customization has been configured.
- Existing financial and academic data remains unchanged.
- Historical issued documents follow the agreed snapshot/version policy.
- Reset affects only the current branch's permitted overrides.
- Keyboard navigation, contrast, responsive layouts and printing are tested.

---

## Workstream 3 — Shared security, regression and operations

- Preserve Firebase Authentication, existing 2FA, branch isolation and current accounting/approval permissions.
- Never trust a client-provided branchId without checking the authenticated user's effective access.
- Prefer narrow, test-backed permission changes; do not make student data public to support export.
- Keep student records, financial records and configuration writes separate.
- Add tests for denied access as well as successful flows.
- Add feature flags or restricted access if supported by the existing app.
- Use synthetic/test data in preview environments; never include production student data in test fixtures or logs.
- Provide rollback instructions for code and any required additive schema change.
- Run lint, type-check, unit tests, relevant integration tests and a production build before release.

## Delivery sequence and gates

| Stage | Work | Exit gate |
|---|---|---|
| 0 | Repository, data, permissions and official-template audit | Reviewed file map and approved data/security design |
| 1 | UDISE+ mapping and validation service | Unit tests pass against the confirmed template |
| 2 | UDISE+ preview, correction links, CSV download and audit history | Branch isolation and export tests pass |
| 3 | Customization settings and branch-scoped persistence | Permission and cross-branch tests pass |
| 4 | Logo upload, theme preview and settings inheritance | Invalid-asset and fallback tests pass |
| 5 | Receipt, report-card and certificate integration | Document regression tests pass |
| 6 | End-to-end testing with two or more synthetic branches | All acceptance criteria pass |
| 7 | Staging review and controlled production rollout | School-side sign-off and rollback readiness |

The schedule should be estimated after Stage 0 reveals the amount of existing reusable code. Do not commit to a fixed duration before the repository and official UDISE+ specification have been audited.

## Release checklist

- [ ] Official UDISE+ template and reporting year confirmed.
- [ ] Mapping reviewed by a school data owner.
- [ ] Existing student records reused; no duplicate database.
- [ ] CSV output verified against the official template.
- [ ] Branch isolation and denied-access tests pass.
- [ ] School settings are branch-scoped and centrally governed.
- [ ] Existing receipts, report cards and accounting workflows pass regression tests.
- [ ] Audit events and safe error handling verified.
- [ ] Staging approval, production rollout and rollback documented.

## Out of scope for this delivery
- Automated login, scraping or submission to the UDISE+ government portal.
- Rebuilding the student database.
- Changes to fee calculations, accounting ledgers, payroll or payment gateway flows.
- A full drag-and-drop page builder or unrestricted custom themes.
- Claiming production readiness before tests and school-side verification.
