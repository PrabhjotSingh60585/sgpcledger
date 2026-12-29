import { Metadata } from 'next';
import { LibraryHub } from '@/components/library/library-hub';
import { ModulePublishButton } from '@/components/website-cms/publish-to-website-button';

export const metadata: Metadata = {
  title: 'Central Library & Circulation | SGPC Ledger',
  description: 'Manage library catalogue, accession registers, book issue and returns, and late return penalties.',
};

export const dynamic = 'force-dynamic';

export default function LibraryPage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-4 pb-12">
      <div className="flex justify-end px-4 pt-3 md:px-6">
        <ModulePublishButton module="library" label="Publish Library Update" />
      </div>
      <LibraryHub />
    </div>
  );
}
