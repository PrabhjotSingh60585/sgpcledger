import { Metadata } from 'next';
import { Suspense } from 'react';
import { GoogleIntegrationsSuite } from '@/components/integrations/google-integrations-suite';

export const metadata: Metadata = {
  title: 'Google Integration Suite | SGPC Ledger',
  description: 'Unified Google Workspace integration centre: Gmail, Google Drive Storage, Google Forms, Calendar, Tasks, Docs & Notes.',
};

export const dynamic = 'force-dynamic';

export default function GoogleIntegrationsPage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 pb-12">
      <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading Google Integration Suite...</div>}>
        <GoogleIntegrationsSuite />
      </Suspense>
    </div>
  );
}
