'use client';

import * as React from 'react';
import AttendanceTab from '@/app/dashboard/salary/attendance-tab';
import { AttendanceDeskIntegrationsBar } from '@/components/salary/attendance-desk-integrations-bar';
import { useData } from '@/context/data-context';
import { resolvePortalId } from '@/lib/portal-registry';
import { AdminAttendanceReview } from '@/components/salary/admin-attendance-review';

export const dynamic = 'force-dynamic';

export default function BiometricAttendancePage() {
  const { currentUserProfile, currentUserRole, isProfileLoading, selectedUserIdForAdmin } = useData();
  if (isProfileLoading) return <p role="status">Loading attendance…</p>;
  if (resolvePortalId(currentUserRole, currentUserProfile?.role) === 'auditor') {
    return <AdminAttendanceReview key={selectedUserIdForAdmin} />;
  }
  return (
    <div className="w-full space-y-5">
      <AttendanceDeskIntegrationsBar />
      <AttendanceTab />
    </div>
  );
}
