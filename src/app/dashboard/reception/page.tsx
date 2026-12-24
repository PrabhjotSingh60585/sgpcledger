import { Metadata } from 'next';
import { ReceptionHub } from '@/components/reception/reception-hub';

export const metadata: Metadata = {
  title: 'Reception & Front Desk | SGPC Ledger',
  description: 'Manage admission enquiries, visitor logs, gate passes, telephony records, and front-desk grievance dockets.',
};

export const dynamic = 'force-dynamic';

export default function ReceptionPage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 pb-12">
      <ReceptionHub />
    </div>
  );
}
