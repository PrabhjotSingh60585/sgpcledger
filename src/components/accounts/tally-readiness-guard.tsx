'use client';

import * as React from 'react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { 
  AlertTriangle, 
  ArrowRight, 
  Layers, 
  FileCheck2, 
  Lock, 
  CheckCircle2, 
  Clock, 
  UploadCloud,
  GitMerge,
  ShieldAlert
} from 'lucide-react';
import { useTallyReadiness, type TallyReadinessState } from '@/hooks/use-tally-readiness';

interface TallyReadinessGuardProps {
  children: React.ReactNode;
  featureName?: string;
  allowBypassForErpOnly?: boolean;
}

export function TallyReadinessGuard({
  children,
  featureName = 'Tally Accounting Integration & Reconciliation',
  allowBypassForErpOnly = true,
}: TallyReadinessGuardProps) {
  const readiness = useTallyReadiness();
  const [bypassed, setBypassed] = React.useState(false);

  // If ready or user explicitly switches to ERP-only view mode
  if (readiness.isReady || bypassed) {
    return <>{children}</>;
  }

  const getStepProgress = (state: TallyReadinessState) => {
    switch (state) {
      case 'NOT_IMPORTED': return 15;
      case 'IMPORTED': return 40;
      case 'ACCOUNTS_MAPPED': return 75;
      case 'TRANSACTIONS_PENDING': return 90;
      case 'READY': return 100;
    }
  };

  const currentPercent = getStepProgress(readiness.state);

  return (
    <div className="relative min-h-[500px] w-full flex items-center justify-center p-4">
      {/* Blurred background representation of child content */}
      <div className="absolute inset-0 filter blur-md opacity-25 pointer-events-none select-none overflow-hidden">
        {children}
      </div>

      {/* High-visibility modal banner overlay */}
      <Card className="relative z-20 max-w-2xl w-full border-amber-300 dark:border-amber-700/60 shadow-2xl rounded-[2.5rem] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="bg-amber-500/15 border-b border-amber-200/60 dark:border-amber-800/40 px-8 py-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500 text-white shadow-sm">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-800 dark:text-amber-400">
                Institutional Accounting Prerequisite
              </span>
              <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                ACCOUNTING IMPORT &amp; MAPPING REQUIRED
              </h3>
            </div>
          </div>
          <Badge variant="outline" className="border-amber-400 text-amber-800 bg-amber-50 font-mono text-xs font-black">
            {readiness.state}
          </Badge>
        </div>

        <CardContent className="p-8 space-y-6">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300 leading-relaxed">
            To properly use <strong>{featureName}</strong>, you must first import your Tally accounting data and complete the mapping of Tally accounts and transactions with SGPC Ledger ERP.
          </p>
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 text-xs text-muted-foreground space-y-1">
            <p className="font-bold text-slate-900 dark:text-slate-100">Why is this mandatory?</p>
            <p>
              Importing and mapping are mandatory prerequisites for activating accounting integration, synchronization, reconciliation and Tally-based accounting features. Independent ERP-only functionality remains fully operational.
            </p>
          </div>

          {/* Readiness Progression Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-muted-foreground">Accounting Readiness Completion</span>
              <span className="text-amber-700 dark:text-amber-400 font-mono font-black">{currentPercent}%</span>
            </div>
            <Progress value={currentPercent} className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800" />
          </div>

          {/* Checkpoint checklist */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
            <div className="flex items-center gap-2 p-2.5 rounded-xl border bg-white dark:bg-slate-900">
              {readiness.hasImportedData ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              ) : (
                <Clock className="h-4 w-4 text-amber-500 shrink-0" />
              )}
              <span className={readiness.hasImportedData ? 'font-bold text-slate-900' : 'text-muted-foreground'}>
                1. Tally XML / Excel Data Import
              </span>
            </div>

            <div className="flex items-center gap-2 p-2.5 rounded-xl border bg-white dark:bg-slate-900">
              {readiness.mappedAccountsCount > 0 && readiness.unmappedAccountsCount === 0 ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              ) : (
                <Clock className="h-4 w-4 text-amber-500 shrink-0" />
              )}
              <span className={readiness.mappedAccountsCount > 0 ? 'font-bold text-slate-900' : 'text-muted-foreground'}>
                2. Chart of Accounts Mapping ({readiness.mappedAccountsCount} Mapped)
              </span>
            </div>

            <div className="flex items-center gap-2 p-2.5 rounded-xl border bg-white dark:bg-slate-900">
              {readiness.mappedTransactionsCount > 0 ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              ) : (
                <Clock className="h-4 w-4 text-amber-500 shrink-0" />
              )}
              <span className={readiness.mappedTransactionsCount > 0 ? 'font-bold text-slate-900' : 'text-muted-foreground'}>
                3. Transaction Reconcile Bridge
              </span>
            </div>

            <div className="flex items-center gap-2 p-2.5 rounded-xl border bg-white dark:bg-slate-900">
              {readiness.isReady ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              ) : (
                <Clock className="h-4 w-4 text-amber-500 shrink-0" />
              )}
              <span className={readiness.isReady ? 'font-bold text-slate-900' : 'text-muted-foreground'}>
                4. Audit Ledger Validation
              </span>
            </div>
          </div>
        </CardContent>

        <CardFooter className="bg-slate-50 dark:bg-slate-800/40 px-8 py-5 border-t flex flex-col sm:flex-row items-center justify-between gap-3">
          {allowBypassForErpOnly ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setBypassed(true)}
              className="rounded-xl text-xs font-bold text-muted-foreground hover:text-slate-900"
            >
              Continue with ERP Only Data
            </Button>
          ) : <div />}

          <Link href="/dashboard/accounting-integration?workspace=tally">
            <Button className="rounded-2xl font-black text-xs uppercase px-6 h-11 bg-amber-600 hover:bg-amber-700 text-white gap-2 shadow-lg shadow-amber-600/20">
              <UploadCloud className="h-4 w-4" /> Go to Tally Import &amp; Account Mapping <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
