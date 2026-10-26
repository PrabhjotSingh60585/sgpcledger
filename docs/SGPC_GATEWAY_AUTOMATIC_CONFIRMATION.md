# SGPC Gateway automatic payment confirmation

## Payment methods

- **SGPC Gateway / UPI intent:** creates a pending `online_fee_payments` session before opening the UPI app. The page listens for server-side bank verification and only then displays the official receipt.
- **Direct Bank / UPI:** submitting a UTR or screenshot creates/updates a pending session. A typed UTR or screenshot is not proof of credit. The UTR is matched against a trusted bank-credit observation before a receipt is issued.
- **Cards & NetBanking (Razorpay):** receipt generation follows the server-side Razorpay signature verification endpoint.

## Required bank webhook configuration

The endpoint `POST /api/coupi/bank-webhook` accepts automated bank credit notifications only when they include the shared secret in the `x-bank-webhook-secret` request header (or `Authorization: Bearer <secret>`). Set `BANK_WEBHOOK_SECRET` in the production server environment and configure the bank-notification integration to send the same secret. Do not put this secret in client-side code or expose it in a public URL.

Without the secret, bank notifications return a configuration/authentication error and cannot mark a payment as verified. This prevents forged requests from generating official fee receipts.

## Verification behavior

- Amount and branch must match the pending payment session.
- Duplicate webhook delivery is handled idempotently using the existing payment/receipt link.
- Ambiguous same-amount credits remain unmatched for reconciliation; the system does not guess a student.
- Only verified payments display the printable official fee slip.
