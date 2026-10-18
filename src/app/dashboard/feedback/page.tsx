import { Metadata } from 'next';
import { FeedbackGrievanceClient } from './feedback-grievance-client';

export const metadata: Metadata = {
  title: 'Staff Feedback & Grievance Terminal | SGPC Institutional Ledger',
  description: 'Submit confidential staff grievances, administrative feedback, and workplace inquiries with resolution tracking and email dispatch.',
};

export default function FeedbackGrievancePage() {
  return <FeedbackGrievanceClient />;
}
