'use client';

import * as React from 'react';
import AttendanceTab from '@/app/dashboard/salary/attendance-tab';

export const dynamic = 'force-dynamic';

export default function BiometricAttendancePage() {
  return (
    <div className="w-full space-y-6">
      <AttendanceTab />
    </div>
  );
}
