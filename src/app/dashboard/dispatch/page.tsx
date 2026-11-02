import { Metadata } from 'next';
import { DispatchClient } from './dispatch-client';

export const metadata: Metadata = {
  title: 'Official DAK & Dispatch Register | SGPC Ledger',
  description: 'Official Inward DAK receipt, Outward dispatch register, statutory letterhead wizard, and delivery tracking.',
};

export const dynamic = 'force-dynamic';

export default function DispatchPage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 pb-12">
      <DispatchClient defaultInitialTab="inbox" />
    </div>
  );
}
