'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/firebase';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  TrendingUp,
  History,
  PlusCircle,
  Trash2,
  Edit,
  ShieldCheck,
  Calendar,
  Award,
  Layers,
  Search,
  Printer,
  Gift,
  FileCheck2,
  Eye,
  Loader2
} from 'lucide-react';
import type { Employee, Increment, IncrementCategory, ExtraBenefit } from '@/lib/types';
import { format, isValid } from 'date-fns';
import { cn } from '@/lib/utils';
import { v4 as uuidv4 } from 'uuid';

export const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export const COMMON_PAY_SCALES = [
  'PB-1 (5200-20200 + GP 1900)',
  'PB-1 (5200-20200 + GP 2400)',
  'PB-1 (5200-20200 + GP 2800)',
  'PB-2 (9300-34800 + GP 4200)',
  'PB-2 (9300-34800 + GP 4600)',
  'PB-2 (9300-34800 + GP 4800)',
  'PB-3 (15600-39100 + GP 5400)',
  'PB-3 (15600-39100 + GP 6600)',
  'PB-3 (15600-39100 + GP 7600)',
  '7th CPC Level 1 (18000-56900)',
  '7th CPC Level 2 (19900-63200)',
  '7th CPC Level 4 (25500-81100)',
  '7th CPC Level 6 (35400-112400)',
  '7th CPC Level 7 (44900-142400)',
  '7th CPC Level 8 (47600-151100)',
  '7th CPC Level 10 (56100-177500)',
  'Consolidated Basic Scale',
  'Executive Scale',
  'Adhoc Basic Scale',
];

export const COMMON_GRADES = [
  'Grade A (Senior Executive / Head)',
  'Grade B (Officer / Lecturer)',
  'Grade C (Junior / Assistant)',
  'Grade D (Support Staff / Attendant)',
  'Grade 1 (Special)',
  'Grade 2 (Senior)',
  'Grade 3 (Standard)',
  'Grade 4 (Junior)',
  'BPS-16',
  'BPS-17',
  'BPS-18',
  'BPS-19',
  'Senior Selection Grade',
  'Senior Lecturer Grade',
  'Headmaster Grade',
];

export const BENEFIT_SUGGESTIONS = [
  'House Rent Allowance (HRA)',
  'Dearness Allowance (DA)',
  'Medical Allowance',
  'Transport / Conveyance Allowance',
  'Special Duty Allowance',
  'Academic / Research Allowance',
  'Washing Allowance',
  'Hardship / Remote Area Allowance',
  'Mobile & Internet Perk',
  'Annual Loyalty Perk',
  'Children Education Allowance',
  'Performance Incentive',
  'Executive Allowance',
];

const INCREMENT_CATEGORIES: IncrementCategory[] = [
  'Annual Increment',
  'Promotion',
  'Pay Scale Revision',
  'Special Increment',
  'Stagnation Increment',
  'DA Hike',
  'Contractual Revision',
  'Other',
];

// Helper to safely format date
function formatDateSafe(dateStr?: string, fmt: string = 'dd MMM yyyy') {
  if (!dateStr) return '---';
  try {
    const d = new Date(dateStr);
    return isValid(d) ? format(d, fmt) : dateStr;
  } catch {
    return dateStr;
  }
}

/**
 * Dialog to add a new increment with full metadata:
 * - Pay Scale Name
 * - Grade
 * - Designation
 * - Extra Benefits breakdown
 * - Order Number, Sanction Date, Sanctioned By
 * - Effective Date
 * - Remarks
 */
