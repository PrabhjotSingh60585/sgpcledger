import { Metadata } from 'next';
import { LibraryHub } from '@/components/library/library-hub';

export const metadata: Metadata = {
  title: 'Central Library & Circulation | SGPC Ledger',
  description: 'Manage library catalogue, accession registers, book issue and returns, and late return penalties.',
};

export const dynamic = 'force-dynamic';

export default function LibraryPage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 pb-12">
      <LibraryHub />
    </div>
  );
}
