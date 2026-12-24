import { Metadata } from 'next';
import { WorkflowsClient } from './workflows-client';

export const metadata: Metadata = {
  title: 'Approval Workflows | SGPC Ledger',
  description: 'Sequential multi-tier approval workflow engine for institutional financial governance.',
};

export default function WorkflowsPage() {
  return <WorkflowsClient />;
}
