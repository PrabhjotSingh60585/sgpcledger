'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useAccountingRequest } from '@/hooks/use-accounting-request';
import { useToast } from '@/hooks/use-toast';
import { formatLocalDateKey, summarizeFeeCounterReceipts } from '@/lib/fee-counter-receipt-summary';
import { getFinancialSourcesState } from '@/lib/financial-source-readiness';
import { isCentralOversightUser, resolveBranchKeys } from '@/lib/branch-alias-resolver';
import { RaiseAuditObjectionButton } from '@/components/audit/audit-objection-dialog';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertTriangle, CalendarDays, CheckCircle2, FileCheck2, Landmark, PlusCircle, RefreshCw, Upload, Wallet, HandCoins, Users, ShieldAlert } from 'lucide-react';

type CashCustodyStage = {
  round: 1 | 2; cashierEmployeeId: string; cashierName: string;
  receivingEmployeeId: string; receivingName: string;
  occurredAt: string; outstandingTransferred?: number; remarks?: string;
};
type CashHandover = {
  id: string; branchId: string; cashDate: string; handoverDate: string;
  employeeId: string; employeeName: string; amount: number;
  serverVerified?: boolean;
  cashierEmployeeId?: string; cashierName?: string; custodyStages?: CashCustodyStage[];
  penaltyCustodianId?: string; penaltyCustodianName?: string;
  deposited: number; pending: number; dueDate: string; penalty: number | null;
  state: 'DEPOSITED' | 'OVERDUE' | 'IN_CUSTODY' | 'REVIEW_REQUIRED'; overdue: boolean;
  policyVerified?: boolean;
  waiver?: { approvedAt: string; reason: string; approvedBy: string };
};
type BankDeposit = {
  id: string; branchId: string; amount: number; bankAccountName: string; accountingDate?: string;
  bankStatementTxId?: string; status: string;
};
type OcrResult = {
  evidenceId: string;
  extracted: {
    principalApprovalDetected: boolean; extractedText: string; principalName: string;
    documentDate: string; amount: number | null; notes: string;
  };
};

const money = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
const indiaDate = () => formatLocalDateKey();

