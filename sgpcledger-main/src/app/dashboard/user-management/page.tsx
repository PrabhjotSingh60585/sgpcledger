
'use client';

import * as React from 'react';
import { UserManagementClient } from './user-management-client';

export default function UserManagementPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight md:text-4xl text-foreground">
            User Permissions
          </h1>
          <p className="text-xs md:text-sm font-medium text-muted-foreground mt-1">
            Institutional Access Control, Staff Onboarding & Granular Duty Clearances
          </p>
        </div>
      </div>
      <UserManagementClient />
    </div>
  );
}
