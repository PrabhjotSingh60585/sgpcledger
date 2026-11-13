# SGPC Ledger Gmail Intelligence Setup

This feature adds server-managed Gmail banking, payment matching, and inward/outward Dak ingestion. All records are institution/branch scoped and accessed through authenticated server routes.

## Vercel environment variables

Required OAuth credentials are the Google client ID and client secret. The dedicated Gmail token-encryption and OAuth-state secrets below are recommended; the server can derive purpose-separated fallback keys from `NEXTAUTH_SECRET` or the OAuth client secret.

Set these for Production (and Preview if you test there):

- `GMAIL_CLIENT_ID`: Google OAuth web application client ID.
- `GMAIL_CLIENT_SECRET`: matching Google OAuth client secret.
- `GMAIL_REDIRECT_URI`: exact callback URL registered in Google Cloud, e.g. `https://www.sgpcledger.org/api/gmail/oauth/callback`.
- `GMAIL_TOKEN_ENCRYPTION_KEY`: recommended dedicated random secret, at least 32 characters. Used for AES-256-GCM refresh-token encryption.
- `GMAIL_OAUTH_STATE_SECRET`: recommended separate random secret, at least 32 characters. Signs and validates OAuth state.
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`: Firebase Storage bucket name, normally `<project-id>.firebasestorage.app` or the bucket shown in Firebase settings.
- `GOOGLE_CLOUD_VISION_API_KEY`: optional server-only key for image OCR and asynchronous PDF OCR.
- `GMAIL_DAK_ALLOWED_SENDERS`: optional comma-separated fallback list of approved Head Office / auction sender addresses or domains. Branch-specific sender settings in the Gmail Dak desk are preferred.
- `GMAIL_BANK_APPROVED_SENDERS`: optional comma-separated exact bank sender emails or bank domains to extend the built-in bank sender allowlist.

Do not reuse SMTP app passwords as Gmail API OAuth credentials. Do not place any of these secrets in `NEXT_PUBLIC_*` variables or commit real values to the repository.

The dedicated Gmail secrets are recommended. If they are omitted, the server derives separate keys from `NEXTAUTH_SECRET`, or from the Google OAuth client secret when `NEXTAUTH_SECRET` is unavailable. These fallback keys are purpose-separated and remain stable across server instances. Prefer dedicated secrets for independent rotation. If `GMAIL_TOKEN_ENCRYPTION_KEY` is rotated, existing encrypted refresh tokens cannot be decrypted; reconnect affected Gmail accounts or perform a controlled token migration first.

## Google Cloud configuration

1. Enable the Gmail API in the Google Cloud project.
2. Configure the OAuth consent screen and add the institution's authorised Gmail users.
3. Create an OAuth 2.0 Web application credential.
4. Add the exact value of `GMAIL_REDIRECT_URI` to Authorised redirect URIs.
5. Request the Gmail read-only scope for bank/Dak reading and Gmail send scope only when the Communication Hub is used.
6. If OCR is required, enable Cloud Vision API and create a server-side API key restricted to the Vision API.

## Firebase configuration

- Firebase Admin credentials must be configured in Vercel.
- The Admin service account must have Firestore and Storage access.
- Set the Storage bucket environment variable.
- Deploy the updated Firestore and Storage rules. Gmail OAuth tokens, bank email records, Dak records, audit logs and original Dak attachments are server-only; the browser cannot read or write them directly.

## First-time setup in SGPC Ledger

1. Open Gmail Connection Centre and connect the institution's bank-registered mailbox through Google OAuth.
2. Confirm the connection shows Connected and has a refresh token.
3. Open Dispatch → Gmail Dak Intelligence.
4. Add the exact Head Office and auction sender email addresses or trusted domains to the branch sender allowlist.
5. Select an inclusive From/To date range and sync Inward Dak. Outward Dak searches the Sent folder using the same date range.
6. Review each document's sender, letter number/date, category, purpose, urgency and original attachments before registering it.
7. In Account Management → Bank Email Reconciliation Desk, choose the required date range and sync bank alerts.

## Payment confirmation safety

- Bank emails are imported as evidence/candidates, not as a trusted payment gateway webhook.
- Exact UTR + amount + branch matches are identified against pending `online_fee_payments` sessions. Unique amount-only matches are suggestions only.
- An accountant must independently verify the actual bank statement, explicitly confirm the match, and complete accounting two-factor verification before an official student receipt is issued.
- Receipt creation is idempotent. The existing verified-fee accounting engine is then invoked; missing branch bank-clearing or fee-head mappings create an accounting exception rather than an invented ledger account.
- A generic bank transaction can only post through the authoritative accounting journal, with explicit debit/credit accounts, two-factor verification and locked-period validation.
- Failed, pending, debit-only, ambiguous, duplicate or unapproved-sender messages must never generate receipts.

## Document processing

- Original PDF, JPEG and PNG attachments are saved privately in Firebase Storage.
- Image OCR is performed when Vision API is configured.
- PDF OCR is submitted as an asynchronous Vision operation and its status/text is refreshed when Dak records are loaded.
- Extracted letter dates, references, categories and purposes are suggestions. Users must review them before registering inward or outward correspondence.
- Inward registration creates an entry in the existing Receipt Dak register; outward registration creates an entry in the existing Dispatch register. The Gmail source record retains the linked register number and original attachment reference.

## Date-range behaviour

- Bank transaction inbox and Gmail bank sync use inclusive transaction-date From/To filters.
- BRS summaries use the selected financial year (April–March).
- Inward and outward Dak use the inclusive Gmail message date range.
- Gmail Communication Hub uses the same inclusive date range in Gmail search.
- The date range is applied on the server as well as in the UI.

## Deployment and verification checklist

- [ ] Set all required Vercel environment variables in the relevant environments.
- [ ] Verify Google OAuth redirect URI exactly matches the Vercel domain.
- [ ] Enable Gmail API and Cloud Vision API if OCR is required.
- [ ] Confirm Firebase Admin can access Firestore and the configured Storage bucket.
- [ ] Deploy Firestore and Storage rules.
- [ ] Connect one test institution mailbox and verify token persistence after a cold server restart.
- [ ] Test bank sender allowlist with approved and unapproved sender addresses.
- [ ] Test duplicate Gmail messages, duplicate UTRs, amount mismatch, branch mismatch, failed/pending payment and ambiguous same-amount sessions.
- [ ] Test a bank-confirmed receipt with accounting mappings configured and again with mappings deliberately missing.
- [ ] Test locked accounting periods and users without completed 2FA.
- [ ] Test PDF and image attachment storage, OCR, signed preview URLs, inward registration and outward registration.
- [ ] Run the repository's typecheck, lint, unit tests and production build before merging and deploying.

No production build or Vercel deployment is asserted by this implementation branch. Merge only after the verification checklist passes in CI/staging.

## Sync diagnostics (per-message skip reasons)

`POST /api/gmail/diagnostics` (or `GET` with the same parameters in the query string) reads a real mailbox and reports, for each message, whether the bank or Dak sync would import it, treat it as a duplicate, or skip it — with the exact reason code.

Parameters:

- `branchId` (required): institution/branch that owns the Gmail connection.
- `startDate`, `endDate` (required): inclusive `YYYY-MM-DD` range.
- `connectionId` (optional): defaults to the institution's connected Banking or Banking + Communication mailbox.
- `directions` (optional): `BANK`, `INWARD`, `OUTWARD` — comma separated for GET, array for POST; defaults to all three.
- `maxResults` (optional): messages scanned per direction, 1–100, default 25.
- `attachmentsOnly` (optional): mirrors the Dak desk toggle so "skipped: no attachment" is reported truthfully.

Authentication uses the normal Firebase ID token (`Authorization: Bearer <token>`) and the caller must belong to the requested branch. The endpoint only reads: it never writes Firestore records, Dak entries or mailbox state.

Reason codes: `READY`, `DUPLICATE_MESSAGE`, `UNAPPROVED_SENDER`, `NO_AMOUNT`, `NO_TRANSACTION_TYPE`, `OUTSIDE_DATE_RANGE`, `NO_APPROVED_SENDERS`, `NO_ATTACHMENT`, `NO_SUPPORTED_ATTACHMENT`, `READ_ERROR`, `MAILBOX_QUERY_FAILED`.

The scan intentionally lists a wider set of mail than the syncs (no sender or keyword filters), so unapproved senders and unparsable alerts surface as explicit reasons instead of silently missing mail.
