'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, isWithinInterval, startOfDay, endOfDay, startOfMonth } from 'date-fns';
import { 
    Upload, 
    Plus, 
    Scale, 
    FileText, 
    CheckCircle2, 
    AlertCircle, 
    History, 
    Camera, 
    X, 
    Trash2, 
    Save, 
    FileUp, 
    Loader2, 
    TrendingUp, 
    ShieldCheck, 
    Edit,
    Filter,
    Search,
    ChevronRight,
    Handshake,
    Sparkles
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import * as XLSX from 'xlsx';
import Image from 'next/image';
import { v4 as uuidv4 } from 'uuid';
import type { AdvanceProof, BankStatementTransaction, CashBookEntry, JournalVoucher, DayBookEntry } from '@/lib/types';
import { getStoredJournalVouchers, getStoredDayBook, saveStoredJournalVouchers, saveStoredDayBook } from '@/lib/accounts-store';
import { useFirestore } from '@/firebase';
import { hasPermission } from '@/lib/permission-presets';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function classifyBankNarration(description: string, isDeposit: boolean) {
  const text = description.toLowerCase();
  if (/salary|payroll|wages|epf|esi/.test(text)) return isDeposit ? 'Salary Recoveries & Receipts' : 'Salary & Wages';
  if (/fee|tuition|admission|student/.test(text)) return isDeposit ? 'Tuition & College Admission Fees' : 'Student Refunds & Concessions';
  if (/langar|grocery|ration|kitchen|food/.test(text)) return 'Langar & Kitchen Supplies';
  if (/electric|power|bijli|water|utility/.test(text)) return 'Utilities & Power Expenses';
  if (/vendor|purchase|stationery|supply|supplier/.test(text)) return isDeposit ? 'Vendor Refunds & Recoveries' : 'Institutional Purchases & Supplies';
  if (/donation|offering|golak|bheta/.test(text)) return 'Golak & Gurdwara Offerings';
  return isDeposit ? 'General Institutional Receipts' : 'General Institutional Expenses';
}

function EditCashBookDialog({ entry }: { entry: CashBookEntry }) {
    const { updateCashBookEntry } = useData();
    const { toast } = useToast();
    const [open, setOpen] = React.useState(false);
    
    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        const updates = {
            entryDate: new Date(formData.get('date') as string).toISOString(),
            description: formData.get('description') as string,
            amount: (formData.get('type') === 'Payment' ? -1 : 1) * Math.abs(Number(formData.get('amount'))),
            entryType: formData.get('type') as any,
            internalReference: formData.get('ref') as string,
        };
        try {
            await updateCashBookEntry(entry.id, updates);
            toast({ title: 'Record Updated', description: 'Office ledger entry corrected.' });
            setOpen(false);
        } catch (e) {
            toast({ variant: 'destructive', title: 'Update Failed' });
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-primary/10 text-primary"><Edit className="h-4 w-4"/></Button></DialogTrigger>
            <DialogContent className="rounded-[2rem] border-none shadow-2xl text-slate-900">
                <DialogHeader><DialogTitle className="text-xl font-black">Edit Office Entry</DialogTitle></DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Date</Label><Input type="date" name="date" required defaultValue={entry.entryDate.split('T')[0]} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Entry Type</Label><Select name="type" defaultValue={entry.entryType}><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger><SelectContent className="rounded-2xl shadow-2xl"><SelectItem value="Receipt" className='font-bold'>Receipt (Inflow)</SelectItem><SelectItem value="Payment" className='font-bold'>Payment (Outflow)</SelectItem></SelectContent></Select></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Amount</Label><Input type="number" name="amount" required step="0.01" defaultValue={Math.abs(entry.amount)} className="h-11 rounded-2xl bg-primary/5 border-none font-black text-lg text-primary shadow-inner" /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Description</Label><Input name="description" required defaultValue={entry.description} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Internal Reference</Label><Input name="ref" defaultValue={entry.internalReference} className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner" /></div>
                    <DialogFooter><Button type="submit" className="w-full h-14 rounded-2xl font-black text-base uppercase tracking-widest shadow-xl mt-4 active:scale-95 transition-all bg-primary text-white">Save Changes</Button></DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function EditBankTransactionDialog({ transaction }: { transaction: BankStatementTransaction }) {
    const { updateBankStatementTransaction } = useData();
    const { toast } = useToast();
    const [open, setOpen] = React.useState(false);
    
    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        const updates = {
            transactionDate: new Date(formData.get('date') as string).toISOString(),
            description: formData.get('description') as string,
            amount: (formData.get('type') === 'Withdrawal' ? -1 : 1) * Math.abs(Number(formData.get('amount'))),
            type: formData.get('type') as any,
            bankReferenceNumber: formData.get('ref') as string,
        };
        try {
            await updateBankStatementTransaction(transaction.id, updates);
            toast({ title: 'Transaction Updated', description: 'Bank statement record corrected.' });
            setOpen(false);
        } catch (e) {
            toast({ variant: 'destructive', title: 'Update Failed' });
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-primary/10 text-primary"><Edit className="h-4 w-4"/></Button></DialogTrigger>
            <DialogContent className="rounded-[2.5rem] border-none shadow-2xl text-slate-900">
                <DialogHeader><DialogTitle className="text-xl font-black">Edit Bank Record</DialogTitle></DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Date</Label><Input type="date" name="date" required defaultValue={transaction.transactionDate.split('T')[0]} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Type</Label><Select name="type" defaultValue={transaction.type}><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger><SelectContent className="rounded-2xl shadow-2xl"><SelectItem value="Deposit" className='font-bold'>Deposit (+)</SelectItem><SelectItem value="Withdrawal" className='font-bold'>Withdrawal (-)</SelectItem></SelectContent></Select></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Amount</Label><Input type="number" name="amount" required step="0.01" defaultValue={Math.abs(transaction.amount)} className="h-11 rounded-2xl bg-primary/5 border-none font-black text-lg text-primary shadow-inner" /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Particulars</Label><Input name="description" required defaultValue={transaction.description} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Bank Ref</Label><Input name="ref" defaultValue={transaction.bankReferenceNumber} className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner" /></div>
                    <DialogFooter><Button type="submit" className="w-full h-14 rounded-2xl font-black text-base uppercase tracking-widest shadow-xl mt-4 active:scale-95 transition-all bg-primary text-white">Save Changes</Button></DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function BRSClient() {
  const { 
    bankDetails, 
    bankStatementTransactions, 
    cashBookEntries, 
    reconciliationEntries,
    addBankStatementUpload, 
    addBankDetail,
    addCashBookEntry, 
    addReconciliationEntry, 
    currentBranchId,
    deleteCashBookEntry,
    deleteBankStatementTransaction,
    currentUserRole,
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    safeNonAdminUsers,
    currentUserProfile,
  } = useData();
  
  const firestore = useFirestore();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = React.useState('upload');
  const [selectedBankId, setSelectedBankId] = React.useState('');
  const [newBankName, setNewBankName] = React.useState('');
  const [newAccountHolder, setNewAccountHolder] = React.useState('');
  const [newAccountNumber, setNewAccountNumber] = React.useState('');
  const [newIfsc, setNewIfsc] = React.useState('');
  const [statementOpeningBalance, setStatementOpeningBalance] = React.useState(0);
  const [statementEndingBalance, setStatementEndingBalance] = React.useState(0);
  const [statementFirstDate, setStatementFirstDate] = React.useState('');
  const [statementLastDate, setStatementLastDate] = React.useState('');
  const [startDate, setStartDate] = React.useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));
  
  const [stagingTarget, setStagingTarget] = React.useState<'bank' | 'cash'>('bank');
  const [stagedTransactions, setStagedTransactions] = React.useState<any[]>([]);
  const [uploadedFileUrl, setUploadedFileUrl] = React.useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = React.useState<string>('');
  const [isSaving, setIsSaving] = React.useState(false);

  const bankFileInputRef = React.useRef<HTMLInputElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);

  const [showCamera, setShowCamera] = React.useState(false);
  const [cameraMode, setCameraMode] = React.useState<'bank' | 'cash'>('bank');
  const [capturedProofs, setCapturedProofs] = React.useState<AdvanceProof[]>([]);

  const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
  const isAdmin = effectiveRole === 'admin';
  const isBranch = effectiveRole === 'branch';
  const canManageBRS = isAdmin || isBranch || hasPermission('canManageBRS', effectiveRole, currentUserProfile?.assignedDuties);

  const reconData = React.useMemo(() => {
    if (!startDate || !endDate) return null;
    const start = startOfDay(new Date(startDate));
    const end = endOfDay(new Date(endDate));

    const bankTxs = (bankStatementTransactions || []).filter(t => 
        isWithinInterval(new Date(t.transactionDate), { start, end })
    );
    const cashTxs = (cashBookEntries || []).filter(t => 
        isWithinInterval(new Date(t.entryDate), { start, end })
    );

    // Matching logic
    const matchedPairs: { bank: BankStatementTransaction, cash: CashBookEntry }[] = [];
    const unmatchedBank: BankStatementTransaction[] = [];
    const unmatchedCash: CashBookEntry[] = [];

    const tempCash = [...cashTxs];

    bankTxs.forEach(bt => {
        const cashIdx = tempCash.findIndex(ct => Math.abs(ct.amount) === Math.abs(bt.amount));
        if (cashIdx !== -1) {
            matchedPairs.push({ bank: bt, cash: tempCash[cashIdx] });
            tempCash.splice(cashIdx, 1);
        } else {
            unmatchedBank.push(bt);
        }
    });

    unmatchedCash.push(...tempCash);

    return { 
        bankTxs, 
        cashTxs, 
        unmatchedBank, 
        unmatchedCash,
        matchedPairs,
        bankBalance: bankTxs.reduce((sum, t) => sum + t.amount, 0),
        bookBalance: cashTxs.reduce((sum, t) => sum + t.amount, 0)
    };
  }, [bankStatementTransactions, cashBookEntries, startDate, endDate]);

  const handleAIClick = () => {
    const unmatchedBankText = (reconData?.unmatchedBank || []).map(b => ({
      date: format(new Date(b.transactionDate), 'dd/MM/yyyy'),
      particulars: b.description,
      amount: b.amount,
      ref: b.bankReferenceNumber
    }));

    const unmatchedCashText = (reconData?.unmatchedCash || []).map(c => ({
      date: format(new Date(c.entryDate), 'dd/MM/yyyy'),
      particulars: c.description,
      amount: c.amount,
      ref: c.internalReference
    }));

    const promptText = `I need you to audit and perform reconciliation analysis. Below are the lists of unmatched entries from our Bank Statement and Cash Book. Look for transactions that could be matches, noting slight differences in names, dates (usually within a 5-day window), or amounts.

### Bank Statement Unmatched:
\${JSON.stringify(unmatchedBankText, null, 2)}

### Cash Book (Office Ledger) Unmatched:
\${JSON.stringify(unmatchedCashText, null, 2)}

Please suggest potential matched pairs, explain why they match, and point out any discrepancies. Output the suggestion in a structured format with bold bullet points.`;

    window.dispatchEvent(new CustomEvent('open-ai-chat', { detail: { query: promptText } }));
  };

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const handleCameraOpen = async (mode: 'bank' | 'cash') => {
    if (isAdmin) return;
    if (mode === 'bank' && (!startDate || !endDate || !selectedBankId)) {
        toast({ variant: 'destructive', title: 'Context Required', description: 'Please select a bank and date range first.' });
        return;
    }
    setCameraMode(mode);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      setShowCamera(true);
      setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = stream; }, 100);
    } catch (error) {
      toast({ variant: 'destructive', title: 'Camera Error', description: 'Could not access camera.' });
    }
  };

  const handleCapture = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      const fileName = `${cameraMode}-capture-${Date.now()}.jpg`;

      if (activeTab === 'cashbook' && cameraMode === 'cash') {
        setCapturedProofs(prev => [...prev, { dataUrl, fileType: 'image/jpeg', fileName }]);
      } else {
        setStagingTarget(cameraMode);
        setUploadedFileUrl(dataUrl);
        setUploadedFileName(fileName);
        setStagedTransactions([{ id: uuidv4(), date: startDate || new Date().toISOString().split('T')[0], description: '', amount: 0, type: cameraMode === 'bank' ? 'Deposit' : 'Receipt' }]);
      }
      stopCamera();
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>, target: 'bank' | 'cash') => {
    if (isAdmin) return;
    const file = event.target.files?.[0];
    if (!file) return;
    if (target === 'cash' && (!startDate || !endDate)) {
        toast({ variant: 'destructive', title: 'Context Required', description: 'Please select the cash statement date range first.' });
        event.target.value = '';
        return;
    }
    setStagingTarget(target);
    setUploadedFileName(file.name);
    
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const workbook = XLSX.read(e.target?.result, { type: 'array', cellDates: true });
            const sheet = workbook.Sheets[workbook.SheetNames[0]];
            const rawRows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
            const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
            const dateHeaders = ['date','transactiondate','valuedate','postingdate'];
            const amountHeaders = ['debit','credit','amount','transactionamount','withdrawal','deposit','dr','cr'];
            const detectedHeaderIndex = rawRows.findIndex((row, index) => index < 40 &&
              row.some((cell: unknown) => dateHeaders.includes(normalize(cell))) &&
              row.some((cell: unknown) => amountHeaders.includes(normalize(cell))));
            const headerIndex = detectedHeaderIndex >= 0 ? detectedHeaderIndex : 0;
            const headers: string[] = (rawRows[headerIndex] || []).map((value: unknown) => String(value ?? '').trim());
            const jsonData: any[] = detectedHeaderIndex >= 0
              ? rawRows.slice(headerIndex + 1).filter(row => row.some((cell: unknown) => String(cell ?? '').trim() !== '')).map(row =>
                  Object.fromEntries(headers.map((header, index) => [header || `Column ${index + 1}`, row[index] ?? '']))
                )
              : XLSX.utils.sheet_to_json(sheet, { defval: '' });
            if (!jsonData.length) throw new Error('The first worksheet contains no transaction rows with recognizable column headings.');
            const findValue = (row: any, aliases: string[]) => {
              const key = Object.keys(row || {}).find(k => aliases.includes(normalize(k)));
              return key ? row[key] : '';
            };
            const statementMetadata = (labels: RegExp[]) => {
              for (const row of rawRows.slice(0, Math.max(headerIndex, 20))) {
                for (let index = 0; index < row.length; index++) {
                  const cell = String(row[index] ?? '').trim();
                  if (!cell) continue;
                  for (const label of labels) {
                    const inline = cell.match(new RegExp(`^(?:${label.source})\\s*[:：-]\\s*(.+)'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, isWithinInterval, startOfDay, endOfDay, startOfMonth } from 'date-fns';
import { 
    Upload, 
    Plus, 
    Scale, 
    FileText, 
    CheckCircle2, 
    AlertCircle, 
    History, 
    Camera, 
    X, 
    Trash2, 
    Save, 
    FileUp, 
    Loader2, 
    TrendingUp, 
    ShieldCheck, 
    Edit,
    Filter,
    Search,
    ChevronRight,
    Handshake,
    Sparkles
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import * as XLSX from 'xlsx';
import Image from 'next/image';
import { v4 as uuidv4 } from 'uuid';
import type { AdvanceProof, BankStatementTransaction, CashBookEntry, JournalVoucher, DayBookEntry } from '@/lib/types';
import { getStoredJournalVouchers, getStoredDayBook, saveStoredJournalVouchers, saveStoredDayBook } from '@/lib/accounts-store';
import { useFirestore } from '@/firebase';
import { hasPermission } from '@/lib/permission-presets';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function classifyBankNarration(description: string, isDeposit: boolean) {
  const text = description.toLowerCase();
  if (/salary|payroll|wages|epf|esi/.test(text)) return isDeposit ? 'Salary Recoveries & Receipts' : 'Salary & Wages';
  if (/fee|tuition|admission|student/.test(text)) return isDeposit ? 'Tuition & College Admission Fees' : 'Student Refunds & Concessions';
  if (/langar|grocery|ration|kitchen|food/.test(text)) return 'Langar & Kitchen Supplies';
  if (/electric|power|bijli|water|utility/.test(text)) return 'Utilities & Power Expenses';
  if (/vendor|purchase|stationery|supply|supplier/.test(text)) return isDeposit ? 'Vendor Refunds & Recoveries' : 'Institutional Purchases & Supplies';
  if (/donation|offering|golak|bheta/.test(text)) return 'Golak & Gurdwara Offerings';
  return isDeposit ? 'General Institutional Receipts' : 'General Institutional Expenses';
}

function EditCashBookDialog({ entry }: { entry: CashBookEntry }) {
    const { updateCashBookEntry } = useData();
    const { toast } = useToast();
    const [open, setOpen] = React.useState(false);
    
    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        const updates = {
            entryDate: new Date(formData.get('date') as string).toISOString(),
            description: formData.get('description') as string,
            amount: (formData.get('type') === 'Payment' ? -1 : 1) * Math.abs(Number(formData.get('amount'))),
            entryType: formData.get('type') as any,
            internalReference: formData.get('ref') as string,
        };
        try {
            await updateCashBookEntry(entry.id, updates);
            toast({ title: 'Record Updated', description: 'Office ledger entry corrected.' });
            setOpen(false);
        } catch (e) {
            toast({ variant: 'destructive', title: 'Update Failed' });
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-primary/10 text-primary"><Edit className="h-4 w-4"/></Button></DialogTrigger>
            <DialogContent className="rounded-[2rem] border-none shadow-2xl text-slate-900">
                <DialogHeader><DialogTitle className="text-xl font-black">Edit Office Entry</DialogTitle></DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Date</Label><Input type="date" name="date" required defaultValue={entry.entryDate.split('T')[0]} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Entry Type</Label><Select name="type" defaultValue={entry.entryType}><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger><SelectContent className="rounded-2xl shadow-2xl"><SelectItem value="Receipt" className='font-bold'>Receipt (Inflow)</SelectItem><SelectItem value="Payment" className='font-bold'>Payment (Outflow)</SelectItem></SelectContent></Select></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Amount</Label><Input type="number" name="amount" required step="0.01" defaultValue={Math.abs(entry.amount)} className="h-11 rounded-2xl bg-primary/5 border-none font-black text-lg text-primary shadow-inner" /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Description</Label><Input name="description" required defaultValue={entry.description} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Internal Reference</Label><Input name="ref" defaultValue={entry.internalReference} className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner" /></div>
                    <DialogFooter><Button type="submit" className="w-full h-14 rounded-2xl font-black text-base uppercase tracking-widest shadow-xl mt-4 active:scale-95 transition-all bg-primary text-white">Save Changes</Button></DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function EditBankTransactionDialog({ transaction }: { transaction: BankStatementTransaction }) {
    const { updateBankStatementTransaction } = useData();
    const { toast } = useToast();
    const [open, setOpen] = React.useState(false);
    
    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        const updates = {
            transactionDate: new Date(formData.get('date') as string).toISOString(),
            description: formData.get('description') as string,
            amount: (formData.get('type') === 'Withdrawal' ? -1 : 1) * Math.abs(Number(formData.get('amount'))),
            type: formData.get('type') as any,
            bankReferenceNumber: formData.get('ref') as string,
        };
        try {
            await updateBankStatementTransaction(transaction.id, updates);
            toast({ title: 'Transaction Updated', description: 'Bank statement record corrected.' });
            setOpen(false);
        } catch (e) {
            toast({ variant: 'destructive', title: 'Update Failed' });
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-primary/10 text-primary"><Edit className="h-4 w-4"/></Button></DialogTrigger>
            <DialogContent className="rounded-[2.5rem] border-none shadow-2xl text-slate-900">
                <DialogHeader><DialogTitle className="text-xl font-black">Edit Bank Record</DialogTitle></DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Date</Label><Input type="date" name="date" required defaultValue={transaction.transactionDate.split('T')[0]} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Type</Label><Select name="type" defaultValue={transaction.type}><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger><SelectContent className="rounded-2xl shadow-2xl"><SelectItem value="Deposit" className='font-bold'>Deposit (+)</SelectItem><SelectItem value="Withdrawal" className='font-bold'>Withdrawal (-)</SelectItem></SelectContent></Select></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Amount</Label><Input type="number" name="amount" required step="0.01" defaultValue={Math.abs(transaction.amount)} className="h-11 rounded-2xl bg-primary/5 border-none font-black text-lg text-primary shadow-inner" /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Particulars</Label><Input name="description" required defaultValue={transaction.description} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Bank Ref</Label><Input name="ref" defaultValue={transaction.bankReferenceNumber} className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner" /></div>
                    <DialogFooter><Button type="submit" className="w-full h-14 rounded-2xl font-black text-base uppercase tracking-widest shadow-xl mt-4 active:scale-95 transition-all bg-primary text-white">Save Changes</Button></DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function BRSClient() {
  const { 
    bankDetails, 
    bankStatementTransactions, 
    cashBookEntries, 
    reconciliationEntries,
    addBankStatementUpload, 
    addBankDetail,
    addCashBookEntry, 
    addReconciliationEntry, 
    currentBranchId,
    deleteCashBookEntry,
    deleteBankStatementTransaction,
    currentUserRole,
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    safeNonAdminUsers,
    currentUserProfile,
  } = useData();
  
  const firestore = useFirestore();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = React.useState('upload');
  const [selectedBankId, setSelectedBankId] = React.useState('');
  const [newBankName, setNewBankName] = React.useState('');
  const [newAccountHolder, setNewAccountHolder] = React.useState('');
  const [newAccountNumber, setNewAccountNumber] = React.useState('');
  const [newIfsc, setNewIfsc] = React.useState('');
  const [statementOpeningBalance, setStatementOpeningBalance] = React.useState(0);
  const [statementEndingBalance, setStatementEndingBalance] = React.useState(0);
  const [statementFirstDate, setStatementFirstDate] = React.useState('');
  const [statementLastDate, setStatementLastDate] = React.useState('');
  const [startDate, setStartDate] = React.useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));
  
  const [stagingTarget, setStagingTarget] = React.useState<'bank' | 'cash'>('bank');
  const [stagedTransactions, setStagedTransactions] = React.useState<any[]>([]);
  const [uploadedFileUrl, setUploadedFileUrl] = React.useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = React.useState<string>('');
  const [isSaving, setIsSaving] = React.useState(false);

  const bankFileInputRef = React.useRef<HTMLInputElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);

  const [showCamera, setShowCamera] = React.useState(false);
  const [cameraMode, setCameraMode] = React.useState<'bank' | 'cash'>('bank');
  const [capturedProofs, setCapturedProofs] = React.useState<AdvanceProof[]>([]);

  const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
  const isAdmin = effectiveRole === 'admin';
  const isBranch = effectiveRole === 'branch';
  const canManageBRS = isAdmin || isBranch || hasPermission('canManageBRS', effectiveRole, currentUserProfile?.assignedDuties);

  const reconData = React.useMemo(() => {
    if (!startDate || !endDate) return null;
    const start = startOfDay(new Date(startDate));
    const end = endOfDay(new Date(endDate));

    const bankTxs = (bankStatementTransactions || []).filter(t => 
        isWithinInterval(new Date(t.transactionDate), { start, end })
    );
    const cashTxs = (cashBookEntries || []).filter(t => 
        isWithinInterval(new Date(t.entryDate), { start, end })
    );

    // Matching logic
    const matchedPairs: { bank: BankStatementTransaction, cash: CashBookEntry }[] = [];
    const unmatchedBank: BankStatementTransaction[] = [];
    const unmatchedCash: CashBookEntry[] = [];

    const tempCash = [...cashTxs];

    bankTxs.forEach(bt => {
        const cashIdx = tempCash.findIndex(ct => Math.abs(ct.amount) === Math.abs(bt.amount));
        if (cashIdx !== -1) {
            matchedPairs.push({ bank: bt, cash: tempCash[cashIdx] });
            tempCash.splice(cashIdx, 1);
        } else {
            unmatchedBank.push(bt);
        }
    });

    unmatchedCash.push(...tempCash);

    return { 
        bankTxs, 
        cashTxs, 
        unmatchedBank, 
        unmatchedCash,
        matchedPairs,
        bankBalance: bankTxs.reduce((sum, t) => sum + t.amount, 0),
        bookBalance: cashTxs.reduce((sum, t) => sum + t.amount, 0)
    };
  }, [bankStatementTransactions, cashBookEntries, startDate, endDate]);

  const handleAIClick = () => {
    const unmatchedBankText = (reconData?.unmatchedBank || []).map(b => ({
      date: format(new Date(b.transactionDate), 'dd/MM/yyyy'),
      particulars: b.description,
      amount: b.amount,
      ref: b.bankReferenceNumber
    }));

    const unmatchedCashText = (reconData?.unmatchedCash || []).map(c => ({
      date: format(new Date(c.entryDate), 'dd/MM/yyyy'),
      particulars: c.description,
      amount: c.amount,
      ref: c.internalReference
    }));

    const promptText = `I need you to audit and perform reconciliation analysis. Below are the lists of unmatched entries from our Bank Statement and Cash Book. Look for transactions that could be matches, noting slight differences in names, dates (usually within a 5-day window), or amounts.

### Bank Statement Unmatched:
\${JSON.stringify(unmatchedBankText, null, 2)}

### Cash Book (Office Ledger) Unmatched:
\${JSON.stringify(unmatchedCashText, null, 2)}

Please suggest potential matched pairs, explain why they match, and point out any discrepancies. Output the suggestion in a structured format with bold bullet points.`;

    window.dispatchEvent(new CustomEvent('open-ai-chat', { detail: { query: promptText } }));
  };

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const handleCameraOpen = async (mode: 'bank' | 'cash') => {
    if (isAdmin) return;
    if (mode === 'bank' && (!startDate || !endDate || !selectedBankId)) {
        toast({ variant: 'destructive', title: 'Context Required', description: 'Please select a bank and date range first.' });
        return;
    }
    setCameraMode(mode);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      setShowCamera(true);
      setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = stream; }, 100);
    } catch (error) {
      toast({ variant: 'destructive', title: 'Camera Error', description: 'Could not access camera.' });
    }
  };

  const handleCapture = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      const fileName = `${cameraMode}-capture-${Date.now()}.jpg`;

      if (activeTab === 'cashbook' && cameraMode === 'cash') {
        setCapturedProofs(prev => [...prev, { dataUrl, fileType: 'image/jpeg', fileName }]);
      } else {
        setStagingTarget(cameraMode);
        setUploadedFileUrl(dataUrl);
        setUploadedFileName(fileName);
        setStagedTransactions([{ id: uuidv4(), date: startDate || new Date().toISOString().split('T')[0], description: '', amount: 0, type: cameraMode === 'bank' ? 'Deposit' : 'Receipt' }]);
      }
      stopCamera();
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>, target: 'bank' | 'cash') => {
    if (isAdmin) return;
    const file = event.target.files?.[0];
    if (!file) return;
    if (target === 'cash' && (!startDate || !endDate)) {
        toast({ variant: 'destructive', title: 'Context Required', description: 'Please select the cash statement date range first.' });
        event.target.value = '';
        return;
    }
    setStagingTarget(target);
    setUploadedFileName(file.name);
    
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const workbook = XLSX.read(e.target?.result, { type: 'array', cellDates: true });
, 'i'));
                    if (inline?.[1]) return inline[1].trim();
                    if (label.test(cell)) {
                      const next = row.slice(index + 1).find((value: unknown) => String(value ?? '').trim() !== '');
                      if (next !== undefined) return String(next).trim();
                    }
                  }
                }
              }
              return '';
            };
            const toAmount = (value: unknown) => {
              const parsed = Number(String(value ?? '').replace(/[₹,$,\s]/g, '').replace(/\((.*)\)/, '-$1'));
              return Number.isFinite(parsed) ? parsed : 0;
            };
            const dateValue = (row: any) => {
              const raw = findValue(row, ['date','transactiondate','valuedate','postingdate']);
              if (!raw) return '';
              if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? '' : raw.toISOString().slice(0,10);
              if (typeof raw === 'number') {
                const serial = XLSX.SSF.parse_date_code(raw);
                return serial ? `${serial.y}-${String(serial.m).padStart(2, '0')}-${String(serial.d).padStart(2, '0')}` : '';
              }
              const text = String(raw).trim();
              const dayFirst = text.match(/^(\\d{1,2})[\\/.-](\\d{1,2})[\\/.-](\\d{2,4})$/);
              if (dayFirst) {
                const day = Number(dayFirst[1]), month = Number(dayFirst[2]), year = Number(dayFirst[3].length === 2 ? `20${dayFirst[3]}` : dayFirst[3]);
                const parsedDate = new Date(year, month - 1, day);
                return parsedDate.getFullYear() === year && parsedDate.getMonth() === month - 1 && parsedDate.getDate() === day ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : '';
              }
              const parsed = new Date(text);
              return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0,10);
            };
            const rows = jsonData.map((row: any) => {
              const credit = toAmount(findValue(row, ['credit','deposit','withdrawalcredit','cr']));
              const debit = toAmount(findValue(row, ['debit','withdrawal','dr']));
              const amountRaw = findValue(row, ['amount','transactionamount']);
              const signedAmount = credit ? Math.abs(credit) : debit ? -Math.abs(debit) : toAmount(amountRaw);
              const balance = findValue(row, ['balance','runningbalance','closingbalance','availablebalance']);
              return {
                row,
                date: dateValue(row),
                description: String(findValue(row, ['description','narration','particulars','details','transactiondetails']) || ''),
                ref: String(findValue(row, ['refno','referenceno','reference','chequeno','chqno','transactionid']) || ''),
                signedAmount,
                balance: balance === '' || balance === null ? null : toAmount(balance),
              };
            }).filter((row: any) => row.date && (row.description || row.signedAmount !== 0));
            if (!rows.length) throw new Error('Could not detect transaction date and amount columns. Use a statement with Date, Description/Narration, Debit/Credit or Amount, and optional Balance columns.');
            rows.sort((a: any, b: any) => a.date.localeCompare(b.date));
            const first = rows[0], last = rows[rows.length - 1];
            const opening = first.balance === null ? 0 : first.balance - first.signedAmount;
            const ending = last.balance === null ? opening + rows.reduce((sum: number, row: any) => sum + row.signedAmount, 0) : last.balance;
            setStatementFirstDate(first.date);
            setStatementLastDate(last.date);
            setStatementOpeningBalance(opening);
            setStatementEndingBalance(ending);
            setStartDate(first.date);
            setEndDate(last.date);
            if (target === 'bank') {
              const metadata = (aliases: string[], labels: RegExp[]) => {
                for (const row of jsonData.slice(0, 20)) {
                  const value = findValue(row, aliases);
                  if (value !== '' && value !== null && value !== undefined) return String(value).trim();
                }
                return statementMetadata(labels);
              };
              setNewBankName(metadata(['bankname','bank','nameofbank'], [/bank name/, /name of bank/]) || newBankName);
              setNewAccountHolder(metadata(['accountholder','accountholdername','customername','accountname'], [/account holder/, /customer name/, /account name/]) || newAccountHolder);
              setNewAccountNumber(metadata(['accountnumber','accountno','acno','acnumber'], [/account number/, /account no/, /a\\/c no/]) || newAccountNumber);
              setNewIfsc(metadata(['ifsc','ifsccode','ifsccodenumber'], [/ifsc(?: code)?/]) || newIfsc);
            }
            const transactions = rows.map((row: any) => ({
                id: uuidv4(),
                date: row.date,
                description: row.description,
                ref: row.ref || `${row.date}-${Math.abs(row.signedAmount).toFixed(2)}-${uuidv4().slice(0, 8)}`,
                amount: Math.abs(row.signedAmount),
                type: target === 'bank' ? (row.signedAmount >= 0 ? 'Deposit' : 'Withdrawal') : (row.signedAmount >= 0 ? 'Receipt' : 'Payment'),
                runningBalance: row.balance,
            }));
            setStagedTransactions(transactions);
        } catch (error: any) { toast({ variant: 'destructive', title: 'Statement Parsing Error', description: error?.message || 'Could not read this bank statement. Check its columns and file format.' }); }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleSaveStaged = async () => {
    if (isAdmin || stagedTransactions.length === 0) return;
    setIsSaving(true);
    try {
        if (stagingTarget === 'bank') {
            let bankId = selectedBankId;
            if (!bankId) {
              const normalizedAccountNumber = newAccountNumber.trim().replace(/\\s+/g, '');
              const duplicate = normalizedAccountNumber ? bankDetails.find(account => String(account.accountNumber || '').replace(/\\s+/g, '') === normalizedAccountNumber) : undefined;
              if (duplicate) {
                bankId = duplicate.id;
                setSelectedBankId(duplicate.id);
              } else {
                if (!newBankName.trim() || !newAccountHolder.trim() || !normalizedAccountNumber || !newIfsc.trim()) {
                  throw new Error('Enter the bank name, account holder, account number and IFSC to create a new statement-verified account.');
                }
                bankId = await addBankDetail({
                  bankName: newBankName.trim(), accountHolderName: newAccountHolder.trim(), accountNumber: normalizedAccountNumber, ifscCode: newIfsc.trim().toUpperCase(), accountType: 'Current',
                  openingBalance: statementOpeningBalance, isLocked: true, syncStatus: 'MANUAL_STATEMENT', provider: 'MANUAL', connectionStatus: 'Not Connected',
                  statementFirstEntryDate: statementFirstDate, statementLastEntryDate: statementLastDate, statementEndingBalance,
                  statementVerifiedAt: new Date().toISOString(), statementSourceFile: uploadedFileName || 'Bank statement',
                } as any);
                setSelectedBankId(bankId);
              }
            }
            const transactions = stagedTransactions.map(t => ({
                bankAccountId: bankId,
                transactionDate: new Date(t.date).toISOString(),
                description: t.description,
                bankReferenceNumber: t.ref || String(Math.random()),
                amount: t.type === 'Withdrawal' ? -Math.abs(t.amount) : Math.abs(t.amount),
                type: t.type as any,
                isMatched: false,
                reconciliationItemIds: [],
            }));
            await addBankStatementUpload({
                uploadDate: new Date().toISOString(), bankAccountId: bankId, fileName: uploadedFileName || 'Manual Upload', fileType: uploadedFileName?.toLowerCase().endsWith('.csv') ? 'text/csv' : 'application/xlsx',
                fileReference: uploadedFileUrl || '', periodStartDate: new Date(statementFirstDate || startDate).toISOString(), periodEndDate: new Date(statementLastDate || endDate).toISOString(), startingBalance: statementOpeningBalance, endingBalance: statementEndingBalance,
                status: 'Processed'
            }, transactions);

            const existingCashRefs = new Set((cashBookEntries || []).map(entry => entry.internalReference).filter(Boolean));
            const journalVouchers = getStoredJournalVouchers();
            const dayBookEntries = getStoredDayBook();
            const bankName = bankDetails.find(bank => bank.id === bankId)?.bankName || newBankName || 'Imported Bank Account';
            const preparedBy = currentUserProfile?.displayName || 'AI Accounts Import';
            const newJournalVouchers: JournalVoucher[] = [];
            const newDayBookEntries: DayBookEntry[] = [];

            for (const transaction of transactions) {
                const reference = transaction.bankReferenceNumber;
                const automationReference = `AI-BANK:${reference}`;
                if (existingCashRefs.has(automationReference)) continue;
                const isDeposit = transaction.amount >= 0;
                const amount = Math.abs(transaction.amount);
                const accountHead = classifyBankNarration(transaction.description, isDeposit);
                const voucherNumber = `AI-${transaction.transactionDate.slice(0, 10).replace(/-/g, '')}-${reference.slice(-6)}`;
                const bankEntry = {
                    id: uuidv4(),
                    accountId: bankId,
                    accountName: bankName,
                    accountCode: bankId,
                    debit: isDeposit ? amount : 0,
                    credit: isDeposit ? 0 : amount,
                    particulars: transaction.description,
                };
                const counterpartEntry = {
                    id: uuidv4(),
                    accountId: `ai-${accountHead.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
                    accountName: accountHead,
                    accountCode: 'AI-AUTO',
                    debit: isDeposit ? 0 : amount,
                    credit: isDeposit ? amount : 0,
                    particulars: transaction.description,
                };
                newJournalVouchers.push({
                    id: uuidv4(), voucherNumber, date: transaction.transactionDate.slice(0, 10),
                    referenceNumber: reference, narration: `[AI Accounts] ${transaction.description}`,
                    entries: [bankEntry, counterpartEntry], totalDebit: amount, totalCredit: amount,
                    status: 'Draft', preparedBy, branchId: currentBranchId || undefined, createdAt: new Date().toISOString(),
                });
                newDayBookEntries.push({
                    id: uuidv4(), date: transaction.transactionDate.slice(0, 10), time: new Date().toISOString().slice(11, 19),
                    voucherNumber, voucherNo: voucherNumber, voucherType: isDeposit ? 'Receipt' : 'Payment', type: isDeposit ? 'Receipt' : 'Payment',
                    debitAccount: isDeposit ? bankName : accountHead, creditAccount: isDeposit ? accountHead : bankName,
                    accountHead, particulars: `[AI Accounts] ${transaction.description}`, paymentMode: 'Bank', chequeOrRefNo: reference,
                    amount, sourceType: 'manual', sourceId: transaction.bankReferenceNumber, branchId: currentBranchId || undefined,
                });
                await addCashBookEntry({
                    entryDate: transaction.transactionDate,
                    description: `[AI Accounts] ${transaction.description}`,
                    amount: transaction.amount,
                    entryType: isDeposit ? 'Receipt' : 'Payment',
                    internalReference: automationReference,
                    reconciliationItemIds: [], proofs: [],
                });
            }
            saveStoredJournalVouchers([...journalVouchers, ...newJournalVouchers]);
            saveStoredDayBook([...dayBookEntries, ...newDayBookEntries]);
        } else {
            for (const t of stagedTransactions) {
                await addCashBookEntry({
                    entryDate: new Date(t.date).toISOString(), description: t.description, amount: t.type === 'Payment' ? -Math.abs(t.amount) : Math.abs(t.amount),
                    entryType: t.type as any, internalReference: t.ref || '', reconciliationItemIds: [],
                    proofs: []
                });
            }
        }
        toast({ title: 'Saved & Accounted', description: stagingTarget === 'bank' ? 'Statement imported. A new account is created and locked when no account was selected; statement first/last entries set the period and balances.' : 'Records committed to the ledger.' });
        setStagedTransactions([]); setUploadedFileUrl(null);
    } catch (error) { toast({ variant: 'destructive', title: 'Save Failed' }); } finally { setIsSaving(false); }
  };

  const handleAddSingleCashEntry = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isAdmin) return;
    const formData = new FormData(e.currentTarget);
    const date = formData.get('date') as string;
    const type = formData.get('type') as 'Receipt' | 'Payment';
    const amount = Number(formData.get('amount'));
    const description = formData.get('description') as string;
    const ref = formData.get('ref') as string;

    setIsSaving(true);
    try {
        await addCashBookEntry({
            entryDate: new Date(date).toISOString(),
            description,
            amount: type === 'Payment' ? -Math.abs(amount) : Math.abs(amount),
            entryType: type,
            internalReference: ref,
            proofs: capturedProofs,
            reconciliationItemIds: [],
        });
        toast({ title: 'Entry Saved', description: 'Office ledger record created.' });
        setCapturedProofs([]);
        (e.target as HTMLFormElement).reset();
    } catch (error) {
        toast({ variant: 'destructive', title: 'Save Failed' });
    } finally {
        setIsSaving(false);
    }
  };

  const addStagedRow = () => !isAdmin && setStagedTransactions(prev => [...prev, { id: uuidv4(), date: endDate || new Date().toISOString().split('T')[0], description: '', amount: 0, type: stagingTarget === 'bank' ? 'Deposit' : 'Receipt' }]);
  const removeStagedRow = (id: string) => !isAdmin && setStagedTransactions(prev => prev.filter(t => t.id !== id));
  const updateStagedRow = (id: string, field: string, value: any) => !isAdmin && setStagedTransactions(prev => prev.map(t => { if (t.id === id) { if (field === 'amount') return { ...t, [field]: Number(value) || 0 }; return { ...t, [field]: value }; } return t; }));

  return (
    <div className="space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto text-slate-900">
      {showCamera && (
          <div className="fixed inset-0 bg-black/80 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
              <div className="bg-background p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl">
                  <div className="flex justify-between items-center text-slate-900">
                      <h3 className="text-xl font-black tracking-tight">Lens Capture</h3>
                      <Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full"><X className="h-5 w-5" /></Button>
                  </div>
                  <video ref={videoRef} className="w-full aspect-video rounded-2xl bg-black" autoPlay muted playsInline />
                  <div className="flex gap-3 pt-2">
                      <Button className="flex-1 h-12 rounded-2xl font-bold" onClick={handleCapture}>Snap Document</Button>
                      <Button className="flex-1 h-12 rounded-2xl font-bold" variant="outline" onClick={stopCamera}>Cancel</Button>
                  </div>
              </div>
          </div>
      )}

      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
        <div className="space-y-1 text-slate-900">
            <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                <Scale className="h-3 w-3" />
                Audit & Compliance
            </div>
            <h1 className="text-4xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900">
                {isAdmin ? "Audit Hub (BRS)" : "Reconciliation Center"}
            </h1>
            <p className="text-muted-foreground font-medium text-lg">Bank Statement Reconciliation & Digital Cash Book Hub.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-[2.5rem] border shadow-xl text-slate-900">
            {isAdmin && (
                <div className="grid gap-1.5 px-2">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Branch Focus</Label>
                    <Select value={selectedUserIdForAdmin || 'all-users'} onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}>
                        <SelectTrigger className="w-[200px] border-none bg-muted/50 rounded-2xl font-bold h-10 text-slate-900">
                            <SelectValue placeholder="All Branches" />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl shadow-2xl border-primary/10">
                            <SelectItem value="all-users" className="font-bold text-primary italic">Global Consolidated</SelectItem>
                            {safeNonAdminUsers.map(user => (
                                <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            )}
            <div className="grid gap-1.5 px-2 border-l">
                <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Account Selector</Label>
                <Select value={selectedBankId} onValueChange={setSelectedBankId}>
                    <SelectTrigger className="w-[220px] border-none bg-muted/50 rounded-2xl font-bold h-10 text-slate-900"><SelectValue placeholder="New account from statement or select bank" /></SelectTrigger>
                    <SelectContent className="rounded-2xl shadow-2xl">{bankDetails.map(b => <SelectItem key={b.id} value={b.id}>{b.bankName}</SelectItem>)}</SelectContent>
                </Select>
            </div>
            {!selectedBankId && (
              <div className="grid w-full grid-cols-1 gap-3 border-t pt-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="grid gap-1"><Label className="text-[10px] font-black uppercase tracking-widest">Bank Name</Label><Input value={newBankName} onChange={e => setNewBankName(e.target.value)} placeholder="e.g. HDFC Bank" className="h-10 rounded-xl" /></div>
                <div className="grid gap-1"><Label className="text-[10px] font-black uppercase tracking-widest">Account Holder</Label><Input value={newAccountHolder} onChange={e => setNewAccountHolder(e.target.value)} placeholder="School / Trust name" className="h-10 rounded-xl" /></div>
                <div className="grid gap-1"><Label className="text-[10px] font-black uppercase tracking-widest">Account Number</Label><Input value={newAccountNumber} onChange={e => setNewAccountNumber(e.target.value)} placeholder="Account number" className="h-10 rounded-xl" /></div>
                <div className="grid gap-1"><Label className="text-[10px] font-black uppercase tracking-widest">IFSC</Label><Input value={newIfsc} onChange={e => setNewIfsc(e.target.value.toUpperCase())} placeholder="e.g. HDFC0001234" className="h-10 rounded-xl uppercase" /></div>
                <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-4">Leave Account Selector empty to create a new bank account. Details detected in the statement will prefill these fields; confirm any missing details. The account will be locked after import.</p>
              </div>
            )}
            <div className="grid gap-1.5 px-2 border-l">
                <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Period Range</Label>
                <div className="flex items-center gap-2">
                    <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-32 border-none bg-muted/50 rounded-xl h-9 text-xs font-bold shadow-inner" />
                    <span className="text-muted-foreground text-xs font-black">TO</span>
                    <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-32 border-none bg-muted/50 rounded-xl h-9 text-xs font-bold shadow-inner" />
                </div>
            </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-slate-900">
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-gradient-to-br from-primary/5 to-white">
            <CardHeader className="pb-2">
                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary/70 flex items-center gap-2">
                    <TrendingUp className="h-3 w-3" />
                    Statement Position
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-3xl font-black tracking-tighter text-slate-900">{currencyFormatter.format(reconData?.bankBalance || 0)}</div>
                <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Net Bank Inflow/Outflow</p>
            </CardContent>
        </Card>
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-gradient-to-br from-indigo-50 to-white">
            <CardHeader className="pb-2">
                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-indigo-700 flex items-center gap-2">
                    <FileText className="h-3 w-3" />
                    Office Book Value
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-3xl font-black tracking-tighter text-indigo-900">{currencyFormatter.format(reconData?.bookBalance || 0)}</div>
                <p className="text-[10px] font-bold text-indigo-700/60 mt-1 uppercase">Internal Ledger Net Value</p>
            </CardContent>
        </Card>
        <Card className={cn("rounded-[2.5rem] border-none shadow-xl transition-all duration-500", (reconData?.bankBalance || 0) === (reconData?.bookBalance || 0) ? "bg-green-500 text-white" : "bg-destructive text-white")}>
            <CardHeader className="pb-2">
                <CardTitle className="text-[10px] font-black uppercase tracking-widest opacity-70 flex items-center gap-2">
                    <ShieldCheck className="h-3 w-3" />
                    Reconciliation Status
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-3xl font-black tracking-tighter">{currencyFormatter.format((reconData?.bankBalance || 0) - (reconData?.bookBalance || 0))}</div>
                <p className="text-[10px] font-bold opacity-70 mt-1 uppercase">{(reconData?.bankBalance || 0) === (reconData?.bookBalance || 0) ? 'Fully Reconciled' : 'Discrepancy'}</p>
            </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-4">
        <div className="w-full overflow-x-auto no-scrollbar py-1">
          <TabsList className="h-13 w-full bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-1.5 backdrop-blur-md shadow-sm">
            {[
              { id: 'upload', label: 'Import Flow', icon: Upload },
              { id: 'cashbook', label: 'Office Ledger', icon: FileText },
              { id: 'reconcile', label: 'Audit Match', icon: Scale },
              { id: 'history', label: 'Past Audits', icon: History },
            ].map((tab) => {
              const TabIcon = tab.icon;
              return (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  className={cn(
                    "flex-1 min-w-[125px] flex items-center justify-center gap-2.5 h-10 md:h-11 px-4 rounded-xl text-xs md:text-sm font-black transition-all shrink-0 sm:shrink",
                    "data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-md"
                  )}
                >
                  <div className={cn(
                    "h-7 w-7 rounded-lg flex items-center justify-center transition-all",
                    activeTab === tab.id ? "bg-primary text-white" : "bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                  )}>
                    <TabIcon className="h-4 w-4 md:h-4.5 md:w-4.5" />
                  </div>
                  <span>{tab.label}</span>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>

        <TabsContent value="upload" className="m-0 focus-visible:ring-0">
          {stagedTransactions.length === 0 ? (
                <Card className="rounded-[3rem] border-none shadow-xl overflow-hidden group text-slate-900">
                    <div className="p-1 bg-gradient-to-br from-primary via-primary/80 to-accent animate-animated-gradient" />
                    <CardHeader className="text-center pt-12 text-slate-900">
                        <CardTitle className="text-3xl font-black tracking-tight">Import Workspace</CardTitle>
                        <CardDescription className="text-lg font-medium text-slate-600">Capture bank statement activity or office ledger logs via Excel or Photo Scan.</CardDescription>
                    </CardHeader>
                    <CardContent className="py-16">
                        <div className="flex flex-col items-center justify-center gap-8 text-slate-900">
                            <div className="flex gap-12 text-slate-900">
                                <div className="flex flex-col items-center gap-4">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-primary">Target: Bank Statement</Label>
                                    <div className="h-24 w-24 rounded-2xl bg-muted/50 border-2 border-dashed flex items-center justify-center text-muted-foreground group-hover:scale-110 transition-transform shadow-inner">
                                        <FileUp className="w-8 h-8" />
                                    </div>
                                    {canManageBRS && (
                                        <div className="flex gap-2">
                                            <Button size="sm" variant="outline" className="rounded-xl h-9 hover:bg-primary/10 hover:border-primary/50" asChild disabled={isAdmin}>
                                                <label className="cursor-pointer">
                                                    <Input type="file" className="hidden" accept=".csv,.xlsx" onChange={(e) => handleFileUpload(e, 'bank')} />
                                                    File
                                                </label>
                                            </Button>
                                            <Button size="sm" variant="outline" className="rounded-xl h-9 hover:bg-primary/10 hover:border-primary/50" onClick={() => handleCameraOpen('bank')} disabled={isAdmin}><Camera className="h-4 w-4" /></Button>
                                        </div>
                                    )}
                                </div>
                                <div className="h-24 w-px bg-muted self-center" />
                                <div className="flex flex-col items-center gap-4 text-slate-900">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-indigo-600">Target: Office Ledger</Label>
                                    <div className="h-24 w-24 rounded-2xl bg-indigo-50/50 border-2 border-dashed border-indigo-200 flex items-center justify-center text-indigo-400 shadow-inner group-hover:bg-indigo-100 transition-colors"><FileText className="w-8 h-8" /></div>
                                    {canManageBRS && (
                                        <div className="flex gap-2">
                                            <Button size="sm" variant="outline" className="rounded-xl h-9 border-indigo-200 text-indigo-600 hover:bg-indigo-100 hover:border-indigo-400" asChild disabled={isAdmin}>
                                                <label className="cursor-pointer">
                                                    <Input type="file" className="hidden" accept=".csv,.xlsx" onChange={(e) => handleFileUpload(e, 'cash')} />
                                                    File
                                                </label>
                                            </Button>
                                            <Button size="sm" variant="outline" className="rounded-xl h-9 border-indigo-200 text-indigo-600 hover:bg-indigo-100 hover:border-indigo-400" onClick={() => handleCameraOpen('cash')} disabled={isAdmin}><Camera className="h-4 w-4" /></Button>
                                        </div>
                                    )}
                                </div>
                            </div>
                            {(!selectedBankId || !startDate || !endDate) && (
                                <p className="text-xs font-black uppercase tracking-[0.2em] text-primary bg-primary/10 px-4 py-2 rounded-full border border-primary/20 flex items-center gap-2">
                                    <AlertCircle className="w-4 h-4" /> 
                                    {selectedBankId ? "Statement period will be read from the file" : "No bank selected: a new locked account will be created from the statement"}
                                </p>
                            )}
                        </div>
                    </CardContent>
                </Card>
            ) : (
                <Card className="rounded-3xl border-none shadow-2xl flex flex-col h-[700px] mx-auto max-w-5xl w-full text-slate-900">
                    <CardHeader className="py-6 border-b flex-row items-center justify-between text-slate-900">
                        <div>
                            <CardTitle className="text-xl font-black">
                                {stagingTarget === 'bank' ? 'Bank Import Review' : 'Office Ledger Import'}
                            </CardTitle>
                            <CardDescription className="text-sm font-medium">Verify imported data before committing. Bank imports automatically create AI-classified draft vouchers, day-book entries, and matching cash-book records.</CardDescription>
                            {stagingTarget === 'bank' && <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4"><div className="rounded-xl bg-muted/50 p-3"><span className="block text-muted-foreground">First entry</span><strong>{statementFirstDate || '—'}</strong></div><div className="rounded-xl bg-muted/50 p-3"><span className="block text-muted-foreground">Last entry</span><strong>{statementLastDate || '—'}</strong></div><div className="rounded-xl bg-muted/50 p-3"><span className="block text-muted-foreground">Opening balance (derived)</span><strong>{currencyFormatter.format(statementOpeningBalance)}</strong></div><div className="rounded-xl bg-muted/50 p-3"><span className="block text-muted-foreground">Ending balance</span><strong>{currencyFormatter.format(statementEndingBalance)}</strong></div></div>}
                        </div>
                        {!isAdmin && canManageBRS && (
                            <Button size="sm" className="rounded-xl font-black text-[10px] uppercase shadow-lg" onClick={addStagedRow}><Plus className="h-4 w-4 mr-2"/> Add Row</Button>
                        )}
                    </CardHeader>
                    <CardContent className="p-0 flex-1 overflow-auto no-scrollbar">
                        <Table>
                            <TableHeader className="sticky top-0 bg-white/80 backdrop-blur-md z-10 shadow-sm text-slate-900">
                                <TableRow className="border-none text-slate-900">
                                    <TableHead className="w-32 text-[10px] font-black uppercase text-muted-foreground pl-6">Date</TableHead>
                                    <TableHead className="text-[10px] font-black uppercase text-muted-foreground">Particulars</TableHead>
                                    <TableHead className="w-28 text-[10px] font-black uppercase text-muted-foreground">Type</TableHead>
                                    <TableHead className="w-32 text-right text-[10px] font-black uppercase text-muted-foreground pr-6">Amount</TableHead>
                                    {!isAdmin && <TableHead className="w-10"></TableHead>}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {stagedTransactions.map((t) => (
                                    <TableRow key={t.id} className="hover:bg-primary/5 border-muted/50 transition-colors text-slate-900">
                                        <TableCell className="p-2 pl-6"><Input type="date" value={t.date} onChange={e => updateStagedRow(t.id, 'date', e.target.value)} className="h-9 rounded-xl border-none bg-muted/50 font-bold text-xs shadow-inner text-slate-900" disabled={isAdmin}/></TableCell>
                                        <TableCell className="p-2"><Input value={t.description} onChange={e => updateStagedRow(t.id, 'description', e.target.value)} placeholder="Entry details..." className="h-9 rounded-xl border-none bg-muted/50 font-bold text-xs shadow-inner text-slate-900" disabled={isAdmin}/></TableCell>
                                        <TableCell className="p-2">
                                            <Select value={t.type} onValueChange={v => updateStagedRow(t.id, 'type', v)} disabled={isAdmin}>
                                                <SelectTrigger className="h-9 rounded-xl border-none bg-muted/50 font-bold text-xs shadow-inner text-slate-900"><SelectValue /></SelectTrigger>
                                                <SelectContent className="rounded-2xl shadow-2xl">
                                                    {stagingTarget === 'bank' ? (
                                                        <><SelectItem value="Deposit" className="font-bold">Deposit</SelectItem><SelectItem value="Withdrawal" className="font-bold">Withdrawal</SelectItem></>
                                                    ) : (
                                                        <><SelectItem value="Receipt" className="font-bold">Receipt</SelectItem><SelectItem value="Payment" className="font-bold">Payment</SelectItem></>
                                                    )}
                                                </SelectContent>
                                            </Select>
                                        </TableCell>
                                        <TableCell className="p-2 pr-6"><Input type="number" value={t.amount} onChange={e => updateStagedRow(t.id, 'amount', e.target.value)} className="h-9 rounded-xl border-none bg-muted/50 font-black text-right text-xs shadow-inner text-slate-900" disabled={isAdmin}/></TableCell>
                                        {!isAdmin && <TableCell className="p-2"><Button variant="ghost" size="icon" onClick={() => removeStagedRow(t.id)} className="h-8 w-8 text-destructive rounded-full hover:bg-destructive/10"><Trash2 className="h-4 w-4"/></Button></TableCell>}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                    {!isAdmin && (
                        <CardFooter className="py-6 border-t justify-end gap-3 bg-muted/5">
                            <Button variant="ghost" className="rounded-2xl px-8 font-bold" onClick={() => { setStagedTransactions([]); setUploadedFileUrl(null); }}>Discard</Button>
                            <Button size="lg" className="rounded-2xl px-10 font-black text-sm uppercase tracking-widest shadow-xl active:scale-95 transition-all bg-primary text-white" onClick={handleSaveStaged} disabled={isSaving || stagedTransactions.length === 0}>
                                {isSaving ? <Loader2 className="h-5 w-5 animate-spin mr-2"/> : <Save className="h-5 w-5 mr-2" />}
                                Commit to {stagingTarget === 'bank' ? 'Bank' : 'Ledger'}
                            </Button>
                        </CardFooter>
                    )}
                </Card>
            )}
        </TabsContent>

        <TabsContent value="cashbook" className="m-0 focus-visible:ring-0">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-slate-900">
                {!isAdmin && (
                    <Card className="md:col-span-1 rounded-[2.5rem] shadow-xl border-none overflow-hidden h-fit bg-white/50 backdrop-blur-sm text-slate-900">
                        <CardHeader className="bg-primary/5 text-slate-900 border-b">
                            <CardTitle className="text-xl font-black">Office Entry Wizard</CardTitle>
                            <CardDescription className="text-sm font-medium">Record internal office ledger entries manually.</CardDescription>
                        </CardHeader>
                        <CardContent className="pt-8 space-y-5">
                            <form onSubmit={handleAddSingleCashEntry} className="space-y-5">
                                <div className="grid gap-2"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Entry Date</Label><Input type="date" name="date" required defaultValue={new Date().toISOString().split('T')[0]} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900" /></div>
                                <div className="grid gap-2"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Type</Label><Select name="type" defaultValue="Receipt"><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900"><SelectValue /></SelectTrigger><SelectContent className="rounded-2xl shadow-2xl text-slate-900"><SelectItem value="Receipt" className="font-bold">Receipt (+)</SelectItem><SelectItem value="Payment" className="font-bold">Payment (-)</SelectItem></SelectContent></Select></div>
                                <div className="grid gap-2"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Amount (INR)</Label><Input type="number" name="amount" required step="0.01" className="h-11 rounded-2xl bg-primary/5 border-none font-black text-lg text-primary shadow-inner" /></div>
                                <div className="grid gap-2"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Particulars</Label><Input name="description" required placeholder="Nature of transaction..." className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900" /></div>
                                <div className="grid gap-2"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Ref ID</Label><Input name="ref" placeholder="Voucher / Log No." className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner text-slate-900" /></div>
                                
                                <Button type="submit" className="w-full h-14 rounded-2xl font-black text-base uppercase tracking-widest shadow-xl mt-4 active:scale-95 transition-all bg-primary text-white" disabled={isSaving}>
                                    {isSaving ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : null}
                                    Record Entry
                                </Button>
                            </form>
                        </CardContent>
                    </Card>
                )}

                <div className={cn("space-y-6", isAdmin ? "md:col-span-3" : "md:col-span-2")}>
                    <Card className="rounded-[2.5rem] shadow-xl border-none overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
                        <CardHeader className="bg-slate-900 text-white flex-row items-center justify-between py-8 px-8">
                            <div>
                                <CardTitle className="text-2xl font-black tracking-tight">Institutional Cash Book</CardTitle>
                                <CardDescription className="text-white/60 font-medium">Internal digital ledger movements.</CardDescription>
                            </div>
                        </CardHeader>
                        <CardContent className="p-0">
                            <Table>
                                <TableHeader className="bg-muted/50 border-none text-slate-900">
                                    <TableRow className="border-none">
                                        <TableHead className="text-[10px] font-black uppercase text-muted-foreground pl-8 py-4">Date</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase text-muted-foreground">Particulars</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase text-muted-foreground">Voucher Ref</TableHead>
                                        <TableHead className="text-right text-[10px] font-black uppercase text-muted-foreground">Value</TableHead>
                                        {!isAdmin && <TableHead className="text-right text-[10px] font-black uppercase text-muted-foreground pr-8 w-24">Action</TableHead>}
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {reconData?.cashTxs.map(tx => (
                                        <TableRow key={tx.id} className="border-muted/50 hover:bg-primary/5 transition-colors text-slate-900">
                                            <TableCell className="font-bold text-xs pl-8">{format(new Date(tx.entryDate), 'dd MMM yyyy')}</TableCell>
                                            <TableCell className="font-bold text-sm text-slate-700 uppercase tracking-tight">{tx.description}</TableCell>
                                            <TableCell className="font-mono text-[10px] font-black uppercase text-primary/60">{tx.internalReference}</TableCell>
                                            <TableCell className={cn("text-right font-black text-sm", tx.amount > 0 ? "text-green-600" : "text-destructive")}>
                                                {currencyFormatter.format(tx.amount)}
                                            </TableCell>
                                            {!isAdmin && (
                                                <TableCell className="text-right pr-8">
                                                    <div className="flex items-center justify-end gap-1">
                                                        <EditCashBookDialog entry={tx} />
                                                        {canManageBRS && (
                                                            <AlertDialog>
                                                                <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4"/></Button></AlertDialogTrigger>
                                                                <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl">
                                                                    <AlertDialogHeader><AlertDialogTitle className="text-xl font-black text-slate-900">Delete Office Entry?</AlertDialogTitle><AlertDialogDescription>This removes the manual entry from the ledger.</AlertDialogDescription></AlertDialogHeader>
                                                                    <AlertDialogFooter><AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel><AlertDialogAction onClick={() => deleteCashBookEntry(tx.id)} className="rounded-2xl font-bold bg-destructive text-white shadow-lg">Confirm Delete</AlertDialogAction></AlertDialogFooter>
                                                                </AlertDialogContent>
                                                            </AlertDialog>
                                                        )}
                                                    </div>
                                                </TableCell>
                                            )}
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </TabsContent>

        <TabsContent value="reconcile" className="m-0 focus-visible:ring-0">
          <div className="space-y-10 text-slate-900">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white dark:bg-slate-900 p-6 rounded-3xl border shadow-md gap-4">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary animate-pulse" /> AI Match Suggester
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">Let Gemini analyze unmatched cash book rows against bank statement entries to suggest reconciliations.</p>
              </div>
              <Button 
                variant="default" 
                onClick={handleAIClick} 
                className="rounded-xl h-10 font-black uppercase tracking-wider text-[10px] bg-primary text-white hover:bg-primary/95 flex items-center gap-2 shrink-0 shadow-lg"
                disabled={!reconData?.unmatchedBank.length && !reconData?.unmatchedCash.length}
              >
                <Sparkles className="h-3.5 w-3.5" /> Suggest Matches
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-slate-900">
              <Card className="rounded-[2.5rem] shadow-xl border-none overflow-hidden text-slate-900 bg-white/50 backdrop-blur-sm">
                <CardHeader className="bg-primary text-white py-6 px-8">
                  <div className="flex items-center justify-between"><CardTitle className="text-xl font-black tracking-tight uppercase">Bank Unmatched</CardTitle><Badge className="bg-white/20 border-none text-white font-black px-3 h-6">{reconData?.unmatchedBank.length || 0} ITEMS</Badge></div>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-muted/50"><TableRow className="border-none"><TableHead className="pl-8 text-[10px] font-black uppercase py-4">Date</TableHead><TableHead className="text-[10px] font-black uppercase">Particulars</TableHead><TableHead className="text-right text-[10px] font-black uppercase pr-8">Amount</TableHead>{!isAdmin && <TableHead className="w-10"></TableHead>}</TableRow></TableHeader>
                    <TableBody>{reconData?.unmatchedBank.map(bt => (
                        <TableRow key={bt.id} className="bg-amber-50/30 hover:bg-primary/5 border-amber-100/50 transition-colors text-slate-900">
                            <TableCell className="pl-8 font-bold text-xs">{format(new Date(bt.transactionDate), 'dd/MM/yy')}</TableCell>
                            <TableCell className="font-bold text-xs text-amber-900 uppercase tracking-tight">{bt.description}</TableCell>
                            <TableCell className="text-right font-black text-xs text-primary pr-8">{currencyFormatter.format(bt.amount)}</TableCell>
                            {!isAdmin && (
                                <TableCell className="pr-4">
                                    <div className="flex items-center justify-end gap-1">
                                        <EditBankTransactionDialog transaction={bt} />
                                        {canManageBRS && (
                                            <AlertDialog>
                                                <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7 rounded-full text-destructive hover:bg-destructive/10"><Trash2 className="h-3.5 w-3.5"/></Button></AlertDialogTrigger>
                                                <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl">
                                                    <AlertDialogHeader><AlertDialogTitle className="text-xl font-black text-slate-900">Delete Statement Record?</AlertDialogTitle><AlertDialogDescription>This will remove the uploaded bank record.</AlertDialogDescription></AlertDialogHeader>
                                                    <AlertDialogFooter><AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel><AlertDialogAction onClick={() => deleteBankStatementTransaction(bt.id)} className="rounded-2xl font-bold bg-destructive text-white shadow-lg">Confirm Delete</AlertDialogAction></AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        )}
                                    </div>
                                </TableCell>
                            )}
                        </TableRow>
                    ))}</TableBody>
                  </Table>
                </CardContent>
              </Card>
              <Card className="rounded-[2.5rem] shadow-xl border-none overflow-hidden text-slate-900 bg-white/50 backdrop-blur-sm">
                <CardHeader className="bg-slate-900 text-white py-6 px-8">
                  <div className="flex items-center justify-between"><CardTitle className="text-xl font-black tracking-tight uppercase">Office Unmatched</CardTitle><Badge className="bg-white/20 border-none text-white font-black px-3 h-6">{reconData?.unmatchedCash.length || 0} ITEMS</Badge></div>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-muted/50"><TableRow className="border-none"><TableHead className="pl-8 text-[10px] font-black uppercase py-4">Date</TableHead><TableHead className="text-[10px] font-black uppercase">Particulars</TableHead><TableHead className="text-right text-[10px] font-black uppercase pr-8">Amount</TableHead>{!isAdmin && <TableHead className="w-10"></TableHead>}</TableRow></TableHeader>
                    <TableBody>{reconData?.unmatchedCash.map(ct => (
                        <TableRow key={ct.id} className="bg-amber-50/30 hover:bg-primary/5 border-amber-100/50 transition-colors text-slate-900">
                            <TableCell className="pl-8 font-bold text-xs">{format(new Date(ct.entryDate), 'dd/MM/yy')}</TableCell>
                            <TableCell className="font-bold text-xs text-amber-900 uppercase tracking-tight">{ct.description}</TableCell>
                            <TableCell className="text-right font-black text-xs text-slate-900 pr-8">{currencyFormatter.format(ct.amount)}</TableCell>
                            {!isAdmin && (
                                <TableCell className="pr-4">
                                    <div className="flex items-center justify-end gap-1">
                                        <EditCashBookDialog entry={ct} />
                                        {canManageBRS && (
                                            <AlertDialog>
                                                <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7 rounded-full text-destructive hover:bg-destructive/10"><Trash2 className="h-3.5 w-3.5"/></Button></AlertDialogTrigger>
                                                <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl">
                                                    <AlertDialogHeader><AlertDialogTitle className="text-xl font-black text-slate-900">Delete Office Entry?</AlertDialogTitle><AlertDialogDescription>This will remove the manual ledger entry.</AlertDialogDescription></AlertDialogHeader>
                                                    <AlertDialogFooter><AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel><AlertDialogAction onClick={() => deleteCashBookEntry(ct.id)} className="rounded-2xl font-bold bg-destructive text-white shadow-lg">Confirm Delete</AlertDialogAction></AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        )}
                                    </div>
                                </TableCell>
                            )}
                        </TableRow>
                    ))}</TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>

            <Card className="rounded-[2.5rem] shadow-xl border-none overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
                <CardHeader className="bg-indigo-600 text-white py-6 px-8 flex flex-row items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Handshake className="h-6 w-6" />
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Audit Confirmation: Matched Entries</CardTitle>
                            <CardDescription className="text-white/60 font-medium">Automatic system matching based on transaction value.</CardDescription>
                        </div>
                    </div>
                    <Badge variant="secondary" className="bg-white/20 border-none text-white font-black px-3 h-6">{reconData?.matchedPairs.length || 0} PAIRS</Badge>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-muted/50">
                            <TableRow className="border-none text-slate-900">
                                <TableHead className="pl-8 text-[10px] font-black uppercase py-4">Match Evidence</TableHead>
                                <TableHead className="text-[10px] font-black uppercase">Bank Particulars</TableHead>
                                <TableHead className="text-[10px] font-black uppercase">Office Particulars</TableHead>
                                <TableHead className="text-right pr-8 text-[10px] font-black uppercase">Settled Value</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {reconData?.matchedPairs.map((pair, idx) => (
                                <TableRow key={idx} className="border-muted/50 hover:bg-green-50/20 transition-all text-slate-900">
                                    <TableCell className="pl-8 py-4">
                                        <Badge variant="outline" className="bg-green-50 border-green-200 text-green-700 font-black text-[9px] uppercase px-3 h-6">AUTO MATCH</Badge>
                                    </TableCell>
                                    <TableCell>
                                        <div className="font-black text-xs uppercase tracking-tight text-slate-900">{pair.bank.description}</div>
                                        <div className="text-[9px] font-bold text-muted-foreground uppercase">{format(new Date(pair.bank.transactionDate), 'dd MMM yy')}</div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="font-black text-xs uppercase tracking-tight text-slate-900">{pair.cash.description}</div>
                                        <div className="text-[9px] font-bold text-muted-foreground uppercase">{format(new Date(pair.cash.entryDate), 'dd MMM yy')}</div>
                                    </TableCell>
                                    <TableCell className="text-right pr-8 font-black text-sm text-green-600">{currencyFormatter.format(Math.abs(pair.bank.amount))}</TableCell>
                                </TableRow>
                            ))}
                            {(!reconData?.matchedPairs || reconData.matchedPairs.length === 0) && (
                                <TableRow><TableCell colSpan={4} className="h-32 text-center text-muted-foreground italic">No automatic matches identified in this window.</TableCell></TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
            
            <Card className="rounded-[3rem] shadow-2xl border-2 border-primary/20 overflow-hidden bg-gradient-to-br from-primary/5 to-accent/5 text-slate-900">
                <CardHeader className="text-center py-12 text-slate-900">
                    <CardTitle className="text-3xl font-black tracking-tight">Audit Settlement Matrix</CardTitle>
                    <CardDescription className="text-base font-medium">Consolidated period summary.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-10 px-10">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-slate-900">
                        <div className="p-10 rounded-[2.5rem] bg-white dark:bg-slate-900 shadow-lg border-none text-center transform transition-all hover:scale-105 duration-500 text-slate-900"><Label className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground block mb-3">Statement End Value</Label><p className="text-4xl font-black tracking-tighter text-primary">{currencyFormatter.format(reconData?.bankBalance || 0)}</p></div>
                        <div className="p-10 rounded-[2.5rem] bg-white dark:bg-slate-900 shadow-lg border-none text-center transform transition-all hover:scale-105 duration-500 text-slate-900"><Label className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground block mb-3">Office Book Value</Label><p className="text-4xl font-black tracking-tighter text-slate-900 dark:text-white">{currencyFormatter.format(reconData?.bookBalance || 0)}</p></div>
                        <div className={cn("p-10 rounded-[2.5rem] shadow-2xl scale-110 border-none text-center transition-all duration-500", (reconData?.bankBalance || 0) === (reconData?.bookBalance || 0) ? "bg-green-600 text-white" : "bg-primary text-white shadow-primary/30")}>
                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-white/60 block mb-3">Audit Variance</Label>
                            <p className="text-4xl font-black tracking-tighter">{currencyFormatter.format((reconData?.bankBalance || 0) - (reconData?.bookBalance || 0))}</p>
                        </div>
                    </div>
                    {!isAdmin && canManageBRS && (
                        <div className="flex justify-center pt-6">
                            <Button size="lg" className="h-16 px-12 rounded-[2rem] font-black text-lg shadow-2xl active:scale-95 transition-all gap-3 bg-primary text-white" onClick={async () => {
                                if (!selectedBankId) {
                                    toast({ variant: 'destructive', title: 'Select Bank', description: 'Please select an institutional bank account before committing.' });
                                    return;
                                }
                                try {
                                    await addReconciliationEntry({
                                        bankStatementUploadId: selectedBankId,
                                        periodStartDate: startDate,
                                        periodEndDate: endDate,
                                        bankStatementStartingBalance: 0,
                                        bankStatementEndingBalance: reconData?.bankBalance || 0,
                                        cashBookStartingBalance: 0,
                                        cashBookEndingBalance: reconData?.bookBalance || 0,
                                        reconciliationDate: new Date().toISOString(),
                                        status: (reconData?.bankBalance || 0) === (reconData?.bookBalance || 0) ? 'Completed' : 'Draft'
                                    }, []);
                                    toast({ title: 'Audit Session Saved', description: 'Reconciliation log has been committed to history.' });
                                } catch (e: any) {
                                    toast({ variant: 'destructive', title: 'Commit Failed', description: e.message || 'Failed to save reconciliation log.' });
                                }
                            }}>
                                <ShieldCheck className="w-7 h-7" /> Commit Settlement Log
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="history" className="m-0 focus-visible:ring-0">
            <Card className="rounded-[3rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
                <CardHeader className="bg-muted/30 border-b py-8 px-8 text-slate-900">
                    <CardTitle className="text-2xl font-black tracking-tight">Audit Archive</CardTitle>
                    <CardDescription className="text-sm font-medium">Historical record of settlements.</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-muted/50 border-none text-slate-900">
                            <TableRow className="border-none text-slate-900">
                                <TableHead className="pl-8 text-[10px] font-black uppercase tracking-widest py-4">Audit Finalized</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Reconciliation Window</TableHead>
                                <TableHead className="text-right text-[10px] font-black uppercase tracking-widest">Net Discrepancy</TableHead>
                                <TableHead className="text-center text-[10px] font-black uppercase tracking-widest">Audit Status</TableHead>
                                <TableHead className="text-right text-[10px] font-black uppercase tracking-widest pr-8">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {(reconciliationEntries || []).map(re => (
                                <TableRow key={re.id} className="border-muted/50 hover:bg-primary/5 transition-all text-slate-900">
                                    <TableCell className="font-black text-xs pl-8">{format(new Date(re.reconciliationDate), 'dd/MM/yyyy')}</TableCell>
                                    <TableCell className="font-bold text-xs uppercase text-muted-foreground/80">{format(new Date(re.periodStartDate), 'MMM yy')} — {format(new Date(re.periodEndDate), 'MMM yy')}</TableCell>
                                    <TableCell className="text-right font-black text-sm text-primary">{currencyFormatter.format(re.bankStatementEndingBalance - re.cashBookEndingBalance)}</TableCell>
                                    <TableCell className="text-center"><Badge variant="outline" className="rounded-full font-black uppercase text-[9px] px-3 border-primary/20 text-primary bg-primary/5">{re.status}</Badge></TableCell>
                                    <TableCell className="text-right pr-8"><Button variant="ghost" size="sm" className="rounded-xl font-black text-[10px] uppercase text-primary hover:bg-primary/10 transition-all">Verify Report <ChevronRight className="ml-1 h-3 w-3"/></Button></TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
