# Google Forms integration

## What this integration does

SGPC Ledger's Surveys & Forms builder can create and update Google Forms using the institution's existing Google OAuth connection. The existing `surveys` and `survey_responses` collections remain intact. Google-linked form metadata is stored on the corresponding `surveys/{surveyId}` document, and synchronized Google submissions are stored separately in `form_responses`.

## One-time Google Cloud setup

1. Enable **Google Forms API** in the Google Cloud project used by the existing SGPC Gmail OAuth client.
2. Keep the existing OAuth client ID, client secret, redirect URI, token encryption key, and state-signing secret. Do not create a second OAuth client for this feature.
3. The OAuth consent flow adds these scopes incrementally:
   - `https://www.googleapis.com/auth/forms.body`
   - `https://www.googleapis.com/auth/forms.responses.readonly`
4. An authorized Head Office administrator opens **Surveys & Forms → Google Forms Integration → Connect existing Google account** and approves the additional scopes once.
5. Confirm the integration card reports the expected institutional Google account as connected.

The callback remains the existing `/api/gmail/oauth/callback`; successful Forms authorization returns to `/dashboard/surveys`.

## Supported builder mapping

| SGPC question | Google Forms representation |
|---|---|
| Short text | Short answer |
| Paragraph | Paragraph |
| Number | Short answer (numeric validation is not exposed by this mapping yet) |
| Date | Date |
| Yes/No | Multiple choice |
| Radio | Multiple choice |
| Dropdown | Dropdown |
| Checkbox | Checkboxes |
| File upload | Document-reference short answer; actual files continue through SGPC's attachment workflow |

The Google Forms API explicitly does not support creating native file-upload questions. SGPC preserves those questions as document-reference fields and retains its secure attachment workflow for actual file transfer. Number fields currently map to short-answer text inputs because numeric validation is not exposed by the current SGPC-to-Forms mapping.

The Google Forms editor link opens the native Google editor for Google-native settings and advanced form features. SGPC's builder owns institutional metadata (branch audience, deadline, category, repeat schedule, and mapped questions). Native Google editor items and settings are preserved when SGPC-managed questions are edited; Google-only changes are not imported into SGPC's institutional metadata.

Google-native sections/page breaks, images, videos, question groups, ratings, email collection, and quiz settings can be configured in the linked Google Forms editor. The SGPC integration preserves those native items/settings when it updates the SGPC-managed question set. The Google Forms API does not currently expose file-upload question creation, so SGPC file questions remain document-reference prompts with actual uploads handled by the SGPC attachment workflow.

## Response synchronization and identity

Use **Sync responses** on a Google-linked form to retrieve responses from the Forms API. The sync is idempotent by SGPC survey ID and Google response ID and stores raw response data in `form_responses`.

A respondent-entered branch value is not trusted as proof of branch identity. Newly synchronized records are marked `branchVerificationStatus: unverified` and `verifiedBranchId: null`. Head Office can assign a response to a real branch from the branch register; only then is it included in the verified branch response matrix. Do not use unverified records for branch compliance or accountability totals. Response sync is idempotent by Google response ID and uses pagination.

## Historical data safety

- Existing `surveys` and `survey_responses` documents are not deleted or bulk rewritten.
- Legacy surveys without Google metadata continue to load through the existing Surveys store.
- New Google Forms metadata is additive.
- Google responses are stored in a separate collection to avoid collisions with legacy response IDs.
- Before production rollout, back up Firestore and verify the historic survey/response counts.

## API routes added

- `GET /api/forms/google/status?branchId=central`
- `POST /api/forms/google/create`
- `POST /api/forms/google/update`
- `POST /api/forms/google/sync`
- `POST /api/forms/google/response-state` (close/reopen responses)
- `GET /api/forms/google/responses?branchId=central&surveyId=...`
- `POST /api/forms/google/verify-response` (Head Office branch identity verification)

All routes require a Firebase ID token and enforce the existing Gmail branch authorization helper. Google refresh tokens remain encrypted in the existing `gmail_tokens` collection and are never returned to the browser.

## Release checklist

- [ ] Google Forms API enabled in the existing Google Cloud project.
- [ ] OAuth scopes approved by the institutional account owner.
- [ ] Create, edit, publish, close and draft behavior verified against a test form.
- [ ] All supported question types verified in the Google Forms editor.
- [ ] File-upload questions confirmed to use the SGPC attachment fallback; number fields confirmed to use short-answer input without numeric validation.
- [ ] Legacy survey and response counts compared before/after rollout.
- [ ] Response synchronization tested for pagination and duplicate notifications.
- [ ] Branch identity verification workflow completed before using Google responses in official branch reports.
- [ ] Production typecheck/build and security checks pass.
