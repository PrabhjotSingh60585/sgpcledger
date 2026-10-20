import { Metadata } from 'next';
import { DispatchClient } from '../dispatch/dispatch-client';

export const metadata: Metadata = {
  title: 'Surveys & Forms | Communication Module | SGPC Ledger',
  description: 'Central institutional data collection, compliance audits, infrastructure census, and forms integrated in the unified Communication Hub.',
};

export default function SurveysPage() {
  return <DispatchClient defaultInitialTab="surveys" />;
}
