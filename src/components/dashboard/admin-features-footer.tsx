'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useData } from '@/context/data-context';
import {
  ShieldCheck,
  Users,
  GraduationCap,
  Wallet,
  BarChart3,
  Settings,
  HelpCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const adminFeatures = [
  {
    title: 'User & Access Control',
    description: 'Onboard staff, assign roles, permissions and two-factor security across branches.',
    icon: ShieldCheck,
  },
  {
    title: 'HR & Payroll',
    description: 'Manage staff directories, salaries, advances, leaves and attendance from one panel.',
    icon: Users,
  },
  {
    title: 'Finance & Accounts',
    description: 'Chart of accounts, day book, journal vouchers, budgets and bank reconciliation.',
    icon: Wallet,
  },
  {
    title: 'Academics',
    description: 'Student admissions, classes, fees, examinations, timetables and academic planner.',
    icon: GraduationCap,
  },
  {
    title: 'Reports & Audit',
    description: 'Audit journal, financial reports, internal audit hub and institutional read desk.',
    icon: BarChart3,
  },
  {
    title: 'System Settings',
    description: 'Financial year, language, theme, notifications and offline local engine controls.',
    icon: Settings,
  },
];

export function AdminFeaturesFooter() {
  const { isSuperAdmin, isAdmin, currentUserRole } = useData();
  const showAdmin = isSuperAdmin || isAdmin || String(currentUserRole || '').toLowerCase().includes('admin');

  if (!showAdmin) return null;

  return (
    <Card className={cn(
      'border-none shadow-xl mt-10 md:mt-16 rounded-[2.5rem] md:rounded-[3rem] overflow-hidden bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800',
      !showAdmin && 'hidden'
    )}>
      <CardHeader className="bg-slate-100 dark:bg-slate-900 p-5 md:p-8 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-primary" />
          <CardTitle className="text-base md:text-lg font-black tracking-tight text-slate-900 dark:text-slate-100">Admin Features — Portal Overview</CardTitle>
        </div>
        <p className="text-[10px] md:text-sm text-muted-foreground mt-1 md:mt-2">
          Available to administrators. Use the header shortcuts (Help F1, New Ctrl+N, Edit Alt+E) and the module quick keys to navigate HR, Finance, Academics and other slides.
        </p>
      </CardHeader>
      <CardContent className="p-5 md:p-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
          {adminFeatures.map((feature) => (
            <div key={feature.title} className={cn('p-4 md:p-5 rounded-2xl border border-slate-200/60 dark:border-slate-800/50 bg-white dark:bg-slate-900/40 hover:border-primary/30 transition-all')}>
              <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary mb-3 shrink-0">
                <feature.icon className="h-5 w-5" />
              </div>
              <h3 className="text-sm md:text-base font-black text-slate-900 dark:text-slate-100">{feature.title}</h3>
              <p className="text-[9px] md:text-sm text-muted-foreground mt-1 leading-relaxed">{feature.description}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 md:mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 md:gap-6">
          <span className="text-[9px] md:text-xs font-bold uppercase tracking-wider text-muted-foreground">
            SGPC Institutional Ledger ERP — Admin Portal
          </span>
          <HelpCircle className="h-4 w-4 text-sky-500" />
          <span className="text-[9px] md:text-xs text-muted-foreground">
            Press <kbd className="bg-slate-200 dark:bg-slate-800 px-1.5 rounded text-[9px]">F1</kbd> for Help Desk
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
