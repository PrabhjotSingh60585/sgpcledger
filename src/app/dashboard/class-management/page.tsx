'use client';

import { AcademicManagementHub } from '@/components/academics/academic-management-hub';

export const dynamic = 'force-dynamic';

export default function ClassManagementPage() {
  return <AcademicManagementHub defaultTab="classes" />;
}
