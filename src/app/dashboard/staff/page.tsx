import { Suspense } from 'react';
import { StaffManagementHub } from '@/components/staff/staff-management-hub';
import { ModulePublishButton } from '@/components/website-cms/publish-to-website-button';
import { Loader2 } from 'lucide-react';

export const metadata = {
  title: 'Staff Management | SGPC Ledger',
  description: 'Manage staff dossiers, verification, non-teaching duties, recruitment, service books, and workforce administration.',
};

export default function StaffPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-96 w-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <div className="space-y-3">
        <div className="flex justify-end px-4 pt-3 md:px-6">
          <ModulePublishButton module="staff" label="Publish Faculty Profile" />
        </div>
        <StaffManagementHub />
      </div>
    </Suspense>
  );
}

