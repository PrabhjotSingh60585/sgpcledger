/**
 * SGPC Ledger 6.0 — Live Staging Playwright E2E Spec Template
 *
 * Requires dedicated non-production staging environment & credentials:
 *   SGPC_STAGING_URL, DEMO_BRANCH_EMAIL, DEMO_BRANCH_PASSWORD,
 *   DEMO_PRINCIPAL_EMAIL, DEMO_PRINCIPAL_PASSWORD,
 *   DEMO_AUDITOR_EMAIL, DEMO_AUDITOR_PASSWORD,
 *   DEMO_SECRETARY_EMAIL, DEMO_SECRETARY_PASSWORD
 *
 * Never point this spec at production institutional data.
 */
export const LIVE_STAGING_PORTAL_SMOKE_PLAN = [
  { portal: 'Branch', loginPath: '/login/branch', homePath: '/dashboard', create: 'DEMO_BILL_002 (₹5,000)' },
  { portal: 'Principal', loginPath: '/login/branch', homePath: '/dashboard/approvals', action: 'APPROVE' },
  { portal: 'Auditor', loginPath: '/login/admin', homePath: '/dashboard/auditor', action: 'APPROVE' },
  { portal: 'Secretary Education', loginPath: '/login/admin', homePath: '/dashboard/approvals', action: 'APPROVE' },
  { portal: 'Branch', loginPath: '/login/branch', homePath: '/dashboard/approvals', verify: 'Finally Approved + audit trail' },
];
