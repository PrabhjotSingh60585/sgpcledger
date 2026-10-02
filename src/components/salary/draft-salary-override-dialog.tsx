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
  Lock,
  ShieldCheck,
} from 'lucide-react';
import type { Salary, Employee, EarningComponent, DeductionComponent } from '@/lib/types';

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
  const [lwp, setLwp] = React.useState<number>(0);
  const [breakDays, setBreakDays] = React.useState<number>(0);
  const [payableDays, setPayableDays] = React.useState<number>(30);

  // Base Salary
  const [baseAmount, setBaseAmount] = React.useState<number>(0);
  const [proratedBasic, setProratedBasic] = React.useState<number>(0);
  const [isManualBasicOverride, setIsManualBasicOverride] = React.useState(false);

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
  const [tdsValue, setTdsValue] = React.useState<number>(0);
  const [advanceValue, setAdvanceValue] = React.useState<number>(0);
  const [otherDeductions, setOtherDeductions] = React.useState<EditableComponent[]>([]);
  const [newDeductionName, setNewDeductionName] = React.useState('');
  const [newDeductionValue, setNewDeductionValue] = React.useState('');

  // Evaluate Custom Excel-like formula string
  const evaluateCustomFormula = (
    formulaStr: string,
    context: { basic: number; gross: number; days: number; totalDays: number }
  ): number | null => {
    if (!formulaStr || !formulaStr.startsWith('=')) return null;
    try {
      let expr = formulaStr.substring(1).trim();
      expr = expr.replace(/Basic/gi, String(context.basic));
      expr = expr.replace(/Gross/gi, String(context.gross));
      expr = expr.replace(/PayableDays/gi, String(context.days));
      expr = expr.replace(/TotalDays/gi, String(context.totalDays));

      // Sanitize: allow only numbers and basic math operators
      if (!/^[\d\s+\-*/.()]+$/.test(expr)) return null;

      // eslint-disable-next-line no-new-func
      const result = Function(`"use strict"; return (${expr});`)();
      return typeof result === 'number' && !isNaN(result) ? Math.round(result) : null;
    } catch {
      return null;
    }
  };

  // Populate state on salary open
  React.useEffect(() => {
    if (salary && open) {
      const daysInMonth = salary.totalDays || 30;
      setTotalDays(daysInMonth);
      setLwp(salary.lwp || 0);
      setBreakDays(salary.breakDays || 0);

      const netDays = Math.max(0, daysInMonth - (salary.lwp || 0) - (salary.breakDays || 0));
      setPayableDays(salary.payableDays || netDays);

      const base = salary.baseAmount || employee?.amount || 0;
      setBaseAmount(base);
      setProratedBasic(salary.basicSalary || Math.round((base / daysInMonth) * netDays));

      // Earnings mapping
      const mappedEarnings: EditableComponent[] = (salary.earnings || []).map((e: any, idx: number) => ({
        id: e.id || `earn-${idx}`,
        name: e.name,
        value: Number(e.value) || 0,
        formula: e.formula || '',
        isCustom: e.isCustom || false,
      }));
      setEarnings(mappedEarnings);

      // Deductions mapping
      setEpfValue(salary.epfDeduction || 0);
      setEsiValue(salary.esiDeduction || 0);
      setTdsValue(salary.tdsDeduction || 0);
      setAdvanceValue(salary.advance || 0);

      const mappedOtherDeductions: EditableComponent[] = (salary.deductions || [])
        .filter((d: any) => {
          const n = (d.name || '').toLowerCase();
          return !['epf', 'esi', 'tds', 'advance', 'recovery'].includes(n);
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

  // Recalculate payable days & prorated basic when days change
  React.useEffect(() => {
    const net = Math.max(0, totalDays - lwp - breakDays);
    setPayableDays(net);
    if (!isManualBasicOverride && totalDays > 0) {
      setProratedBasic(Math.round((baseAmount / totalDays) * net));
    }
  }, [totalDays, lwp, breakDays, baseAmount, isManualBasicOverride]);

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

  // Live totals calculation
  const totalEarnings = React.useMemo(() => {
    return earnings.reduce((sum, e) => sum + (Number(e.value) || 0), 0);
  }, [earnings]);

  const computedGross = React.useMemo(() => {
    return proratedBasic + totalEarnings;
  }, [proratedBasic, totalEarnings]);

  const otherDeductionsSum = React.useMemo(() => {
    return otherDeductions.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  }, [otherDeductions]);

  const computedTotalDeductions = React.useMemo(() => {
    return (
      (Number(epfValue) || 0) +
      (Number(esiValue) || 0) +
      (Number(tdsValue) || 0) +
      (Number(advanceValue) || 0) +
      otherDeductionsSum
    );
  }, [epfValue, esiValue, tdsValue, advanceValue, otherDeductionsSum]);

  const computedNet = React.useMemo(() => {
    return Math.max(0, computedGross - computedTotalDeductions);
  }, [computedGross, computedTotalDeductions]);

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
            days: payableDays,
            totalDays,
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
            days: payableDays,
            totalDays,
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
        baseAmount: Number(baseAmount),
        basicSalary: Number(proratedBasic),
        totalDays: Number(totalDays),
        payableDays: Number(payableDays),
        lwp: Number(lwp),
        breakDays: Number(breakDays),
        grossSalary: Number(computedGross),
        netSalary: Number(computedNet),
        epfDeduction: Number(epfValue),
        employerEpf: Math.round((Number(epfValue) || 0) / 2), // Standard 12% employer share
        esiDeduction: Number(esiValue),
        employerEsi: Math.round((Number(esiValue) || 0) * 0.8125), // 3.25 / 4
        tdsDeduction: Number(tdsValue),
        advance: Number(advanceValue),
        otherDeductions: Number(otherDeductionsSum),
        earnings: earnings.map((e) => ({
          id: e.id,
          name: e.name,
          value: Number(e.value) || 0,
          calculationType: 'Fixed' as const,
          isAttendanceBased: false,
          isCustom: e.isCustom || false,
          formula: e.formula || '',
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
          ...otherDeductions.map((d) => ({
            id: d.id,
            name: d.name,
            value: Number(d.value) || 0,
            calculationType: 'Fixed' as const,
            isAttendanceBased: false,
            isCustom: d.isCustom || false,
            formula: d.formula || '',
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
    } catch (err: any) {
      toast({
        title: 'Save Failed',
        description: err.message || 'Could not update draft salary record.',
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

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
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
                  type="number"
                  step="0.5"
                  value={payableDays}
                  onChange={(e) => setPayableDays(Number(e.target.value) || 0)}
                  className="h-9 text-xs font-black text-emerald-700 bg-emerald-50 rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-bold text-slate-600 uppercase flex items-center gap-1">
                    <Lock className="h-3 w-3 text-slate-400" />
                    Master Base Salary (Locked)
                  </Label>
                  <span className="text-[9px] text-slate-400 font-medium">Master Rate</span>
                </div>
                <Input
                  type="number"
                  value={baseAmount}
                  disabled
                  readOnly
                  className="h-9 text-xs font-bold bg-slate-100 text-slate-700 cursor-not-allowed rounded-xl border-slate-300"
                  title="Basic salary is locked per institutional rules. Change in Staff Data master record."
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
                  type="number"
                  value={proratedBasic}
                  disabled={!isManualBasicOverride}
                  onChange={(e) => setProratedBasic(Number(e.target.value) || 0)}
                  className="h-9 text-xs font-black text-slate-900 bg-slate-50 rounded-xl"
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

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-bold text-slate-600 uppercase">EPF (@ 24%)</Label>
                  <span className="text-[8px] font-bold text-purple-700">
                    {hasAppliedStructure ? `₹${epfValue}` : 'Exempt'}
                  </span>
                </div>
                <Input
                  type="number"
                  value={epfValue}
                  disabled={!hasAppliedStructure && !isManualEpf}
                  onChange={(e) => {
                    setIsManualEpf(true);
                    setEpfValue(Number(e.target.value) || 0);
                  }}
                  className="h-9 text-xs font-bold text-purple-900 rounded-xl"
                  title={!hasAppliedStructure ? 'Employee has no salary structure applied (EPF exempt)' : undefined}
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-bold text-slate-600 uppercase">ESI (₹)</Label>
                  <span className="text-[8px] font-bold text-rose-700">
                    {hasAppliedStructure ? `₹${esiValue}` : 'Exempt'}
                  </span>
                </div>
                <Input
                  type="number"
                  value={esiValue}
                  disabled={!hasAppliedStructure}
                  onChange={(e) => setEsiValue(Number(e.target.value) || 0)}
                  className="h-9 text-xs font-bold text-rose-700 rounded-xl"
                  title={!hasAppliedStructure ? 'Employee has no salary structure applied (ESI exempt)' : undefined}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">TDS Tax (₹)</Label>
                <Input
                  type="number"
                  value={tdsValue}
                  onChange={(e) => setTdsValue(Number(e.target.value) || 0)}
                  className="h-9 text-xs font-bold text-rose-700 rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-600 uppercase">Advance Rec. (₹)</Label>
                <Input
                  type="number"
                  value={advanceValue}
                  onChange={(e) => setAdvanceValue(Number(e.target.value) || 0)}
                  className="h-9 text-xs font-bold text-amber-700 rounded-xl"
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

          {/* Section 4: Live Recalculated Summary Card */}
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
