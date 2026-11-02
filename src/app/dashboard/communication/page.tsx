import { Metadata } from 'next';
import { CommunicationHub } from '@/components/communication/communication-hub';

export const metadata: Metadata = {
  title: 'Communication, Messages, Feedback & Duty Orders | SGPC Institutional Ledger',
  description: 'Centralized institutional communication suite integrating automated messaging, staff feedback, surveys, permission orders, and official duty rosters.',
};

export const dynamic = 'force-dynamic';

export default function CommunicationPage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6">
      <CommunicationHub />
    </div>
  );
}

