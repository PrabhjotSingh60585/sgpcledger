import { Suspense } from 'react';
import { AcademicCommandCentre } from '@/components/academics/academic-command-centre';
import { AcademicPortalGuard } from '@/components/academics/academic-portal-guard';
import { Loader2 } from 'lucide-react';

export const metadata = {
  title: 'Academic Management | SGPC Institutional Ledger',
  description: 'Manage teaching assignments, workload, class timetables, and relief substitutions across SGPC colleges and schools.',
};

export default function AcademicManagementPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-96 w-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <AcademicPortalGuard>
        <AcademicCommandCentre />
      </AcademicPortalGuard>
    </Suspense>
  );
}

