import type { Metadata } from 'next';
import { InfrastructureClient } from './infrastructure-client';
import { ModulePublishButton } from '@/components/website-cms/publish-to-website-button';

export const metadata: Metadata = {
  title: 'Infrastructure Management | SGPC Ledger',
  description: 'Institutional property, facilities, safety, compliance and maintenance registers.',
};

export default function InfrastructurePage() {
  return (
    <div className="space-y-3">
      <div className="flex justify-end px-4 pt-3 md:px-8">
        <ModulePublishButton module="infrastructure" label="Publish Facility Update" />
      </div>
      <InfrastructureClient />
    </div>
  );
}
