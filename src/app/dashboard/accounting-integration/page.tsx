'use client';

import * as React from 'react';
import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2, ArrowRight } from 'lucide-react';
import { resolveLegacyAccountingIntegrationTarget } from '@/components/accounts/financial-accounting-centre-shell';

/**
 * Backward-compatible redirect bridge.
 * Accounting Integration and Account Management have been merged into one unified slide:
 * Financial Accounting Centre (`/dashboard/accounts`).
 */
export default function AccountingIntegrationDashboardPage() {
  const router = useRouter();
  const params = useSearchParams();
  const target = React.useMemo(
    () =>
      resolveLegacyAccountingIntegrationTarget({
        workspace: params.get('workspace'),
        view: params.get('view'),
        tab: params.get('tab'),
      }),
    [params]
  );

  useEffect(() => {
    router.replace(target);
  }, [router, target]);

  return (
    <div className="mx-auto flex min-h-[320px] max-w-xl flex-col items-center justify-center gap-3 rounded-2xl border border-dashed bg-muted/20 p-8 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
      <h1 className="text-lg font-bold tracking-tight">Opening Financial Accounting Centre…</h1>
      <p className="text-sm text-muted-foreground">
        Accounting Integration and Account Management are now unified into a single workspace.
      </p>
      <Link
        href={target}
        className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
      >
        Continue to Financial Accounting Centre <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
}
