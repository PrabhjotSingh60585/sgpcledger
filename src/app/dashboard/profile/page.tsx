import { CompleteProfileClient } from './complete-profile-client';

export const metadata = {
  title: 'My Complete Profile | SGPC Institutional Ledger',
  description:
    'View and complete your official personnel profile, service particulars, salary structure, and credential dossier.',
};

export default function ProfilePage() {
  return <CompleteProfileClient />;
}
