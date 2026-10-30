# SGPC Ledger Universal POS Integration

## Objective
Provide one provider-neutral payment engine for SGPC Ledger web and Electron clients. Provider-specific adapters are isolated behind `PosProviderAdapter`. HDFC, SBI, ICICI, Pine Labs and other providers can be added without changing fee collection or accounting.

## Implemented foundation
- POS Device Management screen at `/dashboard/pos`, linked from the Banking Hub.
- Authenticated branch-scoped device registry APIs and payment-intent listing/creation APIs.
- Electron preload bridge with context isolation and an allow-listed, read-only bridge-status IPC method; the renderer cannot access arbitrary IPC.
- POS safety tests runnable with `npm run test:pos`.
- Shared device, payment, provider and result contracts in `src/lib/pos/types.ts`.
- Runtime provider registry in `src/lib/pos/registry.ts`.
- Firestore payment-order creation with idempotency in `src/lib/pos/payment-engine.ts`.
- Strict state transitions and branch/device validation.
- SUCCESS is rejected unless the provider result is independently verified.
- Transport exceptions become UNKNOWN, not FAILED; the system must inquire about the original transaction before another charge.
- POS engine deliberately does not create fee receipts. The existing verified-fee receipt/accounting pipeline remains the only place to post money.

## Provider adapter requirements
Each adapter must:
1. Use a bank/manufacturer-issued SDK, ECR specification or approved API.
2. Declare supported connection types and capabilities accurately.
3. Never store PAN, CVV, PIN, track data or terminal secrets in Firestore.
4. Return SUCCESS only after authenticated provider verification (signed callback or authenticated status inquiry).
5. Support inquiry/reconciliation for uncertain outcomes wherever the provider exposes it.
6. Return NOT_SUPPORTED at the application boundary for unsupported operations; never simulate a successful transaction.
7. Implement provider-specific timeout, cancellation, reversal and refund semantics.

## Device connection types
- ANDROID_SDK / APP_TO_APP
- LAN_ECR / WIFI_ECR
- USB / SERIAL
- CLOUD_API
- MANUAL (controlled fallback requiring independent transaction evidence and authorized review)

A connection type is a capability label, not an assertion that every POS device supports it. No port scanning, undocumented packet formats, or generic TCP command transmission is permitted.

## Security and deployment gates
Before exposing device registration or payment initiation endpoints, integrate with SGPC's existing server-side staff authentication and branch RBAC. Never trust branchId, amount, studentId, deviceId, providerId or status supplied by the browser. Load device and student records server-side and recompute the payable amount and fee-head allocation using the existing fee validation service.

Use server-only HDFC credentials from environment/secret management. Keep the Electron bridge on an authenticated outbound channel; do not expose an unauthenticated LAN HTTP endpoint. Pair each bridge to a branch/device, rotate credentials, log device heartbeat and revoke lost devices.

## Firestore collections
- `pos_devices`: branch-bound device registration and non-secret configuration.
- `pos_payment_orders`: immutable identity and evolving status for each payment attempt.
- `pos_transactions`: provider references and verification evidence metadata.
- `pos_settlements`: settlement batches and bank credits.
- `pos_refunds`: refund/reversal workflow.
- `pos_audit_logs`: actor, branch, device and state changes.

## Required next steps for production
1. Obtain HDFC Android Smart POS model, MID/TID, ECR/SDK documentation, sandbox credentials and certification requirements. The current Electron bridge reports host availability only; it does not yet send terminal commands.
2. Implement and test the HDFC adapter against the approved SDK/protocol.
3. Implement additional provider adapters only when their official integration documents are available.
4. Add authenticated Next.js routes and UI using existing staff authentication/RBAC.
5. Pair the Electron bridge and deliver an authenticated command/result channel.
6. Connect verified HDFC success to the existing atomic fee receipt and `recordVerifiedFeeAccountingEvent` workflow, with one idempotency key across payment and receipt.
7. Implement settlement import and reconciliation; test timeout, duplicate callback, reversal, refund, branch isolation and concurrent cashier scenarios.

## Important limitation
This change establishes the shared engine and safety contracts. It does not claim that a physical terminal is already connected or that HDFC has enabled ECR/API access. Live card initiation remains disabled until HDFC supplies and approves the exact terminal interface.
