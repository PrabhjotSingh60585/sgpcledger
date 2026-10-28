'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import {
  GraduationCap,
  Users,
  CircleDollarSign,
  Landmark,
  FileSpreadsheet,
  CheckCircle2,
  Circle,
  ArrowRight,
  Sparkles,
  HelpCircle,
  X,
  Compass,
  ChevronDown,
  ChevronUp,
  AlertCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function DemoEmptySetupGuide() {
  const {
    currentUserProfile,
    currentUserRole,
    classFees,
    students,
    employees,
    feeStructures,
    cashBookEntries,
    studentReceipts,
    bankDetails,
    bills,
  } = useData();

  // Check if current user is an empty demo branch
  const isBranch = currentUserRole === 'branch';
  const isDemo =
    currentUserProfile?.demoAccount === true ||
    currentUserProfile?.demoDataMode === 'empty' ||
    (currentUserProfile?.branchCode || '').toUpperCase().includes('DEMO-EMPTY') ||
    (currentUserProfile?.email || '').toLowerCase().includes('demo.branch.empty');

  // Count operational records to determine if at least one data point is filled
  const classCount = classFees?.length || 0;
  const studentCount = students?.length || 0;
  const employeeCount = employees?.length || 0;
  const feeCount = feeStructures?.length || 0;
  const financeCount = (cashBookEntries?.length || 0) + (studentReceipts?.length || 0) + (bills?.length || 0);
  const bankCount = bankDetails?.length || 0;

  const totalRecords = classCount + studentCount + employeeCount + feeCount + financeCount + bankCount;
  const hasAtLeastOneRecord = totalRecords > 0;

  // Track session skip state
  const [isSkippedThisSession, setIsSkippedThisSession] = React.useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return sessionStorage.getItem('sgpc_demo_empty_skip_session') === 'true';
    }
    return false;
  });

  const [isModalOpen, setIsModalOpen] = React.useState<boolean>(false);
  const [isCardCollapsed, setIsCardCollapsed] = React.useState<boolean>(false);

  // Show modal automatically on login if the account is empty and not skipped in this session
  React.useEffect(() => {
    if (isBranch && isDemo && !hasAtLeastOneRecord && !isSkippedThisSession) {
      const timer = setTimeout(() => {
        setIsModalOpen(true);
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [isBranch, isDemo, hasAtLeastOneRecord, isSkippedThisSession]);

  const handleSkip = () => {
    setIsModalOpen(false);
    setIsSkippedThisSession(true);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('sgpc_demo_empty_skip_session', 'true');
    }
  };

  const handleOpenGuide = () => {
    setIsModalOpen(true);
  };

  if (!isBranch || !isDemo) {
    return null;
  }

  const checklistSteps = [
    {
      step: 1,
      title: 'Set up first Class & Section',
      description: 'Define classes before adding students so roll numbers and grade fees attach correctly.',
      href: '/dashboard/student-management',
      icon: GraduationCap,
      isDone: classCount > 0,
      countLabel: `${classCount} class${classCount === 1 ? '' : 'es'}`,
    },
    {
      step: 2,
      title: 'Enroll first Student',
      description: 'Add a student with fictional name, parent contact and admission number.',
      href: '/dashboard/student-management',
      icon: Users,
      isDone: studentCount > 0,
      countLabel: `${studentCount} student${studentCount === 1 ? '' : 's'}`,
    },
    {
      step: 3,
      title: 'Add Staff Member or Teacher',
      description: 'Create an employee record to test designations, attendance and salary workflows.',
      href: '/dashboard/salary',
      icon: Users,
      isDone: employeeCount > 0,
      countLabel: `${employeeCount} staff`,
    },
    {
      step: 4,
      title: 'Configure Fee Structure',
      description: 'Create monthly tuition or composite fee heads for student receipts.',
      href: '/dashboard/fee-management',
      icon: CircleDollarSign,
      isDone: feeCount > 0,
      countLabel: `${feeCount} structure${feeCount === 1 ? '' : 's'}`,
    },
    {
      step: 5,
      title: 'Record Fee Receipt or Daybook Entry',
      description: 'Issue a test receipt or create a petty cash entry to test the balance ledger.',
      href: '/dashboard/accounts',
      icon: FileSpreadsheet,
      isDone: financeCount > 0,
      countLabel: `${financeCount} voucher${financeCount === 1 ? '' : 's'}`,
    },
    {
      step: 6,
      title: 'Add Test Bank Account',
      description: 'Add dummy SBI/PNB bank details to test statements and reconciliation.',
      href: '/dashboard/banking',
      icon: Landmark,
      isDone: bankCount > 0,
      countLabel: `${bankCount} account${bankCount === 1 ? '' : 's'}`,
    },
  ];

  const completedStepsCount = checklistSteps.filter((s) => s.isDone).length;

  return (
    <>
      {/* 1. Interactive Setup Modal (Pops up on every login until at least one record is filled or skipped) */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 md:p-8 border-2 border-primary/20 shadow-2xl">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 font-bold">
                  <Compass className="h-4 w-4 animate-spin-slow" />
                </span>
                <span className="text-[10px] font-black uppercase tracking-widest text-primary">
                  Demo Workspace · Step-by-Step Guide
                </span>
              </div>
              <Badge variant="outline" className="border-amber-500/30 bg-amber-500/5 text-amber-600 font-bold text-xs">
                {hasAtLeastOneRecord ? 'Setup Complete' : 'First-Run Setup'}
              </Badge>
            </div>
            <DialogTitle className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-50 mt-2">
              Welcome to your Empty Demo Branch
            </DialogTitle>
            <DialogDescription className="text-sm font-medium text-muted-foreground">
              This branch has zero operational records. Follow the steps below to test the ERP setup.
              <span className="block mt-1 font-semibold text-amber-600 dark:text-amber-400">
                Notice: Fill at least 1 record to permanently stop this guide. Otherwise it will appear on every login.
              </span>
            </DialogDescription>
          </DialogHeader>

          {/* Progress bar */}
          <div className="mt-4 space-y-1.5">
            <div className="flex justify-between text-xs font-bold">
              <span>Setup Progress</span>
              <span className="text-primary">{completedStepsCount} of {checklistSteps.length} Steps Completed</span>
            </div>
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-500 to-primary transition-all duration-500"
                style={{ width: `${Math.max(10, (completedStepsCount / checklistSteps.length) * 100)}%` }}
              />
            </div>
          </div>

          {/* Step list */}
          <div className="mt-4 space-y-3">
            {checklistSteps.map((item) => (
              <div
                key={item.step}
                className={`flex items-start justify-between gap-3 p-3.5 rounded-2xl border transition-all ${
                  item.isDone
                    ? 'bg-emerald-500/5 border-emerald-500/20'
                    : 'bg-card border-border/80 hover:border-primary/40'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                    item.isDone ? 'bg-emerald-500 text-white' : 'bg-primary/10 text-primary font-bold text-xs'
                  }`}>
                    {item.isDone ? <CheckCircle2 className="h-4 w-4" /> : item.step}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{item.title}</h4>
                      {item.isDone && (
                        <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold py-0 h-4 border-none">
                          {item.countLabel}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{item.description}</p>
                  </div>
                </div>

                <Link
                  href={item.href}
                  onClick={() => setIsModalOpen(false)}
                  className="shrink-0 self-center"
                >
                  <Button size="sm" variant={item.isDone ? 'outline' : 'default'} className="h-8 text-xs font-bold gap-1 rounded-xl">
                    {item.isDone ? 'View' : 'Start'}
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                </Link>
              </div>
            ))}
          </div>

          {/* Bottom Actions with Skip Button */}
          <div className="mt-6 flex flex-col-reverse sm:flex-row items-center justify-between gap-3 pt-4 border-t">
            <Button
              type="button"
              variant="ghost"
              onClick={handleSkip}
              className="w-full sm:w-auto text-xs font-bold text-muted-foreground hover:text-foreground rounded-xl"
            >
              Skip for this session
            </Button>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Link href="/dashboard/student-management" onClick={() => setIsModalOpen(false)} className="w-full sm:w-auto">
                <Button className="w-full sm:w-auto h-9 rounded-xl font-bold text-xs gap-2">
                  <Sparkles className="h-3.5 w-3.5" />
                  Fill First Record Now
                </Button>
              </Link>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 2. On-Dashboard Setup Banner / Checklist (Visible until at least one record is added) */}
      <div className="mb-6 rounded-3xl border-2 border-amber-500/30 bg-gradient-to-br from-amber-500/[0.07] via-background to-primary/[0.05] p-4 md:p-6 shadow-lg backdrop-blur-sm transition-all">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 shadow-inner">
              <Compass className="h-6 w-6 animate-spin-slow" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-black uppercase tracking-wider border-none">
                  Demo Empty Setup
                </Badge>
                {hasAtLeastOneRecord ? (
                  <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold border-none">
                    ✓ 1+ Record Filled · Guide Stopped
                  </Badge>
                ) : (
                  <span className="text-xs font-semibold text-muted-foreground">
                    Action required to stop guide on login
                  </span>
                )}
              </div>
              <h3 className="text-base md:text-lg font-black tracking-tight text-slate-900 dark:text-slate-100 mt-1">
                {hasAtLeastOneRecord
                  ? 'First Record Added — Setup Completed!'
                  : 'Step-by-Step Setup Guide Required on Every Login'}
              </h3>
              <p className="text-xs md:text-sm text-muted-foreground mt-0.5 max-w-2xl">
                {hasAtLeastOneRecord
                  ? `Great job! You have filled operational data (${totalRecords} records found). This setup guide is now completed and will not appear automatically.`
                  : 'Add at least one class, student, staff member, or voucher to permanently satisfy the initial setup and stop this guide on subsequent logins.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
            {!hasAtLeastOneRecord && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleSkip}
                className="h-9 px-3 rounded-xl text-xs font-bold border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10"
              >
                Skip for now
              </Button>
            )}
            <Button
              variant="default"
              size="sm"
              onClick={() => setIsCardCollapsed(!isCardCollapsed)}
              className="h-9 px-3 rounded-xl text-xs font-bold gap-1.5 shadow-md"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              {isCardCollapsed ? 'View Checklist' : 'Hide Checklist'}
              {isCardCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </Button>
          </div>
        </div>

        {/* Collapsible Quick Step Tiles */}
        {!isCardCollapsed && (
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-4 border-t border-amber-500/20">
            {checklistSteps.map((step) => {
              const Icon = step.icon;
              return (
                <Link
                  key={step.step}
                  href={step.href}
                  className={`group flex items-center justify-between p-3 rounded-2xl border transition-all ${
                    step.isDone
                      ? 'bg-emerald-500/[0.04] border-emerald-500/30 hover:border-emerald-500'
                      : 'bg-white/50 dark:bg-slate-900/50 border-white/40 dark:border-slate-800 hover:border-primary/50 hover:shadow-md'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                      step.isDone ? 'bg-emerald-500 text-white' : 'bg-primary/10 text-primary'
                    }`}>
                      {step.isDone ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                        {step.title}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {step.isDone ? `✓ Completed (${step.countLabel})` : 'Pending input'}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
