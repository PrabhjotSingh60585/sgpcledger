import { Metadata } from 'next';
import { CommunicationHub } from '@/components/communication/communication-hub';

export const metadata: Metadata = {
  title: 'SMS, Email & Messaging | SGPC Ledger',
  description: 'Manage automated SMS broadcasts, email announcements, student & staff birthday greetings, and queue delivery reports.',
};

export const dynamic = 'force-dynamic';

export default function MessagingPage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 pb-12">
      <CommunicationHub defaultInitialTab="messages" />
    </div>
  );
}
