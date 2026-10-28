'use client';

import Link from 'next/link';
import { ArrowRight, BookOpenCheck, CheckCircle2, CircleDollarSign, GraduationCap, Landmark, ShieldCheck, Users } from 'lucide-react';

const steps = [
  { title: 'Confirm your branch profile', detail: 'Open Profile/Settings and confirm the demo school name, branch code, contact information and academic year.', href: '/dashboard/profile', icon: ShieldCheck },
  { title: 'Create classes and sections', detail: 'Set up the academic year, classes and sections first. This makes student enrolment and class reports easier to validate.', href: '/dashboard/student-management', icon: GraduationCap },
  { title: 'Add employees and access', detail: 'Create a few test employees, then assign staff roles and only the permissions needed for each test.', href: '/dashboard/user-management', icon: Users },
  { title: 'Configure fees and receipts', detail: 'Create class-wise fee structures and concessions. Test a draft receipt with clearly fictional student information.', href: '/dashboard/fee-management', icon: CircleDollarSign },
  { title: 'Set up banking safely', detail: 'Use test/dummy account details only. Do not enter real bank credentials, collect real fees, or enable live gateway keys during demo testing.', href: '/dashboard/banking', icon: Landmark },
  { title: 'Test bills and approvals', detail: 'Create draft purchase/bill records and verify the branch-to-principal-to-auditor-to-Secretary Education approval route where applicable.', href: '/dashboard/bill-management', icon: CheckCircle2 },
  { title: 'Validate reports and isolation', detail: 'Open reports, verify totals against the test records, and confirm the branch cannot access another branch’s records.', href: '/dashboard/reports', icon: BookOpenCheck },
  { title: 'Before real use', detail: 'Confirm backups, permissions, 2FA policy, accounting configuration and payment settings. Remove test records and obtain approval before production use.', href: '/dashboard', icon: ShieldCheck },
];

export default function DemoSetupGuidePage() {
  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-8">
      <header className="rounded-2xl border bg-card p-6 md:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">SGPC Ledger · Demo workspace</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight md:text-3xl">Branch setup guide</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
          This branch starts with no operational records. Follow the checklist in order to test the first-time setup flow. Use fictional names and test amounts only.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/dashboard/student-management" className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
            Start with students <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/dashboard" className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold">
            Return to dashboard
          </Link>
        </div>
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <article key={step.title} className="flex gap-4 rounded-xl border bg-card p-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Step {index + 1}</p>
                <h2 className="mt-1 font-semibold">{step.title}</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.detail}</p>
                {index < 7 && <Link href={step.href} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">Open section <ArrowRight className="h-3.5 w-3.5" /></Link>}
              </div>
            </article>
          );
        })}
      </section>

      <aside className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-5">
        <h2 className="font-semibold">Demo safety rules</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-muted-foreground">
          <li>Do not enter real student, parent, employee, bank or payment data.</li>
          <li>Keep live payment gateways and real bank transfers disabled while testing.</li>
          <li>Demo records must remain scoped to this branch; never weaken security rules to make sample data visible.</li>
          <li>Do not use a demo account for official accounting or actual fee collection.</li>
        </ul>
      </aside>
    </main>
  );
}
