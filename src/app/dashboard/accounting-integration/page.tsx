'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
const loading = () => <p role="status" className="p-4">Loading accounting workspace…</p>;
const FinancialManagementCentre = dynamic(() => import('@/components/finance-centre/financial-management-centre').then(module => module.FinancialManagementCentre), { loading });
const TallyWorkbench = dynamic(() => import('@/app/dashboard/accounts/tally-integration/page'), { loading });

class WorkspaceErrorBoundary extends React.Component<
  { children: React.ReactNode; label: string; resetKey: string },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode; label: string; resetKey: string }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Workspace failed to initialize.' };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="m-4 rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-sm">
          <p className="font-bold text-destructive">Unable to load {this.props.label}</p>
          <p className="mt-1 text-muted-foreground">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="mt-3 rounded-md border bg-background px-3 py-1.5 text-xs font-semibold hover:bg-muted"
          >
            Retry Workspace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function AccountingIntegrationDashboardPage() {
  const searchParams = useSearchParams();
  const workspace = searchParams.get('workspace');
  const tab = searchParams.get('tab') || '';
  const tally = workspace === 'tally' || (!workspace && ['live-sync', 'master-import', 'transaction-import', 'account-mapping', 'reconciliation'].includes(tab));
  const label = tally ? 'Tally Integration Workbench' : 'Financial Management Centre';
  return (
    <div className="space-y-6 pb-20 max-w-[1600px] mx-auto text-slate-900 animate-in fade-in duration-300">
      <WorkspaceErrorBoundary label={label} resetKey={`${workspace ?? ''}:${tab}`}>
        {tally ? <TallyWorkbench /> : <FinancialManagementCentre />}
      </WorkspaceErrorBoundary>
    </div>
  );
}
