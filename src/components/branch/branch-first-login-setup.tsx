'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, Circle, Landmark, GraduationCap, Users, Wallet, ClipboardCheck, X } from 'lucide-react';

const SETUP_STEPS = [
  { id: 'branch-profile', title: 'Branch profile & academic session', description: 'Confirm the branch identity, contact details and active academic session.', href: '/dashboard/profile', icon: Building2, required: true },
  { id: 'bank-accounts', title: 'Bank accounts', description: 'Add the branch bank account details and opening balances. Use only accounts belonging to this branch.', href: '/dashboard/my-bank-details', icon: Landmark, required: true },
  { id: 'accounts', title: 'Chart of accounts & opening balances', description: 'Review account heads and balances before recording live transactions.', href: '/dashboard/accounts', icon: Wallet, required: true },
  { id: 'fees-payments', title: 'Fees, concessions, fines & receipts', description: 'Configure fee heads and fee structures. Verify gateway settings before accepting digital payments.', href: '/dashboard/fee-management', icon: Wallet, required: true },
  { id: 'staff-permissions', title: 'Staff & access permissions', description: 'Check staff records and grant only the permissions each role requires.', href: '/dashboard/user-management', icon: Users, required: true },
  { id: 'academic-setup', title: 'Classes, students & academics', description: 'Review classes, sections, student records, timetable and examination setup.', href: '/dashboard/student-management', icon: GraduationCap, required: true },
  { id: 'payroll', title: 'Salary & payroll', description: 'Review salary heads, employee salary details and approval routing before payroll.', href: '/dashboard/salary', icon: Wallet, required: false },
  { id: 'budgets-workflows', title: 'Budgets, bills, purchases & advances', description: 'Review budget allocations and the existing approval chain and financial thresholds.', href: '/dashboard/budgets', icon: ClipboardCheck, required: false },
  { id: 'integrations', title: 'Attendance & integrations', description: 'Set up biometric or other integrations only when supported and tested for this branch.', href: '/dashboard/banking', icon: ClipboardCheck, required: false },
  { id: 'final-review', title: 'Readiness review', description: 'Confirm the branch is configured. This checklist does not independently verify bank or gateway connectivity.', href: '/dashboard', icon: CheckCircle2, required: true },
] as const;

