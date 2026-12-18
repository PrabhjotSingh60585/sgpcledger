'use client';

import { FeesHub } from '@/components/fees/fees-hub';
import { AdminFeeApprovalCentre } from '@/components/fees/admin-fee-approval-centre';
import { useData } from '@/context/data-context';
import { resolvePortalId } from '@/lib/portal-registry';

export const dynamic = 'force-dynamic';

export default function FeeManagementPage() {
  const { currentUserRole, currentUserProfile, isProfileLoading } = useData();
  const portal = resolvePortalId(currentUserRole, currentUserProfile?.role);
  if (isProfileLoading || !portal) return <p role="status">Checking access…</p>;
  return portal === 'auditor' || portal === 'developer' ? <AdminFeeApprovalCentre /> : <FeesHub />;
}