export function AddIncrementDialog({ employee }: { employee: Employee }) {
  const { addEmployeeIncrement, currentUserProfile } = useData();
  const { user } = useUser();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);

  // Form State
  const [type, setType] = React.useState<'increase' | 'decrease'>('increase');
  const [calcMode, setCalcMode] = React.useState<'percentage' | 'fixed' | 'target'>('percentage');
  const [changeValue, setChangeValue] = React.useState<number>(3); // default 3% annual increment
  const [directNewAmount, setDirectNewAmount] = React.useState<number>(employee.amount);
  const [effectiveDate, setEffectiveDate] = React.useState<string>(new Date().toISOString().split('T')[0]);
  const [orderDate, setOrderDate] = React.useState<string>(new Date().toISOString().split('T')[0]);
  const [orderNumber, setOrderNumber] = React.useState<string>('');
  const [sanctionedBy, setSanctionedBy] = React.useState<string>('');
  const [category, setCategory] = React.useState<IncrementCategory>('Annual Increment');
  const [payScaleName, setPayScaleName] = React.useState<string>(employee.payScaleName || '');
  const [grade, setGrade] = React.useState<string>(employee.grade || '');
  const [designation, setDesignation] = React.useState<string>(employee.designation || '');
  const [remarks, setRemarks] = React.useState<string>('');
  const [extraBenefits, setExtraBenefits] = React.useState<ExtraBenefit[]>(
    employee.extraBenefits && employee.extraBenefits.length > 0 
      ? employee.extraBenefits.map(b => ({ ...b }))
      : []
  );

  // Reset values when opened
  React.useEffect(() => {
    if (open) {
      setType('increase');
      setCalcMode('percentage');
      setChangeValue(3);
      setDirectNewAmount(Math.round(employee.amount * 1.03));
      setEffectiveDate(new Date().toISOString().split('T')[0]);
      setOrderDate(new Date().toISOString().split('T')[0]);
      setOrderNumber('');
      setSanctionedBy('');
      setCategory('Annual Increment');
      setPayScaleName(employee.payScaleName || '');
      setGrade(employee.grade || '');
      setDesignation(employee.designation || '');
      setRemarks('');
      setExtraBenefits(
        employee.extraBenefits && employee.extraBenefits.length > 0 
          ? employee.extraBenefits.map(b => ({ ...b }))
          : []
      );
    }
  }, [open, employee]);

  // Derived calculations
  const calculatedNewAmount = React.useMemo(() => {
    const base = employee.amount || 0;
    if (calcMode === 'target') {
      return Math.max(0, directNewAmount);
    }
    const val = Number(changeValue) || 0;
    let diff = 0;
    if (calcMode === 'percentage') {
      diff = base * (val / 100);
    } else {
      diff = val;
    }
    return type === 'increase' ? Math.round(base + diff) : Math.max(0, Math.round(base - diff));
  }, [employee.amount, type, calcMode, changeValue, directNewAmount]);

  const effectiveDiff = calculatedNewAmount - (employee.amount || 0);
  const effectivePercentage = employee.amount > 0 ? ((effectiveDiff / employee.amount) * 100).toFixed(2) : '0';

  const totalExtraBenefits = React.useMemo(() => {
    return extraBenefits.reduce((sum, b) => sum + (Number(b.amount) || 0), 0);
  }, [extraBenefits]);

  const revisedGrossPackage = calculatedNewAmount + totalExtraBenefits;

  // Extra benefits helper
  const addBenefitItem = () => {
    setExtraBenefits(prev => [
      ...prev,
      {
        id: uuidv4(),
        name: 'House Rent Allowance (HRA)',
        amount: 0,
        type: 'monthly',
        remarks: ''
      }
    ]);
  };

  const removeBenefitItem = (id: string) => {
    setExtraBenefits(prev => prev.filter(b => b.id !== id));
  };

  const updateBenefitItem = (id: string, field: keyof ExtraBenefit, value: any) => {
    setExtraBenefits(prev => prev.map(b => b.id === id ? { ...b, [field]: value } : b));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (calculatedNewAmount <= 0) {
      toast({ variant: 'destructive', title: 'Invalid Amount', description: 'Revised base amount must be greater than zero.' });
      return;
    }

    setIsSaving(true);
    try {
      const isAutoApproved = false; // By default requires administrative sanction approval
      const incrementRecord: Omit<Increment, 'id'> = {
        date: new Date().toISOString(),
        effectiveDate: new Date(effectiveDate).toISOString(),
        previousAmount: employee.amount || 0,
        newAmount: calculatedNewAmount,
        type: effectiveDiff >= 0 ? 'increase' : 'decrease',
        changeType: calcMode === 'percentage' ? 'percentage' : 'fixed',
        changeValue: calcMode === 'percentage' ? Number(changeValue) : Math.abs(effectiveDiff),
        payScaleName: payScaleName.trim() || undefined,
        previousPayScaleName: employee.payScaleName || undefined,
        grade: grade.trim() || undefined,
        previousGrade: employee.grade || undefined,
        designation: designation.trim() || employee.designation,
        previousDesignation: employee.designation || undefined,
        category: category,
        orderNumber: orderNumber.trim() || undefined,
        orderDate: orderDate ? new Date(orderDate).toISOString() : undefined,
        sanctionedBy: sanctionedBy.trim() || undefined,
        recordedBy: user?.uid || undefined,
        recordedByName: currentUserProfile?.displayName || user?.email || 'Authorized Administrator',
        remarks: remarks.trim() || undefined,
        extraBenefits: extraBenefits.map(b => ({
          ...b,
          amount: Number(b.amount) || 0
        })),
        extraBenefitsTotal: totalExtraBenefits,
        newGrossAmount: revisedGrossPackage,
        status: 'Pending',
        isApproved: false,
      };

      await addEmployeeIncrement(employee.id, incrementRecord);

      toast({
        title: 'Increment Logged (Pending Approval)',
        description: `Logged proposed revision for ${employee.name}. Base salary remains ${currencyFormatter.format(employee.amount || 0)} until administrative approval is granted.`
      });

      setOpen(false);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error Recording Increment', description: err.message || 'Failed to commit increment.' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="h-8 rounded-xl font-black text-[9px] uppercase gap-1.5 border border-amber-300 text-amber-700 bg-amber-50/70 hover:bg-amber-100 hover:border-amber-400 flex items-center px-3 shadow-xs transition-all active:scale-95"
          title="Record Salary Increment / Promotion"
        >
          <TrendingUp className="h-3.5 w-3.5 text-amber-600" />
          <span>Increment</span>
        </button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-[900px] max-h-[92vh] flex flex-col overflow-hidden rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900 bg-white">
        <DialogHeader className="p-7 pb-5 bg-gradient-to-r from-amber-500/10 via-amber-50 to-orange-50/40 border-b shrink-0 text-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/30">
                <TrendingUp className="h-6 w-6" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black uppercase tracking-tight text-slate-900">
                  Record Staff Increment & Pay Revision
                </DialogTitle>
                <DialogDescription className="text-xs font-semibold text-slate-600">
                  Institutional service registry revision for <b>{employee.name}</b> ({employee.designation})
                </DialogDescription>
              </div>
            </div>
            <Badge className="bg-amber-500 text-white font-black text-[10px] uppercase tracking-wider px-3 py-1 shadow-sm">
              Sr. #{employee.srNo || '1'}
            </Badge>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <ScrollArea className="flex-1 p-7 text-slate-900">
            <div className="space-y-7">
              {/* SECTION 1: Baseline Comparison Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 shadow-xs">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                    Current Monthly Base
                  </span>
                  <p className="text-xl font-black text-slate-700">
                    {currencyFormatter.format(employee.amount || 0)}
                  </p>
                  <span className="text-[10px] font-semibold text-slate-500 mt-1 block truncate">
                    Scale: {employee.payScaleName || 'Not Assigned'}
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 shadow-xs">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block mb-1">
                    Revised Monthly Base
                  </span>
                  <p className="text-2xl font-black text-emerald-800">
                    {currencyFormatter.format(calculatedNewAmount)}
                  </p>
                  <span className="text-[10px] font-black text-emerald-700 mt-1 flex items-center gap-1">
                    {effectiveDiff >= 0 ? '+' : ''}{currencyFormatter.format(effectiveDiff)} ({effectivePercentage}%)
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 shadow-xs">
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 block mb-1">
                    Total Revised Gross
                  </span>
                  <p className="text-2xl font-black text-indigo-900">
                    {currencyFormatter.format(revisedGrossPackage)}
                  </p>
                  <span className="text-[10px] font-bold text-indigo-700 mt-1 block">
                    Includes {currencyFormatter.format(totalExtraBenefits)} Extra Perks
                  </span>
                </div>
              </div>

              {/* SECTION 2: Revision Details & Calculation */}
              <div className="space-y-4 bg-slate-50/70 p-5 rounded-3xl border border-slate-200/80">
                <div className="flex items-center gap-2 text-slate-800 font-black text-xs uppercase tracking-wider">
                  <Award className="h-4 w-4 text-amber-600" />
                  <span>1. Increment Configuration & Classification</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-slate-600">Category / Event*</Label>
                    <Select value={category} onValueChange={(v) => setCategory(v as IncrementCategory)}>
                      <SelectTrigger className="h-10 rounded-xl bg-white border-slate-200 font-bold text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl shadow-xl">
                        {INCREMENT_CATEGORIES.map(c => (
                          <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-slate-600">Adjustment Type</Label>
                    <Select value={type} onValueChange={(v: any) => setType(v)}>
                      <SelectTrigger className="h-10 rounded-xl bg-white border-slate-200 font-bold text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl shadow-xl">
                        <SelectItem value="increase" className="font-bold text-emerald-600">Increase (+)</SelectItem>
                        <SelectItem value="decrease" className="font-bold text-rose-600">Decrease / Recovery (-)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-slate-600">Calculation Method</Label>
                    <Select value={calcMode} onValueChange={(v: any) => setCalcMode(v)}>
                      <SelectTrigger className="h-10 rounded-xl bg-white border-slate-200 font-bold text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl shadow-xl">
                        <SelectItem value="percentage" className="font-bold">Percentage (%) Increment</SelectItem>
                        <SelectItem value="fixed" className="font-bold">Fixed INR Step Amount</SelectItem>
                        <SelectItem value="target" className="font-bold">Direct Target Base Pay</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {calcMode === 'percentage' && (
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-black uppercase text-slate-600">Increment % Rate</Label>
                      <div className="relative">
                        <Input
                          type="number"
                          step="0.1"
                          min="0"
                          value={changeValue}
                          onChange={e => setChangeValue(Number(e.target.value))}
                          className="h-10 rounded-xl bg-white border-slate-200 font-black text-sm pr-8"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 font-black text-slate-400 text-xs">%</span>
                      </div>
                    </div>
                  )}

                  {calcMode === 'fixed' && (
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-black uppercase text-slate-600">Fixed Increment (INR)</Label>
                      <Input
                        type="number"
                        min="0"
                        value={changeValue}
                        onChange={e => setChangeValue(Number(e.target.value))}
                        className="h-10 rounded-xl bg-white border-slate-200 font-black text-sm"
                        placeholder="e.g. 1500"
                      />
                    </div>
                  )}

                  {calcMode === 'target' && (
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-black uppercase text-slate-600">Direct Target Basic (INR)</Label>
                      <Input
                        type="number"
                        min="0"
                        value={directNewAmount}
                        onChange={e => setDirectNewAmount(Number(e.target.value))}
                        className="h-10 rounded-xl bg-white border-slate-200 font-black text-sm text-emerald-700"
                        placeholder="e.g. 45000"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-slate-600">Effective Date*</Label>
                    <Input
                      type="date"
                      value={effectiveDate}
                      onChange={e => setEffectiveDate(e.target.value)}
                      required
                      className="h-10 rounded-xl bg-white border-slate-200 font-bold text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 3: Pay Scale & Grade Assignment */}
              <div className="space-y-4 bg-slate-50/70 p-5 rounded-3xl border border-slate-200/80">
                <div className="flex items-center gap-2 text-slate-800 font-black text-xs uppercase tracking-wider">
                  <Layers className="h-4 w-4 text-indigo-600" />
                  <span>2. Pay Scale & Grade Designation</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-slate-600">Pay Scale Name</Label>
                    <Input
                      list="payscale-suggestions"
                      value={payScaleName}
                      onChange={e => setPayScaleName(e.target.value)}
                      placeholder="e.g. PB-2 (9300-34800 + GP 4200)"
                      className="h-10 rounded-xl bg-white border-slate-200 font-bold text-xs"
                    />
                    <datalist id="payscale-suggestions">
                      {COMMON_PAY_SCALES.map(p => <option key={p} value={p} />)}
                    </datalist>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-slate-600">Grade / Pay Grade</Label>
                    <Input
                      list="grade-suggestions"
                      value={grade}
                      onChange={e => setGrade(e.target.value)}
                      placeholder="e.g. Grade A / BPS-16"
                      className="h-10 rounded-xl bg-white border-slate-200 font-bold text-xs"
                    />
                    <datalist id="grade-suggestions">
                      {COMMON_GRADES.map(g => <option key={g} value={g} />)}
                    </datalist>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-slate-600">Designation (Post Revision)</Label>
                    <Input
                      value={designation}
                      onChange={e => setDesignation(e.target.value)}
                      placeholder="e.g. Senior Lecturer"
                      className="h-10 rounded-xl bg-white border-slate-200 font-bold text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 4: Extra Benefits & Allowances Repeater */}
              <div className="space-y-4 bg-indigo-50/40 p-5 rounded-3xl border border-indigo-100">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-indigo-950 font-black text-xs uppercase tracking-wider">
                    <Gift className="h-4 w-4 text-indigo-600" />
                    <span>3. Extra Benefits & Allowances Matrix ({extraBenefits.length})</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addBenefitItem}
                    className="h-8 rounded-xl bg-white text-indigo-600 border-indigo-200 font-bold text-xs shadow-xs hover:bg-indigo-50"
                  >
                    <PlusCircle className="h-3.5 w-3.5 mr-1" /> Add Extra Benefit
                  </Button>
                </div>

                {extraBenefits.length === 0 ? (
                  <div className="p-4 text-center rounded-2xl bg-white/70 border border-dashed border-indigo-200 text-indigo-700/60 text-xs font-semibold">
                    No extra allowances attached. Click <b>"Add Extra Benefit"</b> to record HRA, DA, Medical, Conveyance, or special perks.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {extraBenefits.map((benefit, idx) => (
                      <div key={benefit.id} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-3 rounded-2xl bg-white border border-indigo-100 shadow-xs">
                        <div className="sm:col-span-5 space-y-1">
                          <Label className="text-[9px] font-black uppercase text-slate-500">Benefit Name</Label>
                          <Input
                            list={`benefit-names-${idx}`}
                            value={benefit.name}
                            onChange={e => updateBenefitItem(benefit.id, 'name', e.target.value)}
                            placeholder="e.g. HRA / Special Allowance"
                            className="h-9 rounded-xl bg-slate-50 border-slate-200 font-bold text-xs"
                          />
                          <datalist id={`benefit-names-${idx}`}>
                            {BENEFIT_SUGGESTIONS.map(s => <option key={s} value={s} />)}
                          </datalist>
                        </div>

                        <div className="sm:col-span-3 space-y-1">
                          <Label className="text-[9px] font-black uppercase text-slate-500">Monthly Amount (INR)</Label>
                          <Input
                            type="number"
                            min="0"
                            value={benefit.amount}
                            onChange={e => updateBenefitItem(benefit.id, 'amount', Number(e.target.value))}
                            className="h-9 rounded-xl bg-indigo-50/70 border-indigo-200 font-black text-xs text-indigo-900"
                          />
                        </div>

                        <div className="sm:col-span-3 space-y-1">
                          <Label className="text-[9px] font-black uppercase text-slate-500">Notes / Basis</Label>
                          <Input
                            value={benefit.remarks || ''}
                            onChange={e => updateBenefitItem(benefit.id, 'remarks', e.target.value)}
                            placeholder="e.g. 10% of Basic"
                            className="h-9 rounded-xl bg-slate-50 border-slate-200 font-medium text-xs"
                          />
                        </div>

                        <div className="sm:col-span-1 flex justify-end pb-0.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeBenefitItem(benefit.id)}
                            className="h-8 w-8 rounded-xl text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                            title="Remove Perk"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}

                    <div className="flex items-center justify-between pt-2 px-2 text-xs font-black text-indigo-900">
                      <span>Total Extra Monthly Allowances:</span>
                      <span className="text-sm text-indigo-700 font-black">{currencyFormatter.format(totalExtraBenefits)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* SECTION 5: Sanction Order & Audit Authorization */}
              <div className="space-y-4 bg-slate-50/70 p-5 rounded-3xl border border-slate-200/80">
                <div className="flex items-center gap-2 text-slate-800 font-black text-xs uppercase tracking-wider">
                  <FileCheck2 className="h-4 w-4 text-emerald-600" />
                  <span>4. Sanction Order & Audit Reference</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-slate-600">Order / Ref Number</Label>
                    <Input
                      value={orderNumber}
                      onChange={e => setOrderNumber(e.target.value)}
                      placeholder="e.g. SGPC/EST/2026/891"
                      className="h-10 rounded-xl bg-white border-slate-200 font-bold text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-slate-600">Sanction Order Date</Label>
                    <Input
                      type="date"
                      value={orderDate}
                      onChange={e => setOrderDate(e.target.value)}
                      className="h-10 rounded-xl bg-white border-slate-200 font-bold text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-slate-600">Sanctioned / Approved By</Label>
                    <Input
                      value={sanctionedBy}
                      onChange={e => setSanctionedBy(e.target.value)}
                      placeholder="e.g. President / Director / HR"
                      className="h-10 rounded-xl bg-white border-slate-200 font-bold text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase text-slate-600">Audit Remarks & Justification</Label>
                  <Textarea
                    rows={2}
                    value={remarks}
                    onChange={e => setRemarks(e.target.value)}
                    placeholder="e.g. Approved under 2026 Annual Appraisal matrix as per governing council resolution..."
                    className="rounded-2xl bg-white border-slate-200 text-xs font-medium resize-none p-3 shadow-xs"
                  />
                </div>
              </div>
            </div>
          </ScrollArea>

          <DialogFooter className="p-5 px-7 bg-slate-50 border-t shrink-0 flex items-center justify-between">
            <div className="text-[11px] font-bold text-slate-500">
              Audit Author: <span className="font-black text-slate-800">{currentUserProfile?.displayName || user?.email || 'Admin'}</span>
            </div>
            <div className="flex gap-3">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setOpen(false)}
                className="rounded-xl font-bold px-6 h-11"
              >
                Discard
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                className="rounded-xl font-black px-8 h-11 shadow-lg bg-amber-500 hover:bg-amber-600 text-white uppercase text-xs tracking-wider"
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ShieldCheck className="h-4 w-4 mr-2" />}
                Commit & Log Increment
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Edit dialog to modify an existing increment record
 */
export function EditIncrementDialog({
  employee,
  increment,
  open,
  onOpenChange
}: {
  employee: Employee;
  increment: Increment;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { updateEmployeeIncrement } = useData();
  const { toast } = useToast();
  const [isSaving, setIsSaving] = React.useState(false);

  const [category, setCategory] = React.useState<IncrementCategory>(increment.category || 'Annual Increment');
  const [newAmount, setNewAmount] = React.useState<number>(increment.newAmount);
  const [effectiveDate, setEffectiveDate] = React.useState<string>(
    increment.effectiveDate ? increment.effectiveDate.split('T')[0] : ''
  );
  const [payScaleName, setPayScaleName] = React.useState<string>(increment.payScaleName || '');
  const [grade, setGrade] = React.useState<string>(increment.grade || '');
  const [designation, setDesignation] = React.useState<string>(increment.designation || '');
  const [orderNumber, setOrderNumber] = React.useState<string>(increment.orderNumber || '');
  const [orderDate, setOrderDate] = React.useState<string>(
    increment.orderDate ? increment.orderDate.split('T')[0] : ''
  );
  const [sanctionedBy, setSanctionedBy] = React.useState<string>(increment.sanctionedBy || '');
  const [remarks, setRemarks] = React.useState<string>(increment.remarks || '');
  const [extraBenefits, setExtraBenefits] = React.useState<ExtraBenefit[]>(
    increment.extraBenefits ? increment.extraBenefits.map(b => ({ ...b })) : []
  );

  React.useEffect(() => {
    if (open) {
      setCategory(increment.category || 'Annual Increment');
      setNewAmount(increment.newAmount);
      setEffectiveDate(increment.effectiveDate ? increment.effectiveDate.split('T')[0] : '');
      setPayScaleName(increment.payScaleName || '');
      setGrade(increment.grade || '');
      setDesignation(increment.designation || '');
      setOrderNumber(increment.orderNumber || '');
      setOrderDate(increment.orderDate ? increment.orderDate.split('T')[0] : '');
      setSanctionedBy(increment.sanctionedBy || '');
      setRemarks(increment.remarks || '');
      setExtraBenefits(increment.extraBenefits ? increment.extraBenefits.map(b => ({ ...b })) : []);
    }
  }, [open, increment]);

  const addBenefit = () => {
    setExtraBenefits(prev => [
      ...prev,
      { id: uuidv4(), name: 'Special Allowance', amount: 0, type: 'monthly', remarks: '' }
    ]);
  };

  const removeBenefit = (id: string) => {
    setExtraBenefits(prev => prev.filter(b => b.id !== id));
  };

  const updateBenefit = (id: string, field: keyof ExtraBenefit, value: any) => {
    setExtraBenefits(prev => prev.map(b => b.id === id ? { ...b, [field]: value } : b));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const updates: Partial<Increment> = {
        category,
        newAmount: Number(newAmount),
        effectiveDate: effectiveDate ? new Date(effectiveDate).toISOString() : increment.effectiveDate,
        payScaleName: payScaleName.trim() || undefined,
        grade: grade.trim() || undefined,
        designation: designation.trim() || undefined,
        orderNumber: orderNumber.trim() || undefined,
        orderDate: orderDate ? new Date(orderDate).toISOString() : undefined,
        sanctionedBy: sanctionedBy.trim() || undefined,
        remarks: remarks.trim() || undefined,
        extraBenefits: extraBenefits.map(b => ({ ...b, amount: Number(b.amount) || 0 })),
      };

      await updateEmployeeIncrement(employee.id, increment.id, updates);
      toast({ title: 'Increment Record Updated', description: 'Changes saved to audit log.' });
      onOpenChange(false);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Update Error', description: err.message || 'Failed to update.' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[750px] max-h-[90vh] flex flex-col overflow-hidden rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900 bg-white">
        <DialogHeader className="p-6 bg-slate-50 border-b shrink-0 text-slate-900">
          <DialogTitle className="text-lg font-black uppercase text-slate-900">
            Edit Increment Entry: {employee.name}
          </DialogTitle>
          <DialogDescription className="text-xs font-medium text-slate-600">
            Modify historical record details or sanction documentation.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="flex flex-col flex-1 overflow-hidden">
          <ScrollArea className="flex-1 p-6 space-y-6">
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-600">Category</Label>
                  <Select value={category} onValueChange={(v) => setCategory(v as IncrementCategory)}>
                    <SelectTrigger className="h-10 rounded-xl bg-slate-50 font-bold text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent className="rounded-xl shadow-xl">
                      {INCREMENT_CATEGORIES.map(c => <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-600">Revised Base (INR)</Label>
                  <Input type="number" value={newAmount} onChange={e => setNewAmount(Number(e.target.value))} className="h-10 rounded-xl bg-slate-50 font-black text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-600">Effective Date</Label>
                  <Input type="date" value={effectiveDate} onChange={e => setEffectiveDate(e.target.value)} className="h-10 rounded-xl bg-slate-50 font-bold text-xs" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-600">Pay Scale Name</Label>
                  <Input value={payScaleName} onChange={e => setPayScaleName(e.target.value)} placeholder="e.g. PB-2" className="h-10 rounded-xl bg-slate-50 font-bold text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-600">Grade</Label>
                  <Input value={grade} onChange={e => setGrade(e.target.value)} placeholder="e.g. Grade A" className="h-10 rounded-xl bg-slate-50 font-bold text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-600">Designation</Label>
                  <Input value={designation} onChange={e => setDesignation(e.target.value)} className="h-10 rounded-xl bg-slate-50 font-bold text-xs" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-600">Order / Memo Number</Label>
                  <Input value={orderNumber} onChange={e => setOrderNumber(e.target.value)} className="h-10 rounded-xl bg-slate-50 font-bold text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-600">Order Date</Label>
                  <Input type="date" value={orderDate} onChange={e => setOrderDate(e.target.value)} className="h-10 rounded-xl bg-slate-50 font-bold text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-600">Sanctioned By</Label>
                  <Input value={sanctionedBy} onChange={e => setSanctionedBy(e.target.value)} className="h-10 rounded-xl bg-slate-50 font-bold text-xs" />
                </div>
              </div>

              {/* Extra Benefits in Edit Mode */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-black uppercase text-indigo-700">Extra Benefits Attached ({extraBenefits.length})</Label>
                  <Button type="button" variant="outline" size="sm" onClick={addBenefit} className="h-7 rounded-lg text-xs font-bold text-indigo-600">
                    <PlusCircle className="h-3 w-3 mr-1" /> Add Perk
                  </Button>
                </div>
                {extraBenefits.map((b) => (
                  <div key={b.id} className="grid grid-cols-12 gap-2 items-center bg-indigo-50/40 p-2.5 rounded-xl border border-indigo-100">
                    <Input value={b.name} onChange={e => updateBenefit(b.id, 'name', e.target.value)} className="col-span-6 h-8 rounded-lg bg-white text-xs font-bold" />
                    <Input type="number" value={b.amount} onChange={e => updateBenefit(b.id, 'amount', Number(e.target.value))} className="col-span-5 h-8 rounded-lg bg-white text-xs font-black text-indigo-900" />
                    <Button type="button" variant="ghost" size="icon" onClick={() => removeBenefit(b.id)} className="col-span-1 h-7 w-7 text-rose-500">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-600">Remarks / Reason</Label>
                <Textarea rows={2} value={remarks} onChange={e => setRemarks(e.target.value)} className="rounded-xl bg-slate-50 text-xs font-medium" />
              </div>
            </div>
          </ScrollArea>

          <DialogFooter className="p-4 px-6 bg-slate-50 border-t shrink-0">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} className="rounded-xl font-bold">Cancel</Button>
            <Button type="submit" disabled={isSaving} className="rounded-xl font-black bg-primary text-white">
              {isSaving ? 'Saving...' : 'Save Updates'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Modal to view official digital Sanction Certificate for a single increment
 */
export function IncrementDetailModal({
  employee,
  increment,
  open,
  onOpenChange
}: {
  employee: Employee;
  increment: Increment;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const diff = (increment.newAmount || 0) - (increment.previousAmount || 0);
  const diffPct = increment.previousAmount > 0 ? ((diff / increment.previousAmount) * 100).toFixed(2) : '0';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden text-slate-900 bg-white">
        <div className="p-6 bg-gradient-to-r from-amber-500 to-amber-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-white/20 flex items-center justify-center border border-white/20 shadow-inner">
              <FileCheck2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-black text-lg tracking-tight uppercase">Staff Increment Certificate</h3>
              <p className="text-[11px] font-medium text-amber-100">Institutional Service Register Audit Record</p>
            </div>
          </div>
          <Badge className="bg-white text-amber-800 font-black text-[10px] uppercase">{increment.category || 'Increment'}</Badge>
        </div>

        <div className="p-6 space-y-5 text-xs">
          <div className="grid grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div>
              <span className="text-[10px] font-black uppercase text-slate-400 block">Staff Identity</span>
              <p className="font-black text-sm text-slate-800 uppercase">{employee.name}</p>
              <span className="text-[10px] font-bold text-slate-500">{increment.designation || employee.designation}</span>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-black uppercase text-slate-400 block">Effective Date</span>
              <p className="font-black text-sm text-emerald-700">{formatDateSafe(increment.effectiveDate)}</p>
              <span className="text-[10px] font-medium text-slate-500">Order Date: {formatDateSafe(increment.orderDate)}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-slate-100/70 border text-center">
              <span className="text-[9px] font-black uppercase text-slate-400 block">Previous Base</span>
              <p className="font-black text-slate-600 text-sm mt-0.5">{currencyFormatter.format(increment.previousAmount)}</p>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-center">
              <span className="text-[9px] font-black uppercase text-amber-700 block">Adjustment</span>
              <p className="font-black text-amber-800 text-sm mt-0.5">
                {diff >= 0 ? '+' : ''}{currencyFormatter.format(diff)} ({diffPct}%)
              </p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
              <span className="text-[9px] font-black uppercase text-emerald-700 block">New Base</span>
              <p className="font-black text-emerald-800 text-sm mt-0.5">{currencyFormatter.format(increment.newAmount)}</p>
            </div>
          </div>

          <div className="space-y-2 p-3.5 rounded-2xl bg-slate-50 border">
            <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
              <span className="font-bold text-slate-500">Pay Scale Name:</span>
              <span className="font-black text-slate-800">{increment.payScaleName || '---'}</span>
            </div>
            <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
              <span className="font-bold text-slate-500">Grade / Pay Grade:</span>
              <span className="font-black text-slate-800">{increment.grade || '---'}</span>
            </div>
            <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
              <span className="font-bold text-slate-500">Sanction Order Number:</span>
              <span className="font-mono font-black text-slate-800">{increment.orderNumber || '---'}</span>
            </div>
            <div className="flex justify-between items-center py-1">
              <span className="font-bold text-slate-500">Sanctioned By:</span>
              <span className="font-bold text-slate-800">{increment.sanctionedBy || 'Institutional Authority'}</span>
            </div>
          </div>

          {increment.extraBenefits && increment.extraBenefits.length > 0 && (
            <div className="space-y-2 p-3.5 rounded-2xl bg-indigo-50/50 border border-indigo-100">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-black uppercase text-indigo-800">Attached Extra Perks / Allowances</span>
                <span className="text-xs font-black text-indigo-900">{currencyFormatter.format(increment.extraBenefitsTotal || 0)}</span>
              </div>
              <div className="space-y-1 pt-1">
                {increment.extraBenefits.map((b, i) => (
                  <div key={i} className="flex justify-between text-[11px] font-medium text-slate-700 bg-white/80 px-2.5 py-1 rounded-lg">
                    <span>{b.name}</span>
                    <span className="font-bold text-indigo-700">{currencyFormatter.format(b.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {increment.remarks && (
            <div className="p-3 rounded-xl bg-slate-50 border text-[11px] text-slate-600">
              <span className="font-black text-[9px] uppercase text-slate-400 block mb-0.5">Audit Remarks</span>
              {increment.remarks}
            </div>
          )}

          <div className="flex items-center justify-between pt-2 text-[10px] text-slate-400 border-t">
            <span>Recorded By: <b>{increment.recordedByName || 'Administrator'}</b></span>
            <span>Timestamp: {formatDateSafe(increment.date, 'dd/MM/yyyy HH:mm')}</span>
          </div>
        </div>

        <DialogFooter className="p-4 bg-slate-50 border-t">
          <Button type="button" onClick={() => onOpenChange(false)} className="rounded-xl font-bold w-full bg-slate-900 text-white">
            Close Certificate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Increment History & Service Book Dialog
 * Supports unlimited increments (50+) throughout the employee's entire service tenure!
 * Features:
 * - Search & Filter by Year, Category, Order #, Pay Scale
 * - 3 View Modes: Timeline, Audit Table, Printable Service Book Slip
 * - View Certificate, Edit, and Rollback actions
 */
export function IncrementHistoryDialog({ employee }: { employee: Employee }) {
  const { deleteEmployeeIncrement, approveEmployeeIncrement, currentUserRole } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState('all');
  const [sortOrder, setSortOrder] = React.useState<'newest' | 'oldest'>('newest');
  const [viewMode, setViewMode] = React.useState<'timeline' | 'table' | 'service_book'>('timeline');

  const isAdmin = currentUserRole === 'admin';

  // Selected increment for detail/edit modals
  const [selectedIncrementForDetail, setSelectedIncrementForDetail] = React.useState<Increment | null>(null);
  const [selectedIncrementForEdit, setSelectedIncrementForEdit] = React.useState<Increment | null>(null);

  const rawIncrements = React.useMemo(() => {
    return employee.increments || [];
  }, [employee.increments]);

  // Filter and sort increments
  const filteredIncrements = React.useMemo(() => {
    let list = [...rawIncrements];

    if (selectedCategory !== 'all') {
      list = list.filter(inc => (inc.category || 'Annual Increment') === selectedCategory);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(inc => 
        (inc.payScaleName && inc.payScaleName.toLowerCase().includes(q)) ||
        (inc.grade && inc.grade.toLowerCase().includes(q)) ||
        (inc.orderNumber && inc.orderNumber.toLowerCase().includes(q)) ||
        (inc.remarks && inc.remarks.toLowerCase().includes(q)) ||
        (inc.category && inc.category.toLowerCase().includes(q)) ||
        (inc.sanctionedBy && inc.sanctionedBy.toLowerCase().includes(q)) ||
        (inc.effectiveDate && inc.effectiveDate.includes(q))
      );
    }

    list.sort((a, b) => {
      const timeA = new Date(a.effectiveDate || a.date).getTime();
      const timeB = new Date(b.effectiveDate || b.date).getTime();
      return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
    });

    return list;
  }, [rawIncrements, selectedCategory, searchQuery, sortOrder]);

  // Overall career stats
  const careerStats = React.useMemo(() => {
    if (rawIncrements.length === 0) {
      return {
        initialBase: employee.amount,
        currentBase: employee.amount,
        totalGrowthINR: 0,
        totalGrowthPct: 0,
        count: 0
      };
    }

    const sortedChronological = [...rawIncrements].sort((a, b) => 
      new Date(a.effectiveDate || a.date).getTime() - new Date(b.effectiveDate || b.date).getTime()
    );

    const initialBase = sortedChronological[0].previousAmount || sortedChronological[0].newAmount;
    const currentBase = employee.amount;
    const totalGrowthINR = currentBase - initialBase;
    const totalGrowthPct = initialBase > 0 ? ((totalGrowthINR / initialBase) * 100).toFixed(1) : '0';

    return {
      initialBase,
      currentBase,
      totalGrowthINR,
      totalGrowthPct,
      count: rawIncrements.length
    };
  }, [rawIncrements, employee.amount]);

  const handleDeleteIncrement = async (incrementId: string) => {
    try {
      await deleteEmployeeIncrement(employee.id, incrementId);
      toast({ title: 'Increment Rolled Back & Reverted', description: 'Incorrect entry deleted and base salary realigned.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Delete Error', description: err.message || 'Failed to remove increment.' });
    }
  };

  const handleApproveIncrement = async (incrementId: string) => {
    try {
      await approveEmployeeIncrement(employee.id, incrementId);
      toast({ 
        title: 'Increment Sanction Approved', 
        description: 'Increment entry approved and employee base salary officially updated in the institutional registry.' 
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Approval Error', description: err.message || 'Failed to approve increment.' });
    }
  };

  const handlePrintServiceBook = () => {
    window.print();
  };

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-xl hover:bg-amber-50 text-amber-600"
            title={`View Career Increment History (${rawIncrements.length} Revisions)`}
          >
            <History className="h-4 w-4" />
          </Button>
        </DialogTrigger>

        <DialogContent className="sm:max-w-4xl max-h-[92vh] flex flex-col overflow-hidden rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900 bg-white">
          <DialogHeader className="p-7 pb-4 bg-slate-900 text-white shrink-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-white/10 flex items-center justify-center border border-white/10 shadow-inner text-amber-400">
                  <History className="h-6 w-6" />
                </div>
                <div>
                  <DialogTitle className="text-xl font-black uppercase tracking-tight text-white">
                    Service Book: Increment Registry
                  </DialogTitle>
                  <DialogDescription className="text-xs text-white/60 font-medium">
                    Permanent Career Pay Revision History for <b>{employee.name}</b> ({employee.designation})
                  </DialogDescription>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrintServiceBook}
                  className="rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 font-bold text-xs h-9"
                >
                  <Printer className="h-3.5 w-3.5 mr-1.5" /> Print Book
                </Button>
                <AddIncrementDialog employee={employee} />
              </div>
            </div>

            {/* Lifetime career summary bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-white/10 text-xs">
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <span className="text-[9px] font-black uppercase text-white/40 block">Career Revisions</span>
                <span className="text-base font-black text-amber-400">{careerStats.count} Increments</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <span className="text-[9px] font-black uppercase text-white/40 block">Initial Joining Base</span>
                <span className="text-base font-bold text-white/80">{currencyFormatter.format(careerStats.initialBase)}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <span className="text-[9px] font-black uppercase text-white/40 block">Current Base Pay</span>
                <span className="text-base font-black text-emerald-400">{currencyFormatter.format(careerStats.currentBase)}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <span className="text-[9px] font-black uppercase text-white/40 block">Total Career Growth</span>
                <span className="text-base font-black text-white">+{careerStats.totalGrowthPct}%</span>
              </div>
            </div>
          </DialogHeader>

          {/* Search, Filter & View Controls */}
          <div className="p-4 px-7 bg-slate-50 border-b flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <Input
                  placeholder="Search by year, order #, scale, grade..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 rounded-xl bg-white border-slate-200 text-xs font-bold"
                />
              </div>
              <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                <SelectTrigger className="w-[160px] h-9 rounded-xl bg-white border-slate-200 text-xs font-bold">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  <SelectItem value="all" className="font-bold text-xs">All Categories</SelectItem>
                  {INCREMENT_CATEGORIES.map(c => <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSortOrder(prev => prev === 'newest' ? 'oldest' : 'newest')}
                className="h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700"
              >
                Sort: {sortOrder === 'newest' ? 'Newest First' : 'Chronological'}
              </Button>

              <Tabs value={viewMode} onValueChange={(v: any) => setViewMode(v)} className="h-9">
                <TabsList className="h-9 rounded-xl bg-slate-200/70 p-0.5">
                  <TabsTrigger value="timeline" className="rounded-lg text-xs font-bold px-3 h-8">Timeline</TabsTrigger>
                  <TabsTrigger value="table" className="rounded-lg text-xs font-bold px-3 h-8">Audit Ledger</TabsTrigger>
                  <TabsTrigger value="service_book" className="rounded-lg text-xs font-bold px-3 h-8">Service Book</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </div>

          {/* Main Content Area */}
          <ScrollArea className="flex-1 p-7 text-slate-900">
            {filteredIncrements.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center text-center p-8 rounded-3xl bg-slate-50 border-2 border-dashed border-slate-200 text-slate-400 space-y-3">
                <History className="h-10 w-10 text-slate-300" />
                <div>
                  <p className="font-black text-sm text-slate-600">No Increment Adjustments Identified</p>
                  <p className="text-xs font-medium text-slate-400 mt-1">
                    {rawIncrements.length === 0
                      ? 'No historical increments recorded for this staff record yet.'
                      : 'No increments match the applied search and category filters.'}
                  </p>
                </div>
              </div>
            ) : viewMode === 'timeline' ? (
              /* VIEW MODE 1: Interactive Timeline */
              <div className="relative pl-6 space-y-6 before:absolute before:left-2 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
                {filteredIncrements.map((inc, index) => {
                  const diff = (inc.newAmount || 0) - (inc.previousAmount || 0);
                  const isIncrease = (inc.type === 'increase') || diff >= 0;
                  const isApproved = inc.status === 'Approved' || inc.isApproved;

                  return (
                    <div key={inc.id || index} className="relative group">
                      {/* Timeline Dot */}
                      <div className={cn(
                        "absolute -left-6 top-4 h-4 w-4 rounded-full border-2 border-white shadow-sm flex items-center justify-center transition-all",
                        isIncrease ? "bg-emerald-500 group-hover:scale-125" : "bg-rose-500 group-hover:scale-125"
                      )} />

                      <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md transition-all space-y-3 group-hover:border-amber-300">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="font-black text-[10px] uppercase bg-slate-50 border-slate-200 px-2.5 py-0.5">
                              {formatDateSafe(inc.effectiveDate)}
                            </Badge>
                            <Badge className={cn(
                              "font-black text-[10px] uppercase px-2.5 py-0.5 border-none",
                              isIncrease ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                            )}>
                              {inc.category || (isIncrease ? 'Increment' : 'Adjustment')}
                            </Badge>
                            {isApproved ? (
                              <Badge className="bg-emerald-600 text-white font-black text-[9px] uppercase px-2 py-0.5 border-none">
                                ✓ Admin Approved
                              </Badge>
                            ) : (
                              <Badge className="bg-amber-500 text-white font-black text-[9px] uppercase px-2 py-0.5 border-none">
                                ⏳ Pending Admin Review
                              </Badge>
                            )}
                            {inc.payScaleName && (
                              <Badge variant="secondary" className="font-bold text-[10px] bg-slate-100 text-slate-700">
                                {inc.payScaleName}
                              </Badge>
                            )}
                            {inc.grade && (
                              <Badge variant="secondary" className="font-bold text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-100">
                                {inc.grade}
                              </Badge>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 opacity-90 group-hover:opacity-100 transition-opacity">
                            {!isApproved && isAdmin && (
                              <Button
                                size="sm"
                                onClick={() => handleApproveIncrement(inc.id)}
                                className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase shadow-xs gap-1"
                              >
                                <ShieldCheck className="h-3 w-3" /> Approve
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setSelectedIncrementForDetail(inc)}
                              className="h-7 w-7 rounded-lg text-slate-600 hover:bg-slate-100"
                              title="View Sanction Certificate"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setSelectedIncrementForEdit(inc)}
                              className="h-7 w-7 rounded-lg text-amber-600 hover:bg-amber-50"
                              title="Edit Increment"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 rounded-lg text-rose-500 hover:bg-rose-50"
                                  title="Delete & Rollback Wrong Increment"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent className="rounded-3xl border-none shadow-2xl p-6 text-slate-900 bg-white">
                                <AlertDialogHeader>
                                  <AlertDialogTitle className="text-lg font-black text-slate-900">
                                    Delete / Rollback Wrong Increment Entry?
                                  </AlertDialogTitle>
                                  <AlertDialogDescription className="text-xs font-medium text-slate-600 space-y-2">
                                    <p>
                                      Are you sure you want to delete the increment effective <b>{formatDateSafe(inc.effectiveDate)}</b> ({currencyFormatter.format(inc.previousAmount || 0)} → {currencyFormatter.format(inc.newAmount || 0)})?
                                    </p>
                                    <p className="text-amber-700 font-bold bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                                      ℹ️ Deleting an incorrectly recorded entry will immediately revert <b>{employee.name}</b>'s base salary and allowances back to the previous values.
                                    </p>
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter className="pt-3">
                                  <AlertDialogCancel className="rounded-xl font-bold">Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => handleDeleteIncrement(inc.id)}
                                    className="rounded-xl font-black bg-rose-600 hover:bg-rose-700 text-white"
                                  >
                                    Delete & Revert Pay
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </div>

                        {/* Pay Diff Row */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/70 p-3 rounded-xl border text-xs">
                          <div>
                            <span className="text-[9px] font-black uppercase text-slate-400 block">Previous Base</span>
                            <span className="font-bold text-slate-500">{currencyFormatter.format(inc.previousAmount || 0)}</span>
                          </div>
                          <div>
                            <span className="text-[9px] font-black uppercase text-slate-400 block">Revision Delta</span>
                            <span className={cn("font-black", isIncrease ? "text-emerald-700" : "text-rose-700")}>
                              {isIncrease ? '+' : ''}{currencyFormatter.format(diff)}
                            </span>
                          </div>
                          <div>
                            <span className="text-[9px] font-black uppercase text-slate-400 block">Revised Base Pay</span>
                            <span className="font-black text-slate-900">{currencyFormatter.format(inc.newAmount || 0)}</span>
                          </div>
                          <div>
                            <span className="text-[9px] font-black uppercase text-slate-400 block">Order Ref #</span>
                            <span className="font-mono font-bold text-slate-700 truncate block">{inc.orderNumber || '---'}</span>
                          </div>
                        </div>

                        {/* Extra benefits tags if present */}
                        {inc.extraBenefits && inc.extraBenefits.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-[9px] font-black uppercase text-indigo-700 mr-1 flex items-center gap-1">
                              <Gift className="h-3 w-3" /> Perks:
                            </span>
                            {inc.extraBenefits.map((b, i) => (
                              <Badge key={i} variant="outline" className="text-[10px] font-bold bg-indigo-50/60 border-indigo-200 text-indigo-900">
                                {b.name}: {currencyFormatter.format(b.amount)}
                              </Badge>
                            ))}
                            <span className="text-[10px] font-black text-indigo-800 ml-1">
                              (Gross: {currencyFormatter.format(inc.newGrossAmount || inc.newAmount)})
                            </span>
                          </div>
                        )}

                        {inc.remarks && (
                          <p className="text-[11px] font-medium text-slate-600 italic bg-slate-50/50 p-2 rounded-lg border border-slate-100">
                            "{inc.remarks}"
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : viewMode === 'table' ? (
              /* VIEW MODE 2: Comprehensive Audit Ledger Table */
              <div className="rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <Table>
                  <TableHeader className="bg-slate-100">
                    <TableRow>
                      <TableHead className="text-[10px] font-black uppercase text-slate-700 py-3 pl-4">Effective</TableHead>
                      <TableHead className="text-[10px] font-black uppercase text-slate-700">Category & Status</TableHead>
                      <TableHead className="text-[10px] font-black uppercase text-slate-700">Pay Scale & Grade</TableHead>
                      <TableHead className="text-[10px] font-black uppercase text-slate-700">Order #</TableHead>
                      <TableHead className="text-right text-[10px] font-black uppercase text-slate-700">Prev Base</TableHead>
                      <TableHead className="text-right text-[10px] font-black uppercase text-slate-700">Increment</TableHead>
                      <TableHead className="text-right text-[10px] font-black uppercase text-slate-700">New Base</TableHead>
                      <TableHead className="text-right text-[10px] font-black uppercase text-slate-700">Extra Perks</TableHead>
                      <TableHead className="text-right text-[10px] font-black uppercase text-slate-700 pr-4">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredIncrements.map((inc) => {
                      const diff = (inc.newAmount || 0) - (inc.previousAmount || 0);
                      const isIncrease = (inc.type === 'increase') || diff >= 0;
                      const isApproved = inc.status === 'Approved' || inc.isApproved;

                      return (
                        <TableRow key={inc.id} className="hover:bg-amber-50/20 text-xs font-medium">
                          <TableCell className="pl-4 font-bold text-slate-700">{formatDateSafe(inc.effectiveDate)}</TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <Badge variant="outline" className={cn(
                                "text-[9px] font-black uppercase",
                                isIncrease ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-rose-50 text-rose-800 border-rose-200"
                              )}>
                                {inc.category || 'Annual Increment'}
                              </Badge>
                              {isApproved ? (
                                <span className="text-[9px] font-bold text-emerald-700">✓ Approved</span>
                              ) : (
                                <span className="text-[9px] font-bold text-amber-700">⏳ Pending</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-bold text-slate-800">{inc.payScaleName || '---'}</span>
                              <span className="text-[10px] font-semibold text-indigo-600">{inc.grade || ''}</span>
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-slate-600 text-[11px]">{inc.orderNumber || '---'}</TableCell>
                          <TableCell className="text-right font-bold text-slate-400">{currencyFormatter.format(inc.previousAmount)}</TableCell>
                          <TableCell className={cn("text-right font-black", isIncrease ? "text-emerald-700" : "text-rose-700")}>
                            {isIncrease ? '+' : ''}{currencyFormatter.format(diff)}
                          </TableCell>
                          <TableCell className="text-right font-black text-slate-900">{currencyFormatter.format(inc.newAmount)}</TableCell>
                          <TableCell className="text-right font-bold text-indigo-700">{currencyFormatter.format(inc.extraBenefitsTotal || 0)}</TableCell>
                          <TableCell className="text-right pr-4">
                            <div className="flex justify-end items-center gap-1">
                              {!isApproved && isAdmin && (
                                <Button
                                  size="sm"
                                  onClick={() => handleApproveIncrement(inc.id)}
                                  className="h-7 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[9px] uppercase"
                                >
                                  Approve
                                </Button>
                              )}
                              <Button variant="ghost" size="icon" onClick={() => setSelectedIncrementForDetail(inc)} className="h-7 w-7 text-slate-600" title="View Certificate">
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => setSelectedIncrementForEdit(inc)} className="h-7 w-7 text-amber-600" title="Edit Increment">
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-7 w-7 text-rose-500 hover:bg-rose-50" title="Delete Wrong Increment">
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent className="rounded-3xl border-none shadow-2xl p-6 text-slate-900 bg-white">
                                  <AlertDialogHeader>
                                    <AlertDialogTitle className="text-lg font-black text-slate-900">
                                      Delete / Rollback Wrong Increment Entry?
                                    </AlertDialogTitle>
                                    <AlertDialogDescription className="text-xs font-medium text-slate-600 space-y-2">
                                      <p>
                                        Are you sure you want to delete the increment effective <b>{formatDateSafe(inc.effectiveDate)}</b>?
                                      </p>
                                      <p className="text-amber-700 font-bold bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                                        ℹ️ Deleting this record will immediately revert the base rate and attached extra allowances.
                                      </p>
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter className="pt-3">
                                    <AlertDialogCancel className="rounded-xl font-bold">Cancel</AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={() => handleDeleteIncrement(inc.id)}
                                      className="rounded-xl font-black bg-rose-600 hover:bg-rose-700 text-white"
                                    >
                                      Delete & Revert Pay
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            ) : (
              /* VIEW MODE 3: Service Book Official Register Format */
              <div className="space-y-6 bg-white p-6 rounded-3xl border border-slate-300 shadow-sm print:border-none print:shadow-none">
                <div className="text-center pb-4 border-b-2 border-slate-900 space-y-1">
                  <h2 className="text-base font-black uppercase tracking-wider text-slate-900">SGPC Institutional Service Register</h2>
                  <h3 className="text-xs font-black uppercase text-amber-700 tracking-widest">Part III: Record of Increments, Promotions & Pay Revisions</h3>
                  <p className="text-[11px] font-bold text-slate-600">
                    Employee: <b>{employee.name.toUpperCase()}</b> | Designation: <b>{employee.designation.toUpperCase()}</b> | Sr. No: <b>{employee.srNo || '1'}</b>
                  </p>
                </div>

                <Table>
                  <TableHeader className="bg-slate-100 border-b-2 border-slate-900">
                    <TableRow>
                      <TableHead className="text-[9px] font-black uppercase text-slate-900">Date from which effective</TableHead>
                      <TableHead className="text-[9px] font-black uppercase text-slate-900">Pay Scale & Grade</TableHead>
                      <TableHead className="text-[9px] font-black uppercase text-slate-900">Substantive / Revised Pay</TableHead>
                      <TableHead className="text-[9px] font-black uppercase text-slate-900">Extra Allowances / Perks</TableHead>
                      <TableHead className="text-[9px] font-black uppercase text-slate-900">Sanctioning Authority & Order No.</TableHead>
                      <TableHead className="text-[9px] font-black uppercase text-slate-900 text-right">Attestation / Signature</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredIncrements.map((inc, i) => (
                      <TableRow key={i} className="border-b border-slate-200 text-xs">
                        <TableCell className="font-bold text-slate-800">{formatDateSafe(inc.effectiveDate, 'dd/MM/yyyy')}</TableCell>
                        <TableCell>
                          <div className="font-bold text-slate-900">{inc.payScaleName || 'Standard Scale'}</div>
                          <div className="text-[10px] text-slate-500 font-semibold">{inc.grade || inc.category || ''}</div>
                        </TableCell>
                        <TableCell>
                          <div className="font-black text-slate-900">{currencyFormatter.format(inc.newAmount)}</div>
                          <div className="text-[10px] text-slate-400 font-medium">Was: {currencyFormatter.format(inc.previousAmount)}</div>
                        </TableCell>
                        <TableCell>
                          {inc.extraBenefits && inc.extraBenefits.length > 0 ? (
                            <div className="text-[10px] font-semibold text-slate-700">
                              {inc.extraBenefits.map(b => `${b.name} (${currencyFormatter.format(b.amount)})`).join(', ')}
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">None</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="font-mono text-[11px] font-bold text-slate-800">{inc.orderNumber || 'Order on File'}</div>
                          <div className="text-[10px] text-slate-500">{inc.sanctionedBy || 'Competent Authority'}</div>
                        </TableCell>
                        <TableCell className="text-right font-serif text-[10px] italic text-slate-500">
                          {inc.recordedByName || 'Verified by Admin'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                <div className="pt-8 grid grid-cols-2 text-center text-xs font-bold text-slate-700 border-t">
                  <div>
                    <p className="mt-8 border-t border-slate-400 pt-1 w-48 mx-auto">Dealing Assistant / Head Clerk</p>
                  </div>
                  <div>
                    <p className="mt-8 border-t border-slate-400 pt-1 w-48 mx-auto">Principal / Drawing & Disbursing Officer</p>
                  </div>
                </div>
              </div>
            )}
          </ScrollArea>

          <DialogFooter className="p-4 px-7 bg-slate-50 border-t shrink-0 flex items-center justify-between">
            <p className="text-[10px] font-bold text-slate-500">
              Institutional Service Record System • {filteredIncrements.length} logged revision(s)
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              className="rounded-xl font-bold px-6 h-10 bg-white"
            >
              Close Ledger
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sub-modals for detail and editing */}
      {selectedIncrementForDetail && (
        <IncrementDetailModal
          employee={employee}
          increment={selectedIncrementForDetail}
          open={!!selectedIncrementForDetail}
          onOpenChange={(op) => !op && setSelectedIncrementForDetail(null)}
        />
      )}

      {selectedIncrementForEdit && (
        <EditIncrementDialog
          employee={employee}
          increment={selectedIncrementForEdit}
          open={!!selectedIncrementForEdit}
          onOpenChange={(op) => !op && setSelectedIncrementForEdit(null)}
        />
      )}
    </>
  );
}
