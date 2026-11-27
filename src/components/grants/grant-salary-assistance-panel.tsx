'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Users, ShieldCheck, AlertCircle } from 'lucide-react';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { reconcileApprovedSalaryAssistance } from '@/lib/grant-management-service';
import type { Party } from '@/lib/types';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

interface GrantSalaryAssistancePanelProps {
  grants: Party[];
}

export function GrantSalaryAssistancePanel({ grants }: GrantSalaryAssistancePanelProps) {
  const { salaries, employees } = useData();
  const { selectedFinancialYear } = useFinancialYear();

  const salaryGrantSanctionTotal = React.useMemo(() => {
    return (grants || [])
      .filter(g => g.type === 'Grant')
      .filter(g => {
        const text = `${g.grantCategoryCode || ''} ${g.category || ''} ${g.name}`.toLowerCase();
        return text.includes('salary') || text.includes('p/l') || text.includes('ਤਨਖ਼ਾਹ');
      })
      .reduce((sum, g) => sum + Number(g.sanctionedAmount ?? g.preapprovedAmount ?? 0), 0);
  }, [grants]);

  const yearStart = selectedFinancialYear === 'ALL' ? undefined : Number(selectedFinancialYear.split('-')[0]);

  const summary = React.useMemo(
    () =>
      reconcileApprovedSalaryAssistance({
        salaries: salaries || [],
        employees: employees || [],
        grantSanctionedSalaryLimit: salaryGrantSanctionTotal,
        selectedYear: yearStart,
      }),
    [salaries, employees, salaryGrantSanctionTotal, yearStart]
  );

  return (
    <Card className="rounded-2xl border shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-600" />
              Grant-Funded Salary &amp; P/L Support Reconciliation
            </CardTitle>
            <CardDescription className="text-xs">
              Synced strictly from Approved / Disbursed Salary Desk records; draft payrolls are excluded from claims.
            </CardDescription>
          </div>
          <Badge variant="outline" className="gap-1 text-xs font-semibold text-emerald-700 border-emerald-200 bg-emerald-50">
            <ShieldCheck className="h-3.5 w-3.5" /> {summary.approvedRecordCount} Approved Payrolls
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {summary.excludedDraftCount > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-xs text-amber-900">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              <strong>{summary.excludedDraftCount} Draft / Pending Review payroll record(s)</strong> were excluded so unapproved estimates never overstate SGPC salary grant claims.
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div className="rounded-xl border p-3 bg-slate-50/70">
            <div className="text-[11px] text-muted-foreground">Sanctioned Salary Aid</div>
            <div className="font-mono font-black text-base text-slate-900">{money.format(salaryGrantSanctionTotal)}</div>
          </div>
          <div className="rounded-xl border p-3 bg-blue-50/60">
            <div className="text-[11px] text-blue-700">Approved Payroll Total</div>
            <div className="font-mono font-black text-base text-blue-800">{money.format(summary.approvedPayrollTotal)}</div>
          </div>
          <div className="rounded-xl border p-3 bg-indigo-50/60">
            <div className="text-[11px] text-indigo-700">Teaching / Non-Teaching</div>
            <div className="font-mono font-bold text-xs text-indigo-900 mt-0.5">
              {money.format(summary.teachingPayrollTotal)} / {money.format(summary.nonTeachingPayrollTotal)}
            </div>
          </div>
          <div className="rounded-xl border p-3 bg-amber-50/60">
            <div className="text-[11px] text-amber-700">Unpaid Approved Salary</div>
            <div className="font-mono font-black text-base text-amber-800">{money.format(summary.unpaidApprovedPayrollTotal)}</div>
          </div>
          <div className="rounded-xl border p-3 bg-emerald-50/60">
            <div className="text-[11px] text-emerald-700">Claimable Salary Grant</div>
            <div className="font-mono font-black text-base text-emerald-800">{money.format(summary.recommendedClaimAmount)}</div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border max-h-64 overflow-y-auto">
          <Table>
            <TableHeader className="bg-slate-50">
              <TableRow>
                <TableHead className="text-xs">Employee</TableHead>
                <TableHead className="text-xs">Staff Cadre</TableHead>
                <TableHead className="text-xs">Period</TableHead>
                <TableHead className="text-right text-xs">Gross Approved</TableHead>
                <TableHead className="text-right text-xs">Net Payable</TableHead>
                <TableHead className="text-center text-xs">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summary.records.slice(0, 25).map(r => (
                <TableRow key={r.salaryId} className="text-xs">
                  <TableCell className="font-semibold">{r.employeeName}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[10px]">{r.category}</Badge>
                  </TableCell>
                  <TableCell className="font-mono">{String(r.month).padStart(2, '0')}/{r.year}</TableCell>
                  <TableCell className="text-right font-mono font-bold">{money.format(r.grossSalary)}</TableCell>
                  <TableCell className="text-right font-mono">{money.format(r.netPayable)}</TableCell>
                  <TableCell className="text-center">
                    <Badge className="text-[10px] bg-emerald-600">{r.status}</Badge>
                  </TableCell>
                </TableRow>
              ))}
              {summary.records.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-6 text-muted-foreground text-xs">
                    No approved Salary Desk records found for {selectedFinancialYear === 'ALL' ? 'all years' : `FY ${selectedFinancialYear}`}.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
