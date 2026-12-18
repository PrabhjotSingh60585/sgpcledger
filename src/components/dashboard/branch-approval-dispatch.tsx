'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import {
  SendHorizontal,
  CheckCircle2,
  Clock,
  XCircle,
  ArrowUpRight,
  Wallet,
  ShoppingCart,
  CalendarDays,
  Users,
  ChevronDown,
  Search,
  Loader2,
  BadgeCheck,
  Inbox,
  RotateCcw,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

type ApprovalModule = 'Advance' | 'Procurement' | 'Leave' | 'Salary' | 'Expenditure';

interface SendItem {
  id: string;
  title: string;
  description: string;
  amount?: number;
  date?: string;
  status: string;
  module: ApprovalModule;
}

function statusColor(status: string) {
  if (['Draft', 'draft', 'Pending', 'Submitted'].includes(status)) return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800';
  if (['Approved', 'Cleared', 'approved'].includes(status)) return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800';
  if (['Rejected', 'Rejected by Admin', 'Rejected by Branch'].includes(status)) return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800';
  return 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
}

function ApprovalStatusIcon({ status }: { status: string }) {
  if (['Approved', 'approved'].includes(status)) return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />;
  if (['Rejected', 'Rejected by Admin', 'Rejected by Branch'].includes(status)) return <XCircle className="h-3.5 w-3.5 text-red-500" />;
  return <Clock className="h-3.5 w-3.5 text-amber-500" />;
}

