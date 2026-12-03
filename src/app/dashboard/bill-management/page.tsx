
'use client';

import * as React from 'react';
import { BillManagementClient } from './bill-management-client';

export default function BillManagementPage() {
  return (
    <div className="w-full space-y-4">
      <React.Suspense><BillManagementClient /></React.Suspense>
    </div>
  );
}
