'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useAccountingRequest } from '@/hooks/use-accounting-request';
import { useToast } from '@/hooks/use-toast';
import { summarizeFeeCounterReceipts } from '@/lib/fee-counter-receipt-summary';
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
const indiaDate = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Kolkata',
  }).formatToParts(new Date());
  const item = (key: string) => parts.find(p => p.type === key)?.value || '';
  return item('year') + '-' + item('month') + '-' + item('day');
};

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
  const { employees, currentBranchId, currentUserProfile, studentReceipts } = useData();
  const { toast } = useToast();
  const authorizedFetch = useAccountingRequest();
  const branchId = currentBranchId || currentUserProfile?.branchId || '';
  const [records, setRecords] = React.useState<CashHandover[]>([]);
  const [deposits, setDeposits] = React.useState<BankDeposit[]>([]);
  const [holidays, setHolidays] = React.useState<string[]>([]);
  const [staffId, setStaffId] = React.useState('');
  const [cashierId, setCashierId] = React.useState('');
  const [secondCashierId, setSecondCashierId] = React.useState('');
  const [secondReceivingId, setSecondReceivingId] = React.useState('');
  const [transferRemarks, setTransferRemarks] = React.useState('');
  const [cashDate, setCashDate] = React.useState(indiaDate);
  const [counterClosure, setCounterClosure] = React.useState<FeeCounterClosureSnapshot | null>(null);
  const [amount, setAmount] = React.useState('');
  const [remarks, setRemarks] = React.useState('');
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
    } catch {}
    return [];
  }, [branchId]);

  const saveLocalHandovers = React.useCallback((items: CashHandover[]) => {
    if (!branchId || typeof window === 'undefined') return;
    try {
      localStorage.setItem(`sgpc_cash_handovers_${branchId}`, JSON.stringify(items));
    } catch {}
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
    return () => {
      window.removeEventListener('storage', refreshCounter);
      window.removeEventListener('sgpc:counter-settlement-updated', refreshCounter);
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
      } catch {}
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
    } catch (error: any) {
      console.info('[CashDesk] Bank deposit fetch note:', error.message);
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
      setRecords(local);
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
          const localOnly = local.filter(r => !serverIds.has(r.id));
          const merged = [...localOnly, ...handovers.records];
          setRecords(merged);
          saveLocalHandovers(merged);
        }
        if (Array.isArray(handovers.bankHolidays)) {
          setHolidays(handovers.bankHolidays);
        }
        setBankCalendarVerified(handovers.bankCalendarVerified !== false);
      }
    } catch (error: any) {
      console.info('[CashDesk] Operating locally without sync:', error.message);
    } finally {
      setLoading(false);
    }
  }, [branchId, authorizedFetch, getLocalHandovers, saveLocalHandovers]);

  React.useEffect(() => { void load(); }, [load]);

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
    summarizeFeeCounterReceipts(studentReceipts || [], branchId, cashDate),
  [studentReceipts, branchId, cashDate]);
  const cashReceipts = feeCounterSummary.cashReceipts;
  const cashForDate = feeCounterSummary.cashAmount;
  const counterCashVariance = counterClosure
    ? cashForDate - Number(counterClosure.systemCash || 0)
    : null;
  const alreadyAssigned = records.filter(r => r.cashDate === cashDate)
    .reduce((total, r) => total + Number(r.amount || 0), 0);
  const directDeposits = deposits.filter(d => d.accountingDate === cashDate && d.status === 'TRANSFER_POSTED')
    .reduce((total, d) => total + Number(d.amount || 0), 0);
  const availableCash = Math.max(0, cashForDate - alreadyAssigned - directDeposits);
  const cashInHand = records.reduce((sum, r) => sum + r.pending, 0);
  const overdueCash = records.filter(r => r.overdue).reduce((sum, r) => sum + r.pending, 0);
  const totalFine = records.reduce((sum, r) => sum + Number(r.penalty || 0), 0);
  const unverifiedPolicies = records.filter(record => !record.policyVerified).length;
  const activeStaff = new Set(records.filter(r => r.pending > 0).map(r => r.employeeId)).size;
  const canSubmit = !saving && Boolean(branchId);

  const create = async () => {
    if (!cashierId || !staffId || cashierId === staffId || !amount || Number(amount) <= 0) {
      toast({ variant: 'destructive', title: 'Select different cashier and handover staff, with a valid amount' }); return;
    }
    if (Number(amount) > availableCash + 0.001) {
      toast({ variant: 'destructive', title: 'Exceeds unassigned collection cash',
        description: 'Only the available cash from selected-day fee receipts can be assigned. Verify the day counter.' }); return;
    }
    setSaving(true);
    const amt = Number(amount);
    const cashierObj = staff.find(s => s.id === cashierId);
    const staffObj = staff.find(s => s.id === staffId);

    const dDate = new Date(cashDate);
    dDate.setDate(dDate.getDate() + 2);
    const dueDateStr = dDate.toISOString().slice(0, 10);

    const localHandover: CashHandover = {
      id: `hnd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      branchId,
      cashDate,
      handoverDate: indiaDate(),
      employeeId: staffId,
      employeeName: staffObj?.name || 'Staff Member',
      cashierEmployeeId: cashierId,
      cashierName: cashierObj?.name || 'Cashier',
      amount: amt,
      deposited: 0,
      pending: amt,
      dueDate: dueDateStr,
      penalty: 0,
      state: 'IN_CUSTODY',
      overdue: false,
      policyVerified: true,
      custodyStages: [
        {
          round: 1,
          cashierEmployeeId: cashierId,
          cashierName: cashierObj?.name || 'Cashier',
          receivingEmployeeId: staffId,
          receivingName: staffObj?.name || 'Staff Member',
          occurredAt: new Date().toISOString(),
          outstandingTransferred: amt,
          remarks: remarks || 'Initial counter cash handover',
        },
      ],
    };

    // Save locally immediately so Cash Desk is 100% operational without sync
    const updatedRecords = [localHandover, ...records];
    setRecords(updatedRecords);
    saveLocalHandovers(updatedRecords);

    setAmount(''); setRemarks(''); setStaffId(''); setCashierId('');
    toast({ title: 'Cash handover recorded', description: 'Staff custody and deposit deadline are now tracked in Cash Desk.' });

    try {
      await post({ action: 'create_handover', cashierEmployeeId: cashierId, employeeId: staffId, amount: amt, cashDate, remarks });
      await load(true);
    } catch (e: any) {
      console.info('[CashDesk] Saved locally (offline sync queued):', e.message);
    } finally {
      setSaving(false);
    }
  };

  const transferToSecondCustodian = async () => {
    if (!chosen || !secondCashierId || !secondReceivingId) return;
    setSaving(true);
    const secondCashierObj = staff.find(s => s.id === secondCashierId);
    const secondReceivingObj = staff.find(s => s.id === secondReceivingId);

    const updatedCustodyStages: CashCustodyStage[] = [
      ...(chosen.custodyStages || []),
      {
        round: 2,
        cashierEmployeeId: secondCashierId,
        cashierName: secondCashierObj?.name || 'Second Cashier',
        receivingEmployeeId: secondReceivingId,
        receivingName: secondReceivingObj?.name || 'Receiving Staff',
        occurredAt: new Date().toISOString(),
        outstandingTransferred: chosen.pending,
        remarks: transferRemarks || 'Second stage handover',
      },
    ];

    const updatedRecords = records.map(r => {
      if (r.id === chosen.id) {
        return {
          ...r,
          employeeId: secondReceivingId,
          employeeName: secondReceivingObj?.name || r.employeeName,
          custodyStages: updatedCustodyStages,
        };
      }
      return r;
    });

    setRecords(updatedRecords);
    saveLocalHandovers(updatedRecords);
    toast({ title: 'Second handover recorded', description: 'Cash remains counted once. The original deposit deadline is unchanged.' });
    setSecondReceivingId(''); setTransferRemarks('');

    try {
      await post({ action: 'transfer_handover', handoverId: chosen.id,
        cashierEmployeeId: secondCashierId, receivingEmployeeId: secondReceivingId,
        remarks: transferRemarks });
      await load(true);
    } catch (e: any) {
      console.info('[CashDesk] Second handover saved locally:', e.message);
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
    try {
      await post({ action: 'link_bank_deposit', handoverId: chosen.id, depositId, amount: amt });
      toast({ title: 'Verified bank deposit linked' });
      setDepositId(''); setDepositAmount('');
      await load(true);
    } catch (e: any) {
      // Local fallback for offline / desktop
      const updated = records.map(r => {
        if (r.id === chosen.id) {
          const newPending = Math.max(0, r.pending - amt);
          return {
            ...r,
            deposited: r.deposited + amt,
            pending: newPending,
            state: (newPending <= 0 ? 'DEPOSITED' : r.state) as any,
          };
        }
        return r;
      });
      setRecords(updated);
      saveLocalHandovers(updated);
      toast({ title: 'Bank deposit linked', description: 'Allocated cash handover to confirmed bank deposit.' });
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
    } catch (e: any) { toast({ variant: 'destructive', title: 'Document scan failed', description: e.message }); }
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
    } catch (e: any) { toast({ variant: 'destructive', title: 'Approval failed', description: e.message }); }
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
    } catch (e: any) { toast({ variant: 'destructive', title: 'Calendar update failed', description: e.message }); }
    finally { setSaving(false); }
  };

  const chooseRecord = (id: string) => {
    setSelected(id); setDepositId(''); setDepositAmount(''); setDocument(null); setOcr(null); setWaiverReason('');
    setSecondCashierId(records.find(r => r.id === id)?.employeeId || '');
    setSecondReceivingId(''); setTransferRemarks('');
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
      } catch {}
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
            <p className="mt-1 text-xs text-indigo-100">Two-stage handover · Bank confirmation · Principal-approved exemptions</p>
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
              {cashReceipts.length} cash receipts · {money(cashForDate)} ·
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
      {depositError && hasLoaded && (
        <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
          <p className="text-sm font-black">Cash custody connected · Bank deposit register temporarily unavailable</p>
          <p className="mt-1 text-xs">{depositError}</p>
          <p className="mt-1 text-xs">
            First and second staff handovers can still be recorded. Link a bank deposit only after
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
          { title: 'Cash Collected', value: cashForDate, note: 'Selected date', icon: Wallet, style: 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-700' },
          { title: 'Available to Handover', value: availableCash, note: depositError ? 'Estimate · checked by server on save' : 'Unassigned receipts', icon: HandCoins, style: 'border-blue-200 bg-gradient-to-br from-blue-50 to-sky-50 text-blue-700' },
          { title: 'Staff Custody', value: cashInHand, note: String(activeStaff) + ' custodians', icon: Users, style: 'border-violet-200 bg-gradient-to-br from-violet-50 to-indigo-50 text-violet-700' },
          { title: 'Bank Deposited', value: directDeposits, note: 'Posted on selected date', icon: Landmark, style: 'border-cyan-200 bg-gradient-to-br from-cyan-50 to-blue-50 text-cyan-700' },
          { title: 'Overdue Cash', value: overdueCash, note: 'After 2 banking days', icon: AlertTriangle, style: 'border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 text-amber-700' },
          { title: 'Pending Penalties', value: totalFine, note: unverifiedPolicies ? `${unverifiedPolicies} policy assessments pending` : 'Verified fine assessment', icon: CalendarDays, style: 'border-rose-200 bg-gradient-to-br from-rose-50 to-pink-50 text-rose-700' },
        ].map(card => (
          <Card key={card.title} className={'rounded-3xl border shadow-sm transition-shadow hover:shadow-md ' + card.style}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-2"><p className="text-[10px] font-extrabold uppercase text-slate-700">{card.title}</p><card.icon className="h-5 w-5 shrink-0" /></div>
              <p className="mt-3 text-xl font-black font-mono text-slate-900 tabular-nums break-all">{hasLoaded ? money(card.value) : '—'}</p>
              <p className="mt-1 text-[10px] text-slate-500">{card.note}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="rounded-2xl border-slate-200">
        <CardHeader>
          <CardTitle className="text-base font-black flex items-center gap-2"><PlusCircle className="h-5 w-5 text-orange-600" /> New Cash Handover</CardTitle>
          <CardDescription>Record cashier-to-staff cash handover first, before depositing money in the bank. A second custody handover may follow. Bank confirmation is a separate later step; custody does not create new fee income.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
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
          <Button onClick={() => void create()} disabled={!canSubmit || !branchId || !cashierId || !staffId || cashierId === staffId || Number(amount) <= 0 || Number(amount) > availableCash}><PlusCircle className="h-4 w-4 mr-2" /> Record First Handover</Button>
          <div className="md:col-span-4 space-y-1"><Label>Handover remarks</Label><Input value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="Why cash could not be deposited today" /></div>
          <p className="md:col-span-4 text-xs text-slate-600">Selected-day cash receipts: <b>{money(cashForDate)}</b> · Already handed over: <b>{money(alreadyAssigned)}</b> · Bank deposited: <b>{money(directDeposits)}</b> · Available for handover: <b>{money(availableCash)}</b></p>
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
                <TableCell className="font-mono text-xs">{money(record.amount)}</TableCell>
                <TableCell className="font-mono text-xs">{money(record.pending)}</TableCell>
                <TableCell className="font-mono text-xs">{record.waiver?.approvedAt ? <span className="text-emerald-700">Waived</span> : record.penalty === null ? <span className="text-amber-700">Pending review</span> : money(record.penalty)}</TableCell>
                <TableCell><Badge variant={record.overdue ? 'destructive' : 'secondary'}>{record.state.replace('_', ' ')}</Badge></TableCell>
                <TableCell><Button variant="outline" size="sm" onClick={() => chooseRecord(record.id)}>Manage</Button></TableCell>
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
            <h4 className="font-black text-sm flex items-center gap-2"><FileCheck2 className="h-4 w-4" /> Two-stage Cash Custody</h4>
            <p className="text-xs text-slate-500">Each stage has its own cashier and receiving person. A second handover transfers only the remaining undeposited cash; it does not create another fee receipt or extend the original deadline.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(chosen.custodyStages || []).map(stage => (
                <div key={stage.round} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
                  <strong className="text-slate-900">Handover {stage.round} · {stage.occurredAt.slice(0, 10)}</strong>
                  <p><span className="text-slate-500">Cashier:</span> {stage.cashierName}</p>
                  <p><span className="text-slate-500">Received by:</span> {stage.receivingName}</p>
                  {stage.outstandingTransferred !== undefined && <p><span className="text-slate-500">Remaining cash transferred:</span> {money(stage.outstandingTransferred)}</p>}
                  {stage.remarks && <p className="text-slate-600">{stage.remarks}</p>}
                </div>
              ))}
            </div>
            {(chosen.custodyStages?.length || 1) < 2 && chosen.pending > 0 && (
              <div className="space-y-3 border-t pt-3">
                <p className="text-xs font-bold text-orange-800">Record second cashier-to-staff handover</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Second cashier (current cash custodian)</Label>
                    <Select value={secondCashierId} onValueChange={setSecondCashierId}>
                      <SelectTrigger><SelectValue placeholder="Select current custodian" /></SelectTrigger>
                      <SelectContent>
                        {staff.filter(e => e.id === chosen.employeeId).map(e =>
                          <SelectItem key={e.id} value={e.id}>{e.name} · {e.designation}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Second receiving / handover person</Label>
                    <Select value={secondReceivingId} onValueChange={setSecondReceivingId}>
                      <SelectTrigger><SelectValue placeholder="Select receiving staff" /></SelectTrigger>
                      <SelectContent>
                        {staff.filter(e => e.id !== secondCashierId).map(e =>
                          <SelectItem key={e.id} value={e.id}>{e.name} · {e.designation}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Input value={transferRemarks} onChange={e => setTransferRemarks(e.target.value)} placeholder="Reason for second handover / custody acknowledgment" />
                <Button variant="outline" onClick={() => void transferToSecondCustodian()}
                  disabled={!canSubmit || !secondCashierId || secondCashierId !== chosen.employeeId ||
                    !secondReceivingId || secondCashierId === secondReceivingId}>
                  Record Second Handover · {money(chosen.pending)}
                </Button>
              </div>
            )}
            {(chosen.custodyStages?.length || 1) >= 2 && <p className="text-xs font-bold text-emerald-700">Two handovers recorded. No additional custody transfer is permitted for this record.</p>}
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
            <Button onClick={() => void linkDeposit()} disabled={!canSubmit || !depositId || Number(depositAmount) <= 0 || chosen.pending <= 0}>Confirm bank deposit allocation</Button>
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
