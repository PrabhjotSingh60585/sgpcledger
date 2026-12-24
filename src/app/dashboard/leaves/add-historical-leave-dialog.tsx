'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  History,
  Loader2,
  BookmarkCheck,
  Calendar,
  ShieldCheck,
  FileText,
  Minus,
  Plus,
  CalendarDays,
  Sparkles,
} from 'lucide-react';
import { differenceInCalendarDays, parseISO } from 'date-fns';

interface AddHistoricalLeaveDialogProps {
  initialEmployeeId?: string;
  triggerButton?: React.ReactNode;
}

export function AddHistoricalLeaveDialog({ initialEmployeeId, triggerButton }: AddHistoricalLeaveDialogProps) {
  const { employees, addLeaveRequest, currentUser } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [employeeId, setEmployeeId] = React.useState(initialEmployeeId || '');
  const [startDate, setStartDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [type, setType] = React.useState<'CL' | 'ML' | 'LWP' | 'OD'>('CL');
  const [academicYear, setAcademicYear] = React.useState('2024-2025');
  const [referenceDocNo, setReferenceDocNo] = React.useState('');
  const [reason, setReason] = React.useState('Historical leave record imported from legacy register');
  const [leaveCount, setLeaveCount] = React.useState<number>(1);
  const [isManualCount, setIsManualCount] = React.useState<boolean>(false);

  const selectedEmployee = React.useMemo(() => {
    return employees.find(e => e.id === employeeId);
  }, [employees, employeeId]);

  const periodCalendarDays = React.useMemo(() => {
    try {
      const s = parseISO(startDate);
      const e = parseISO(endDate);
      return Math.max(1, differenceInCalendarDays(e, s) + 1);
    } catch (_) {
      return 1;
    }
  }, [startDate, endDate]);

  // Keep leaveCount synchronized with period unless user explicitly overrides it
  React.useEffect(() => {
    if (!isManualCount) {
      setLeaveCount(periodCalendarDays);
    }
  }, [periodCalendarDays, isManualCount]);

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    if (new Date(val) > new Date(endDate)) {
      setEndDate(val);
    }
  };

  const handleEndDateChange = (val: string) => {
    setEndDate(val);
  };

  const setMonthPeriodPreset = (monthOffset: number = 0) => {
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const firstDay = new Date(target.getFullYear(), target.getMonth(), 1).toISOString().split('T')[0];
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).toISOString().split('T')[0];
    setStartDate(firstDay);
    setEndDate(lastDay);
    setIsManualCount(false);
  };

  const setYearPeriodPreset = (year: number) => {
    setStartDate(`${year}-01-01`);
    setEndDate(`${year}-12-31`);
    setIsManualCount(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId) {
      toast({ variant: 'destructive', title: 'Selection Missing', description: 'Please select a staff member.' });
      return;
    }

    const finalLeaveCount = Number(leaveCount) > 0 ? Number(leaveCount) : periodCalendarDays;

    setIsSubmitting(true);
    try {
      await addLeaveRequest({
        employeeId,
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
        type,
        status: 'Approved',
        reason: (reason || '').trim(),
        isHistorical: true,
        academicYear,
        referenceDocNo: (referenceDocNo || '').trim(),
        recordedBy: currentUser?.email || 'Admin',
        approvedBy: currentUser?.uid,
        approvedAt: new Date().toISOString(),
        leaveCount: finalLeaveCount,
        daysCount: finalLeaveCount,
      });

      toast({
        title: 'Previous Leave Recorded! 🏛️',
        description: `Successfully logged ${finalLeaveCount} day(s) of historical ${type} leave for ${selectedEmployee?.name || 'Staff'} across ${periodCalendarDays} calendar day(s).`,
      });

      setOpen(false);
      setReason('Historical leave record imported from legacy register');
      setReferenceDocNo('');
      setIsManualCount(false);
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Error Saving Record', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {triggerButton || (
          <Button
            variant="outline"
            className="rounded-2xl font-black text-xs h-11 px-5 border-amber-200 text-amber-800 bg-amber-50/60 hover:bg-amber-100 shadow-sm gap-2"
          >
            <History className="h-4 w-4 text-amber-600" />
            Add Previous Leave History
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-w-2xl rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden bg-white text-slate-900 max-h-[92vh] flex flex-col">
        <DialogHeader className="bg-gradient-to-r from-[#1c2e42] via-[#0f1f31] to-[#1c2e42] text-white p-6 md:p-8 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <History className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black text-white uppercase tracking-tight">
                  Record Historical / Legacy Leave
                </DialogTitle>
                <DialogDescription className="text-xs font-semibold text-slate-300">
                  Log pre-existing leave records from physical registers or past academic sessions
                </DialogDescription>
              </div>
            </div>
            <Badge className="bg-amber-500 text-slate-950 font-black text-[9px] uppercase px-2.5 py-1 rounded-full border-none">
              Archival
            </Badge>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="p-6 md:p-8 space-y-5 overflow-y-auto flex-1">
          {/* Employee Selector */}
          <div className="space-y-1.5">
            <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
              Staff Member*
            </Label>
            <Select value={employeeId} onValueChange={setEmployeeId}>
              <SelectTrigger className="h-12 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs">
                <SelectValue placeholder="Select Staff Member..." />
              </SelectTrigger>
              <SelectContent className="rounded-2xl max-h-64 shadow-2xl">
                {employees.map((e) => (
                  <SelectItem key={e.id} value={e.id} className="font-bold text-xs">
                    {e.name} ({e.designation} • ID: {e.biometricId || e.id.slice(0, 6)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Period Range Section */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-slate-600" />
                <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                  Selected Period / Date Range
                </span>
              </div>
              {/* Quick Period Presets */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setMonthPeriodPreset(0)}
                  className="h-7 text-[10px] font-bold rounded-lg px-2 border-slate-200 bg-white hover:bg-slate-100"
                >
                  This Month
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setMonthPeriodPreset(-1)}
                  className="h-7 text-[10px] font-bold rounded-lg px-2 border-slate-200 bg-white hover:bg-slate-100"
                >
                  Last Month
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setYearPeriodPreset(2024)}
                  className="h-7 text-[10px] font-bold rounded-lg px-2 border-slate-200 bg-white hover:bg-slate-100"
                >
                  Year 2024
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setYearPeriodPreset(2025)}
                  className="h-7 text-[10px] font-bold rounded-lg px-2 border-slate-200 bg-white hover:bg-slate-100"
                >
                  Year 2025
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 ml-1">
                  From Date*
                </Label>
                <Input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  className="h-10 rounded-xl bg-white border-slate-200 font-bold text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 ml-1">
                  To Date*
                </Label>
                <Input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => handleEndDateChange(e.target.value)}
                  className="h-10 rounded-xl bg-white border-slate-200 font-bold text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 px-1">
              <span>Calendar Span: <strong className="text-slate-800">{periodCalendarDays} day(s)</strong></span>
              {isManualCount && (
                <span className="text-amber-700 font-bold flex items-center gap-1">
                  <Sparkles className="h-3 w-3" /> Custom leave count applied
                </span>
              )}
            </div>
          </div>

          {/* Leave Count as per Period Selected */}
          <div className="rounded-2xl border border-amber-300/80 bg-amber-50/50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-xs font-black uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4 text-amber-600" />
                  Leave Count as per Period Selected (Days)*
                </Label>
                <p className="text-[10px] text-amber-800/90 font-medium mt-0.5">
                  Specify how many actual leave days the staff took in this period (e.g. 2 days within a month or session).
                </p>
              </div>
              <Badge className="bg-amber-500 text-slate-950 font-black text-xs px-2.5 py-0.5">
                {leaveCount} {leaveCount === 1 ? 'Day' : 'Days'}
              </Badge>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 bg-white rounded-xl border border-amber-200 p-1 shadow-sm">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setLeaveCount((prev) => Math.max(0.5, Number((prev - 0.5).toFixed(1))));
                    setIsManualCount(true);
                  }}
                  className="h-9 w-9 p-0 rounded-lg text-amber-800 hover:bg-amber-100"
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <Input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="365"
                  required
                  value={leaveCount}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setLeaveCount(isNaN(val) ? 0 : val);
                    setIsManualCount(true);
                  }}
                  className="h-9 w-24 border-none text-center font-black text-sm bg-transparent focus-visible:ring-0"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setLeaveCount((prev) => Number((prev + 0.5).toFixed(1)));
                    setIsManualCount(true);
                  }}
                  className="h-9 w-9 p-0 rounded-lg text-amber-800 hover:bg-amber-100"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>

              {/* Quick Preset Buttons */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <Button
                  type="button"
                  variant={isManualCount ? 'outline' : 'default'}
                  size="sm"
                  onClick={() => {
                    setLeaveCount(periodCalendarDays);
                    setIsManualCount(false);
                  }}
                  className={`h-8 text-[10px] font-black rounded-lg px-2.5 ${
                    !isManualCount
                      ? 'bg-amber-600 text-white hover:bg-amber-700'
                      : 'border-amber-300 text-amber-900 bg-white hover:bg-amber-100'
                  }`}
                >
                  Full Period ({periodCalendarDays}d)
                </Button>
                {[1, 2, 3, 0.5].map((preset) => (
                  <Button
                    key={preset}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setLeaveCount(preset);
                      setIsManualCount(true);
                    }}
                    className={`h-8 text-[10px] font-bold rounded-lg px-2 border-amber-200 bg-white hover:bg-amber-100 ${
                      leaveCount === preset && isManualCount ? 'border-amber-600 text-amber-900 font-black bg-amber-100' : 'text-amber-800'
                    }`}
                  >
                    {preset === 0.5 ? '0.5d (Half)' : `${preset} Day${preset > 1 ? 's' : ''}`}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          {/* Classification & Session */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                Leave Classification*
              </Label>
              <Select value={type} onValueChange={(v: any) => setType(v)}>
                <SelectTrigger className="h-11 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl shadow-2xl">
                  <SelectItem value="CL" className="font-black text-xs text-green-700">Casual Leave (CL)</SelectItem>
                  <SelectItem value="ML" className="font-black text-xs text-blue-700">Medical Leave (ML)</SelectItem>
                  <SelectItem value="LWP" className="font-black text-xs text-red-700">Leave Without Pay (LWP)</SelectItem>
                  <SelectItem value="OD" className="font-black text-xs text-purple-700">On Duty (OD)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                Academic Session / Year
              </Label>
              <Input
                type="text"
                placeholder="e.g. 2024-2025"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="h-11 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
              Physical Register Reference / Order Number
            </Label>
            <Input
              type="text"
              placeholder="e.g. Ledger Book Vol 3, Page 42 or SGPC Ledger/OD/102"
              value={referenceDocNo}
              onChange={(e) => setReferenceDocNo(e.target.value)}
              className="h-11 rounded-2xl bg-muted/40 border-slate-200 font-bold text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
              Reason / Sanction Details*
            </Label>
            <Textarea
              required
              placeholder="Provide reason or historical sanction context..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="min-h-[70px] rounded-2xl bg-muted/40 border-slate-200 text-xs font-medium resize-none"
            />
          </div>

          {/* Computation Notice */}
          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BookmarkCheck className="h-5 w-5 text-amber-700 shrink-0" />
              <div>
                <p className="text-xs font-black uppercase text-amber-950">Pre-Approved Legacy Entry</p>
                <p className="text-[10px] text-amber-800">
                  Deducting <strong>{leaveCount} {leaveCount === 1 ? 'day' : 'days'}</strong> from {type} quota across {periodCalendarDays} calendar day(s) period.
                </p>
              </div>
            </div>
            <Badge variant="outline" className="bg-white border-amber-300 font-mono font-black text-amber-900 text-xs px-3 py-1">
              {leaveCount} {leaveCount === 1 ? 'Day' : 'Days'}
            </Badge>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              className="rounded-2xl font-bold h-11 px-5"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !employeeId}
              className="h-11 px-8 rounded-2xl font-black uppercase tracking-wider text-xs shadow-lg bg-[#1c2e42] hover:bg-[#1c2e42]/90 text-white gap-2"
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              Save Historical Leave
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
