import { Metadata } from 'next';
import { Suspense } from 'react';
import { UserManualClient } from './user-manual-client';

export const metadata: Metadata = {
  title: 'Enterprise User Operations Manual | SGPC Ledger',
  description: 'Official Standard Operating Procedures (SOP), role-based workflows, financial controls, fee bureau, budget matrix, and real application screenshot guides.',
};

export const dynamic = 'force-dynamic';

export default function UserManualPage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 pb-12">
      <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading User Operations Manual...</div>}>
        <UserManualClient />
      </Suspense>
    </div>
  );
}

