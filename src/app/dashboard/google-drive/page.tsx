import { Metadata } from 'next';
import { GoogleDriveHub } from '@/components/integrations/google-drive-hub';

export const metadata: Metadata = {
  title: 'Google Drive Storage | SGPC Ledger',
  description: 'Store institutional PDFs, data exports and communication attachments in the connected Google Drive account.',
};

export const dynamic = 'force-dynamic';

export default function GoogleDrivePage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 pb-12">
      <GoogleDriveHub />
    </div>
  );
}
