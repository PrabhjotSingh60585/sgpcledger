import { Suspense } from 'react';
import { StaffManagementHub } from '@/components/staff/staff-management-hub';
import { Loader2 } from 'lucide-react';

export const metadata = {
  title: 'Staff Management & HR Hub | SGPC Institutional Ledger',
  description: 'Manage staff dossiers, verification, non-teaching duties, recruitment, service books, and workforce administration.',
};

export default function StaffDocumentsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-96 w-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <StaffManagementHub />
    </Suspense>
  );
}
