'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Calculator, ArrowRight, Sparkles, Users, CheckCircle2 } from 'lucide-react';
import type { BudgetHeadRow } from '@/types/budget-builder';
import {
  SGPC_BUDGET_DEMAND_RULES,
  calculateBudgetDemand,
  type DemandCalculationRuleId,
} from '@/lib/budget-analytics';
import { useData } from '@/context/data-context';

interface BudgetDemandCalculatorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  heads: BudgetHeadRow[];
  initialHeadId?: string;
  onApplyDemandToHead: (headId: string, demandAmount: number, justificationNote: string) => void;
}

export function BudgetDemandCalculatorDialog({
  open,
  onOpenChange,
  heads,
  initialHeadId,
  onApplyDemandToHead,
}: BudgetDemandCalculatorDialogProps) {
  const { employees = [], salaries = [], studentReceipts = [] } = useData();

  const [ruleId, setRuleId] = React.useState<DemandCalculationRuleId>('teaching_salary');
  const [targetHeadId, setTargetHeadId] = React.useState<string>(initialHeadId || '');
  const [units, setUnits] = React.useState<number>(0);
  const [rate, setRate] = React.useState<number>(0);
  const [months, setMonths] = React.useState<number>(12);
  const [incrementPct, setIncrementPct] = React.useState<number>(5);
  const [fixedEstimate, setFixedEstimate] = React.useState<number>(0);

  // Sync live institutional metrics when rule changes
  const activeRule = React.useMemo(
    () => SGPC_BUDGET_DEMAND_RULES.find((r) => r.id === ruleId) || SGPC_BUDGET_DEMAND_RULES[0],
    [ruleId]
  );

  React.useEffect(() => {
    if (initialHeadId) {
      setTargetHeadId(initialHeadId);
    } else if (!targetHeadId && heads.length > 0) {
      const expenseMatch = heads.find((h) => h.category === 'expense') || heads[0];
      setTargetHeadId(expenseMatch.headId);
    }
  }, [initialHeadId, heads, targetHeadId]);

  const populateFromInstitutionalData = React.useCallback(
    (selectedRule: DemandCalculationRuleId) => {
      const teachingCount = employees.filter((e: any) =>
        /teach|lectur|profess|princip|master|mistress|instructor/i.test(String(e.designation || e.department || e.role || ''))
      ).length;
      const nonTeachingCount = Math.max(0, employees.length - teachingCount);
      const avgMonthlySal =
        employees.length > 0
          ? Math.round(
              employees.reduce((s: number, e: any) => s + (Number(e.basicSalary || e.grossSalary || e.netSalary || e.salary || 0) || 0), 0) /
                employees.length
            )
          : salaries.length > 0
            ? Math.round(salaries.reduce((s: number, sal: any) => s + (Number(sal.grossSalary || sal.netSalary || 0) || 0), 0) / salaries.length)
            : 0;

      const uniqueStudents = new Set(studentReceipts.map((r: any) => r.studentId || r.admissionNo).filter(Boolean)).size;

      if (selectedRule === 'teaching_salary') {
        setUnits(teachingCount || employees.length || 0);
        setRate(avgMonthlySal);
        setMonths(12);
        setIncrementPct(5);
      } else if (selectedRule === 'non_teaching_salary') {
        setUnits(nonTeachingCount || 0);
        setRate(avgMonthlySal);
        setMonths(12);
        setIncrementPct(5);
      } else if (selectedRule === 'tuition_fee') {
        setUnits(uniqueStudents || 0);
        setRate(0);
        setMonths(12);
        setIncrementPct(0);
      } else {
        setMonths(12);
        setIncrementPct(0);
      }
    },
    [employees, salaries, studentReceipts]
  );

  React.useEffect(() => {
    if (open) {
      populateFromInstitutionalData(ruleId);
    }
  }, [open, ruleId, populateFromInstitutionalData]);

  const result = React.useMemo(
    () =>
      calculateBudgetDemand({
        rule: ruleId,
        units,
        rate,
        months,
        incrementPct,
        fixedEstimate,
      }),
    [ruleId, units, rate, months, incrementPct, fixedEstimate]
  );

  const selectedHead = heads.find((h) => h.headId === targetHeadId);

  const handleApply = () => {
    if (!targetHeadId) return;
    onApplyDemandToHead(
      targetHeadId,
      result.projectedDemand,
      `Calculated via ${activeRule.label}: ${result.formulaSummary}`
    );
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-black flex items-center gap-2 text-slate-900">
            <Calculator className="h-5 w-5 text-indigo-600" />
            Rule-Based Budget Demand Calculation Engine
          </DialogTitle>
          <DialogDescription className="text-xs">
            Compute verified Next Financial Year estimates from live Salary Desk, Student Fee, Transport, and Quotation baselines instead of manual guesswork.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-[11px] font-black uppercase text-slate-600">Calculation Rule Basis</Label>
              <Select value={ruleId} onValueChange={(v) => setRuleId(v as DemandCalculationRuleId)}>
                <SelectTrigger className="h-9 text-xs font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SGPC_BUDGET_DEMAND_RULES.map((r) => (
                    <SelectItem key={r.id} value={r.id} className="text-xs font-semibold">
                      {r.label} ({r.punjabiLabel})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-slate-500">Basis: {activeRule.basis}</p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-black uppercase text-slate-600">Target Punjabi Budget Head</Label>
              <Select value={targetHeadId} onValueChange={setTargetHeadId}>
                <SelectTrigger className="h-9 text-xs font-bold">
                  <SelectValue placeholder="Choose budget head..." />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {heads.map((h) => (
                    <SelectItem key={h.headId} value={h.headId} className="text-xs">
                      <span className="font-mono text-[10px] mr-1.5 text-slate-500">[{h.headCode}]</span>
                      <span className="font-bold">{h.punjabiName}</span>{' '}
                      <span className="text-slate-500">({h.englishName})</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-500">
                  Live Directory: {employees.length} Staff · {studentReceipts.length} Receipts
                </span>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0 text-[10px] font-bold text-indigo-600"
                  onClick={() => populateFromInstitutionalData(ruleId)}
                >
                  Sync Staff/Records
                </Button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="space-y-1">
              <Label className="text-[10px] font-bold text-slate-600">{activeRule.defaultUnitLabel}</Label>
              <Input
                type="number"
                min={0}
                value={units}
                onChange={(e) => setUnits(Number(e.target.value) || 0)}
                className="h-9 text-xs font-mono font-bold bg-white"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-bold text-slate-600">{activeRule.defaultRateLabel}</Label>
              <Input
                type="number"
                min={0}
                value={rate}
                onChange={(e) => setRate(Number(e.target.value) || 0)}
                className="h-9 text-xs font-mono font-bold bg-white"
              />
            </div>

            {activeRule.usesMonths ? (
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600">Months</Label>
                <Input
                  type="number"
                  min={1}
                  max={12}
                  value={months}
                  onChange={(e) => setMonths(Number(e.target.value) || 12)}
                  className="h-9 text-xs font-mono font-bold bg-white"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600">Approved Estimate (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={fixedEstimate}
                  onChange={(e) => setFixedEstimate(Number(e.target.value) || 0)}
                  className="h-9 text-xs font-mono font-bold bg-white"
                />
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-[10px] font-bold text-slate-600">Increment / Revision (%)</Label>
              <Input
                type="number"
                min={-50}
                max={200}
                step={0.5}
                value={incrementPct}
                onChange={(e) => setIncrementPct(Number(e.target.value) || 0)}
                className="h-9 text-xs font-mono font-bold bg-white"
              />
            </div>
          </div>

          {/* Calculation Preview Card */}
          <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 via-white to-emerald-50/50 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="outline" className="border-indigo-300 bg-indigo-50 text-indigo-800 text-[10px] font-black uppercase">
                <Sparkles className="h-3 w-3 mr-1" /> Formula Verification
              </Badge>
              <span className="font-mono text-[11px] font-semibold text-slate-600">{result.formulaSummary}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[10px] font-bold uppercase text-slate-500">Baseline Annual Requirement</p>
                <p className="text-lg font-black font-mono text-slate-900 mt-0.5">
                  ₹{result.baselineAnnual.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-3">
                <p className="text-[10px] font-bold uppercase text-emerald-800">Proposed Next FY Demand</p>
                <p className="text-xl font-black font-mono text-emerald-950 mt-0.5">
                  ₹{result.projectedDemand.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            {selectedHead && (
              <p className="text-[11px] text-slate-600 flex items-center gap-1.5 pt-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                Will update <strong className="text-slate-900">{selectedHead.punjabiName}</strong> ({selectedHead.headCode})
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!targetHeadId}
            onClick={handleApply}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold gap-1.5"
          >
            <span>Transfer Verified Demand to Budget Head</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
