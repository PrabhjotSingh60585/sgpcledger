'use client';

import * as React from 'react';
import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { 
  Repeat, 
  PlusCircle, 
  CalendarClock, 
  Zap, 
  AlertCircle, 
  CheckCircle2, 
  Pause, 
  Play, 
  Trash2, 
  Building2, 
  Search, 
  Layers, 
  ShieldCheck, 
  Wallet,
  Clock,
  ArrowRight
} from 'lucide-react';
import { useData } from '@/context/data-context';
import { 
  RecurringObligationSchedule,
  RecurringCadence,
  RecurringCategory,
  getStoredRecurringSchedules,
  saveStoredRecurringSchedules,
  evaluateAndGenerateScheduledBills,
  calculateObligationMetrics
} from '@/lib/accounting/recurring-obligations-engine';
import { inrRoundedFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


export function RecurringObligationsTab() {
  const { toast } = useToast();
  const { currentBranchId, currentUserProfile, currentUser, parties = [], expenses = [] } = useData();

  const [schedules, setSchedules] = useState<RecurringObligationSchedule[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [isNewScheduleOpen, setIsNewScheduleOpen] = useState(false);

  // Form state for creating a new schedule
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<RecurringCategory>('utility');
  const [formVendorId, setFormVendorId] = useState('');
  const [formBudgetHeadId, setFormBudgetHeadId] = useState('');
  const [formCadence, setFormCadence] = useState<RecurringCadence>('monthly');
  const [formDayOfPeriod, setFormDayOfPeriod] = useState('5');
  const [formAmount, setFormAmount] = useState('');
  const [formDueDate, setFormDueDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [formDaysBefore, setFormDaysBefore] = useState('5');
  const [formApprovalTier, setFormApprovalTier] = useState<'principal' | 'bursar' | 'directorate'>('principal');
  const [formNotes, setFormNotes] = useState('');

  // Initial load
  useEffect(() => {
    setSchedules(getStoredRecurringSchedules(currentBranchId || undefined));
  }, [currentBranchId]);

  const vendors = useMemo(() => {
    return parties.filter(p => p.type !== 'Budget Head' && p.type !== 'Grant');
  }, [parties]);

  const budgetHeads = useMemo(() => {
    return parties.filter(p => p.type === 'Budget Head' || p.type === 'Grant');
  }, [parties]);

  const metrics = useMemo(() => {
    return calculateObligationMetrics(schedules);
  }, [schedules]);

  const filteredSchedules = useMemo(() => {
    return schedules.filter(s => {
      const matchesCat = categoryFilter === 'ALL' || s.category.toUpperCase() === categoryFilter;
      const matchesSearch = 
        s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.vendorName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.budgetHeadName.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [schedules, categoryFilter, searchTerm]);

  const handleSaveSchedules = (updated: RecurringObligationSchedule[]) => {
    setSchedules(updated);
    saveStoredRecurringSchedules(updated);
  };

  const handleTogglePause = (id: string, currentStatus: 'active' | 'paused' | 'expired') => {
    const nextStatus: 'active' | 'paused' = currentStatus === 'active' ? 'paused' : 'active';
    const updated = schedules.map(s => s.id === id ? { ...s, status: nextStatus, updatedAt: new Date().toISOString() } : s);
    handleSaveSchedules(updated);
    toast({
      title: nextStatus === 'active' ? 'Schedule Resumed ▶️' : 'Schedule Paused ⏸️',
      description: `Recurring schedule has been ${nextStatus === 'active' ? 'activated' : 'paused'}.`,
    });
  };

  const handleDeleteSchedule = (id: string, name: string) => {
    if (!confirm(`Delete recurring schedule "${name}"? Existing generated bills will not be removed.`)) return;
    const updated = schedules.filter(s => s.id !== id);
    handleSaveSchedules(updated);
    toast({ title: 'Schedule Removed', description: `${name} has been deleted.` });
  };

  const handleTriggerManualGeneration = () => {
    try {
      const user = currentUserProfile?.displayName || currentUser?.email || 'Chief Accountant';
      const result = evaluateAndGenerateScheduledBills({
        schedules,
        currentBranchId: currentBranchId || 'NABHA_MAIN',
        createdBy: user,
        existingExpenses: expenses,
      });

      if (result.processedCount === 0) {
        toast({
          title: 'No Due Bills Today',
          description: 'All active recurring obligations are up to date. No new draft bills generated.',
        });
        return;
      }

      handleSaveSchedules(result.updatedSchedules);

      // Save generated bills to local store / cache
      if (typeof window !== 'undefined') {
        const storedExpenses = JSON.parse(localStorage.getItem('sgpc_expenses_v1') || '[]');
        const updatedExpenses = [...result.generatedExpenses, ...storedExpenses];
        localStorage.setItem('sgpc_expenses_v1', JSON.stringify(updatedExpenses));
        window.dispatchEvent(new CustomEvent('sgpc:expenses-updated'));
      }

      toast({
        title: 'Draft Bills Generated! ⚡',
        description: `Successfully generated ${result.processedCount} draft bill(s) in the bill review queue.`,
      });
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Generation Failed', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  const handleCreateSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(formAmount);
    if (!numAmount || numAmount <= 0) {
      toast({ variant: 'destructive', title: 'Invalid Amount', description: 'Please enter a valid estimated amount.' });
      return;
    }
    if (!formName.trim()) {
      toast({ variant: 'destructive', title: 'Name Required', description: 'Please enter schedule name.' });
      return;
    }

    const selectedVendor = vendors.find(v => v.id === formVendorId);
    const selectedBudget = budgetHeads.find(b => b.id === formBudgetHeadId);

    const newSchedule: RecurringObligationSchedule = {
      id: `rec-sched-${Date.now()}`,
      name: formName.trim(),
      category: formCategory,
      vendorId: selectedVendor?.id || 'vnd_general',
      vendorName: selectedVendor?.name || 'General Supplier / Utility Provider',
      budgetHeadId: selectedBudget?.id || 'bgt_general',
      budgetHeadName: selectedBudget?.name || 'General Operational Budget',
      cadence: formCadence,
      dayOfPeriod: parseInt(formDayOfPeriod) || 5,
      estimatedAmount: numAmount,
      autoDraftDaysBefore: parseInt(formDaysBefore) || 5,
      nextDueDate: formDueDate,
      status: 'active',
      branchId: currentBranchId || 'NABHA_MAIN',
      approvalTier: formApprovalTier,
      notes: formNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
      createdBy: currentUserProfile?.displayName || currentUser?.email || 'Chief Accountant',
    };

    handleSaveSchedules([newSchedule, ...schedules]);
    toast({
      title: 'Recurring Schedule Created ✨',
      description: `Schedule "${newSchedule.name}" configured for automatic draft bill generation.`,
    });

    setIsNewScheduleOpen(false);
    // Reset form
    setFormName('');
    setFormAmount('');
    setFormNotes('');
    setFormVendorId('');
    setFormBudgetHeadId('');
  };

  return (
    <div className="space-y-6">
      {/* 4-CARD KPI OVERVIEW */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Active Schedules */}
        <Card className="rounded-3xl border shadow-sm bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary">
              Active Schedules
            </CardTitle>
            <div className="h-8 w-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Repeat className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-black text-foreground">
              {metrics.activeCount} <span className="text-xs text-muted-foreground font-bold">/ {metrics.totalSchedules}</span>
            </div>
            <p className="text-[11px] font-bold text-muted-foreground mt-1">
              {metrics.pausedCount} paused schedules
            </p>
          </CardContent>
        </Card>

        {/* Monthly Committed Obligation */}
        <Card className="rounded-3xl border shadow-sm bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-emerald-600">
              Monthly Committed
            </CardTitle>
            <div className="h-8 w-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <Wallet className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-black text-emerald-700 dark:text-emerald-400">
              {currencyFormatter.format(metrics.monthlyCommittedAmount)}
            </div>
            <p className="text-[11px] font-bold text-muted-foreground mt-1">
              Estimated recurring operational spend
            </p>
          </CardContent>
        </Card>

        {/* Upcoming Bills in 15 Days */}
        <Card className="rounded-3xl border shadow-sm bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-amber-600">
              Upcoming Cycles
            </CardTitle>
            <div className="h-8 w-8 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <CalendarClock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-black text-amber-700 dark:text-amber-400">
              {metrics.upcomingCount}
            </div>
            <p className="text-[11px] font-bold text-muted-foreground mt-1">
              Due within next 15 days
            </p>
          </CardContent>
        </Card>

        {/* Overdue / Alert Status */}
        <Card className="rounded-3xl border shadow-sm bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-rose-600">
              Overdue / Attention
            </CardTitle>
            <div className="h-8 w-8 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
              <AlertCircle className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl md:text-3xl font-black text-rose-700 dark:text-rose-400">
              {metrics.overdueCount}
            </div>
            <p className="text-[11px] font-bold text-muted-foreground mt-1">
              Past scheduled cycle date
            </p>
          </CardContent>
        </Card>
      </div>

      {/* ACTION BAR */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search schedule, vendor, or budget head..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="pl-9 h-10 rounded-2xl font-medium"
            />
          </div>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="h-10 w-36 rounded-2xl font-bold text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Categories</SelectItem>
              <SelectItem value="UTILITY">Utility</SelectItem>
              <SelectItem value="CONTRACT">Contract</SelectItem>
              <SelectItem value="MAINTENANCE">Maintenance</SelectItem>
              <SelectItem value="INSURANCE">Insurance</SelectItem>
              <SelectItem value="SUBSCRIPTION">Subscription</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* 1-CLICK GENERATE DUE BILLS */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleTriggerManualGeneration}
            className="h-10 px-4 rounded-2xl font-black text-xs uppercase tracking-wider border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-900 shadow-sm flex items-center gap-1.5"
            title="Evaluate active recurring schedules and drop draft bills into the bill review queue"
          >
            <Zap className="h-4 w-4 text-amber-600" />
            <span>Generate Due Bills</span>
          </Button>

          {/* NEW SCHEDULE MODAL TRIGGER */}
          <Dialog open={isNewScheduleOpen} onOpenChange={setIsNewScheduleOpen}>
            <DialogTrigger asChild>
              <Button className="h-10 px-4 rounded-2xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white shadow-md flex items-center gap-1.5">
                <PlusCircle className="h-4 w-4" />
                <span>New Schedule (ਨਵਾਂ ਮਿਆਦੀ ਖਰਚਾ)</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-[700px] rounded-3xl p-6 max-h-[90vh] overflow-y-auto">
              <DialogHeader className="border-b pb-3">
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-black">
                    <Repeat className="h-4 w-4" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-black uppercase text-slate-900">
                      Create Recurring Obligation Schedule
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground font-medium">
                      Configure standing utility, lease, or maintenance contract schedule for automatic draft bill creation.
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <form onSubmit={handleCreateSchedule} className="space-y-4 pt-2">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Schedule Name *</Label>
                  <Input
                    placeholder="e.g. PSPCL Electricity Supply (Main Campus) or CCTV Surveillance AMC"
                    value={formName}
                    onChange={e => setFormName(e.target.value)}
                    required
                    className="h-10 rounded-xl font-bold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Obligation Category *</Label>
                    <Select value={formCategory} onValueChange={(val: any) => setFormCategory(val)}>
                      <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="utility">Utility (Electricity, Water, Gas)</SelectItem>
                        <SelectItem value="contract">Annual Maintenance Contract (AMC)</SelectItem>
                        <SelectItem value="maintenance">Sanitation & Repairs</SelectItem>
                        <SelectItem value="insurance">Insurance Policy</SelectItem>
                        <SelectItem value="lease">Property / Vehicle Lease</SelectItem>
                        <SelectItem value="subscription">Internet & Software Licenses</SelectItem>
                        <SelectItem value="other">Other Recurring Expense</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Cadence / Frequency *</Label>
                    <Select value={formCadence} onValueChange={(val: any) => setFormCadence(val)}>
                      <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="monthly">Monthly (ਮਹੀਨਾਵਾਰ)</SelectItem>
                        <SelectItem value="quarterly">Quarterly (ਤਿਮਾਹੀ)</SelectItem>
                        <SelectItem value="half_yearly">Half-Yearly (ਛਿਮਾਹੀ)</SelectItem>
                        <SelectItem value="annually">Annually (ਸਾਲਾਨਾ)</SelectItem>
                        <SelectItem value="weekly">Weekly (ਹਫਤਾਵਾਰੀ)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Vendor / Service Provider</Label>
                    <Select value={formVendorId} onValueChange={setFormVendorId}>
                      <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                        <SelectValue placeholder="Select Vendor" />
                      </SelectTrigger>
                      <SelectContent className="max-h-56">
                        {vendors.map(v => (
                          <SelectItem key={v.id} value={v.id} className="text-xs">
                            {v.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Budget Head (ਬਜਟ ਮੱਦ)</Label>
                    <Select value={formBudgetHeadId} onValueChange={setFormBudgetHeadId}>
                      <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                        <SelectValue placeholder="Select Budget Head" />
                      </SelectTrigger>
                      <SelectContent className="max-h-56">
                        {budgetHeads.map(b => (
                          <SelectItem key={b.id} value={b.id} className="text-xs">
                            {b.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Estimated Amount (₹) *</Label>
                    <Input
                      type="number"
                      placeholder="0.00"
                      value={formAmount}
                      onChange={e => setFormAmount(e.target.value)}
                      required
                      className="h-10 rounded-xl font-mono font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Next Due Date *</Label>
                    <Input
                      type="date"
                      value={formDueDate}
                      onChange={e => setFormDueDate(e.target.value)}
                      required
                      className="h-10 rounded-xl font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Auto-Draft Window</Label>
                    <Select value={formDaysBefore} onValueChange={setFormDaysBefore}>
                      <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="3">3 Days Prior</SelectItem>
                        <SelectItem value="5">5 Days Prior</SelectItem>
                        <SelectItem value="7">7 Days Prior</SelectItem>
                        <SelectItem value="15">15 Days Prior</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Approval Tier</Label>
                  <Select value={formApprovalTier} onValueChange={(val: any) => setFormApprovalTier(val)}>
                    <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="principal">Branch Principal Approval</SelectItem>
                      <SelectItem value="bursar">Chief Accountant / Bursar Approval</SelectItem>
                      <SelectItem value="directorate">Central Directorate Executive Sanction</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Contract Notes / Standing Sanction Reference</Label>
                  <textarea
                    rows={2}
                    placeholder="Enter standing contract reference or terms..."
                    value={formNotes}
                    onChange={e => setFormNotes(e.target.value)}
                    className="w-full rounded-2xl border border-slate-300 p-2.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <DialogFooter className="pt-3 border-t">
                  <Button type="button" variant="outline" onClick={() => setIsNewScheduleOpen(false)} className="rounded-xl font-bold">
                    Cancel
                  </Button>
                  <Button type="submit" className="rounded-xl font-bold bg-primary hover:bg-primary/90 text-white">
                    Save Recurring Schedule
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* SCHEDULES TABLE */}
      <Card className="rounded-3xl border shadow-sm overflow-hidden">
        <Table>
          <TableHeader className="bg-slate-50 dark:bg-slate-800/60">
            <TableRow>
              <TableHead className="text-[10px] font-black uppercase">Schedule / Obligation</TableHead>
              <TableHead className="text-[10px] font-black uppercase">Vendor &amp; Budget Head</TableHead>
              <TableHead className="w-[110px] text-[10px] font-black uppercase text-center">Cadence</TableHead>
              <TableHead className="w-[130px] text-[10px] font-black uppercase text-right">Estimated Amount</TableHead>
              <TableHead className="w-[120px] text-[10px] font-black uppercase text-center">Next Due Date</TableHead>
              <TableHead className="w-[110px] text-[10px] font-black uppercase text-center">Status</TableHead>
              <TableHead className="w-[130px] text-[10px] font-black uppercase text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredSchedules.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-muted-foreground font-bold">
                  No recurring obligation schedules found. Click &quot;New Schedule&quot; to configure standing contracts.
                </TableCell>
              </TableRow>
            ) : (
              filteredSchedules.map(schedule => {
                const isOverdue = schedule.nextDueDate < new Date().toISOString().split('T')[0];
                return (
                  <TableRow key={schedule.id} className="hover:bg-slate-50/70 transition-colors">
                    <TableCell>
                      <div>
                        <div className="font-bold text-sm text-foreground flex items-center gap-1.5">
                          <span>{schedule.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <Badge variant="outline" className="text-[9px] font-black uppercase px-1.5 py-0">
                            {schedule.category}
                          </Badge>
                          <span className="text-[10px] text-muted-foreground">
                            Drafts {schedule.autoDraftDaysBefore}d before
                          </span>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="space-y-0.5 text-xs">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[200px]" title={schedule.vendorName}>
                          {schedule.vendorName}
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate max-w-[200px]" title={schedule.budgetHeadName}>
                          {schedule.budgetHeadName}
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="text-center font-bold text-xs uppercase">
                      <Badge variant="secondary" className="text-[9px] font-black">
                        {schedule.cadence}
                      </Badge>
                    </TableCell>

                    <TableCell className="text-right font-mono font-black text-sm text-foreground">
                      {currencyFormatter.format(schedule.estimatedAmount)}
                    </TableCell>

                    <TableCell className="text-center">
                      <div className="flex flex-col items-center">
                        <span className={`font-mono text-xs font-bold ${isOverdue ? 'text-rose-600' : 'text-slate-700'}`}>
                          {schedule.nextDueDate}
                        </span>
                        {isOverdue && (
                          <span className="text-[9px] font-black uppercase text-rose-500 flex items-center gap-0.5">
                            <AlertCircle className="h-2.5 w-2.5" /> Overdue
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="text-center">
                      <Badge 
                        variant={schedule.status === 'active' ? 'default' : 'secondary'}
                        className={`text-[9px] font-black uppercase px-2 py-0.5 ${
                          schedule.status === 'active' 
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300' 
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {schedule.status}
                      </Badge>
                    </TableCell>

                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {/* PAUSE / RESUME */}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleTogglePause(schedule.id, schedule.status)}
                          className="h-8 w-8 rounded-xl text-slate-600 hover:text-slate-900"
                          title={schedule.status === 'active' ? 'Pause schedule' : 'Resume schedule'}
                        >
                          {schedule.status === 'active' ? (
                            <Pause className="h-4 w-4 text-amber-600" />
                          ) : (
                            <Play className="h-4 w-4 text-emerald-600" />
                          )}
                        </Button>

                        {/* DELETE */}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteSchedule(schedule.id, schedule.name)}
                          className="h-8 w-8 rounded-xl text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                          title="Delete schedule"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
