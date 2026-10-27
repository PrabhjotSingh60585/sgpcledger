import { Metadata } from 'next';
import { MessagingHub } from '@/components/messaging/messaging-hub';

export const metadata: Metadata = {
  title: 'SMS, Email & Messaging | SGPC Ledger',
  description: 'Manage automated SMS broadcasts, email announcements, student & staff birthday greetings, and queue delivery reports.',
};

export const dynamic = 'force-dynamic';

export default function MessagingPage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 pb-12">
      <MessagingHub />
    </div>
  );
}
