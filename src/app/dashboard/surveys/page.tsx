import { Metadata } from 'next';
import { CommunicationHub } from '@/components/communication/communication-hub';

export const metadata: Metadata = {
  title: 'Surveys & Forms | Communication Module | SGPC Ledger',
  description: 'Central institutional data collection, compliance audits, infrastructure census, and forms integrated in the unified Communication Hub.',
};

export const dynamic = 'force-dynamic';

export default function SurveysPage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 pb-12">
      <CommunicationHub defaultInitialTab="surveys" />
    </div>
  );
}
