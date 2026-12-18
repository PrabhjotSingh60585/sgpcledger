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
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { useFirestore } from '@/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import {
  Zap,
  Calculator,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  HelpCircle,
  FileText,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import type { Salary, Employee } from '@/lib/types';

interface DraftSalaryOverrideDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  salary: Salary | null;
  employee: Employee | null;
  onSuccess?: () => void;
}

interface EditableComponent {
  id: string;
  name: string;
  value: number;
  formula?: string;
  isCustom?: boolean;
}

export function DraftSalaryOverrideDialog({
  open,
  onOpenChange,
  salary,
  employee,
  onSuccess,
}: DraftSalaryOverrideDialogProps) {
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isSaving, setIsSaving] = React.useState(false);

  // Core Days & Proration
  const [totalDays, setTotalDays] = React.useState<number>(30);
  const [cl, setCl] = React.useState<number>(0);
  const [ml, setMl] = React.useState<number>(0);
  const [lwp, setLwp] = React.useState<number>(0);
  const [breakDays, setBreakDays] = React.useState<number>(0);
  const [payableDays, setPayableDays] = React.useState<number>(30);
  const [payableDaysFormula, setPayableDaysFormula] = React.useState<string>('');

  // Base Salary
  const [baseAmount, setBaseAmount] = React.useState<number>(0);
  const [basicFormula, setBasicFormula] = React.useState<string>('');
  const [proratedBasic, setProratedBasic] = React.useState<number>(0);
  const [isManualBasicOverride, setIsManualBasicOverride] = React.useState(false);

  // Meta (Advance-style draft header)
  const [month, setMonth] = React.useState<number>(new Date().getMonth() + 1);
  const [year, setYear] = React.useState<number>(new Date().getFullYear());
  const [status, setStatus] = React.useState<Salary['status']>('draft');
  const [description, setDescription] = React.useState<string>('');
  const [forceZeroSalary, setForceZeroSalary] = React.useState(false);
  const [grossFormula, setGrossFormula] = React.useState<string>('');
  const [netFormula, setNetFormula] = React.useState<string>('');

  // Earnings
  const [earnings, setEarnings] = React.useState<EditableComponent[]>([]);
  const [newEarningName, setNewEarningName] = React.useState('');
  const [newEarningValue, setNewEarningValue] = React.useState('');

  // Deductions
  const [epfRate, setEpfRate] = React.useState<number>(24); // Statutory 24% EPF
  const [epfCeiling, setEpfCeiling] = React.useState<number>(15000);
  const [epfValue, setEpfValue] = React.useState<number>(0);
  const [isManualEpf, setIsManualEpf] = React.useState(false);

  const [esiValue, setEsiValue] = React.useState<number>(0);
  const [esiFormula, setEsiFormula] = React.useState<string>('');
  const [tdsValue, setTdsValue] = React.useState<number>(0);
  const [tdsFormula, setTdsFormula] = React.useState<string>('');
  const [advanceValue, setAdvanceValue] = React.useState<number>(0);
  const [advanceFormula, setAdvanceFormula] = React.useState<string>('');
  const [professionalTax, setProfessionalTax] = React.useState<number>(0);
  const [professionalTaxFormula, setProfessionalTaxFormula] = React.useState<string>('');
  const [recoveryValue, setRecoveryValue] = React.useState<number>(0);
  const [recoveryFormula, setRecoveryFormula] = React.useState<string>('');
  const [epfFormula, setEpfFormula] = React.useState<string>('');
  const [otherDeductions, setOtherDeductions] = React.useState<EditableComponent[]>([]);
  const [newDeductionName, setNewDeductionName] = React.useState('');
  const [newDeductionValue, setNewDeductionValue] = React.useState('');

  // Evaluate Custom Excel-like formula string (Advance-style: supports Basic, Gross, Net, Earnings, Deductions, PayableDays, TotalDays, CL, ML, LWP)
  const evaluateCustomFormula = (
    formulaStr: string,
    context: { basic: number; gross: number; net: number; earnings: number; deductions: number; days: number; totalDays: number; cl: number; ml: number; lwp: number }
  ): number | null => {
    if (!formulaStr || !formulaStr.startsWith('=')) return null;
    try {
      let expr = formulaStr.substring(1).trim();
      // Order matters: replace longer tokens first
      expr = expr.replace(/PayableDays/gi, String(context.days));
      expr = expr.replace(/TotalDays/gi, String(context.totalDays));
      expr = expr.replace(/Earnings/gi, String(context.earnings));
      expr = expr.replace(/Deductions/gi, String(context.deductions));
      expr = expr.replace(/Basic/gi, String(context.basic));
      expr = expr.replace(/Gross/gi, String(context.gross));
      expr = expr.replace(/Net/gi, String(context.net));
      expr = expr.replace(/\bCL\b/g, String(context.cl));
      expr = expr.replace(/\bML\b/g, String(context.ml));
      expr = expr.replace(/\bLWP\b/gi, String(context.lwp));

      // Sanitize: allow only numbers and basic math operators
      if (!/^[\d\s+\-*/.()]+$/.test(expr)) return null;

       
      const result = Function(`"use strict"; return (${expr});`)();
      return typeof result === 'number' && !isNaN(result) ? Math.round(Math.max(0, result)) : null;
    } catch {
      return null;
    }
  };

  // Live snapshot used by per-field formula inputs (avoids stale memo values during typing)
  const liveCtx = () => {
    const earnSum = earnings.reduce((s, e) => s + (Number(e.value) || 0), 0);
    const grossNow = proratedBasic + earnSum;
    const dedSum =
      (Number(epfValue) || 0) + (Number(esiValue) || 0) + (Number(tdsValue) || 0) +
      (Number(advanceValue) || 0) + (Number(professionalTax) || 0) + (Number(recoveryValue) || 0) +
      otherDeductions.reduce((s, d) => s + (Number(d.value) || 0), 0);
    return {
      basic: proratedBasic, gross: grossNow, net: Math.max(0, grossNow - dedSum),
      earnings: earnSum, deductions: dedSum,
      days: payableDays, totalDays, cl, ml, lwp,
    };
  };

  // Populate state on salary open (Advance-style: hydrate every editable detail)
  React.useEffect(() => {
    if (salary && open) {
      const daysInMonth = salary.totalDays || 30;
      setTotalDays(daysInMonth);
      setCl(salary.cl || 0);
      setMl(salary.ml || 0);
      setLwp(salary.lwp || 0);
      setBreakDays(salary.breakDays || 0);

      const netDays = Math.max(0, daysInMonth - (salary.lwp || 0) - (salary.breakDays || 0));
      setPayableDays(salary.payableDays || netDays);
      setPayableDaysFormula('');

      const base = salary.baseAmount || employee?.amount || 0;
      setBaseAmount(base);
      setBasicFormula('');
      setProratedBasic(salary.basicSalary || Math.round((base / daysInMonth) * netDays));
      setIsManualBasicOverride(false);

      setMonth(salary.month || new Date().getMonth() + 1);
      setYear(salary.year || new Date().getFullYear());
      setStatus(salary.status || 'draft');
      setDescription(salary.description || '');
      setForceZeroSalary(Boolean(salary.forceZeroSalary));
      setGrossFormula('');
      setNetFormula('');

      // Earnings mapping (preserve formulas)
      const mappedEarnings: EditableComponent[] = (salary.earnings || []).map((e: any, idx: number) => ({
        id: e.id || `earn-${idx}`,
        name: e.name,
        value: Number(e.value) || 0,
        formula: e.formula || '',
        isCustom: e.isCustom || false,
      }));
      setEarnings(mappedEarnings);

      // Deductions mapping — split statutory vs custom
      setEpfValue(salary.epfDeduction || 0);
      setEpfFormula('');
      setIsManualEpf(false);
      setEsiValue(salary.esiDeduction || 0);
      setEsiFormula('');
      setTdsValue(salary.tdsDeduction || 0);
      setTdsFormula('');
      setAdvanceValue(salary.advance ?? salary.advanceDeduction ?? 0);
      setAdvanceFormula('');
      setProfessionalTax(salary.professionalTax || 0);
      setProfessionalTaxFormula('');
      setRecoveryValue(salary.recovery || 0);
      setRecoveryFormula('');

      const mappedOtherDeductions: EditableComponent[] = (salary.deductions || [])
        .filter((d: any) => {
          const n = (d.name || '').toLowerCase().replace(/[^a-z]/g, '');
          return !['epf', 'esi', 'tds', 'incometax', 'advance', 'salaryadvancerecovery', 'recovery', 'professionaltax', 'pt'].includes(n);
        })
        .map((d: any, idx: number) => ({
          id: d.id || `ded-${idx}`,
          name: d.name,
          value: Number(d.value) || 0,
          formula: d.formula || '',
          isCustom: d.isCustom || false,
        }));
      setOtherDeductions(mappedOtherDeductions);
    }
  }, [salary, employee, open]);

  // Recalculate payable days & prorated basic when days change (unless formula/manual lock)
  React.useEffect(() => {
    if (payableDaysFormula.trim().startsWith('=')) return; // formula owns payable days
    const net = Math.max(0, totalDays - lwp - breakDays);
    setPayableDays(net);
  }, [totalDays, lwp, breakDays, payableDaysFormula]);

  React.useEffect(() => {
    if (isManualBasicOverride || basicFormula.trim().startsWith('=')) return;
    if (totalDays > 0) {
      setProratedBasic(Math.round((baseAmount / totalDays) * payableDays));
    }
  }, [totalDays, payableDays, baseAmount, isManualBasicOverride, basicFormula]);

  const hasAppliedStructure = Boolean(employee?.salaryStructureId || (salary as any)?.salaryStructureId);

  // Recalculate EPF @ 24% when proratedBasic changes (unless manual override active)
  React.useEffect(() => {
    if (!hasAppliedStructure) {
      setEpfValue(0);
      setEsiValue(0);
      return;
    }
    if (!isManualEpf) {
      const eligibleWage = Math.min(proratedBasic, epfCeiling);
      setEpfValue(Math.round((eligibleWage * epfRate) / 100));
    }
  }, [proratedBasic, epfRate, epfCeiling, isManualEpf, hasAppliedStructure]);

  // Live totals calculation (formula-aware: gross/net formulas can override auto totals)
  const rawTotalEarnings = React.useMemo(() => {
    return earnings.reduce((sum, e) => sum + (Number(e.value) || 0), 0);
  }, [earnings]);

  const rawComputedGross = React.useMemo(() => {
    return proratedBasic + rawTotalEarnings;
  }, [proratedBasic, rawTotalEarnings]);

  const otherDeductionsSum = React.useMemo(() => {
    return otherDeductions.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  }, [otherDeductions]);

  const rawTotalDeductions = React.useMemo(() => {
    return (
      (Number(epfValue) || 0) +
      (Number(esiValue) || 0) +
      (Number(tdsValue) || 0) +
      (Number(advanceValue) || 0) +
      (Number(professionalTax) || 0) +
      (Number(recoveryValue) || 0) +
      otherDeductionsSum
    );
  }, [epfValue, esiValue, tdsValue, advanceValue, professionalTax, recoveryValue, otherDeductionsSum]);

  // Keep legacy names for downstream UI/save code
  const totalEarnings = rawTotalEarnings;

  const computedGross = React.useMemo(() => {
    if (grossFormula.trim().startsWith('=')) {
      const res = evaluateCustomFormula(grossFormula, {
        basic: proratedBasic, gross: rawComputedGross, net: Math.max(0, rawComputedGross - rawTotalDeductions),
        earnings: rawTotalEarnings, deductions: rawTotalDeductions,
        days: payableDays, totalDays, cl, ml, lwp,
      });
      if (res !== null) return res;
    }
    return rawComputedGross;
  }, [grossFormula, proratedBasic, rawComputedGross, rawTotalDeductions, rawTotalEarnings, payableDays, totalDays, cl, ml, lwp]);

  const computedTotalDeductions = rawTotalDeductions;

  const computedNet = React.useMemo(() => {
    if (forceZeroSalary) return 0;
    if (netFormula.trim().startsWith('=')) {
      const res = evaluateCustomFormula(netFormula, {
        basic: proratedBasic, gross: computedGross, net: Math.max(0, computedGross - rawTotalDeductions),
        earnings: rawTotalEarnings, deductions: rawTotalDeductions,
        days: payableDays, totalDays, cl, ml, lwp,
      });
      if (res !== null) return res;
    }
    return Math.max(0, computedGross - computedTotalDeductions);
  }, [forceZeroSalary, netFormula, proratedBasic, computedGross, rawTotalDeductions, rawTotalEarnings, payableDays, totalDays, cl, ml, lwp]);

  // Handlers for dynamic components
  const handleAddEarning = () => {
    if (!newEarningName.trim()) return;
    const val = Number(newEarningValue) || 0;
    setEarnings((prev) => [
      ...prev,
      {
        id: `custom-earn-${Date.now()}`,
        name: newEarningName.trim(),
        value: val,
        isCustom: true,
      },
    ]);
    setNewEarningName('');
    setNewEarningValue('');
  };

  const handleRemoveEarning = (id: string) => {
    setEarnings((prev) => prev.filter((e) => e.id !== id));
  };

  const handleUpdateEarning = (id: string, field: 'value' | 'formula', val: string) => {
    setEarnings((prev) =>
      prev.map((e) => {
        if (e.id !== id) return e;
        if (field === 'formula') {
          const evalRes = evaluateCustomFormula(val, {
            basic: proratedBasic,
            gross: computedGross,
            net: computedNet,
            earnings: totalEarnings,
            deductions: computedTotalDeductions,
            days: payableDays,
            totalDays,
            cl,
            ml,
            lwp,
          });
          return {
            ...e,
            formula: val,
            value: evalRes !== null ? evalRes : e.value,
          };
        }
        return { ...e, value: Number(val) || 0 };
      })
    );
  };

  const handleAddDeduction = () => {
    if (!newDeductionName.trim()) return;
    const val = Number(newDeductionValue) || 0;
    setOtherDeductions((prev) => [
      ...prev,
      {
        id: `custom-ded-${Date.now()}`,
        name: newDeductionName.trim(),
        value: val,
        isCustom: true,
      },
    ]);
    setNewDeductionName('');
    setNewDeductionValue('');
  };

  const handleRemoveDeduction = (id: string) => {
    setOtherDeductions((prev) => prev.filter((d) => d.id !== id));
  };

  const handleUpdateDeduction = (id: string, field: 'value' | 'formula', val: string) => {
    setOtherDeductions((prev) =>
      prev.map((d) => {
        if (d.id !== id) return d;
        if (field === 'formula') {
          const evalRes = evaluateCustomFormula(val, {
            basic: proratedBasic,
            gross: computedGross,
            net: computedNet,
            earnings: totalEarnings,
            deductions: computedTotalDeductions,
            days: payableDays,
            totalDays,
            cl,
            ml,
            lwp,
          });
          return {
            ...d,
            formula: val,
            value: evalRes !== null ? evalRes : d.value,
          };
        }
        return { ...d, value: Number(val) || 0 };
      })
    );
  };

  // Commit and Save to Firestore
  const handleSaveOverrides = async () => {
    if (!salary || !firestore) return;
    setIsSaving(true);
    try {
      const updatedSalaryDoc: Partial<Salary> = {
        month: Number(month),
        year: Number(year),
        status,
        description,
        forceZeroSalary,
        baseAmount: Number(baseAmount),
        basicSalary: Number(proratedBasic),
        calculationRoundingDecimals: null,
        totalDays: Number(totalDays),
        cl: Number(cl),
        ml: Number(ml),
        payableDays: Number(payableDays),
        lwp: Number(lwp),
        breakDays: Number(breakDays),
        grossSalary: Number(computedGross),
        totalEarnings: Number(computedGross),
        netSalary: Number(computedNet),
        netPayable: Number(computedNet),
        epfDeduction: Number(epfValue),
        employerEpf: Math.round((Number(epfValue) || 0) / 2), // Standard 12% employer share
        esiDeduction: Number(esiValue),
        employerEsi: Math.round((Number(esiValue) || 0) * 0.8125), // 3.25 / 4
        tdsDeduction: Number(tdsValue),
        professionalTax: Number(professionalTax),
        advance: Number(advanceValue),
        advanceDeduction: Number(advanceValue),
        recovery: Number(recoveryValue),
        totalDeductions: Number(computedTotalDeductions),
        otherDeductions: Number(otherDeductionsSum),
        earnings: earnings.map((e) => ({
          id: e.id,
          name: e.name,
          value: Number(e.value) || 0,
          calculationType: 'Fixed' as const,
          isAttendanceBased: false,
          isCustom: e.isCustom || false,
        })),
        deductions: [
          {
            id: 'stat-epf',
            name: 'EPF',
            value: Number(epfValue),
            calculationType: 'Fixed' as const,
            isAttendanceBased: false,
            isCustom: false,
          },
          {
            id: 'stat-esi',
            name: 'ESI',
            value: Number(esiValue),
            calculationType: 'Fixed' as const,
            isAttendanceBased: false,
            isCustom: false,
          },
          {
            id: 'stat-tds',
            name: 'TDS',
            value: Number(tdsValue),
            calculationType: 'Fixed' as const,
            isAttendanceBased: false,
            isCustom: false,
          },
          {
            id: 'stat-adv',
            name: 'Advance',
            value: Number(advanceValue),
            calculationType: 'Fixed' as const,
            isAttendanceBased: false,
            isCustom: false,
          },
          {
            id: 'stat-pt',
            name: 'Professional Tax',
            value: Number(professionalTax),
            calculationType: 'Fixed' as const,
            isAttendanceBased: false,
            isCustom: false,
          },
          {
            id: 'stat-recovery',
            name: 'Recovery',
            value: Number(recoveryValue),
            calculationType: 'Fixed' as const,
            isAttendanceBased: false,
            isCustom: false,
          },
          ...otherDeductions.map((d) => ({
            id: d.id,
            name: d.name,
            value: Number(d.value) || 0,
            calculationType: 'Fixed' as const,
            isAttendanceBased: false,
            isCustom: d.isCustom || false,
          })),
        ],
      };

      await updateDoc(doc(firestore, 'salaries', salary.id), updatedSalaryDoc as any);

      toast({
        title: 'Draft Salary Overrides Saved ⚡',
        description: `Successfully applied component and formula overrides for ${employee?.name || 'Staff'}. Net Pay: ₹${computedNet.toLocaleString('en-IN')}`,
      });

      onSuccess?.();
      onOpenChange(false);
    } catch (err: unknown) {
      toast({
        title: 'Save Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not update draft salary record.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[750px] max-h-[90vh] p-0 rounded-3xl border-none shadow-2xl overflow-hidden bg-white text-slate-900">
        <DialogHeader className="p-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-black">
                <Zap className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-black tracking-tight text-white flex items-center gap-2">
                  Comprehensive Salary Overrides & Formulas
                  <Badge className="bg-amber-500 text-slate-950 text-[10px] font-black uppercase">
                    Draft Editor
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-300">
                  Override components, days, or formulas with instant live recomputation and zero blocking errors.
                </DialogDescription>
              </div>
            </div>
            <div className="text-right">
              <span className="text-xs font-black uppercase text-amber-300 block">
                {employee?.name || 'Staff Member'}
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {salary ? `${salary.month}/${salary.year}` : ''} • {employee?.designation || 'Staff'}
              </span>
            </div>
          </div>
        </DialogHeader>

        <ScrollArea className="max-h-[calc(90vh-140px)] p-6 space-y-6">
          {/* Section 0: Advance-style Draft Header — month, year, status, notes, formula help */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b pb-1.5">
              <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-indigo-600" />
                Draft Details (Advance-style)
              </span>
              <span className="text-[11px] font-bold text-slate-500">
                {employee?.name || 'Staff'} • {month}/{year}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">Month</Label>
                <Input type="number" min={1} max={12} value={month} onChange={(e) => setMonth(Math.min(12, Math.max(1, Number(e.target.value) || 1)))} className="h-9 text-xs font-bold rounded-xl" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">Year</Label>
                <Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value) || new Date().getFullYear())} className="h-9 text-xs font-bold rounded-xl" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">Status</Label>
                <select value={status} onChange={(e) => setStatus(e.target.value as Salary['status'])} className="h-9 text-xs font-bold rounded-xl border border-input bg-background px-3 w-full">
                  <option value="draft">Draft</option>
                  <option value="review">Review</option>
                  <option value="submitted">Submitted</option>
                  <option value="approved">Approved</option>
                  <option value="pending">Pending</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">Zero Salary</Label>
                <div className="h-9 flex items-center gap-2 px-2 rounded-xl bg-slate-50 border">
                  <Switch checked={forceZeroSalary} onCheckedChange={setForceZeroSalary} />
                  <span className="text-[10px] font-bold text-slate-600">{forceZeroSalary ? 'Forced ₹0' : 'Normal'}</span>
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] font-bold text-slate-600 uppercase">Draft Note / Description</Label>
              <Input placeholder="e.g. Advance recovery adjusted, LWP verified with register" value={description} onChange={(e) => setDescription(e.target.value)} className="h-9 text-xs rounded-xl" />
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-[11px] text-indigo-900 font-medium flex gap-2">
              <HelpCircle className="h-4 w-4 shrink-0 text-indigo-600" />
              <span>Formula mode: start any amount box with <code className="font-mono font-bold">=</code>. Tokens: Basic, Gross, Net, Earnings, Deductions, PayableDays, TotalDays, CL, ML, LWP. Example: <code className="font-mono font-bold">=Basic * 0.12</code>, <code className="font-mono font-bold">=Gross - Deductions</code>.</span>
            </div>
          </div>

          <Separator />

          {/* Statutory 24% EPF Rule Bar */}
          <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Badge className={hasAppliedStructure ? "bg-purple-600 text-white text-[10px] font-black uppercase" : "bg-amber-600 text-white text-[10px] font-black uppercase"}>
                {hasAppliedStructure ? "EPF 24% Rule" : "No Structure Applied"}
              </Badge>
              <span className="text-xs text-purple-900 font-bold">
                {hasAppliedStructure
                  ? `Statutory EPF calculated at 24% on Basic (Ceiling: ₹${epfCeiling.toLocaleString('en-IN')})`
                  : 'Employee has no salary structure applied. EPF and ESI are strictly exempt (₹0).'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono font-black text-purple-950">
                ₹{epfValue.toLocaleString('en-IN')}
              </span>
              {hasAppliedStructure && (
                <Switch
                  checked={isManualEpf}
                  onCheckedChange={setIsManualEpf}
                  title="Toggle manual EPF override"
                />
              )}
            </div>
          </div>

          {/* Section 1: Working Days & Proration */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b pb-1.5">
              <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Calculator className="h-4 w-4 text-indigo-600" />
                Working Days & Base Salary
              </span>
              <span className="text-[11px] font-bold text-slate-500">
                Payable: <strong className="text-indigo-600">{payableDays} Days</strong>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">Total Days</Label>
                <Input
                  type="number"
                  value={totalDays}
                  onChange={(e) => setTotalDays(Number(e.target.value) || 30)}
                  className="h-9 text-xs font-bold rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">CL</Label>
                <Input type="number" step="0.5" value={cl} onChange={(e) => setCl(Number(e.target.value) || 0)} className="h-9 text-xs font-bold rounded-xl" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">ML</Label>
                <Input type="number" step="0.5" value={ml} onChange={(e) => setMl(Number(e.target.value) || 0)} className="h-9 text-xs font-bold rounded-xl" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">LWP Days</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={lwp}
                  onChange={(e) => setLwp(Number(e.target.value) || 0)}
                  className="h-9 text-xs font-bold text-rose-600 rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">Break Days</Label>
                <Input
                  type="number"
                  value={breakDays}
                  onChange={(e) => setBreakDays(Number(e.target.value) || 0)}
                  className="h-9 text-xs font-bold text-amber-600 rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">Payable Days</Label>
                <Input
                  type={payableDaysFormula ? 'text' : 'number'}
                  step="0.5"
                  value={payableDaysFormula || payableDays}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.trim().startsWith('=')) {
                      setPayableDaysFormula(v);
                      const res = evaluateCustomFormula(v, {
                        basic: proratedBasic, gross: computedGross, net: computedNet,
                        earnings: totalEarnings, deductions: computedTotalDeductions,
                        days: payableDays, totalDays, cl, ml, lwp,
                      });
                      if (res !== null) setPayableDays(res);
                    } else {
                      setPayableDaysFormula('');
                      setPayableDays(Number(v) || 0);
                    }
                  }}
                  className="h-9 text-xs font-black text-emerald-700 bg-emerald-50 rounded-xl font-mono"
                  placeholder="=TotalDays - LWP"
                />
              </div>
            </div>
            <p className="text-[10px] text-slate-400 font-medium">Tip: type <code className="font-mono font-bold">=TotalDays - LWP - CL</code> in Payable Days for formula mode.</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-bold text-slate-600 uppercase">
                    Master Base Salary (editable)
                  </Label>
                  <span className="text-[9px] text-slate-400 font-medium">Master Rate</span>
                </div>
                <Input
                  type="number"
                  value={baseAmount}
                  onChange={(e) => setBaseAmount(Number(e.target.value) || 0)}
                  className="h-9 text-xs font-bold rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-bold text-slate-600 uppercase">
                    Prorated Basic (₹)
                  </Label>
                  <button
                    type="button"
                    onClick={() => setIsManualBasicOverride(!isManualBasicOverride)}
                    className="text-[9px] text-indigo-600 underline font-bold"
                  >
                    {isManualBasicOverride ? 'Auto-Prorate' : 'Manual Override'}
                  </button>
                </div>
                <Input
                  type={basicFormula ? 'text' : 'number'}
                  value={basicFormula || proratedBasic}
                  disabled={!isManualBasicOverride && !basicFormula}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.trim().startsWith('=')) {
                      setBasicFormula(v);
                      const res = evaluateCustomFormula(v, {
                        basic: baseAmount, gross: computedGross, net: computedNet,
                        earnings: totalEarnings, deductions: computedTotalDeductions,
                        days: payableDays, totalDays, cl, ml, lwp,
                      });
                      if (res !== null) setProratedBasic(res);
                    } else {
                      setBasicFormula('');
                      setProratedBasic(Number(v) || 0);
                    }
                  }}
                  className="h-9 text-xs font-black text-slate-900 bg-slate-50 rounded-xl font-mono"
                  placeholder="=Basic formula e.g. =(Base/TotalDays)*PayableDays"
                />
              </div>
            </div>
          </div>

          <Separator />

          {/* Section 2: Earnings Components */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b pb-1.5">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                Earnings & Allowances
              </span>
              <span className="text-[11px] font-bold text-emerald-700">
                Total Allowances: ₹{totalEarnings.toLocaleString('en-IN')}
              </span>
            </div>

            {earnings.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No additional earnings components logged.</p>
            ) : (
              <div className="space-y-2">
                {earnings.map((e) => (
                  <div key={e.id} className="p-2.5 rounded-xl border bg-slate-50 flex items-center gap-2">
                    <span className="w-1/3 text-xs font-bold text-slate-800 truncate">{e.name}</span>
                    <div className="flex-1 flex items-center gap-2">
                      <Input
                        type="number"
                        placeholder="Amount"
                        value={e.value}
                        onChange={(ev) => handleUpdateEarning(e.id, 'value', ev.target.value)}
                        className="h-8 text-xs font-bold w-28 bg-white rounded-lg"
                      />
                      <Input
                        placeholder="e.g. =Basic * 0.10"
                        value={e.formula || ''}
                        onChange={(ev) => handleUpdateEarning(e.id, 'formula', ev.target.value)}
                        className="h-8 text-[11px] font-mono flex-1 bg-white rounded-lg"
                      />
                    </div>
                    {e.isCustom && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveEarning(e.id)}
                        className="h-7 w-7 text-rose-500 rounded-lg"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Quick Add Custom Earning */}
            <div className="flex items-center gap-2 pt-1">
              <Input
                placeholder="New Allowance Name (e.g. Special Allowance)"
                value={newEarningName}
                onChange={(e) => setNewEarningName(e.target.value)}
                className="h-8 text-xs rounded-xl flex-1"
              />
              <Input
                type="number"
                placeholder="Amount (₹)"
                value={newEarningValue}
                onChange={(e) => setNewEarningValue(e.target.value)}
                className="h-8 text-xs rounded-xl w-28"
              />
              <Button
                type="button"
                size="sm"
                onClick={handleAddEarning}
                className="h-8 px-3 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Add
              </Button>
            </div>
          </div>

          <Separator />

          {/* Section 3: Deductions (EPF, ESI, TDS, Advance, Others) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b pb-1.5">
              <span className="text-xs font-black uppercase tracking-wider text-rose-700 flex items-center gap-1.5">
                Deductions & Statutory Taxes
              </span>
              <span className="text-[11px] font-bold text-rose-700">
                Total Deductions: ₹{computedTotalDeductions.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-bold text-slate-600 uppercase">EPF (@ 24%)</Label>
                  <span className="text-[8px] font-bold text-purple-700">
                    {hasAppliedStructure ? `₹${epfValue}` : 'Exempt'}
                  </span>
                </div>
                <Input
                  type={epfFormula ? 'text' : 'number'}
                  value={epfFormula || epfValue}
                  disabled={!hasAppliedStructure && !isManualEpf && !epfFormula}
                  onChange={(e) => {
                    const v = e.target.value;
                    setIsManualEpf(true);
                    if (v.trim().startsWith('=')) {
                      setEpfFormula(v);
                      const res = evaluateCustomFormula(v, liveCtx());
                      if (res !== null) setEpfValue(res);
                    } else { setEpfFormula(''); setEpfValue(Number(v) || 0); }
                  }}
                  className="h-9 text-xs font-bold text-purple-900 rounded-xl font-mono"
                  placeholder="=Basic*0.24"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-bold text-slate-600 uppercase">ESI (₹)</Label>
                  <span className="text-[8px] font-bold text-rose-700">₹{esiValue}</span>
                </div>
                <Input
                  type={esiFormula ? 'text' : 'number'}
                  value={esiFormula || esiValue}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.trim().startsWith('=')) {
                      setEsiFormula(v);
                      const res = evaluateCustomFormula(v, liveCtx());
                      if (res !== null) setEsiValue(res);
                    } else { setEsiFormula(''); setEsiValue(Number(v) || 0); }
                  }}
                  className="h-9 text-xs font-bold text-rose-700 rounded-xl font-mono"
                  placeholder="=Gross*0.0075"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">TDS Tax (₹)</Label>
                <Input
                  type={tdsFormula ? 'text' : 'number'}
                  value={tdsFormula || tdsValue}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.trim().startsWith('=')) {
                      setTdsFormula(v);
                      const res = evaluateCustomFormula(v, liveCtx());
                      if (res !== null) setTdsValue(res);
                    } else { setTdsFormula(''); setTdsValue(Number(v) || 0); }
                  }}
                  className="h-9 text-xs font-bold text-rose-700 rounded-xl font-mono"
                  placeholder="=Gross*0.10"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">Advance Rec. (₹)</Label>
                <Input
                  type={advanceFormula ? 'text' : 'number'}
                  value={advanceFormula || advanceValue}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.trim().startsWith('=')) {
                      setAdvanceFormula(v);
                      const res = evaluateCustomFormula(v, liveCtx());
                      if (res !== null) setAdvanceValue(res);
                    } else { setAdvanceFormula(''); setAdvanceValue(Number(v) || 0); }
                  }}
                  className="h-9 text-xs font-bold text-amber-700 rounded-xl font-mono"
                  placeholder="e.g. 5000"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">Prof. Tax (₹)</Label>
                <Input
                  type={professionalTaxFormula ? 'text' : 'number'}
                  value={professionalTaxFormula || professionalTax}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.trim().startsWith('=')) {
                      setProfessionalTaxFormula(v);
                      const res = evaluateCustomFormula(v, liveCtx());
                      if (res !== null) setProfessionalTax(res);
                    } else { setProfessionalTaxFormula(''); setProfessionalTax(Number(v) || 0); }
                  }}
                  className="h-9 text-xs font-bold rounded-xl font-mono"
                  placeholder="e.g. 200"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">Recovery (₹)</Label>
                <Input
                  type={recoveryFormula ? 'text' : 'number'}
                  value={recoveryFormula || recoveryValue}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.trim().startsWith('=')) {
                      setRecoveryFormula(v);
                      const res = evaluateCustomFormula(v, liveCtx());
                      if (res !== null) setRecoveryValue(res);
                    } else { setRecoveryFormula(''); setRecoveryValue(Number(v) || 0); }
                  }}
                  className="h-9 text-xs font-bold rounded-xl font-mono"
                  placeholder="e.g. 1000"
                />
              </div>
            </div>

            {/* Other Custom Deductions */}
            {otherDeductions.length > 0 && (
              <div className="space-y-2 pt-1">
                {otherDeductions.map((d) => (
                  <div key={d.id} className="p-2.5 rounded-xl border bg-slate-50 flex items-center gap-2">
                    <span className="w-1/3 text-xs font-bold text-slate-800 truncate">{d.name}</span>
                    <div className="flex-1 flex items-center gap-2">
                      <Input
                        type="number"
                        placeholder="Amount"
                        value={d.value}
                        onChange={(ev) => handleUpdateDeduction(d.id, 'value', ev.target.value)}
                        className="h-8 text-xs font-bold w-28 bg-white rounded-lg"
                      />
                      <Input
                        placeholder="e.g. =Basic * 0.05"
                        value={d.formula || ''}
                        onChange={(ev) => handleUpdateDeduction(d.id, 'formula', ev.target.value)}
                        className="h-8 text-[11px] font-mono flex-1 bg-white rounded-lg"
                      />
                    </div>
                    {d.isCustom && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveDeduction(d.id)}
                        className="h-7 w-7 text-rose-500 rounded-lg"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Quick Add Custom Deduction */}
            <div className="flex items-center gap-2 pt-1">
              <Input
                placeholder="New Deduction Name (e.g. Loan Recovery)"
                value={newDeductionName}
                onChange={(e) => setNewDeductionName(e.target.value)}
                className="h-8 text-xs rounded-xl flex-1"
              />
              <Input
                type="number"
                placeholder="Amount (₹)"
                value={newDeductionValue}
                onChange={(e) => setNewDeductionValue(e.target.value)}
                className="h-8 text-xs rounded-xl w-28"
              />
              <Button
                type="button"
                size="sm"
                onClick={handleAddDeduction}
                className="h-8 px-3 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white"
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Add
              </Button>
            </div>
          </div>

          {/* Section 4: Live Recalculated Summary Card + Gross/Net formula overrides */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">Gross Override Formula (optional)</Label>
                <Input placeholder="e.g. =Basic + Earnings" value={grossFormula} onChange={(e) => setGrossFormula(e.target.value)} className="h-9 text-[11px] font-mono rounded-xl" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">Net Override Formula (optional)</Label>
                <Input placeholder="e.g. =Gross - Deductions" value={netFormula} onChange={(e) => setNetFormula(e.target.value)} className="h-9 text-[11px] font-mono rounded-xl" />
              </div>
            </div>
          <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 text-white flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-6">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
                  Gross Salary
                </span>
                <span className="text-base font-black text-white">
                  ₹{computedGross.toLocaleString('en-IN')}
                </span>
              </div>
              <span className="text-slate-600 font-bold">-</span>
              <div>
                <span className="text-[10px] font-bold text-rose-300 uppercase tracking-widest block">
                  Deductions
                </span>
                <span className="text-base font-black text-rose-400">
                  ₹{computedTotalDeductions.toLocaleString('en-IN')}
                </span>
              </div>
              <span className="text-slate-600 font-bold">=</span>
              <div>
                <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-widest block">
                  Net Payable Pay
                </span>
                <span className="text-xl font-black text-emerald-400">
                  ₹{computedNet.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>
          </div>
        </ScrollArea>

        <DialogFooter className="p-4 bg-slate-50 border-t flex items-center justify-between gap-2 shrink-0">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="rounded-xl font-bold text-xs"
          >
            Cancel
          </Button>

          <Button
            type="button"
            onClick={handleSaveOverrides}
            disabled={isSaving}
            className="rounded-xl font-black text-xs px-6 bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg gap-1.5"
          >
            {isSaving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save & Update Draft Without Errors
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
