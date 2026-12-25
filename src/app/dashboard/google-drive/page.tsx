import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

/**
 * Legacy redirect: Google Drive Storage is merged inside the unified
 * Google Integration Suite (`/dashboard/google-integrations`).
 */
export default function GoogleDriveRedirectPage() {
  redirect('/dashboard/google-integrations?tab=drive');
}
