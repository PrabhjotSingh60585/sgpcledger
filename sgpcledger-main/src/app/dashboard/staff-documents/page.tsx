import { StaffDocumentsClient } from './staff-documents-client';

export const metadata = {
  title: 'Staff Documents & Dossier Hub | SGPC Institutional Ledger',
  description: 'Manage staff credentials, DMC records, joining reports, and administrative document verifications.',
};

export default function StaffDocumentsPage() {
  return <StaffDocumentsClient />;
}
