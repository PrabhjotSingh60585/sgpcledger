# Implementation Plan: UDISE+ Data Preparation and School Customization

**Status:** Planning document only — no application code, schema, rules, or production data changed by this plan.
**Scope:** Feature 1 (UDISE+ Data Preparation Centre) and Feature 20 (School Customization Centre).
**Core principle:** Reuse SGPC Ledger's existing student and branch records. Do not create a second student database or require staff to re-enter student information.

## 1. Outcomes

### Feature 1 — UDISE+ Data Preparation Centre
Provide an authorised, branch-scoped workflow to select an academic year, reuse existing student and school data, collect any required additional UDISE+ fields, validate records, review errors, and export government-format files for the user to upload manually. The application must not claim to submit data to UDISE+ or access the government portal.

### Feature 20 — School Customization Centre
Allow authorised users to configure branch-specific school identity, approved logos, theme preferences, and supported document layouts. Changes must remain scoped to the selected branch. Platform-wide mandatory controls and centrally approved branding must not be overridden by branch users.

## 2. Mandatory repository audit before coding

Inspect the current `main` branch and reuse existing implementations wherever possible:
- Student type/schema, student list and query hooks, admission number, class/section references, academic year and branchId.
- School/institution profile and branch configuration records.
- Authentication, role/permission presets, server-side authorization and Firestore security rules.
- Existing settings pages, document template/letterhead types, logo/image upload utilities and storage rules.
- CSV/export utilities, report components, audit logging, tests and existing route conventions.

Search before creating new modules. Document existing reusable files and gaps. Do not assume that a UI label or manual entry means a feature is fully integrated.

## 3. Feature 1 — UDISE+ Data Preparation

### 3.1 UI and workflow
Add a UDISE+ Preparation Centre under the appropriate school/academic area, subject to existing navigation and permissions:
1. Select branch (only branches the current user is authorised to access).
2. Select academic year and UDISE+ reporting module/version.
3. Preview the existing student/school records that will be used.
4. Map existing fields to the official specification for that reporting cycle.
5. Capture only additional required fields not present in existing records.
6. Run validation and show errors grouped by student, field and severity.
7. Let authorised users correct source records through existing student workflows, or edit supplemental UDISE-specific fields where appropriate.
8. Re-run validation and preview totals and sample rows.
9. Export only after explicit confirmation; provide a validation summary and export history.

### 3.2 Data and mapping
- Use the existing canonical student records and stable student IDs; never duplicate student profiles.
- Resolve class and section labels from existing references rather than copying inconsistent free-text labels.
- Keep branchId and academicYear on any new UDISE-specific supplemental data.
- Keep official field mappings/versioned specifications separate from student records so a future UDISE+ cycle can update mappings without rewriting core data.
- Treat student identity, DOB, gender, guardian details, disability/category fields and other sensitive fields as restricted data. Export only fields required by the selected official format.
- Use a documented mapping registry with source field, destination field, transform, validation rule, required/optional status and specification version.
- Do not invent UDISE+ column names, codes or required fields. Obtain the applicable official schema/template for the reporting year and validate against it before declaring an export compliant.

### 3.3 Validation and export
Validate, as applicable to the official specification:
- Required values and valid formats.
- Date and code formats, permitted enumerations and length limits.
- Duplicate or conflicting student identifiers.
- Class/section references and academic-year consistency.
- Missing values and invalid cross-field combinations.
- Branch ownership of every exported record.

Export requirements:
- Generate UTF-8 CSV with exact required column order, quoting, delimiter and date/code formats as specified by the applicable template.
- Preserve leading zeroes in codes and identifiers where required.
- Prevent spreadsheet formula injection in text fields while preserving valid data.
- Do not include internal notes, unrelated financial information, authentication data or unnecessary personal information.
- Show record counts, errors/warnings, export timestamp, actor, branch, academic year and mapping/specification version.
- Record an audit event without copying the full sensitive export into application logs.
- Provide download only to authorised users; do not make the file public or upload it automatically to any government portal.

### 3.4 Suggested implementation modules
Use existing project conventions after the audit. Potential module responsibilities:
- UDISE+ centre page and student preview table.
- Versioned mapping/specification registry.
- Server-side branch-scoped data loader.
- Validation service with unit-testable rules.
- CSV serializer and secure download endpoint/action.
- Export history/audit event.
- Supplemental-field schema only for fields that cannot appropriately live in the canonical student record.

Avoid creating a new collection or route until existing patterns and security rules have been reviewed.

## 4. Feature 20 — School Customization Centre

### 4.1 Settings
Provide separate sections for:
- School identity: approved display name, address, phone/email, school code and applicable affiliation details.
- Logo and approved seal/signature assets, with file type/size checks and safe storage.
- Theme: supported colour palette, light/dark preference and accessible contrast.
- Supported dashboard/navigation preferences where already compatible with the app.
- Document branding: header/footer, logo placement, school contact block and supported template options.
- Preview and reset-to-approved-default actions.

