# Fee Payment Hardening — Antigravity Handoff

Branch: `payments/security-hardening-2026-10-28`
Target: `main`
Existing draft PR: https://github.com/PrabhjotSingh60585/sgpcledger/pull/28

## Implemented in this branch

- COUPI unsigned webhook callbacks are rejected by default. Local unsigned tests require non-production mode, gateway test mode, no configured secret, and the explicit `COUPI_ALLOW_UNSIGNED_TEST_WEBHOOKS=true` opt-in.
- COUPI success callbacks must match a server-persisted payment attempt by payment ID, order ID, branch, INR currency, and exact integer-paise amount. Student/fee-head details are read from the persisted attempt rather than trusted webhook metadata. Unknown or mismatched callbacks return 409 without issuing a receipt.
- Razorpay checkout signature verification now also queries Razorpay's server API and requires the payment to be captured, associated with the same order, and denominated in INR. Provider amount/currency/status are returned to the route.
- Razorpay receipt posting requires a server-created pending order and correlates the student, branch, and expected amount with the provider-verified payment.
- Online Razorpay and COUPI receipt IDs are deterministic per provider payment/order reference to reduce duplicate receipts on concurrent retries.
- Razorpay mock mode remains non-production-only and requires explicit opt-in.
- COUPI config changes require an authenticated privileged user (see the gateway config route).
- `npm run test:payments` covers the payment security helper's mock/unsigned-webhook gating.

## Required Antigravity work before production

1. **Server-derived fee amount and custom-payment rules**
   - Reuse the same authoritative fee calculation as the student fee ledger (fee structures, approved discounts, fines, verified receipts, and applicable session/month logic).
   - Accept a custom amount only when it is positive and no greater than the student's current payable balance; preserve intentional partial payments.
   - Never use client-provided fee-head totals, branch ID, student name, admission number, or balance as the source of truth.
   - Keep current QR/UPI and screenshot-assisted UTR entry as *claims for reconciliation only*; screenshots/typed UTRs alone must not mark a payment verified.

2. **Atomic finalisation**
   - In one Firestore transaction, re-read the payment attempt, enforce a legal state transition, check the stable receipt ID, create the official receipt at most once, and update the payment attempt to verified.
   - Reject amount/order/student/branch conflicts and terminal failed/cancelled attempts. Make retry behaviour return the already-created receipt.
   - After the transaction, call `recordVerifiedFeeAccountingEvent` with server-persisted fee heads. Ensure the event is safely retryable if accounting posting fails after receipt finalisation.
   - Apply equivalent idempotency and validation to all alternate trusted-bank reconciliation paths, without turning manual UTR entry into proof of payment.

3. **Payment attempt creation**
   - Validate the student record and derive branch/admission/name server-side in both COUPI and Razorpay order routes.
   - Validate amount against the server-calculated outstanding balance and persist the exact amount in paise before the provider can report success.
   - Do not swallow pending-attempt persistence errors; do not return checkout details unless the attempt was successfully recorded.
   - Add rate limits and bounded request-body validation to public payment endpoints.

4. **Tests**
   - Unit-test amount, currency, branch, student, order and payment-ID mismatches; missing pending attempts; replayed callbacks; duplicate delivery IDs; two concurrent success callbacks; failed/expired-to-success transitions; and accounting retry.
   - Use mocked Razorpay HTTP responses for `captured`, `authorized`, wrong order, wrong amount, non-INR, 401/5xx, timeout, and malformed payload.
   - Run `npm run test:payments`, `npm run typecheck`, `npm run test:accounting`, the existing security/audit gate, and a production build. Fix failures before requesting review.

5. **Manual sandbox verification**
   - Run successful and failed payments in the gateway sandbox from web and Android.
   - Confirm one official receipt, one online payment record, and at most one accounting source event/journal entry after duplicate/retried callbacks.
   - Confirm branch isolation and that screenshots/manual UTR claims cannot issue a verified receipt.
   - Verify existing QR/UPI, custom partial payment, discounts/fines, and fee-head breakdown remain correct.

## Release safety

- Do not merge or deploy until the checks above pass and the real gateway sandbox confirms capture semantics.
- Do not add gateway secrets to source control, client bundles, or public `NEXT_PUBLIC_*` variables.
- Do not migrate to a second ledger. Continue using `online_fee_payments`, `student_receipts`, and the existing accounting source-event workflow.
- Android must call the same authenticated/server-validated Next.js endpoints; never implement payment verification in the app client.
