import { Metadata } from 'next';
import { CommunicationHub } from '@/components/communication/communication-hub';

export const metadata: Metadata = {
  title: 'Communication Hub | SGPC Ledger',
  description: 'Institutional feedback, surveys, permission orders, staff duties and DAK dispatch tracking.',
};

export const dynamic = 'force-dynamic';

export default function MessagingPage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 pb-12">
      <CommunicationHub />
    </div>
  );
}