export function BranchFirstLoginSetup() {
  const { currentUser, currentUserProfile, currentUserRole, updateUserProfile, isProfileLoading } = useData();
  const pathname = usePathname();
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  const role = String(currentUserProfile?.role || currentUserRole || '').toLowerCase().replace(/[\s-]+/g, '_');
  const isBranch = ['branch', 'branch_manager', 'branch_head'].includes(role) || currentUserRole === 'branch';
  const completedSteps: string[] = Array.isArray((currentUserProfile as any)?.branchSetupCompletedSteps)
    ? (currentUserProfile as any).branchSetupCompletedSteps
    : [];
  // Existing branches are not interrupted: the wizard is enabled only for accounts explicitly initialized by branch provisioning.\n  const isComplete = (currentUserProfile as any)?.branchSetupCompleted !== false;
  const dismissedAt = (currentUserProfile as any)?.branchSetupDismissedAt;
  const currentStepId = String((currentUserProfile as any)?.branchSetupCurrentStep || SETUP_STEPS[0].id);
  const currentIndex = Math.max(0, SETUP_STEPS.findIndex((step) => step.id === currentStepId));
  const progress = Math.round((completedSteps.length / SETUP_STEPS.length) * 100);
  const shouldShowWizard = isBranch && !isComplete && !dismissedAt && pathname === '/dashboard';

  const saveProgress = async (patch: Record<string, unknown>) => {
    if (!currentUser?.uid) return;
    setBusy(true);
    setError('');
    try {
      await updateUserProfile(patch as any, currentUser.uid);
    } catch (e: any) {
      setError(e?.message || 'Could not save setup progress. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const openStep = async (stepId: string, href: string) => {
    await saveProgress({ branchSetupCurrentStep: stepId, branchSetupDismissedAt: new Date().toISOString() });
    router.push(href);
  };

  const markStepComplete = async (stepId: string) => {
    const next = Array.from(new Set([...completedSteps, stepId]));
    const nextIndex = SETUP_STEPS.findIndex((step) => !next.includes(step.id));
    await saveProgress({
      branchSetupCompletedSteps: next,
      branchSetupCurrentStep: nextIndex >= 0 ? SETUP_STEPS[nextIndex].id : 'final-review',
      branchSetupDismissedAt: null,
      ...(next.length === SETUP_STEPS.length ? { branchSetupCompleted: true, branchSetupCompletedAt: new Date().toISOString() } : {}),
    });
  };

  if (isProfileLoading || !isBranch || isComplete || pathname !== '/dashboard') return null;

  if (!shouldShowWizard) {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
        <div>
          <p className="font-semibold">Branch setup is {progress}% complete</p>
          <p className="text-sm opacity-80">Resume the checklist to finish configuration before enabling dependent operations.</p>
        </div>
        <Button size="sm" onClick={() => saveProgress({ branchSetupDismissedAt: null })} disabled={busy}>Resume setup</Button>
      </div>
    );
  }

  const step = SETUP_STEPS[currentIndex];
  const Icon = step.icon;
  const nextStep = SETUP_STEPS.find((candidate) => !completedSteps.includes(candidate.id));

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/80 p-3 backdrop-blur-sm sm:p-6">
      <div className="mx-auto flex min-h-full max-w-5xl items-center justify-center">
        <Card className="w-full overflow-hidden border-0 shadow-2xl">
          <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 p-5 text-white sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-white/10 p-3"><Building2 className="h-7 w-7" /></div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">SGPC Ledger • Branch onboarding</p>
                  <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Set up your branch</h1>
                  <p className="mt-2 max-w-2xl text-sm text-slate-200">Complete one step at a time. Your progress is saved so you can resume later.</p>
                </div>
              </div>
              <Button variant="ghost" size="icon" className="shrink-0 text-white hover:bg-white/10 hover:text-white" aria-label="Skip setup for now" onClick={() => saveProgress({ branchSetupDismissedAt: new Date().toISOString() })} disabled={busy}><X className="h-5 w-5" /></Button>
            </div>
            <div className="mt-6 flex items-center justify-between text-sm">
              <span>Step {currentIndex + 1} of {SETUP_STEPS.length}</span>
              <span>{progress}% checklist complete</span>
            </div>
            <Progress value={progress} className="mt-2 h-2 bg-white/15" />
          </div>
          <CardContent className="grid gap-6 p-5 sm:p-8 md:grid-cols-[minmax(0,1fr)_280px]">
            <div>
              <Badge variant={step.required ? 'default' : 'secondary'}>{step.required ? 'Core setup' : 'Optional setup'}</Badge>
              <div className="mt-4 flex items-start gap-4">
                <div className="rounded-2xl bg-primary/10 p-3 text-primary"><Icon className="h-7 w-7" /></div>
                <div>
                  <CardTitle className="text-xl">{step.title}</CardTitle>
                  <CardDescription className="mt-2 text-sm leading-6">{step.description}</CardDescription>
                </div>
              </div>
              {step.id === 'bank-accounts' && <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">Do not enter another branch's account details. Save only bank information authorized for this branch. Live bank connectivity must be verified separately; entering details alone is not verification.</p>}
              {step.id === 'final-review' && <p className="mt-4 rounded-lg border p-3 text-sm">This checklist records your acknowledgement only. It does not replace actual bank verification, payment gateway testing, approval or audit controls.</p>}
              {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
              <div className="mt-6 flex flex-wrap gap-2">
                <Button onClick={() => openStep(step.id, step.href)} disabled={busy}>{busy ? 'Saving…' : 'Open this module'} <ArrowRight className="ml-2 h-4 w-4" /></Button>
                <Button variant="outline" disabled={busy} onClick={() => markStepComplete(step.id)}>Mark step reviewed</Button>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <Button variant="ghost" disabled={busy || currentIndex === 0} onClick={() => saveProgress({ branchSetupCurrentStep: SETUP_STEPS[currentIndex - 1].id })}><ArrowLeft className="mr-2 h-4 w-4" /> Previous</Button>
                <Button variant="ghost" disabled={busy} onClick={() => saveProgress({ branchSetupDismissedAt: new Date().toISOString() })}>Skip for now</Button>
                {nextStep && <Button variant="secondary" disabled={busy} onClick={() => saveProgress({ branchSetupCurrentStep: nextStep.id })}>Next step <ArrowRight className="ml-2 h-4 w-4" /></Button>}
              </div>
            </div>
            <aside className="rounded-xl border bg-muted/30 p-4">
              <h3 className="mb-3 font-semibold">Setup checklist</h3>
              <div className="space-y-2">
                {SETUP_STEPS.map((item, index) => {
                  const done = completedSteps.includes(item.id);
                  const ActiveIcon = item.icon;
                  return (
                    <button key={item.id} type="button" onClick={() => saveProgress({ branchSetupCurrentStep: item.id })} className="flex w-full items-start gap-2 rounded-lg p-2 text-left hover:bg-background">
                      {done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : index === currentIndex ? <ActiveIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}
                      <span className="min-w-0 flex-1 text-sm">{item.title}</span>
                      {!item.required && <span className="text-[10px] text-muted-foreground">Optional</span>}
                    </button>
                  );
                })}
              </div>
              <p className="mt-4 border-t pt-3 text-xs leading-5 text-muted-foreground">Setup does not change role permissions, approval routing or branch boundaries. Those remain governed by the existing SGPC Ledger controls.</p>
            </aside>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
