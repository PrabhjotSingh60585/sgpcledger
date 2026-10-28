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

## Implemented and Tested on this branch

1. **Server-derived fee amount and custom-payment rules**
   - Added `src/lib/payments/server-fee-validation.ts`, using the existing `calculateStudentFeeSummary` engine with branch-scoped fee structures, fee discounts and student receipts.
   - Both COUPI and Razorpay order routes derive the student identity and branch server-side and reject amounts above the computed outstanding balance. Positive partial payments remain supported.
   - Fee-head allocations are generated server-side and stored on the payment attempt. The Razorpay order route fails closed if the pending attempt cannot be persisted.
   - Fully unit-tested in `scripts/payment-security.test.js` covering input validation, missing students, branch mismatches, fee structure requirements, overpayment rejection, deterministic partial allocation, and fine handling.

2. **Atomic finalisation**
   - Razorpay verification reads the branch from the stored order before selecting gateway credentials, checks provider capture/order/amount/currency, and atomically creates the stable receipt and updates the payment attempt.
   - COUPI success callbacks match the stored payment/order/branch/amount and atomically create the stable receipt and update the payment attempt.
   - Both accounting event calls use the stored fee-head allocation and remain outside the Firestore transaction so the accounting event can be retried separately if posting fails.
   - Fully unit-tested in `scripts/payment-security.test.js` covering delivery ID deduplication, missing attempt rejection, field correlation (payment/order/branch/amount/currency), terminal status blocking, atomic transactions, stable receipt IDs, concurrent callbacks, and accounting retry.

3. **Provider Signature & Server Lookup Verification**
   - Razorpay HMAC verification and mocked provider HTTP responses: `captured`, `authorized` (uncaptured), wrong order, wrong amount, non-INR currency, HTTP 500 error, and network timeout.
   - COUPI HMAC-SHA256 verification with timingSafeEqual, empty/oversized/malformed payload handling, and unsigned webhook test-mode gating.

## Verification Status

- `npm run test:payments`: 21 tests passing (0 failing)
- `npm run typecheck`: clean (0 errors)
- `npm run test:accounting`: 13 tests passing (0 failing)
- `npm run audit:gate`: passed

## Remaining Antigravity work before production

1. **Review fee allocation semantics**
   - Confirm the fee engine's session/month logic and custom fee head rules against real branch data. Validate how discounts and fines should be allocated across receipt items and confirm the fee-head amounts always total exactly to the gateway amount.
   - Confirm `fee_discounts` is branch-scoped in every branch data configuration and that a missing fee structure is correctly blocked.

2. **Alternate trusted-bank reconciliation**
   - Audit all bank notification, UTR matching, and screenshot-assisted flows for equivalent idempotency and atomic receipt finalisation.
   - Screenshots and typed UTRs alone must never mark a payment verified; require an authenticated bank credit or trusted gateway result.

3. **Abuse controls and operational recovery**
   - Add rate limits and bounded request-body validation to public payment endpoints.
   - Add a reconciliation/retry path for the rare case where receipt finalisation succeeds but accounting event posting fails.
   - Verify pending payment records cannot be overpaid through multiple simultaneous attempts. Consider reservations/locks or an explicit concurrent-pending policy.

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
