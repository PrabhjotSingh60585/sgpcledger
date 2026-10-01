import { Metadata } from 'next';
import { SurveysClient } from './surveys-client';

export const metadata: Metadata = {
  title: 'Surveys & Forms | SGPC Ledger',
  description: 'Central institutional data collection, compliance audits, infrastructure census, and Google Forms-style reporting for SGPC branches.',
};

export default function SurveysPage() {
  return <SurveysClient />;
}
