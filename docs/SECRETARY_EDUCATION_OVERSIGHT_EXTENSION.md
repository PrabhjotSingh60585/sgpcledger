# Secretary Education Portal — Oversight Extension

## Authority model
The Secretary Education portal is an institution-level oversight and sanctioning workspace. It may review consolidated financial reports, branch-level and individual records, workflow approvals, and supporting audit history within the authenticated role's authorized scope. Visibility must not imply permission to edit source transactions, alter the ledger, bypass workflow stages, or change user roles.

## Slides added in this increment
- **Notices & Circulars**: embeds the existing institutional dispatch workflow inside the Secretary Education portal. Use it to prepare and distribute authorized notices to relevant staff/portal groups; verify recipients, approval and delivery history before dispatch.
- **Compliance & Legal Referrals**: provides a due-process checklist and a limited count of returned/rejected workflow items for review. These are review signals, not findings of fraud.
- **Branch & Individual Records**: makes the existing institutional read desk more explicit in the navigation. The existing branch selector and institutional records view remain the source for filtering.

## Required handling for suspected fraud
1. Identify the branch/account, transaction, period, source reference and responsible workflow stage.
2. Preserve the original record, attachments, and audit history. Do not erase or overwrite posted financial history.
3. Issue an authorized show-cause notice or evidence request, with a clear scope and response deadline.
4. Allow the affected staff member/branch to respond; record the reply and supporting evidence.
5. Have an authorized reviewer document a reasoned conclusion and any corrective accounting adjustment.
6. Refer substantiated cases to the competent legal, disciplinary or statutory authority. Legal proceedings, suspension, recovery or disciplinary penalties require the competent authority's lawful process and cannot be triggered solely by a dashboard flag.

## Limitations and release checks
- The compliance card is a basic review aid; it is not a forensic anomaly engine or a case-management register.
- Notices use the existing Dispatch workflow; no new mass-send bypass was added.
- Client-loaded financial values are not a substitute for server-authorized, branch-scoped reporting.
- Before production, validate dispatch permissions/recipient scopes, executive role enforcement, Firestore rules, branch/individual record access, and build/typecheck/e2e tests.
