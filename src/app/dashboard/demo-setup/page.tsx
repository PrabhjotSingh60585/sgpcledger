'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useData } from '@/context/data-context';
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  CircleDollarSign,
  GraduationCap,
  Landmark,
  ShieldCheck,
  Users,
  Compass,
  Sparkles,
  ArrowLeft
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function DemoSetupGuidePage() {
  const router = useRouter();
  const {
    classFees,
    students,
    employees,
    feeStructures,
    cashBookEntries,
    studentReceipts,
    bankDetails,
    bills,
  } = useData();

  const classCount = classFees?.length || 0;
  const studentCount = students?.length || 0;
  const employeeCount = employees?.length || 0;
  const feeCount = feeStructures?.length || 0;
  const financeCount = (cashBookEntries?.length || 0) + (studentReceipts?.length || 0) + (bills?.length || 0);
  const bankCount = bankDetails?.length || 0;
  const totalRecords = classCount + studentCount + employeeCount + feeCount + financeCount + bankCount;
  const hasAtLeastOneRecord = totalRecords > 0;

  const handleSkip = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('sgpc_demo_empty_skip_session', 'true');
    }
    router.push('/dashboard');
  };

  const steps = [
    {
      title: 'Confirm your branch profile',
      detail: 'Open Profile/Settings and confirm the demo school name, branch code, contact information and academic year.',
      href: '/dashboard/profile',
      icon: ShieldCheck,
      isDone: true,
      countLabel: 'Configured',
    },
    {
      title: 'Create classes and sections',
      detail: 'Set up the academic year, classes and sections first. This makes student enrolment and class reports easier to validate.',
      href: '/dashboard/student-management',
      icon: GraduationCap,
      isDone: classCount > 0,
      countLabel: `${classCount} class${classCount === 1 ? '' : 'es'}`,
    },
    {
      title: 'Add employees and access',
      detail: 'Create a few test employees, then assign staff roles and only the permissions needed for each test.',
      href: '/dashboard/salary',
      icon: Users,
      isDone: employeeCount > 0,
      countLabel: `${employeeCount} staff`,
    },
    {
      title: 'Configure fees and receipts',
      detail: 'Create class-wise fee structures and concessions. Test a draft receipt with clearly fictional student information.',
      href: '/dashboard/fee-management',
      icon: CircleDollarSign,
      isDone: feeCount > 0 || studentCount > 0,
      countLabel: `${feeCount} fee rules`,
    },
    {
      title: 'Set up banking safely',
      detail: 'Use test/dummy account details only. Do not enter real bank credentials, collect real fees, or enable live gateway keys during demo testing.',
      href: '/dashboard/banking',
      icon: Landmark,
      isDone: bankCount > 0,
      countLabel: `${bankCount} accounts`,
    },
    {
      title: 'Test bills and approvals',
      detail: 'Create draft purchase/bill records and verify the branch-to-principal-to-auditor-to-Secretary Education approval route where applicable.',
      href: '/dashboard/bill-management',
      icon: CheckCircle2,
      isDone: financeCount > 0,
      countLabel: `${financeCount} entries`,
    },
    {
      title: 'Validate reports and isolation',
      detail: 'Open reports, verify totals against the test records, and confirm the branch cannot access another branch’s records.',
      href: '/dashboard/reports',
      icon: BookOpenCheck,
      isDone: false,
      countLabel: 'Ready to test',
    },
  ];

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-8">
      <header className="rounded-3xl border bg-card p-6 md:p-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Compass className="h-4 w-4" />
            </span>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">SGPC Ledger · Demo workspace</p>
          </div>
          {hasAtLeastOneRecord ? (
            <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold border-none">
              ✓ 1+ Record Filled · Guide Satisfied
            </Badge>
          ) : (
            <Badge variant="outline" className="border-amber-500/30 text-amber-600 font-bold">
              Action Required to Stop Guide
            </Badge>
          )}
        </div>

        <h1 className="mt-3 text-2xl font-black tracking-tight md:text-3xl text-slate-900 dark:text-slate-50">
          Empty Branch Setup Checklist
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          This empty branch starts with 0 operational records. You must fill{' '}
          <strong className="text-foreground">at least one data record</strong> (e.g., add a class, student, or staff member)
          to permanently satisfy the initial setup. Otherwise, this setup guide will prompt on every login.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link href="/dashboard/student-management" className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow-sm">
            <Sparkles className="h-3.5 w-3.5" />
            Fill First Record (Students &amp; Classes)
          </Link>
          <Button
            variant="outline"
            onClick={handleSkip}
            className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold text-muted-foreground hover:text-foreground"
          >
            Skip for this session
          </Button>
          <Link href="/dashboard" className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
        </div>
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <article key={step.title} className={`flex gap-4 rounded-2xl border p-5 transition-all ${
              step.isDone ? 'bg-emerald-500/[0.03] border-emerald-500/25' : 'bg-card'
            }`}>
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                step.isDone ? 'bg-emerald-500 text-white' : 'bg-primary/10 text-primary'
              }`}>
                {step.isDone ? <CheckCircle2 className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Step {index + 1}</p>
                  {step.isDone && (
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      ✓ {step.countLabel}
                    </span>
                  )}
                </div>
                <h2 className="mt-1 font-bold text-slate-900 dark:text-slate-100">{step.title}</h2>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{step.detail}</p>
                <Link href={step.href} className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">
                  Open section <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </article>
          );
        })}
      </section>

      <aside className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-5">
        <h2 className="font-bold text-sm text-slate-900 dark:text-slate-100">Demo Safety &amp; Auto-stop Rules</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-5 text-muted-foreground">
          <li><strong>How to stop this guide:</strong> Add at least one record (e.g. create a class in <em>Students &amp; Classes</em>). The guide will automatically detect the record and stop displaying on subsequent logins.</li>
          <li><strong>Using the Skip button:</strong> Clicking <em>&quot;Skip for this session&quot;</em> hides the prompt during your active browser session so you can explore freely, but it will safely remind you on the next login until initial setup data is entered.</li>
          <li><strong>Fictional test data only:</strong> Never enter real Aadhaar, PAN, bank passwords, or live payment credentials into demo workspaces.</li>
        </ul>
      </aside>
    </main>
  );
}