export function BranchApprovalDispatch() {
  const {
    advances,
    expenses,
    salaries,
    employees,
    purchaseOrders,
    leaveRequests,
    approvalRequests,
    createApprovalRequest,
    currentUser,
    currentUserProfile,
    currentBranchId,
  } = useData();

  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [moduleFilter, setModuleFilter] = React.useState<ApprovalModule | 'All'>('All');
  const [selectedItem, setSelectedItem] = React.useState<SendItem | null>(null);
  const [remarks, setRemarks] = React.useState('');
  const [dialogOpen, setDialogOpen] = React.useState(false);

  // Build a unified list of sendable items from all operational data
  const sendableItems = React.useMemo<SendItem[]>(() => {
    const items: SendItem[] = [];

    // Advances: Draft / Pending
    advances
      ?.filter(a => ['Draft', 'Pending'].includes(a.status))
      .forEach(a => {
        items.push({
          id: a.id,
          title: `Advance — ${a.description || a.budget || 'No description'}`,
          description: `Party: ${a.partyId || '—'} • Budget: ${a.budget || '—'}`,
          amount: Number(a.amount || 0),
          date: a.date,
          status: a.status,
          module: 'Advance',
        });
      });

    // Expenses: Draft / Passed but awaiting approval
    expenses
      ?.filter(e => ['Draft', 'With Branch Manager', 'With Accountant'].includes(e.status))
      .forEach(e => {
        items.push({
          id: e.id,
          title: `Expenditure — ${e.description || 'No description'}`,
          description: `Bill No: ${e.billNo || '—'} • Mode: ${e.paymentMode || 'Cash'}`,
          amount: Number(e.amount || 0),
          date: e.date,
          status: e.status,
          module: 'Expenditure',
        });
      });

    // Purchase Orders: Draft / Submitted
    purchaseOrders
      ?.filter(p => ['Draft', 'Submitted', 'Approved by Branch'].includes(p.status))
      .forEach(p => {
        const total = (p.items || []).reduce((sum, i) => sum + (Number(i.estimatedAmount) || 0), 0);
        items.push({
          id: p.id,
          title: `Purchase Order — ${p.purpose || 'Institutional Requisition'}`,
          description: `Items: ${p.items?.length || 0} • Status: ${p.status}`,
          amount: total,
          date: p.createdAt ? format(new Date(p.createdAt), 'yyyy-MM-dd') : undefined,
          status: p.status,
          module: 'Procurement',
        });
      });

    // Salaries: draft / review
    salaries
      ?.filter(s => ['draft', 'review'].includes(s.status))
      .forEach(s => {
        const net = Number(s.netSalary ?? s.netPayable ?? 0);
        const gross = Number(s.grossSalary ?? 0);
        const m = (s.month && s.month >= 1 && s.month <= 12) ? s.month : 1;
        const y = s.year || new Date().getFullYear();
        const monthName = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1];
        const employee = (employees || []).find((emp: any) =>
          [emp.id, emp.employeeId, emp.staffId, emp.uid].filter(Boolean).some((key: string) => key === s.employeeId)
        );
        const employeeName = employee?.name || employee?.displayName || employee?.fullName || employee?.employeeName || 'Staff name unavailable';
        items.push({
          id: s.id,
          title: `Salary — ${employeeName} • ${monthName} ${y}`,
          description: `Net: ₹${net.toLocaleString('en-IN')} • Gross: ₹${gross.toLocaleString('en-IN')}`,
          amount: net,
          date: `${y}-${String(m).padStart(2, '0')}-01`,
          status: s.status,
          module: 'Salary',
        });
      });

    // Leave Requests: Pending
    leaveRequests
      ?.filter(l => l.status === 'Pending')
      .forEach(l => {
        items.push({
          id: l.id,
          title: `Leave Request — ${l.type} (${l.employeeId})`,
          description: `From: ${l.startDate} → ${l.endDate} • Reason: ${l.reason?.slice(0, 40) || '—'}`,
          date: l.startDate,
          status: l.status,
          module: 'Leave',
        });
      });

    return items;
  }, [advances, expenses, purchaseOrders, salaries, employees, leaveRequests]);

  // Filter
  const filteredItems = React.useMemo(() => {
    return sendableItems.filter(item => {
      const matchModule = moduleFilter === 'All' || item.module === moduleFilter;
      const q = searchQuery.toLowerCase();
      const matchSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q);
      return matchModule && matchSearch;
    });
  }, [sendableItems, moduleFilter, searchQuery]);

  // Already-submitted approval requests
  const submittedRequests = React.useMemo(() => {
    return (approvalRequests || []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 15);
  }, [approvalRequests]);

  const handleOpenDispatch = (item: SendItem) => {
    setSelectedItem(item);
    setRemarks('');
    setDialogOpen(true);
  };

  const handleSendApproval = async () => {
    if (!selectedItem) return;
    setIsSubmitting(true);
    try {
      await createApprovalRequest({
        module: selectedItem.module,
        referenceId: selectedItem.id,
        referenceTitle: selectedItem.title + (remarks ? ` — ${remarks}` : ''),
        amount: selectedItem.amount || 0,
        requestedBy: currentUser?.uid || '',
        requestedByName: currentUserProfile?.displayName || currentUserProfile?.name || currentUser?.email || 'Branch Officer',
      });
      toast({
        title: '✅ Sent for Approval',
        description: `"${selectedItem.title}" has been dispatched to the admin approval queue.`,
      });
      setDialogOpen(false);
      setSelectedItem(null);
    } catch (err: unknown) {
      toast({
        title: 'Dispatch Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not submit approval request. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const moduleIcons: Record<string, React.ElementType> = {
    Advance: Wallet,
    Expenditure: FileText,
    Procurement: ShoppingCart,
    Salary: Users,
    Leave: CalendarDays,
  };

  const moduleColors: Record<string, string> = {
    Advance: 'bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300',
    Expenditure: 'bg-orange-100 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300',
    Procurement: 'bg-purple-100 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300',
    Salary: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
    Leave: 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
  };

  return (
    <div className="rounded-3xl bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border shadow-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-6 py-5 border-b bg-gradient-to-r from-primary/5 to-transparent">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-primary/10 flex items-center justify-center">
            <SendHorizontal className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-slate-50">
              Branch Operations Dispatch
            </h3>
            <p className="text-[11px] text-muted-foreground font-medium">
              Send pending operational records to Admin for approval
            </p>
          </div>
        </div>
        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 font-black text-[10px] uppercase dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
          {filteredItems.length} Pending
        </Badge>
      </div>

      <Tabs defaultValue="dispatch" className="w-full">
        <div className="px-6 pt-4">
          <TabsList className="h-10 bg-muted/40 rounded-xl border">
            <TabsTrigger value="dispatch" className="text-xs font-bold gap-1.5 rounded-lg">
              <ArrowUpRight className="h-3.5 w-3.5" /> Send for Approval
            </TabsTrigger>
            <TabsTrigger value="status" className="text-xs font-bold gap-1.5 rounded-lg">
              <Inbox className="h-3.5 w-3.5" /> Approval Status
              {submittedRequests.filter(r => r.status === 'Pending').length > 0 && (
                <span className="ml-1 h-4 w-4 rounded-full bg-primary text-white text-[9px] flex items-center justify-center font-black">
                  {submittedRequests.filter(r => r.status === 'Pending').length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: SEND FOR APPROVAL */}
        <TabsContent value="dispatch" className="mt-0 px-6 pb-6 pt-4 space-y-4">
          {/* Filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search records..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="pl-9 h-9 text-xs rounded-xl bg-muted/40 border-none"
              />
            </div>
            <Select value={moduleFilter} onValueChange={v => setModuleFilter(v as any)}>
              <SelectTrigger className="h-9 text-xs font-bold rounded-xl w-full sm:w-44 bg-muted/40 border-none">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {['All', 'Advance', 'Expenditure', 'Procurement', 'Salary', 'Leave'].map(m => (
                  <SelectItem key={m} value={m} className="text-xs font-bold">{m}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Empty state */}
          {filteredItems.length === 0 && (
            <div className="py-12 text-center">
              <BadgeCheck className="h-10 w-10 mx-auto text-emerald-400 mb-3 opacity-60" />
              <p className="text-sm font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">All Clear</p>
              <p className="text-xs text-muted-foreground mt-1">
                {searchQuery || moduleFilter !== 'All'
                  ? 'No records match your filter.'
                  : 'No pending records require approval right now.'}
              </p>
            </div>
          )}

          {/* Records list */}
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1 scrollbar-none">
            {filteredItems.map(item => {
              const Icon = moduleIcons[item.module] || FileText;
              return (
                <div
                  key={`${item.module}-${item.id}`}
                  className="group flex items-center gap-3 p-3 rounded-2xl border bg-card hover:border-primary/30 hover:shadow-md transition-all duration-200 cursor-pointer"
                  onClick={() => handleOpenDispatch(item)}
                >
                  {/* Module badge */}
                  <div className={cn('h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0', moduleColors[item.module])}>
                    <Icon className="h-4 w-4" />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-black text-slate-900 dark:text-slate-100 truncate leading-tight">
                      {item.title}
                    </p>
                    <p className="text-[10px] text-muted-foreground truncate mt-0.5">{item.description}</p>
                  </div>

                  {/* Right side */}
                  <div className="flex flex-col items-end gap-1 flex-shrink-0">
                    {item.amount !== undefined && (
                      <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                        ₹{Number(item.amount || 0).toLocaleString('en-IN')}
                      </span>
                    )}
                    <Badge
                      variant="outline"
                      className={cn('text-[9px] uppercase font-black px-1.5 py-0 h-4', statusColor(item.status))}
                    >
                      {item.status}
                    </Badge>
                  </div>

                  {/* Send arrow */}
                  <div className="h-8 w-8 rounded-xl bg-primary/0 group-hover:bg-primary/10 flex items-center justify-center transition-all flex-shrink-0">
                    <SendHorizontal className="h-3.5 w-3.5 text-primary opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </div>
              );
            })}
          </div>
        </TabsContent>

        {/* TAB 2: APPROVAL STATUS */}
        <TabsContent value="status" className="mt-0 px-6 pb-6 pt-4 space-y-2.5">
          {submittedRequests.length === 0 ? (
            <div className="py-12 text-center">
              <AlertCircle className="h-10 w-10 mx-auto text-muted-foreground mb-3 opacity-40" />
              <p className="text-sm font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">No Requests Yet</p>
              <p className="text-xs text-muted-foreground mt-1">
                Use the &quot;Send for Approval&quot; tab to dispatch records.
              </p>
            </div>
          ) : (
            <div className="max-h-96 overflow-y-auto space-y-2 pr-1 scrollbar-none">
              {submittedRequests.map(req => (
                <div key={req.id} className="flex items-center gap-3 p-3 rounded-2xl border bg-card hover:bg-muted/30 transition-all">
                  <ApprovalStatusIcon status={req.status} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-black text-slate-900 dark:text-slate-100 truncate">{req.referenceTitle}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      {req.module} • Submitted {format(new Date(req.createdAt), 'dd MMM yyyy, hh:mm a')}
                    </p>
                    {req.history.length > 0 && (
                      <p className="text-[10px] text-primary font-bold mt-0.5">
                        Last action: {req.history[req.history.length - 1].action} by {req.history[req.history.length - 1].actionByName}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1 flex-shrink-0">
                    {Number(req.amount || 0) > 0 && (
                      <span className="text-xs font-black text-slate-800 dark:text-slate-200">₹{Number(req.amount || 0).toLocaleString('en-IN')}</span>
                    )}
                    <Badge
                      variant="outline"
                      className={cn('text-[9px] uppercase font-black px-1.5 py-0 h-4', statusColor(req.status))}
                    >
                      {req.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Dispatch Confirmation Dialog */}
      <Dialog open={dialogOpen} onOpenChange={v => { if (!isSubmitting) setDialogOpen(v); }}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-black">
              <SendHorizontal className="h-5 w-5 text-primary" />
              Dispatch for Admin Approval
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              This record will be placed into the admin approval queue. You cannot modify it once submitted.
            </DialogDescription>
          </DialogHeader>

          {selectedItem && (
            <div className="space-y-4 py-2">
              {/* Record summary */}
              <div className="rounded-2xl border bg-muted/30 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className={cn('text-[10px] font-black uppercase px-2 py-0.5 rounded-lg', moduleColors[selectedItem.module])}>
                    {selectedItem.module}
                  </span>
                  <Badge variant="outline" className={cn('text-[9px] uppercase font-black', statusColor(selectedItem.status))}>
                    {selectedItem.status}
                  </Badge>
                </div>
                <p className="text-sm font-black text-slate-900 dark:text-slate-100 leading-snug">{selectedItem.title}</p>
                <p className="text-xs text-muted-foreground">{selectedItem.description}</p>
                {selectedItem.amount !== undefined && (
                  <p className="text-lg font-black text-primary">₹{Number(selectedItem.amount || 0).toLocaleString('en-IN')}</p>
                )}
                {selectedItem.date && (
                  <p className="text-[10px] text-muted-foreground">Date: {selectedItem.date}</p>
                )}
              </div>

              {/* Optional remarks */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  Remarks / Notes (Optional)
                </label>
                <Textarea
                  placeholder="Add any context or notes for the approver..."
                  value={remarks}
                  onChange={e => setRemarks(e.target.value)}
                  className="h-20 text-xs resize-none rounded-xl bg-muted/40 border-none"
                />
              </div>

              <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 dark:bg-amber-950/30 dark:border-amber-800">
                <AlertCircle className="h-4 w-4 text-amber-500 flex-shrink-0" />
                <p className="text-[10px] text-amber-700 dark:text-amber-300 font-bold">
                  Admin will receive this request in their approval inbox. You can track the status from the &quot;Approval Status&quot; tab.
                </p>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setDialogOpen(false)}
              disabled={isSubmitting}
              className="rounded-xl text-xs font-bold"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSendApproval}
              disabled={isSubmitting}
              className="rounded-xl text-xs font-black gap-2 bg-primary text-white"
            >
              {isSubmitting ? (
                <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Dispatching...</>
              ) : (
                <><SendHorizontal className="h-3.5 w-3.5" /> Confirm & Send</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
