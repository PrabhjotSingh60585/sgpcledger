import { redirect } from 'next/navigation';

// School enquiries are now managed inside the unified Reception Desk.
export default function BranchInquiryDeskPage() {
  redirect('/dashboard/reception');
}
