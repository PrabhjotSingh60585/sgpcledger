import { Metadata } from 'next';
import { CommunicationHub } from '@/components/communication/communication-hub';

export const metadata: Metadata = {
  title: 'Staff Feedback & Grievance Terminal | SGPC Institutional Ledger',
  description: 'Submit confidential staff grievances, administrative feedback, and workplace inquiries with resolution tracking and email dispatch.',
};

export const dynamic = 'force-dynamic';

export default function FeedbackGrievancePage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 pb-12">
      <CommunicationHub defaultInitialTab="feedback" />
    </div>
  );
}
