'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Search,
  PlusCircle,
  Trash2,
  Loader2,
  Camera,
  Upload,
  X,
  FileCheck2,
  History,
  Filter,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Eye,
  TrendingUp,
  TrendingDown,
  Landmark,
  Printer,
  RefreshCw,
  Scale,
  Sparkles,
  ArrowRight,
  ShieldAlert,
  Clock,
  ExternalLink,
  ChevronRight,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format, isValid, parseISO } from 'date-fns';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import type { Cheque, ChequeStatus, BankDetail } from '@/lib/types';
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
import { hasPermission } from '@/lib/permission-presets';
import { matchChequesWithBankStatement, isChequeStale } from '@/lib/cheque-reconciliation-engine';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
});

function AddChequeDialog() {
  const { addCheque, parties, bankDetails, currentUser, currentUserProfile } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);

  const [form, setForm] = React.useState({
    type: 'Inbound' as 'Inbound' | 'Outbound',
    chequeNo: '',
    date: new Date().toISOString().split('T')[0],
    amount: '',
    partyId: '',
    bankAccountId: '',
    bankName: '',
    voucherRef: '',
    status: 'Pending' as ChequeStatus,
    image: null as any,
  });

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const handleCapture = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0);
      setForm((prev) => ({
        ...prev,
        image: { url: canvas.toDataURL('image/jpeg'), fileName: `cheque-${Date.now()}.jpg`, fileType: 'image/jpeg' },
      }));
      stopCamera();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setForm((prev) => ({
          ...prev,
          image: { url: event.target?.result as string, fileName: file.name, fileType: file.type },
        }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleBankSelect = (accId: string) => {
    const b = (bankDetails || []).find((bd) => bd.id === accId);
    setForm((prev) => ({
      ...prev,
      bankAccountId: accId,
      bankName: b?.bankName || prev.bankName,
    }));
  };

  const handleSubmit = async () => {
    if (!form.chequeNo || !form.amount) {
      toast({ variant: 'destructive', title: 'Details Missing', description: 'Please provide cheque number and amount.' });
      return;
    }
    setIsSaving(true);
    try {
      const selectedBank = (bankDetails || []).find((b) => b.id === form.bankAccountId);
      const masked = selectedBank
        ? `•••• ${selectedBank.accountNumber.slice(-4)}`
        : undefined;

      const partyObj = parties?.find((p) => p.id === form.partyId);

      await addCheque({
        type: form.type,
        chequeNo: form.chequeNo.trim(),
        date: new Date(form.date).toISOString(),
        amount: Number(form.amount),
        partyId: form.partyId,
        bankAccountId: form.bankAccountId || undefined,
        accountNumberMasked: masked,
        bankName: form.bankName || selectedBank?.bankName || 'Institutional Account',
        payeeOrPayerName: partyObj?.name,
        voucherRef: form.voucherRef || undefined,
        status: form.type === 'Outbound' ? 'Issued' : 'Deposited',
        image: form.image || undefined,
        verificationSource: 'PENDING',
        auditTrail: [
          {
            action: `Instrument ${form.type === 'Outbound' ? 'Issued' : 'Deposited'}`,
            toStatus: form.type === 'Outbound' ? 'Issued' : 'Deposited',
            timestamp: new Date().toISOString(),
            performedBy: currentUser?.uid || 'Unknown',
            performedByName: currentUserProfile?.displayName || 'Finance Desk',
          },
        ],
      });
      toast({ title: 'Success', description: `Cheque #${form.chequeNo} registered in official ledger.` });
      setOpen(false);
      setForm({
        type: 'Inbound',
        chequeNo: '',
        date: new Date().toISOString().split('T')[0],
        amount: '',
        partyId: '',
        bankAccountId: '',
        bankName: '',
        voucherRef: '',
        status: 'Pending',
        image: null,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="rounded-2xl font-black h-11 px-6 shadow-md bg-primary text-white active:scale-95 transition-all text-xs">
          <PlusCircle className="mr-2 h-4 w-4" /> Record New Cheque
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl rounded-[3rem] border-none shadow-2xl p-0 overflow-hidden text-slate-900">
        <DialogHeader className="p-8 bg-slate-50 border-b">
          <div className="flex items-center gap-2 mb-1">
            <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] font-black uppercase">
              Treasury Instrument Log
            </Badge>
          </div>
          <DialogTitle className="text-2xl font-black text-slate-900">Cheque Registration Wizard</DialogTitle>
          <DialogDescription className="font-medium text-slate-600 text-xs">
            Link instruments directly to institutional bank accounts, vouchers and clearing trails.
          </DialogDescription>
        </DialogHeader>

        <div className="p-8 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Direction</Label>
              <Select value={form.type} onValueChange={(v: any) => setForm({ ...form, type: v })}>
                <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl shadow-2xl">
                  <SelectItem value="Inbound" className="font-bold text-emerald-700">Inbound (Received / Deposit)</SelectItem>
                  <SelectItem value="Outbound" className="font-bold text-rose-700">Outbound (Issued / Payment)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Cheque Number*</Label>
              <Input
                value={form.chequeNo}
                onChange={(e) => setForm({ ...form, chequeNo: e.target.value })}
                placeholder="6-digit cheque number"
                className="h-11 rounded-2xl bg-muted/50 border-none font-mono font-black"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Instrument Date*</Label>
              <Input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="h-11 rounded-2xl bg-muted/50 border-none font-bold"
              />
            </div>
            <div className="grid gap-2">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Amount (₹)*</Label>
              <Input
                type="number"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="0.00"
                className="h-11 rounded-2xl bg-primary/5 border-none font-black text-primary text-lg font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Linked Institutional Bank A/C</Label>
              <Select value={form.bankAccountId} onValueChange={handleBankSelect}>
                <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900">
                  <SelectValue placeholder="Select Bank Account..." />
                </SelectTrigger>
                <SelectContent className="rounded-2xl">
                  {(bankDetails || []).map((b) => (
                    <SelectItem key={b.id} value={b.id} className="font-bold">
                      {b.bankName} (•••• {b.accountNumber.slice(-4)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Entity / Payee / Payer</Label>
              <Select value={form.partyId} onValueChange={(v: any) => setForm({ ...form, partyId: v })}>
                <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900">
                  <SelectValue placeholder="Select Party / Staff..." />
                </SelectTrigger>
                <SelectContent className="rounded-2xl">
                  {parties.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="font-bold">
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Issuing Bank Name (if external)</Label>
              <Input
                value={form.bankName}
                onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                placeholder="e.g. Axis Bank, SBI, HDFC"
                className="h-11 rounded-2xl bg-muted/50 border-none font-bold"
              />
            </div>
            <div className="grid gap-2">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Related Voucher / Receipt Ref</Label>
              <Input
                value={form.voucherRef}
                onChange={(e) => setForm({ ...form, voucherRef: e.target.value })}
                placeholder="e.g. VCH-2026-081"
                className="h-11 rounded-2xl bg-muted/50 border-none font-bold font-mono"
              />
            </div>
          </div>

          {/* Photo / Scan Specimen */}
          <div className="space-y-3 pt-2">
            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Cheque Specimen (Visual Evidence)</Label>
            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1 h-11 rounded-2xl font-bold text-xs gap-2 border-primary/20 text-primary"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" /> Upload Scan
              </Button>
              <Button
                variant="outline"
                className="flex-1 h-11 rounded-2xl font-bold text-xs gap-2 border-primary/20 text-primary"
                onClick={async () => {
                  try {
                    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
                    setShowCamera(true);
                    setTimeout(() => {
                      if (videoRef.current) videoRef.current.srcObject = stream;
                    }, 100);
                  } catch (e) {
                    toast({ variant: 'destructive', title: 'Camera Error' });
                  }
                }}
              >
                <Camera className="h-4 w-4" /> Take Photo
              </Button>
            </div>
            <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
            {form.image && (
              <div className="relative group w-48 h-24 mt-3 rounded-xl overflow-hidden border-2 border-slate-300 shadow-md mx-auto">
                <Image src={form.image.url} alt="Specimen" fill className="object-cover" />
                <Button
                  variant="destructive"
                  size="icon"
                  className="absolute top-1 right-1 h-6 w-6 rounded-md opacity-0 group-hover:opacity-100"
                  onClick={() => setForm({ ...form, image: null })}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            )}
          </div>
        </div>

        {showCamera && (
          <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm text-slate-900">
            <div className="bg-white p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl">
              <h3 className="text-xl font-black text-slate-900">Cheque Lens</h3>
              <video ref={videoRef} className="w-full aspect-[3/1] rounded-2xl bg-black object-cover" autoPlay muted playsInline />
              <div className="flex gap-3">
                <Button className="flex-1 h-12 rounded-2xl font-bold" onClick={handleCapture}>Snap Specimen</Button>
                <Button className="flex-1 h-12 rounded-2xl font-bold" variant="outline" onClick={stopCamera}>Cancel</Button>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="p-6 bg-slate-50 border-t gap-3">
          <Button variant="ghost" className="rounded-xl font-bold px-6 h-11" onClick={() => setOpen(false)}>
            Discard
          </Button>
          <Button
            className="rounded-xl font-black px-8 h-11 shadow-md bg-primary text-white"
            onClick={handleSubmit}
            disabled={isSaving}
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ShieldCheck className="h-4 w-4 mr-2" />}
            Register Instrument
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ChequeRegisterClient() {
  const {
    cheques,
    parties,
    bankDetails,
    bankStatementTransactions,
    getEntityName,
    deleteCheque,
    updateCheque,
    currentUserRole,
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    safeNonAdminUsers,
    currentUserProfile,
    currentUser,
  } = useData();

  const [activeTab, setActiveTab] = React.useState('all');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [bankAccountFilter, setBankAccountFilter] = React.useState('all');
  const [isReconciling, setIsReconciling] = React.useState(false);
  const [inspectCheque, setInspectCheque] = React.useState<Cheque | null>(null);

  const { toast } = useToast();

  const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
  const isAdmin = effectiveRole === 'admin';
  const isBranch = effectiveRole === 'branch';
  const canManageCheques =
    isAdmin || isBranch || hasPermission('canManageCheques', effectiveRole, currentUserProfile?.assignedDuties);

  // Automated bank statement matcher
  const handleAutoReconcileWithStatements = async () => {
    setIsReconciling(true);
    try {
      const { matches, unmatchedTransactions, unmatchedCheques } = matchChequesWithBankStatement({
        cheques: cheques || [],
        bankTransactions: bankStatementTransactions || [],
        bankDetails: bankDetails || [],
        dateWindowDays: 20,
      });

      let updatedCount = 0;
      for (const m of matches) {
        if (m.confidence === 'DEFINITIVE') {
          await updateCheque(m.chequeId, {
            status: m.suggestedStatus,
            clearingDate: m.clearingDate,
            bankTransactionRef: m.bankRef,
            bankStatementTransactionId: m.matchedTransactionId,
            verificationSource: 'BANK_STATEMENT_AUTO',
            lastVerifiedAt: new Date().toISOString(),
            auditTrail: [
              {
                action: 'Auto-Matched to Bank Statement',
                toStatus: m.suggestedStatus,
                timestamp: new Date().toISOString(),
                performedBy: currentUser?.uid || 'System',
                performedByName: 'Bank Clearing Observer',
                referenceEvidence: m.matchReason,
              },
            ],
          });
          updatedCount++;
        } else if (m.confidence === 'AMBIGUOUS') {
          await updateCheque(m.chequeId, {
            status: 'Reconciliation Required',
            ambiguousMatches: [
              {
                transactionId: m.matchedTransactionId || '',
                date: m.clearingDate || '',
                amount: 0,
                description: m.matchReason,
                confidence: 'MEDIUM',
                matchReason: m.matchReason,
              },
            ],
          });
        }
      }

      toast({
        title: 'Bank Statement Match Completed 🟢',
        description: `Verified ${updatedCount} cheques with definitive bank transaction evidence. ${
          matches.filter((m) => m.confidence === 'AMBIGUOUS').length
        } flagged for manual review.`,
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Reconciliation Error', description: e.message });
    } finally {
      setIsReconciling(false);
    }
  };

  const filteredCheques = React.useMemo(() => {
    let list = [...(cheques || [])];
    if (activeTab !== 'all') {
      list = list.filter((c) => c.type === (activeTab === 'inbound' ? 'Inbound' : 'Outbound'));
    }
    if (statusFilter !== 'all') {
      list = list.filter((c) => c.status === statusFilter);
    }
    if (bankAccountFilter !== 'all') {
      list = list.filter((c) => c.bankAccountId === bankAccountFilter);
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (c) =>
          c.chequeNo.toLowerCase().includes(q) ||
          c.bankName.toLowerCase().includes(q) ||
          getEntityName(c.partyId).toLowerCase().includes(q) ||
          (c.voucherRef && c.voucherRef.toLowerCase().includes(q))
      );
    }
    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [cheques, activeTab, statusFilter, bankAccountFilter, searchQuery, getEntityName]);

  // Real-time live counts and totals
  const stats = React.useMemo(() => {
    const all = cheques || [];
    const inbound = all.filter((c) => c.type === 'Inbound').reduce((s, c) => s + c.amount, 0);
    const outbound = all.filter((c) => c.type === 'Outbound').reduce((s, c) => s + c.amount, 0);
    const cleared = all.filter((c) => c.status === 'Cleared');
    const clearedVal = cleared.reduce((s, c) => s + c.amount, 0);
    const pending = all.filter((c) => c.status === 'Pending' || c.status === 'Issued' || c.status === 'Deposited' || c.status === 'Pending Clearance');
    const pendingVal = pending.reduce((s, c) => s + c.amount, 0);
    const bounced = all.filter((c) => c.status === 'Bounced');
    const reviewRequired = all.filter((c) => c.status === 'Reconciliation Required');

    return {
      inbound,
      outbound,
      clearedVal,
      clearedCount: cleared.length,
      pendingVal,
      pendingCount: pending.length,
      bouncedCount: bounced.length,
      reviewCount: reviewRequired.length,
      totalCount: all.length,
    };
  }, [cheques]);

  const handleStatusUpdate = async (id: string, newStatus: ChequeStatus, notes?: string) => {
    try {
      const chq = cheques?.find((c) => c.id === id);
      const auditEntry = {
        action: `Status marked as ${newStatus}`,
        fromStatus: chq?.status,
        toStatus: newStatus,
        timestamp: new Date().toISOString(),
        performedBy: currentUser?.uid || 'Unknown',
        performedByName: currentUserProfile?.displayName || 'Authorized Accountant',
        notes: notes || 'Manual clearance state override',
      };

      await updateCheque(id, {
        status: newStatus,
        clearingDate: newStatus === 'Cleared' ? new Date().toISOString() : chq?.clearingDate,
        verificationSource: newStatus === 'Cleared' ? 'MANUAL_OFFICIAL_OVERRIDE' : chq?.verificationSource,
        auditTrail: [...(chq?.auditTrail || []), auditEntry],
      });
      toast({ title: 'Status Updated', description: `Cheque #${chq?.chequeNo} is now ${newStatus}.` });
    } catch (e) {
      toast({ variant: 'destructive', title: 'Error' });
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-[1600px] mx-auto text-slate-900 pb-16">
      {/* Top Banner */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
            <FileCheck2 className="h-3 w-3" />
            Bank-Connected Clearing Hub
          </div>
          <h1 className="text-3xl font-black tracking-tight md:text-5xl text-slate-900">
            Cheque Register &amp; Clearing Observer
          </h1>
          <p className="text-muted-foreground font-medium text-xs md:text-sm">
            Audited journal for inbound and outbound instruments connected with real-time bank statement clearing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 bg-white dark:bg-slate-900 p-3 rounded-[2.2rem] border shadow-md">
          {isAdmin && (
            <div className="grid gap-1 px-1">
              <Label className="text-[9px] font-black uppercase text-muted-foreground tracking-widest ml-1">
                Branch Scope
              </Label>
              <Select
                value={selectedUserIdForAdmin || 'all-users'}
                onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}
              >
                <SelectTrigger className="w-[180px] border-none bg-muted/50 rounded-xl font-bold h-9 text-xs text-slate-900">
                  <SelectValue placeholder="All Branches" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl shadow-2xl">
                  <SelectItem value="all-users" className="font-bold text-primary italic">
                    Global View (All)
                  </SelectItem>
                  {safeNonAdminUsers.map((user) => (
                    <SelectItem key={user.uid} value={user.uid} className="font-medium text-xs">
                      {user.displayName || user.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleAutoReconcileWithStatements}
            disabled={isReconciling}
            className="rounded-xl font-bold h-10 px-3.5 gap-1.5 border-emerald-600/30 text-emerald-800 bg-emerald-50 hover:bg-emerald-100"
          >
            <RefreshCw className={`h-4 w-4 text-emerald-600 ${isReconciling ? 'animate-spin' : ''}`} />
            <span>{isReconciling ? 'Matching Statements...' : 'Match Bank Statements'}</span>
          </Button>

          <div className="pl-1 border-l">
            {!isAdmin && canManageCheques && <AddChequeDialog />}
          </div>
        </div>
      </div>

      {/* 7 Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        {/* 1. Inbound Value */}
        <Card className="rounded-[1.8rem] border-slate-200 bg-emerald-50/50 p-3.5 shadow-xs">
          <div className="text-[9px] font-black uppercase tracking-wider text-emerald-800">Inbound Value</div>
          <div className="text-lg font-black text-emerald-950 mt-1 font-mono">
            {currencyFormatter.format(stats.inbound)}
          </div>
          <div className="text-[9px] text-emerald-700 font-medium mt-0.5">Deposited / Received</div>
        </Card>

        {/* 2. Outbound Value */}
        <Card className="rounded-[1.8rem] border-slate-200 bg-rose-50/50 p-3.5 shadow-xs">
          <div className="text-[9px] font-black uppercase tracking-wider text-rose-800">Outbound Value</div>
          <div className="text-lg font-black text-rose-950 mt-1 font-mono">
            {currencyFormatter.format(stats.outbound)}
          </div>
          <div className="text-[9px] text-rose-700 font-medium mt-0.5">Issued Disbursements</div>
        </Card>

        {/* 3. Cleared */}
        <Card className="rounded-[1.8rem] border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[9px] font-black uppercase tracking-wider text-slate-600">Cleared in Bank</div>
          <div className="text-lg font-black text-emerald-700 mt-1 font-mono">
            {stats.clearedCount} <span className="text-xs font-normal text-slate-500">({currencyFormatter.format(stats.clearedVal)})</span>
          </div>
          <div className="text-[9px] text-slate-500 font-medium mt-0.5">Verified by bank entry</div>
        </Card>

        {/* 4. Pending Clearance */}
        <Card className="rounded-[1.8rem] border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[9px] font-black uppercase tracking-wider text-slate-600">Pending Clearance</div>
          <div className="text-lg font-black text-amber-600 mt-1 font-mono">
            {stats.pendingCount} <span className="text-xs font-normal text-slate-500">({currencyFormatter.format(stats.pendingVal)})</span>
          </div>
          <div className="text-[9px] text-slate-500 font-medium mt-0.5">Awaiting presentation</div>
        </Card>

        {/* 5. Bounced / Returned */}
        <Card className="rounded-[1.8rem] border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[9px] font-black uppercase tracking-wider text-rose-700">Bounced / Returned</div>
          <div className="text-lg font-black text-rose-700 mt-1 font-mono">{stats.bouncedCount}</div>
          <div className="text-[9px] text-rose-600 font-medium mt-0.5">Returned by CTS / Bank</div>
        </Card>

        {/* 6. Review Required */}
        <Card className="rounded-[1.8rem] border-amber-200 bg-amber-50/50 p-3.5 shadow-xs">
          <div className="text-[9px] font-black uppercase tracking-wider text-amber-800">Review Required</div>
          <div className="text-lg font-black text-amber-900 mt-1 font-mono">{stats.reviewCount}</div>
          <div className="text-[9px] text-amber-700 font-medium mt-0.5">Ambiguous matches</div>
        </Card>

        {/* 7. Total Register */}
        <Card className="rounded-[1.8rem] border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[9px] font-black uppercase tracking-wider text-slate-500">Total Register</div>
          <div className="text-lg font-black text-slate-900 mt-1 font-mono">{stats.totalCount}</div>
          <div className="text-[9px] text-slate-500 font-medium mt-0.5">All registered cheques</div>
        </Card>
      </div>

      {/* Filter & Direction Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Direction Tabs */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('all')}
              className={cn(
                'px-3 py-1.5 text-xs font-bold rounded-lg transition-all',
                activeTab === 'all' ? 'bg-white shadow-xs text-slate-900 font-black' : 'text-slate-500'
              )}
            >
              All Cheques
            </button>
            <button
              onClick={() => setActiveTab('inbound')}
              className={cn(
                'px-3 py-1.5 text-xs font-bold rounded-lg transition-all',
                activeTab === 'inbound' ? 'bg-white shadow-xs text-emerald-700 font-black' : 'text-slate-500'
              )}
            >
              Inbound (Deposited)
            </button>
            <button
              onClick={() => setActiveTab('outbound')}
              className={cn(
                'px-3 py-1.5 text-xs font-bold rounded-lg transition-all',
                activeTab === 'outbound' ? 'bg-white shadow-xs text-rose-700 font-black' : 'text-slate-500'
              )}
            >
              Outbound (Issued)
            </button>
          </div>

          {/* Status Filter */}
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-40 rounded-xl text-xs font-bold border-slate-200 bg-slate-50">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="Pending">Pending / Issued</SelectItem>
              <SelectItem value="Cleared">Cleared Only</SelectItem>
              <SelectItem value="Bounced">Bounced / Returned</SelectItem>
              <SelectItem value="Cancelled">Cancelled</SelectItem>
              <SelectItem value="Reconciliation Required">Reconciliation Required</SelectItem>
            </SelectContent>
          </Select>

          {/* Bank Account Filter */}
          <Select value={bankAccountFilter} onValueChange={setBankAccountFilter}>
            <SelectTrigger className="h-9 w-44 rounded-xl text-xs font-bold border-slate-200 bg-slate-50">
              <SelectValue placeholder="All Bank Accounts" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All Linked Accounts</SelectItem>
              {(bankDetails || []).map((b) => (
                <SelectItem key={b.id} value={b.id} className="text-xs">
                  {b.bankName} (•••• {b.accountNumber.slice(-4)})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="relative w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search cheque #, payee, voucher..."
            className="pl-9 h-9 rounded-xl text-xs bg-slate-50 border-slate-200"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Main Cheque Table */}
      <Card className="rounded-[2.5rem] border-slate-200 shadow-sm overflow-hidden bg-white text-slate-900">
        <CardHeader className="bg-slate-50 border-b py-4 px-8 flex-row items-center justify-between text-slate-900">
          <div>
            <CardTitle className="text-lg font-black text-slate-900">
              Instrument Journal ({filteredCheques.length} Records)
            </CardTitle>
            <CardDescription className="text-xs font-medium">
              Real-time clearing evidence linked to institutional statements.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0 text-slate-900">
          <Table>
            <TableHeader className="bg-slate-100/70 border-none text-slate-900">
              <TableRow className="border-none">
                <TableHead className="pl-8 text-[10px] font-black uppercase tracking-widest py-3 text-slate-700">
                  Date
                </TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-700">
                  Cheque No.
                </TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-700">
                  Account &amp; Bank
                </TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-700">
                  Payee / Payer
                </TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-700">
                  Voucher Ref
                </TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-widest text-right text-slate-700">
                  Amount
                </TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-widest text-center text-slate-700">
                  Clearing Status
                </TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-widest text-center text-slate-700">
                  Specimen
                </TableHead>
                <TableHead className="text-right pr-8 text-[10px] font-black uppercase tracking-widest text-slate-700">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCheques.length > 0 ? (
                filteredCheques.map((cheque) => {
                  const isStale = isChequeStale(cheque.date);
                  return (
                    <TableRow key={cheque.id} className="border-slate-100 hover:bg-slate-50 transition-all text-slate-900 font-medium">
                      <TableCell className="pl-8 font-bold text-xs text-slate-600">
                        {format(new Date(cheque.date), 'dd/MM/yyyy')}
                        {isStale && (
                          <span className="block text-[8px] font-black uppercase text-amber-700">Stale (&gt;90d)</span>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-black text-primary">
                        {cheque.chequeNo}
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-bold text-slate-800 block">{cheque.bankName}</span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {cheque.accountNumberMasked || 'Unlinked'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[9px] font-bold uppercase border-slate-300 text-slate-700">
                          {cheque.payeeOrPayerName || getEntityName(cheque.partyId) || 'Payee'}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-slate-600 font-bold">
                        {cheque.voucherRef || '--'}
                      </TableCell>
                      <TableCell
                        className={cn(
                          'text-right font-black text-xs font-mono',
                          cheque.type === 'Inbound' ? 'text-emerald-700' : 'text-rose-700'
                        )}
                      >
                        {currencyFormatter.format(cheque.amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Select
                          value={cheque.status}
                          onValueChange={(v: ChequeStatus) => handleStatusUpdate(cheque.id, v)}
                          disabled={!canManageCheques}
                        >
                          <SelectTrigger className="h-7 w-32 rounded-full border shadow-xs font-black text-[9px] uppercase mx-auto bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl shadow-xl">
                            <SelectItem value="Issued" className="text-slate-700 font-bold">Issued</SelectItem>
                            <SelectItem value="Deposited" className="text-slate-700 font-bold">Deposited</SelectItem>
                            <SelectItem value="Pending" className="text-amber-700 font-bold">Pending Clearance</SelectItem>
                            <SelectItem value="Cleared" className="text-emerald-700 font-black">Cleared</SelectItem>
                            <SelectItem value="Bounced" className="text-rose-700 font-black">Bounced</SelectItem>
                            <SelectItem value="Cancelled" className="text-slate-500 font-bold">Cancelled</SelectItem>
                            <SelectItem value="Reconciliation Required" className="text-amber-700 font-bold">Recon Required</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-center">
                        {cheque.image ? (
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-14 p-0.5 border rounded-lg hover:bg-primary/5 transition-all group overflow-hidden"
                              >
                                <Image
                                  src={cheque.image.url}
                                  alt="C"
                                  width={56}
                                  height={28}
                                  className="object-cover group-hover:scale-110 transition-transform"
                                />
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-2xl rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden">
                              <div className="relative w-full aspect-[2/1] bg-slate-900 flex items-center justify-center">
                                <Image src={cheque.image.url} alt="Specimen" fill className="object-contain" />
                              </div>
                              <div className="p-4 bg-white border-t flex items-center justify-between text-xs">
                                <span className="font-bold">Cheque #{cheque.chequeNo} Specimen</span>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="rounded-xl font-bold text-xs"
                                  onClick={() => {
                                    const win = window.open();
                                    win?.document.write(
                                      `<iframe src="${cheque.image!.url}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;" allowfullscreen></iframe>`
                                    );
                                  }}
                                >
                                  <Printer className="h-3.5 w-3.5 mr-1" /> Print
                                </Button>
                              </div>
                            </DialogContent>
                          </Dialog>
                        ) : (
                          <span className="text-[8px] font-bold text-slate-400 uppercase italic">None</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right pr-8">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-full text-slate-600 hover:text-primary hover:bg-primary/5"
                            onClick={() => setInspectCheque(cheque)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>

                          {canManageCheques && (
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10"
                                  disabled={isAdmin}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                                <AlertDialogHeader>
                                  <AlertDialogTitle className="text-xl font-black">Archive Cheque?</AlertDialogTitle>
                                  <AlertDialogDescription className="font-medium text-xs">
                                    Permanently remove record for cheque <b>#{cheque.chequeNo}</b> from branch registry.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel className="rounded-xl font-bold text-xs">Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => deleteCheque(cheque.id)}
                                    className="rounded-xl font-black text-xs bg-destructive text-white"
                                  >
                                    Delete
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={9} className="h-44 text-center text-slate-400 italic font-medium">
                    No cheques found matching the applied filters.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Cheque Detail & Clearing Evidence Modal */}
      {inspectCheque && (
        <Dialog open={!!inspectCheque} onOpenChange={() => setInspectCheque(null)}>
          <DialogContent className="max-w-xl rounded-[2.5rem] p-6 text-slate-900">
            <DialogHeader>
              <div className="flex items-center gap-2 mb-1">
                <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] font-black uppercase">
                  Instrument Detail &amp; Clearing Trail
                </Badge>
              </div>
              <DialogTitle className="text-xl font-black text-slate-900">
                Cheque #{inspectCheque.chequeNo}
              </DialogTitle>
              <DialogDescription className="text-xs">
                {inspectCheque.bankName} • {inspectCheque.type} Payment of {currencyFormatter.format(inspectCheque.amount)}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 pt-2">
              <div className="p-4 rounded-2xl bg-slate-50 border space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Clearing Status:</span>
                  <Badge variant="outline" className="font-black text-[9px] uppercase">
                    {inspectCheque.status}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Verification Source:</span>
                  <span className="font-bold text-slate-800">
                    {inspectCheque.verificationSource || 'Pending Verification'}
                  </span>
                </div>
                {inspectCheque.clearingDate && (
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Bank Clearing Date:</span>
                    <span className="font-mono font-bold text-slate-800">
                      {format(new Date(inspectCheque.clearingDate), 'dd MMM yyyy')}
                    </span>
                  </div>
                )}
                {inspectCheque.bankTransactionRef && (
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Bank Transaction Ref:</span>
                    <span className="font-mono font-bold text-primary">
                      {inspectCheque.bankTransactionRef}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Related Voucher / Receipt:</span>
                  <span className="font-mono font-bold text-slate-800">
                    {inspectCheque.voucherRef || inspectCheque.receiptRef || 'Direct Journal Entry'}
                  </span>
                </div>
              </div>

              {/* Audit History */}
              <div className="space-y-2 text-xs">
                <span className="font-bold text-slate-800 block">Immutable Clearing Audit Trail:</span>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {(inspectCheque.auditTrail || []).map((trail, idx) => (
                    <div key={idx} className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px] space-y-0.5">
                      <div className="flex justify-between font-bold text-slate-800">
                        <span>{trail.action}</span>
                        <span className="text-[10px] text-slate-500">{format(new Date(trail.timestamp), 'dd MMM, HH:mm')}</span>
                      </div>
                      <div className="text-[10px] text-slate-600">
                        Performed by: {trail.performedByName || trail.performedBy}
                      </div>
                      {trail.referenceEvidence && (
                        <div className="text-[10px] text-emerald-800 italic">
                          Evidence: {trail.referenceEvidence}
                        </div>
                      )}
                    </div>
                  ))}
                  {(!inspectCheque.auditTrail || inspectCheque.auditTrail.length === 0) && (
                    <p className="text-slate-400 italic">No historical changes recorded.</p>
                  )}
                </div>
              </div>
            </div>

            <DialogFooter className="mt-4 flex sm:justify-between items-center gap-2">
              <Button asChild variant="outline" className="rounded-xl font-bold text-xs">
                <Link href="/dashboard/banking?tab=brs">
                  Open BRS Module <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Link>
              </Button>
              <Button onClick={() => setInspectCheque(null)} className="rounded-xl font-bold text-xs">
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}