import { redirect } from 'next/navigation';

/** Staff Performance & Records has been retired. Preserve the route safely for old bookmarks. */
export default function StaffPerformanceRecordsPage() {
  redirect('/dashboard');
}