Only expose fields that are already supported or can be added without breaking existing templates. Do not promise arbitrary page-builder layouts or 100+ templates unless implemented and tested.

### 4.2 Configuration model and scope
- Store customization in a branch-scoped configuration using the existing institution/branch settings pattern.
- Resolve effective settings predictably: platform mandatory defaults → centrally approved institution defaults → branch overrides where permitted → user-only display preferences.
- Keep platform security, required legal text and mandatory SGPC identity controls non-overridable.
- Avoid copying branding fields into every student, receipt or report record. Templates should resolve the active branch's settings at render time, while historical issued documents should retain a stable snapshot or version where legally/accountingly necessary.
- Validate uploaded assets; use existing private/public storage rules appropriately. Never allow a branch to alter another branch's assets.
- Provide safe fallback to defaults if settings are missing or invalid.

### 4.3 Permissions
Enforce permissions server-side and in Firestore/storage rules as applicable; hiding controls in the UI is not sufficient.
- Developer: manage platform-wide defaults and permitted global settings.
- Authorised head-office role: manage centrally approved institution settings within assigned authority.
- Branch administrator: manage only the branch-specific fields explicitly granted to that role.
- Staff/teacher: read approved branding for display/printing; no settings changes unless explicitly permitted.
- All changes: record actor, branch, timestamp, changed field names and before/after values where safe. Do not log secrets or sensitive asset contents.

Use the actual role names and permission model already defined in the repository; do not create conflicting parallel role names or bypass current approval boundaries.

### 4.4 Document integration
Integrate customization incrementally into existing renderers for:
- Fee receipts and payment receipts.
- Report cards and academic documents.
- Transfer/bonafide certificates and ID cards.
- Notices, letters and other supported templates.

For each renderer, confirm branch context, safe fallback, print/PDF output and historical-document behavior. Keep financial calculations and accounting data untouched.

## 5. Security and data integrity
- Preserve Firebase Authentication, existing 2FA, role checks and branch isolation.
- Never trust a client-provided branchId without verifying the signed-in user's access on the server.
- Follow the repository's existing server-side access patterns and least-privilege Firestore/storage rules.
- No public reads of student records to make exports work.
- Avoid broad Firestore rule changes; add narrowly scoped access only after reviewing existing rules and tests.
- Do not modify financial ledgers, receipts, salary, payment gateway or accounting workflows as part of these features.
- Do not log full student rows or generated CSV contents.
- Add audit events for exports and configuration changes.

## 6. Testing plan

### UDISE+ tests
- Unit tests for each mapping and validation rule using the official versioned specification.
- CSV tests for column order, encoding, quoting, date formats, leading-zero codes and formula-injection protection.
- Existing student data is reused; export creates no duplicate student records.
- Empty, incomplete, invalid and duplicate student datasets produce clear validation results.
- Branch A user cannot preview, validate, export or download Branch B data.
- Academic-year selection includes only records eligible for that cycle.
- Large school datasets export without browser freezes or timeouts.
- Export history captures metadata but not the full sensitive payload.
- Manual upload compatibility verified against the official template in a controlled test; no portal submission automation.

### Customization tests
- Branch A logo/theme change does not affect Branch B.
- Unauthorized users cannot update configuration through direct API/Firestore calls.
- Invalid or unavailable logo falls back safely.
- Existing receipts, report cards and certificates still render with defaults and branch overrides.
- Historical issued documents remain stable according to the chosen snapshot/version policy.
- Responsive layout, keyboard navigation, contrast and print/PDF output are checked.
- Reset-to-default cannot delete or modify another branch's settings.

### Regression and release checks
- Run lint, type-check, unit tests and relevant integration tests.
- Test roles and branch isolation with at least two test branches.
- Inspect Firestore/storage rules and server-side authorization.
- Deploy to preview/staging first; review logs and exports with synthetic data.
- Obtain school-side confirmation of the official UDISE+ specification and sample export before production enablement.
- Release behind feature flags or controlled permissions if supported by the existing app.
- Document rollback steps and avoid destructive migrations.

## 7. Suggested delivery sequence

1. **Audit and specification confirmation:** map current code, permissions, schemas and official UDISE+ templates.
2. **Shared data access and tests:** create/reuse safe branch-scoped readers and test fixtures.
3. **UDISE+ MVP:** preview → validate → correct → export → audit history.
4. **Customization MVP:** branch identity/logo/theme → preview → save → audit.
5. **Document integration:** add branding to existing document renderers one by one.
6. **Security/regression testing:** role isolation, cross-branch tests, export safety and document output.
7. **Staged release:** staging sign-off, controlled production rollout and monitoring.

Do not treat the two features as complete until their acceptance tests pass. The plan itself does not certify current functionality or official UDISE+ compliance.
