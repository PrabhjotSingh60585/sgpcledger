
'use client';

import * as React from 'react';
import { BillManagementClient } from './bill-management-client';
import { AdminBillApprovalCentre } from '@/components/bill-management/admin-bill-approval-centre';
import { useData } from '@/context/data-context';

export default function BillManagementPage() {
  const { currentUserRole, currentUserProfile } = useData();
  const role = String(currentUserProfile?.role || currentUserRole || '').toLowerCase();
  const isAuditor = role === 'admin' || role === 'superadmin' || role === 'super-admin' || role === 'auditor';
  const isBranch = role === 'branch' || role === 'branch_manager';

  return (
    <div className="w-full space-y-4">
      {isAuditor && !isBranch ? <AdminBillApprovalCentre /> : <BillManagementClient />}
    </div>
  );
}

    