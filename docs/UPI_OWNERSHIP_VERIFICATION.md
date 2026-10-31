# SGPC Ledger — UPI Ownership Verification

## Behaviour

- Branch Admins can submit a UPI ID only for a Tally-imported bank ledger in their own branch.
- The central Auditor/Admin must first confirm the account number, IFSC and account-holder name. Branch Admins cannot self-certify or edit this trusted bank identity.
- A UPI ID remains disabled while provider verification is pending.
- Activation requires all of the following from the provider response:
  - VPA is active.
  - Provider-returned registered beneficiary name exactly matches the centrally confirmed bank account-holder name.
- Changing the bank account number, IFSC, or confirmed account-holder name invalidates the UPI verification.
- RazorpayX VPA validation confirms VPA activity and the bank-registered beneficiary name; it does not expose the VPA's underlying bank account number/IFSC. SGPC Ledger therefore records `name_matched`, not exact account-number linkage.
- Dynamic fee QR and public payment-account endpoints only resolve active, beneficiary-name-matched verified Management Accounts.
- Direct UPI writes through legacy bank-account editing and legacy UPI registration endpoints are rejected.

## Provider adapter currently implemented

The first adapter uses RazorpayX Fund Account Validation:

- `POST https://api.razorpay.com/v1/fund_accounts/validations`
- `GET https://api.razorpay.com/v1/fund_accounts/validations/{validation_id}`

Required server-only environment variables:

- `RAZORPAYX_KEY_ID`
- `RAZORPAYX_KEY_SECRET`
- `RAZORPAYX_SOURCE_ACCOUNT_NUMBER`

The last variable is RazorpayX's **Customer Identifier / source account number required by its API**, not the school's beneficiary account number. Never expose these variables to the browser.

## RazorpayX account prerequisites

Razorpay's current documentation states that Fund Account Validation is live-only, requires IP allowlisting, and is available only for eligible RazorpayX Lite accounts. Confirm account eligibility and the current product availability with Razorpay before enabling production verification. The validation operation may incur provider charges and can remain pending while the bank responds.

If the RazorpayX account cannot be used, do not replace this check with a simple VPA syntax check, a normal payment-gateway key, or a user-entered beneficiary name. Implement another authorised provider adapter that returns the active VPA's bank-registered beneficiary name. If a provider also supports exact underlying account linkage, record that as stronger evidence separately.

## Deployment checklist

1. Have the central Auditor/Admin confirm each Tally-linked bank account's account number, IFSC and account-holder name.
2. Obtain RazorpayX eligibility and production API credentials.
3. Allowlist the actual outbound IP used by the deployed verification service.
4. Add the three environment variables to the production deployment's server environment.
5. Deploy the application.
6. Verify with a controlled institutional bank account and UPI ID.
7. Confirm inactive VPAs and beneficiary-name mismatches are rejected.
8. Confirm QR generation returns HTTP 422 when the branch has no beneficiary-name-matched verified UPI destination.
9. Review audit logs for pending, verified and rejected attempts.

## Safety

- Never store API secrets in Firestore or client-side variables.
- Never request or store a UPI PIN or OTP.
- Never mark an account verified based on a successful HTTP response alone; inspect the provider validation status and result fields.
- Never activate a UPI unless the provider confirms that the VPA is active and its registered beneficiary name matches the centrally verified bank account-holder name.
