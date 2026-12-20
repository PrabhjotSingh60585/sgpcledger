'use client';

import * as React from 'react';
import { BarChart3, ShieldCheck } from 'lucide-react';
import { useData } from '@/context/data-context';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import {
  computeBranchBenchmark,
  formatBudgetAmount,
  sumExactPaise,
  type BudgetScaleUnit,
} from '@/lib/budget-10-engine';

const ADMIN_ROLES = new Set(['admin', 'superadmin', 'super-admin', 'auditor']);

export function isAdminBenchmarkRole(role?: string | null): boolean {
  return ADMIN_ROLES.has(String(role || '').toLowerCase().trim());
}

const SCALE_OPTIONS: Array<{ value: BudgetScaleUnit; label: string }> = [
  { value: 'INR', label: '₹ Exact' },
  { value: 'LAKH', label: 'Lakhs (L)' },
  { value: 'CRORE', label: 'Crores (Cr)' },
];

export function AdminInstitutionBenchmarking() {
  const {
    currentUserRole,
    currentUserProfile,
    branches = [],
    students = [],
    salaries = [],
    studentReceipts = [],
    expenses = [],
  } = useData();
  const [scaleUnit, setScaleUnit] = React.useState<BudgetScaleUnit>('LAKH');

  const role = String(currentUserProfile?.role || currentUserRole || '').toLowerCase().trim();
  const allowed = isAdminBenchmarkRole(role);

  const rows = React.useMemo(() => {
    if (!allowed) return [];
    return branches.map((b) => {
      const id = String(b.branchId || b.id || '').trim();
      const name = String(b.branchName || b.name || id);
      const matchesBranch = (val?: string | null) => String(val || '').trim() === id;

      const activeStudents = students.filter(
        (s) =>
          matchesBranch(s.branchId) &&
          !['inactive', 'withdrawn', 'left', 'tc'].includes(String(s.status || '').toLowerCase())
      ).length;

      const totalIncome = sumExactPaise(
        studentReceipts
          .filter((r) => matchesBranch(r.branchId) && !r.cancelledAt)
          .map((r) => Number(r.amount) || 0)
      );

      const transportFee = sumExactPaise(
        studentReceipts
          .filter(
            (r) =>
              matchesBranch(r.branchId) &&
              !r.cancelledAt &&
              /transport|bus/i.test(JSON.stringify(r))
          )
          .map((r) => Number(r.amount) || 0)
      );

      const totalSalary = sumExactPaise(
        salaries
          .filter(
            (s) =>
              matchesBranch(s.branchId) &&
              ['approved', 'disbursed', 'paid'].includes(String(s.status || '').toLowerCase())
          )
          .map((s) => Number(s.netSalary ?? s.grossSalary ?? 0))
      );

      const operatingExpenses = sumExactPaise(
        expenses
          .filter((e) => matchesBranch(e.branchId))
          .map((e) => Number(e.amount) || 0)
      );

      const transportExpense = sumExactPaise(
        expenses
          .filter(
            (e) =>
              matchesBranch(e.branchId) &&
              /transport|bus|diesel|fuel/i.test(String(e.category || e.description || ''))
          )
          .map((e) => Number(e.amount) || 0)
      );

      const totalExpenditure = sumExactPaise([totalSalary, operatingExpenses]);
      const metrics = computeBranchBenchmark({
        totalIncome,
        totalExpenditure,
        totalSalary,
        transportFee,
        transportExpense,
        activeStudents,
      });

      return { id, name, activeStudents, totalIncome, totalExpenditure, totalSalary, ...metrics };
    });
  }, [allowed, branches, students, salaries, studentReceipts, expenses]);

  if (!allowed) return null;

  return (
    <Card className="rounded-xl border bg-card shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4 text-primary" />
              Admin Financial Benchmarking (All Institutions)
            </CardTitle>
            <CardDescription className="text-xs">
              Cross-institution comparison of income, expenditure, surplus %, cost per student, salary-to-income %, and transport recovery %.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Admin Only
            </Badge>
            <div
              role="group"
              aria-label="Benchmark scale unit"
              className="inline-flex items-center gap-1 rounded-md bg-muted p-1"
            >
              {SCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setScaleUnit(opt.value)}
                  className={cn(
                    'rounded-sm px-2.5 py-1 text-xs font-medium transition-[color,background-color,box-shadow]',
                    scaleUnit === opt.value
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="rounded-lg border border-dashed bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
            No institutions available for benchmarking.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 text-xs">
                  <TableHead>Institution</TableHead>
                  <TableHead className="text-right">Active Students</TableHead>
                  <TableHead className="text-right">Income</TableHead>
                  <TableHead className="text-right">Expenditure</TableHead>
                  <TableHead className="text-right">Surplus / Deficit</TableHead>
                  <TableHead className="text-right">Cost / Student</TableHead>
                  <TableHead className="text-right">Salary / Income</TableHead>
                  <TableHead className="text-right">Transport Rec.</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.activeStudents}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatBudgetAmount(r.totalIncome, scaleUnit)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatBudgetAmount(r.totalExpenditure, scaleUnit)}</TableCell>
                    <TableCell
                      className={cn(
                        'text-right font-semibold tabular-nums',
                        r.surplus < 0 ? 'text-rose-600' : 'text-emerald-700'
                      )}
                    >
                      {formatBudgetAmount(r.surplus, scaleUnit)} ({r.surplusPct}%)
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatBudgetAmount(r.costPerStudent, 'INR')}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.salaryToIncomePct}%</TableCell>
                    <TableCell className="text-right tabular-nums">{r.transportRecoveryPct}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
