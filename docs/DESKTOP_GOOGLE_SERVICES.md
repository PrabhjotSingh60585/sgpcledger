# Desktop 6.0 — Google services repair

The desktop's local Next server now forwards reviewed online integration routes to the canonical hosted ERP over HTTPS. Web deployments retain their existing handlers. Firebase ID tokens are passed to the hosted route for its normal permission checks; never install production service-account keys or Google client secrets in the MSI.

## Deployment order

1. Deploy this change to the hosted ERP first; verify the canonical `https://www.sgpcledger.org` API accepts authenticated requests without a redirect. Configure the existing hosted Gmail client ID, client secret, token encryption key, state signing secret and Firebase Admin credentials using server-side environment settings. Keep the Google callback registered at `https://www.sgpcledger.org/api/gmail/oauth/callback`.
2. Build the 6.0 desktop MSI and OTA patch using the normal release pipeline. Keep the checked-in SMTP template empty. Do not package environment files or service-account JSON.
3. In an installed Windows build, sign in to the ERP and complete 2FA. Connect Google from the Gmail connection centre. Complete consent in the default system browser; return to the desktop to refresh account status.
4. Test the same existing institutional account on web and desktop. Confirm Gmail read/send, bank sync, DAK, Drive list/upload, Sheets salary import/export, Forms create/sync, and SMTP status/test. Test a denied role, a different institution, expired/revoked consent, and offline mode. Verify a real message in the recipient mailbox before considering delivery validated. No automatic retry of a failed/ambiguous desktop write or send.
5. Verify that existing offline accounting/biometric features are unaffected. Root SMTP diagnostics from desktop describe the hosted gateway, not the local machine.

## Coverage and limits

The broker covers the explicitly allowlisted API routes in `src/lib/desktop-google-broker.ts`. Legacy Firebase Google popups in the desktop receipt dialog now lead to the institutional OAuth connection centre rather than replacing the signed-in ERP identity. Older direct Google access-token/Calendar server actions and other non-broker legacy integrations require a separate migration to scoped authenticated API endpoints; do not claim they are covered. Actual Google Workspace scope approval, Gmail delivery, Windows MSI and hosted production configuration must be verified in deployment.

Run `node --test scripts/desktop-google-broker.test.mjs` and the normal typecheck/build and installed Windows end-to-end suite before shipping.