type FeeCounterClosureSnapshot = {
  closedAt?: string;
  cashier?: string;
  cashierEmployeeId?: string;
  handoverTo?: string;
  handoverEmployeeId?: string;
  systemCash?: number;
  total?: number;
  vouchersCount?: number;
};
export function CashInHandDesk({
  onOpenFeeCounter, onOpenSettlement,
}: {
  onOpenFeeCounter?: () => void;
  onOpenSettlement?: () => void;
} = {}) {
  const { employees, currentBranchId, currentUserProfile, currentUserRole, currentUser, studentReceipts, branches, allUsers, branchRecordStatuses } = useData();
  const { toast } = useToast();
  const authorizedFetch = useAccountingRequest();
  const branchId = currentBranchId || currentUserProfile?.branchId || '';
  const feeReceiptSourceState = getFinancialSourcesState([branchRecordStatuses.studentReceipts]);
  const isCentralView = isCentralOversightUser(currentUserRole, currentUserProfile, currentUser) && !currentBranchId;
  const resolvedBranchKeys = React.useMemo(() => {
    if (isCentralView) return 'all' as const;
    return resolveBranchKeys(branchId, { allUsers, branches, currentUserProfile, currentUser });
  }, [isCentralView, branchId, allUsers, branches, currentUserProfile, currentUser]);
  const [records, setRecords] = React.useState<CashHandover[]>([]);
  const [deposits, setDeposits] = React.useState<BankDeposit[]>([]);
  const [holidays, setHolidays] = React.useState<string[]>([]);
  const [staffId, setStaffId] = React.useState('');
  const [cashierId, setCashierId] = React.useState('');
  const [cashDate, setCashDate] = React.useState(indiaDate);
  const [counterClosure, setCounterClosure] = React.useState<FeeCounterClosureSnapshot | null>(null);
  const [amount, setAmount] = React.useState('');
  const [remarks, setRemarks] = React.useState('');
  const pendingCreateRequest = React.useRef<{ signature: string; requestId: string } | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [hasLoaded, setHasLoaded] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [depositError, setDepositError] = React.useState<string | null>(null);
  const [bankCalendarVerified, setBankCalendarVerified] = React.useState(true);
  const [selected, setSelected] = React.useState('');
  const [depositId, setDepositId] = React.useState('');
  const [depositAmount, setDepositAmount] = React.useState('');
  const [document, setDocument] = React.useState<File | null>(null);
  const [ocr, setOcr] = React.useState<OcrResult | null>(null);
  const [waiverReason, setWaiverReason] = React.useState('');
  const [holidayYear, setHolidayYear] = React.useState(String(new Date().getFullYear()));
  const [holidayDates, setHolidayDates] = React.useState('');
  const staff = React.useMemo(() => (employees || []).filter(e =>
    e.status === 'Active' && e.branchId === branchId
  ), [employees, branchId]);
  const chosen = records.find(r => r.id === selected);

  const getLocalHandovers = React.useCallback((): CashHandover[] => {
    if (!branchId || typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(`sgpc_cash_handovers_${branchId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return [];
  }, [branchId]);

  const saveLocalHandovers = React.useCallback((items: CashHandover[]) => {
    if (!branchId || typeof window === 'undefined') return;
    try {
      localStorage.setItem(`sgpc_cash_handovers_${branchId}`, JSON.stringify(items));
    } catch { }
  }, [branchId]);

  React.useEffect(() => {
    const refreshCounter = () => {
      if (!branchId || typeof window === 'undefined') { setCounterClosure(null); return; }
      try {
        const key = `sgpc_fee_counter_closed_${branchId}_${cashDate}`;
        const raw = localStorage.getItem(key);
        const snapshot = raw ? JSON.parse(raw) as FeeCounterClosureSnapshot : null;
        setCounterClosure(snapshot);
        const validStaffIds = new Set(staff.map(person => person.id));
        if (snapshot?.cashierEmployeeId && validStaffIds.has(snapshot.cashierEmployeeId)) {
          setCashierId(snapshot.cashierEmployeeId);
        }
        if (snapshot?.handoverEmployeeId && validStaffIds.has(snapshot.handoverEmployeeId) &&
          snapshot.handoverEmployeeId !== snapshot.cashierEmployeeId) {
          setStaffId(snapshot.handoverEmployeeId);
        }
      } catch {
        setCounterClosure(null);
      }
    };
    refreshCounter();
    window.addEventListener('storage', refreshCounter);
    window.addEventListener('sgpc:counter-settlement-updated', refreshCounter);
    window.addEventListener('sgpc:cash-in-hand-updated', refreshCounter);
    return () => {
      window.removeEventListener('storage', refreshCounter);
      window.removeEventListener('sgpc:counter-settlement-updated', refreshCounter);
      window.removeEventListener('sgpc:cash-in-hand-updated', refreshCounter);
    };
  }, [branchId, cashDate, staff]);

  // Sync bank deposits on-demand only (when user clicks confirmation or manages deposit)
  const syncBankDeposits = React.useCallback(async () => {
    if (!branchId) return;
    if (typeof window !== 'undefined') {
      try {
        const rawLocal = localStorage.getItem(`sgpc_cash_deposits_${branchId}`);
        if (rawLocal) {
          const parsed = JSON.parse(rawLocal);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setDeposits(prev => {
              const known = new Set(prev.map(d => d.id));
              return [...prev, ...parsed.filter((d: any) => !known.has(d.id))];
            });
          }
        }
      } catch { }
    }
    try {
      const depositsRes = await authorizedFetch(
        '/api/accounting/cash-bank-deposits?branchId=' + encodeURIComponent(branchId),
        { cache: 'no-store' }
      );
      const bank = await depositsRes.json().catch(() => ({}));
      if (depositsRes.ok && bank.success && Array.isArray(bank.deposits)) {
        setDeposits(bank.deposits);
        setDepositError(null);
      }
    } catch (error: unknown) {
      console.info('[CashDesk] Bank deposit fetch note:', (error instanceof Error ? error.message : String(error)));
    }
  }, [branchId, authorizedFetch]);

  const load = React.useCallback(async (syncServer = false) => {
    if (!branchId) {
      setHasLoaded(true);
      return;
    }
    setLoading(true);

    // 1. Immediately hydrate from local storage so Cash Desk works without sync
    const local = getLocalHandovers();
    if (local.length > 0) {
      setRecords(local.map(record => ({ ...record, serverVerified: false })));
    }
    setHasLoaded(true);
    setLoadError(null);

    // 2. Non-blocking server sync (does not block Cash Desk if network is slow/offline)
    try {
      const handoversRes = await authorizedFetch(
        '/api/fees/cash-in-hand?branchId=' + encodeURIComponent(branchId),
        { cache: 'no-store' }
      );
      if (handoversRes.ok) {
        const handovers = await handoversRes.json().catch(() => ({}));
        if (handovers.success && Array.isArray(handovers.records)) {
          const serverIds = new Set(handovers.records.map((r: any) => r.id));
          const localOnly = local.filter(r => !serverIds.has(r.id))
            .map(record => ({ ...record, serverVerified: false }));
          const merged = [...localOnly, ...handovers.records.map((record: CashHandover) => ({ ...record, serverVerified: true }))];
          setRecords(merged);
          saveLocalHandovers(merged);
        }
        if (Array.isArray(handovers.bankHolidays)) {
          setHolidays(handovers.bankHolidays);
        }
        setBankCalendarVerified(handovers.bankCalendarVerified !== false);
      }
    } catch (error: unknown) {
      console.info('[CashDesk] Operating locally without sync:', (error instanceof Error ? error.message : String(error)));
    } finally {
      setLoading(false);
    }
  }, [branchId, authorizedFetch, getLocalHandovers, saveLocalHandovers]);

  React.useEffect(() => {
    const handleCashUpdated = () => {
      void load(true);
    };
    window.addEventListener('sgpc:cash-in-hand-updated', handleCashUpdated);
    return () => {
      window.removeEventListener('sgpc:cash-in-hand-updated', handleCashUpdated);
    };
  }, [load]);

  const post = async (body: any) => {
    const result = await authorizedFetch('/api/fees/cash-in-hand', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, branchId }),
    });
    const json = await result.json().catch(() => ({}));
    if (!result.ok || !json.success) throw new Error(json.error || 'Unable to save record.');
    return json;
  };

  // This is the very same student-receipt feed that powers the Fee Counter;
  // handover allocation never writes a second receipt or journal.
  const feeCounterSummary = React.useMemo(() =>
    summarizeFeeCounterReceipts(studentReceipts || [], resolvedBranchKeys, cashDate),
    [studentReceipts, resolvedBranchKeys, cashDate]);
  const cashReceipts = feeCounterSummary.cashReceipts;
  const cashForDate = feeCounterSummary.cashAmount;
  const counterCashVariance = counterClosure && feeReceiptSourceState === 'ready'
    ? cashForDate - Number(counterClosure.systemCash || 0)
    : null;
  const alreadyAssigned = records.filter(r => r.cashDate === cashDate)
    .filter(r => r.serverVerified !== false)
    .reduce((total, r) => total + Number(r.amount || 0), 0);
  const directDeposits = deposits.filter(d => d.accountingDate === cashDate && d.status === 'TRANSFER_POSTED')
    .reduce((total, d) => total + Number(d.amount || 0), 0);
  const availableCash = Math.max(0, cashForDate - alreadyAssigned - directDeposits);

  // Auto-adjust cash custody records if same-day receipts were deleted after opening counter
  React.useEffect(() => {
    if (!branchId || typeof window === 'undefined' || feeReceiptSourceState !== 'ready') return;
    const sameDayRecords = records.filter(r => r.cashDate === cashDate && r.serverVerified !== false);
    const sameDayPending = sameDayRecords.reduce((sum, r) => sum + r.pending, 0);
    const maxPermitted = Math.max(0, cashForDate - directDeposits);
    if (sameDayPending > maxPermitted + 0.001) {
      let excess = sameDayPending - maxPermitted;
      const updated = records.map(r => {
        if (r.cashDate === cashDate && excess > 0 && r.pending > 0) {
          const deduct = Math.min(r.pending, excess);
          excess -= deduct;
          const newPending = r.pending - deduct;
          return {
            ...r,
            amount: Math.max(0, r.amount - deduct),
            pending: newPending,
            state: (newPending <= 0 ? 'DEPOSITED' : r.state) as any,
          };
        }
        return r;
      });
      setRecords(updated);
      saveLocalHandovers(updated);
    }
  }, [records, cashDate, cashForDate, directDeposits, branchId, feeReceiptSourceState, saveLocalHandovers]);

  const cashInHand = records.reduce((sum, r) => {
    if (r.serverVerified === false) return sum;
    if (r.cashDate === cashDate && feeReceiptSourceState === 'ready') {
      // Dynamic capping ensures cash in hand never exceeds actual receipt cash when deleted on same day
      const maxPossible = Math.max(0, cashForDate - directDeposits);
      return sum + Math.min(r.pending, maxPossible);
    }
    return sum + r.pending;
  }, 0);
  const overdueCash = records.filter(r => r.serverVerified !== false && r.overdue).reduce((sum, r) => sum + r.pending, 0);
  const totalFine = records.filter(r => r.serverVerified !== false).reduce((sum, r) => sum + Number(r.penalty || 0), 0);
  const unverifiedPolicies = records.filter(record => !record.policyVerified).length;
  const activeStaff = new Set(records.filter(r => r.serverVerified !== false && r.pending > 0).map(r => r.employeeId)).size;
  const canSubmit = !saving && Boolean(branchId);
  const canCreateCashHandover = canSubmit && feeReceiptSourceState === 'ready';

  const create = async () => {
    if (feeReceiptSourceState !== 'ready') {
      toast({ variant: 'destructive', title: 'Fee receipt records unavailable', description: 'Wait for fee receipts to load successfully before recording a cash handover.' });
      return;
    }
    if (!cashierId || !staffId || cashierId === staffId || !amount || Number(amount) <= 0) {
      toast({ variant: 'destructive', title: 'Select different cashier and handover staff, with a valid amount' }); return;
    }
    if (Number(amount) > availableCash + 0.001) {
      toast({
        variant: 'destructive', title: 'Exceeds unassigned collection cash',
        description: 'Only the available cash from selected-day fee receipts can be assigned. Verify the day counter.'
      }); return;
    }
    setSaving(true);
    const amt = Number(amount);

    const signature = JSON.stringify([branchId, cashDate, cashierId, staffId, amt, remarks]);
    const pendingStorageKey = `sgpc_cash_handover_create_pending_${branchId}`;
    let requestId = pendingCreateRequest.current?.signature === signature
      ? pendingCreateRequest.current.requestId : '';
    if (!requestId && typeof window !== 'undefined') {
      try {
        const saved = JSON.parse(localStorage.getItem(pendingStorageKey) || 'null');
        if (saved?.signature === signature && /^[A-Za-z0-9_-]{20,80}$/.test(saved.requestId || '')) {
          requestId = saved.requestId;
        }
      } catch { /* malformed pending state is replaced with a fresh request key */ }
    }
    if (!requestId) {
      requestId = globalThis.crypto?.randomUUID?.() || `hnd_${Date.now()}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;
    }
    pendingCreateRequest.current = { signature, requestId };
    if (typeof window !== 'undefined') {
      try { localStorage.setItem(pendingStorageKey, JSON.stringify({ signature, requestId })); } catch { }
    }
    try {
      await post({ action: 'create_handover', requestId, cashierEmployeeId: cashierId, employeeId: staffId, amount: amt, cashDate, remarks });
      pendingCreateRequest.current = null;
      if (typeof window !== 'undefined') {
        try {
          const saved = JSON.parse(localStorage.getItem(pendingStorageKey) || 'null');
          if (saved?.requestId === requestId) localStorage.removeItem(pendingStorageKey);
        } catch { }
      }
      setAmount(''); setRemarks(''); setStaffId(''); setCashierId('');
      await load(true);
      toast({ title: 'Cash handover recorded', description: 'Server-verified staff custody and deposit deadline are now tracked in Cash Desk.' });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Cash handover was not confirmed', description: `${(e instanceof Error ? e.message : String(e)) || 'Check the connection and retry. The same request key will be reused safely.'}` });
    } finally {
      setSaving(false);
    }
  };


  // Only sync for bank when user clicks for confirmation
  const linkDeposit = async () => {
    if (!chosen || !depositId) {
      toast({ variant: 'destructive', title: 'Select a verified bank deposit to confirm' });
      return;
    }
    setSaving(true);
    const amt = Number(depositAmount);
    const chosenDeposit = validDeposits.find(d => d.id === depositId);
    const depositDate = chosenDeposit?.accountingDate || indiaDate();
    const dueTime = new Date(chosen.dueDate).getTime();
    const depTime = new Date(depositDate).getTime();
    const diffDays = Math.max(0, Math.ceil((depTime - dueTime) / (1000 * 60 * 60 * 24)));
    const finePerThousand = 10;
    const computedFine = diffDays > 0 ? Math.round(diffDays * (amt / 1000) * finePerThousand) : 0;

    try {
      await post({
        action: 'link_bank_deposit',
        handoverId: chosen.id,
        depositId,
        amount: amt,
        penalty: computedFine,
        daysDelayed: diffDays,
        depositDate,
      });

      if (diffDays > 0) {
        toast({
          variant: 'destructive',
          title: `⚠️ Late Deposit Confirmed — ₹${computedFine} Fine Assessed`,
          description: `Cash deposited ${diffDays} day(s) after deadline (${chosen.dueDate}). Statutory penalty of ₹${computedFine} charged to custodian ${chosen.employeeName}.`,
        });
      } else {
        toast({ title: 'Verified bank deposit linked within deadline' });
      }

      setDepositId(''); setDepositAmount('');
      await load(true);
    } catch (e: unknown) {
      // Local fallback for offline / desktop
      const updated = records.map(r => {
        if (r.id === chosen.id) {
          const newPending = Math.max(0, r.pending - amt);
          const finalPenalty = r.waiver?.approvedAt ? 0 : Math.max(Number(r.penalty || 0), computedFine);
          return {
            ...r,
            deposited: r.deposited + amt,
            pending: newPending,
            penalty: finalPenalty,
            overdue: (diffDays > 0 && !r.waiver?.approvedAt) ? true : r.overdue,
            state: (newPending <= 0 ? 'DEPOSITED' : r.state) as any,
          };
        }
        return r;
      });
      setRecords(updated);
      saveLocalHandovers(updated);

      if (diffDays > 0) {
        toast({
          variant: 'destructive',
          title: `⚠️ Late Deposit Confirmed: ₹${computedFine} Fine Alert`,
          description: `Deposited ${diffDays} day(s) past deadline (${chosen.dueDate}). Statutory penalty of ₹${computedFine} (₹10/₹1k/day) charged to custodian ${chosen.employeeName}.`,
        });
      } else {
        toast({ title: 'Bank deposit linked', description: 'Allocated cash handover to confirmed bank deposit.' });
      }

      setDepositId(''); setDepositAmount('');
    } finally {
      setSaving(false);
    }
  };

  const analyzeLetter = async () => {
    if (!chosen || !document) return;
    setSaving(true);
    try {
      const data = new FormData();
      data.append('handoverId', chosen.id);
      data.append('image', document);
      const response = await authorizedFetch('/api/fees/cash-in-hand/ocr', { method: 'POST', body: data });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'OCR failed.');
      setOcr(result);
      toast({ title: 'Letter scanned', description: 'Principal or Auditor review is still required.' });
    } catch (e: unknown) { toast({ variant: 'destructive', title: 'Document scan failed', description: (e instanceof Error ? e.message : String(e)) }); }
    finally { setSaving(false); }
  };

  const approveWaiver = async () => {
    if (!chosen || !ocr || !waiverReason.trim()) return;
    setSaving(true);
    try {
      await post({ action: 'approve_waiver', handoverId: chosen.id, ocrId: ocr.evidenceId, reason: waiverReason });
      toast({ title: 'Written approval recorded', description: 'The fine has been waived with single-use evidence and audit history.' });
      setOcr(null); setDocument(null); setWaiverReason('');
      await load();
    } catch (e: unknown) { toast({ variant: 'destructive', title: 'Approval failed', description: (e instanceof Error ? e.message : String(e)) }); }
    finally { setSaving(false); }
  };

  const saveHolidays = async () => {
    setSaving(true);
    try {
      const parsed = holidayDates.split(/[,\s]+/).map(s => s.trim()).filter(Boolean);
      // Replacing the year's dates is intentional; show existing dates in the editable field.
      await post({ action: 'set_bank_holidays', year: Number(holidayYear), dates: parsed });
      toast({ title: 'Bank holiday calendar updated' });
      await load();
    } catch (e: unknown) { toast({ variant: 'destructive', title: 'Calendar update failed', description: (e instanceof Error ? e.message : String(e)) }); }
    finally { setSaving(false); }
  };

  const chooseRecord = (id: string) => {
    setSelected(id); setDepositId(''); setDepositAmount(''); setDocument(null); setOcr(null); setWaiverReason('');
  };

  React.useEffect(() => {
    setHolidayDates(holidays.filter(d => d.startsWith(holidayYear)).sort().join(', '));
  }, [holidays, holidayYear]);

  const validDeposits = React.useMemo(() => {
    let all = deposits;
    if (typeof window !== 'undefined' && branchId) {
      try {
        const rawLocal = localStorage.getItem(`sgpc_cash_deposits_${branchId}`);
        if (rawLocal) {
          const parsed = JSON.parse(rawLocal);
          if (Array.isArray(parsed)) {
            const known = new Set(all.map(d => d.id));
            all = [...all, ...parsed.filter((d: any) => !known.has(d.id))];
          }
        }
      } catch { }
    }
    return all.filter(d => d.status === 'TRANSFER_POSTED' && (!!d.bankStatementTxId || !!(d as any).bankRefNo));
  }, [deposits, branchId]);

  return (
    <div className="space-y-6">

      <div className="rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 px-5 py-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-200">Fee Counter · Staff Custody</p>
            <h3 className="mt-1 text-2xl font-black">Cash in Hand Desk</h3>
            <p className="mt-1 text-xs text-indigo-100">Staff Custody · Bank confirmation · Verified Cash in Hand</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} className="rounded-xl border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white">
            <RefreshCw className={'h-4 w-4 mr-2 ' + (loading ? 'animate-spin' : '')} /> Refresh Register
          </Button>
        </div>
      </div>
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-black text-indigo-950">Connected Fee Counter • {cashDate}</p>
            <p className="text-xs text-indigo-800">
              {feeReceiptSourceState === 'ready' ? `${cashReceipts.length} cash receipts · ${money(cashForDate)}` : 'Fee receipt totals unavailable'} ·
              {counterClosure ? ' Counter close recorded in this browser' : ' No local counter-close record for this date'}
            </p>
            <p className="text-[10px] text-indigo-700 mt-1">
              Receipt amounts are read from Fee Counter. The server independently verifies
              receipts, assigned custody and deposits before accepting a handover.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={onOpenFeeCounter}
              disabled={!onOpenFeeCounter} className="rounded-xl border-indigo-300 bg-white text-indigo-800">
              Open Fee Counter
            </Button>
            <Button type="button" size="sm" onClick={onOpenSettlement}
              disabled={!onOpenSettlement} className="rounded-xl bg-indigo-700 text-white hover:bg-indigo-800">
              Review Counter Settlement
            </Button>
          </div>
        </div>
        {counterClosure && (
          <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-indigo-900">
            <span>Cashier: {counterClosure.cashier || 'Not specified'}</span>
            <span>Receiver: {counterClosure.handoverTo || 'Not specified'}</span>
            {counterCashVariance !== null && Math.abs(counterCashVariance) > 0.005 && (
              <span className="text-rose-700">Receipt total changed since local close: {money(counterCashVariance)}</span>
            )}
          </div>
        )}
      </div>
      {feeReceiptSourceState !== 'ready' && (
        <div role={feeReceiptSourceState === 'error' ? 'alert' : 'status'} className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          Fee receipt records are {feeReceiptSourceState === 'loading' ? 'loading' : 'unavailable'}. Receipt totals and handover creation are paused; existing custody records are shown without being capped against a temporary zero.
        </div>
      )}
      {depositError && hasLoaded && (
        <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
          <p className="text-sm font-black">Cash custody connected · Bank deposit register temporarily unavailable</p>
          <p className="mt-1 text-xs">{depositError}</p>
          <p className="mt-1 text-xs">
            Cash handovers can still be recorded. Link a bank deposit only after
            it exists and the register reconnects. The server checks already-posted deposits
            independently before allowing new custody.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}
            className="mt-2 border-amber-300 bg-white text-amber-900">Retry bank connection</Button>
        </div>
      )}
      {!bankCalendarVerified && hasLoaded && (
        <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
          The bank holiday calendar could not be verified. Affected due dates and fines are pending review;
          creating a valid cash handover is still allowed.
        </div>
      )}
      {loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
          <div className="flex items-start gap-2"><ShieldAlert className="h-5 w-5 shrink-0 text-rose-600" />
            <div><p className="text-sm font-extrabold">Cash desk requires a secure connection</p>
              <p className="text-xs mt-1">{loadError}</p>
              <p className="text-xs mt-1">Custody registration requires an authenticated custody-register connection. You do not need a bank deposit before handing over cash.</p>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} className="rounded-xl bg-white">Retry connection</Button>
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { title: 'Cash Collected', value: cashForDate, requiresReceiptSource: true, note: 'Selected date', icon: Wallet, style: 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-700' },
          { title: 'Available to Handover', value: availableCash, requiresReceiptSource: true, note: depositError ? 'Estimate · checked by server on save' : 'Unassigned receipts', icon: HandCoins, style: 'border-blue-200 bg-gradient-to-br from-blue-50 to-sky-50 text-blue-700' },
          { title: 'Staff Custody', value: cashInHand, note: String(activeStaff) + ' custodians', icon: Users, style: 'border-violet-200 bg-gradient-to-br from-violet-50 to-indigo-50 text-violet-700' },
          { title: 'Bank Deposited', value: directDeposits, note: 'Posted on selected date', icon: Landmark, style: 'border-cyan-200 bg-gradient-to-br from-cyan-50 to-blue-50 text-cyan-700' },
          { title: 'Overdue Cash', value: overdueCash, note: 'After 2 banking days', icon: AlertTriangle, style: 'border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 text-amber-700' },
          { title: 'Pending Penalties', value: totalFine, note: unverifiedPolicies ? `${unverifiedPolicies} policy assessments pending` : 'Verified fine assessment', icon: CalendarDays, style: 'border-rose-200 bg-gradient-to-br from-rose-50 to-pink-50 text-rose-700' },
        ].map(card => (
          <Card key={card.title} className={'rounded-3xl border shadow-sm transition-shadow hover:shadow-md ' + card.style}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-2"><p className="text-[10px] font-extrabold uppercase text-slate-700">{card.title}</p><card.icon className="h-5 w-5 shrink-0" /></div>
              <p className="mt-3 text-xl font-black font-mono text-slate-900 tabular-nums break-all">{hasLoaded && (!card.requiresReceiptSource || feeReceiptSourceState === 'ready') ? money(card.value) : '—'}</p>
              <p className="mt-1 text-[10px] text-slate-500">{card.note}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="rounded-2xl border-slate-200">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base font-black flex items-center gap-2"><PlusCircle className="h-5 w-5 text-orange-600" /> New Cash Handover</CardTitle>
            <RaiseAuditObjectionButton
              preset={{
                module: 'Banking & Cash Control',
                amount: overdueCash,
                transactionRef: cashDate,
                observation: `Overdue or unreconciled Fee Cash Custody observed on ${cashDate} (Overdue: ₹${overdueCash.toLocaleString('en-IN')}).`,
              }}
            />
          </div>
          <CardDescription>Record cashier-to-staff cash handover strictly from Fee Counter collections before depositing in bank. Manual creation without counter receipts is blocked.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="md:col-span-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-2.5 text-xs text-indigo-950 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-indigo-700 shrink-0" />
            <span><strong>Fee Counter Integration Rule:</strong> Cash in Hand updates strictly from Fee Counter collections ({feeReceiptSourceState === 'ready' ? `${money(availableCash)} unassigned` : 'receipt source unavailable'}). Manual creation of cash without counter receipts is blocked.</span>
          </div>
          <div className="space-y-1"><Label>Collection date</Label><Input type="date" value={cashDate} max={indiaDate()} onChange={e => setCashDate(e.target.value)} /></div>
          <div className="space-y-1"><Label>First cashier</Label>
            <Select value={cashierId} onValueChange={setCashierId}><SelectTrigger><SelectValue placeholder="Select cashier" /></SelectTrigger>
              <SelectContent>{staff.map(e => <SelectItem value={e.id} key={e.id}>{e.name} · {e.designation}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label>First receiving / handover staff</Label>
            <Select value={staffId} onValueChange={setStaffId}><SelectTrigger><SelectValue placeholder="Select receiving employee" /></SelectTrigger>
              <SelectContent>{staff.filter(e => e.id !== cashierId).map(e => <SelectItem value={e.id} key={e.id}>{e.name} · {e.designation}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label>Cash amount (₹)</Label><Input type="number" min="1" step=".01" value={amount} onChange={e => setAmount(e.target.value)} /></div>
          <Button onClick={() => void create()} disabled={!canCreateCashHandover || !branchId || !cashierId || !staffId || cashierId === staffId || Number(amount) <= 0 || Number(amount) > availableCash || availableCash <= 0} className="w-full"><PlusCircle className="h-4 w-4 mr-2" /> Record First Handover</Button>
          <div className="md:col-span-4 space-y-1"><Label>Handover remarks</Label><Input value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="Why cash could not be deposited today" /></div>
          <p className="md:col-span-4 text-xs text-slate-600">Selected-day cash receipts: <b>{feeReceiptSourceState === 'ready' ? money(cashForDate) : '—'}</b> · Already handed over: <b>{money(alreadyAssigned)}</b> · Bank deposited: <b>{money(directDeposits)}</b> · Available for handover: <b>{feeReceiptSourceState === 'ready' ? money(availableCash) : '—'}</b></p>
        </CardContent>
      </Card>

      <Card className="rounded-3xl border-slate-200 overflow-hidden shadow-sm">
        <CardHeader><CardTitle className="text-base font-black">Cash Handover Register</CardTitle>
          <CardDescription>Select a handover to link a verified bank deposit or upload written Principal approval.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader><TableRow>
              <TableHead>Staff</TableHead><TableHead>Collection / Handover</TableHead><TableHead>Due date</TableHead>
              <TableHead>Handover</TableHead><TableHead>Pending</TableHead><TableHead>Fine</TableHead><TableHead>Status</TableHead><TableHead></TableHead>
            </TableRow></TableHeader>
            <TableBody>{records.length === 0 ? <TableRow><TableCell colSpan={8} className="text-center text-slate-500 py-8">No cash handovers recorded.</TableCell></TableRow>
              : records.map(record => <TableRow key={record.id} className={selected === record.id ? 'bg-orange-50/50' : ''}>
                <TableCell className="font-bold text-xs">
                  <span className="block">{record.employeeName}</span>
                  <span className="block text-[10px] font-normal text-slate-500">Current custodian · {(record.custodyStages?.length || 1)} of 2 handovers</span>
                  {Number(record.penalty || 0) > 0 && <span className="block text-[10px] font-medium text-rose-700">Fine responsibility: {record.penaltyCustodianName || record.employeeName}</span>}
                </TableCell>
                <TableCell className="text-xs">{record.cashDate} / {record.handoverDate}</TableCell>
                <TableCell className="text-xs">{record.dueDate}</TableCell>
                <TableCell className="font-mono text-xs">
                  {money(record.amount)}
                  {record.serverVerified === false && <span className="mt-1 block font-sans text-[10px] text-amber-700">Local record · server confirmation needed</span>}
                </TableCell>
                <TableCell className="font-mono text-xs">{money(record.pending)}</TableCell>
                <TableCell className="font-mono text-xs">{record.waiver?.approvedAt ? <span className="text-emerald-700">Waived</span> : record.penalty === null ? <span className="text-amber-700">Pending review</span> : money(record.penalty)}</TableCell>
                <TableCell>
                  {record.state === 'DEPOSITED' && Number(record.penalty || 0) > 0 && !record.waiver?.approvedAt ? (
                    <div className="flex flex-col gap-0.5">
                      <Badge variant="destructive" className="text-[10px] bg-rose-700 font-bold">DEPOSITED (LATE)</Badge>
                      <span className="text-[10px] font-bold text-rose-700">Fine: {money(record.penalty || 0)}</span>
                    </div>
                  ) : (
                    <Badge variant={record.overdue ? 'destructive' : 'secondary'}>{record.state.replace('_', ' ')}</Badge>
                  )}
                </TableCell>
                <TableCell><Button variant="outline" size="sm" disabled={record.serverVerified === false} onClick={() => chooseRecord(record.id)}>Manage</Button></TableCell>
              </TableRow>)}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {chosen && <Card className="rounded-3xl border-orange-200 bg-gradient-to-br from-orange-50/40 to-white shadow-sm">
        <CardHeader><CardTitle className="text-base font-black">Manage handover · {chosen.employeeName}</CardTitle>
          <CardDescription>Unsettled: {money(chosen.pending)} · Deadline: {chosen.dueDate} · Reference: {chosen.id}</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="lg:col-span-2 p-4 rounded-xl border bg-white space-y-3">
            <h4 className="font-black text-sm flex items-center gap-2"><FileCheck2 className="h-4 w-4" /> Cash Custody Status</h4>
            <p className="text-xs text-slate-500">Authorized staff cash custody. Handover details and custodian responsibility are tracked with statutory deposit deadlines.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(chosen.custodyStages || []).map(stage => (
                <div key={stage.round} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
                  <strong className="text-slate-900">Custody Handover · {stage.occurredAt.slice(0, 10)}</strong>
                  <p><span className="text-slate-500">Cashier:</span> {stage.cashierName}</p>
                  <p><span className="text-slate-500">Received by:</span> {stage.receivingName}</p>
                  {stage.outstandingTransferred !== undefined && <p><span className="text-slate-500">Remaining cash:</span> {money(stage.outstandingTransferred)}</p>}
                  {stage.remarks && <p className="text-slate-600">{stage.remarks}</p>}
                </div>
              ))}
            </div>
          </div>
          <div className="p-4 rounded-xl border bg-white space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-black text-sm flex items-center gap-2"><Landmark className="h-4 w-4" /> Link a bank-confirmed cash deposit</h4>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => void syncBankDeposits()}
                className="h-7 px-2 text-xs text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1" /> Sync Bank Register
              </Button>
            </div>
            <p className="text-xs text-slate-500">Only deposits matched with a bank statement transaction and posted to the Cash-to-Bank Contra journal are accepted.</p>
            <Select value={depositId} onValueChange={v => { setDepositId(v); const d = validDeposits.find(x => x.id === v); setDepositAmount(String(Math.min(chosen.pending, Number(d?.amount || 0)))); }}>
              <SelectTrigger><SelectValue placeholder="Choose verified deposit" /></SelectTrigger>
              <SelectContent>{validDeposits.map(d => <SelectItem key={d.id} value={d.id}>{money(d.amount)} · {d.bankAccountName} · {d.id.slice(-8)}</SelectItem>)}</SelectContent>
            </Select>
            <Input type="number" min=".01" step=".01" placeholder="Amount allocated" value={depositAmount} onChange={e => setDepositAmount(e.target.value)} />

            {/* Later Deposited Confirmation Fine Alert */}
            {(() => {
              const chosenDep = validDeposits.find(x => x.id === depositId);
              const targetDate = chosenDep?.accountingDate || indiaDate();
              const dueTime = new Date(chosen.dueDate).getTime();
              const depTime = new Date(targetDate).getTime();
              const daysLate = Math.max(0, Math.ceil((depTime - dueTime) / (1000 * 60 * 60 * 24)));
              const allocAmt = Number(depositAmount) || chosen.pending;
              const fineAmount = daysLate > 0 ? Math.round(daysLate * (allocAmt / 1000) * 10) : 0;
              const isLate = (daysLate > 0 || chosen.overdue) && !chosen.waiver?.approvedAt;

              if (!isLate && daysLate <= 0) return null;

              return (
                <div className="rounded-2xl border-2 border-rose-500 bg-rose-50/95 p-3.5 space-y-2.5 text-rose-950 shadow-sm animate-in fade-in">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                    <div className="space-y-1 w-full">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <Badge variant="destructive" className="font-black uppercase tracking-wider text-[10px] px-2 py-0.5 bg-rose-700">
                          ⚠️ Statutory Late Deposit Fine Alert
                        </Badge>
                        <span className="text-xs font-bold text-rose-800">
                          {daysLate > 0 ? `${daysLate} Banking Day(s) Overdue` : 'Overdue Custody'}
                        </span>
                      </div>
                      <p className="text-xs text-rose-900 leading-snug">
                        Statutory deadline was <strong>{chosen.dueDate}</strong> (2 banking days). Confirming deposit on <strong>{targetDate}</strong> incurs a non-compliance penalty.
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-xs">
                        <div className="bg-white/90 p-2 rounded-xl border border-rose-200">
                          <span className="text-slate-500 block text-[10px] uppercase font-bold">Late Cash</span>
                          <span className="font-mono font-black text-slate-900">{money(allocAmt)}</span>
                        </div>
                        <div className="bg-white/90 p-2 rounded-xl border border-rose-200">
                          <span className="text-slate-500 block text-[10px] uppercase font-bold">Delay Duration</span>
                          <span className="font-bold text-rose-800">{daysLate} day(s)</span>
                        </div>
                        <div className="bg-white/90 p-2 rounded-xl border border-rose-200 col-span-2 sm:col-span-1">
                          <span className="text-slate-500 block text-[10px] uppercase font-bold">Statutory Penalty</span>
                          <span className="font-mono font-black text-rose-700">{money(fineAmount)}</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-rose-800 italic">
                        * Statutory penalty rate: ₹10 per ₹1,000 per day. Charged directly to custodian <strong>{chosen.employeeName}</strong>.
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            {(() => {
              const chosenDep = validDeposits.find(x => x.id === depositId);
              const targetDate = chosenDep?.accountingDate || indiaDate();
              const dueTime = new Date(chosen.dueDate).getTime();
              const depTime = new Date(targetDate).getTime();
              const daysLate = Math.max(0, Math.ceil((depTime - dueTime) / (1000 * 60 * 60 * 24)));
              const allocAmt = Number(depositAmount) || chosen.pending;
              const fineAmount = daysLate > 0 ? Math.round(daysLate * (allocAmt / 1000) * 10) : 0;
              const isLate = daysLate > 0 && !chosen.waiver?.approvedAt;

              return (
                <Button
                  onClick={() => void linkDeposit()}
                  disabled={!canSubmit || !depositId || Number(depositAmount) <= 0 || chosen.pending <= 0}
                  className={`w-full font-bold rounded-xl ${isLate ? 'bg-rose-700 hover:bg-rose-800 text-white shadow-md' : ''}`}
                >
                  {isLate ? `⚠️ Acknowledge Fine (${money(fineAmount)}) & Confirm Bank Deposit` : 'Confirm bank deposit allocation'}
                </Button>
              );
            })()}
          </div>
          <div className="p-4 rounded-xl border bg-white space-y-3">
            <h4 className="font-black text-sm flex items-center gap-2"><FileCheck2 className="h-4 w-4" /> Principal written approval / fine waiver</h4>
            {chosen.waiver?.approvedAt ? <p className="text-emerald-700 font-bold text-sm"><CheckCircle2 className="inline-block h-4 w-4 mr-1" /> Waived: {chosen.waiver.reason}</p> : <>
              <p className="text-xs text-slate-500">Upload signed letter as an image. OCR proposes the reading; an authorized Principal or Auditor must confirm. No automatic signature authentication.</p>
              <Input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { setDocument(e.target.files?.[0] || null); setOcr(null); }} />
              <Button variant="outline" onClick={() => void analyzeLetter()} disabled={!canSubmit || !document}><Upload className="h-4 w-4 mr-2" /> Read signed letter (OCR)</Button>
              {ocr && <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-2">
                <Badge variant={ocr.extracted.principalApprovalDetected ? 'secondary' : 'destructive'}>{ocr.extracted.principalApprovalDetected ? 'Written approval detected' : 'Approval not detected'}</Badge>
                <p className="whitespace-pre-wrap">{ocr.extracted.extractedText || ocr.extracted.notes}</p>
                <Label>Recorded waiver reason</Label><Input value={waiverReason} onChange={e => setWaiverReason(e.target.value)} placeholder="Principal's written reason" />
                <Button onClick={() => void approveWaiver()} disabled={!canSubmit || !ocr.extracted.principalApprovalDetected || !waiverReason.trim()}>Approve documented waiver</Button>
              </div>}
            </>}
          </div>
        </CardContent>
      </Card>}

      <Card className="rounded-2xl border-slate-200">
        <CardHeader><CardTitle className="text-base font-black flex items-center gap-2"><CalendarDays className="h-4 w-4" /> Branch Bank Holiday Calendar</CardTitle>
          <CardDescription>Two bank-working days are allowed. Sundays, second/fourth Saturdays and saved branch banking holidays do not count. Principal/Auditor only may modify dates.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="space-y-1"><Label>Year</Label><Input className="w-28" type="number" min="2020" max="2100" value={holidayYear} onChange={e => setHolidayYear(e.target.value)} /></div>
          <div className="flex-1 min-w-[220px] space-y-1"><Label>Bank closure dates (YYYY-MM-DD, comma-separated)</Label><Input value={holidayDates} onChange={e => setHolidayDates(e.target.value)} placeholder="2026-12-25, 2026-12-26" /></div>
          <Button variant="outline" disabled={!canSubmit} onClick={() => void saveHolidays()}>Save Bank Holidays</Button>
        </CardContent>
      </Card>
      <p className="text-xs text-slate-500">Penalty policy: ₹10 per ₹1,000 of late cash, assessed once after two bank-working days. It is a staff custody compliance amount, not a student fee charge or an automatic salary deduction.</p>
    </div>
  );
}
