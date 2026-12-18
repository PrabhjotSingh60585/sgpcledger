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
    Sparkles,
    Landmark,
    Zap,
    CheckCheck,
    Sliders,
    Lock,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  extractErpCandidates,
  matchBankTransaction,
  runBatchAutoReconciliation,
  BankReconciliationMatch,
  DEFAULT_SGPC_RECONCILIATION_RULES,
  ReconciliationRuleConfig,
  ErpReconciliationCandidate,
} from '@/lib/banking/auto-reconciliation-engine';
import { ReconciliationRulesTab } from './reconciliation-rules-tab';
import { getBranchReconciliationRules } from '@/lib/banking/reconciliation-rules-store';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import * as XLSX from 'xlsx';
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import Image from 'next/image';
import { v4 as uuidv4 } from 'uuid';
import type { AdvanceProof, BankStatementTransaction, CashBookEntry, JournalVoucher, DayBookEntry, AccountHead } from '@/lib/types';
import { getStoredAccounts, getStoredJournalVouchers, getStoredDayBook, saveStoredJournalVouchers, saveStoredDayBook } from '@/lib/accounts-store';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import { hasPermission } from '@/lib/permission-presets';
import { cn } from '@/lib/utils';
import { safeFormatDate } from '@/lib/safe-date';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { inrWholeFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


function extractBankStatementMetadata(workbook: XLSX.WorkBook, fileName: string, fallbackBranchName?: string) {
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rawRows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  let detectedBank = '';
  let detectedAccountNo = '';
  let detectedHolder = '';
  let detectedIfsc = '';

  const bankPatterns: [RegExp, string][] = [
    [/punjab\s*(&|and)\s*sind\s*bank|psb\b/i, 'Punjab & Sind Bank'],
    [/punjab\s*national\s*bank|pnb\b/i, 'Punjab National Bank'],
    [/state\s*bank\s*of\s*india|sbi\b/i, 'State Bank of India'],
    [/hdfc\s*bank|hdfc\b/i, 'HDFC Bank'],
    [/icici\s*bank|icici\b/i, 'ICICI Bank'],
    [/axis\s*bank|axis\b/i, 'Axis Bank'],
    [/bank\s*of\s*baroda|bob\b/i, 'Bank of Baroda'],
    [/canara\s*bank/i, 'Canara Bank'],
    [/union\s*bank\s*of\s*india|union\s*bank/i, 'Union Bank of India'],
    [/kotak\s*mahindra|kotak/i, 'Kotak Mahindra Bank'],
    [/indusind\s*bank/i, 'IndusInd Bank'],
    [/idbi\s*bank/i, 'IDBI Bank'],
    [/indian\s*bank/i, 'Indian Bank'],
    [/central\s*bank\s*of\s*india/i, 'Central Bank of India'],
    [/bank\s*of\s*india|boi\b/i, 'Bank of India'],
    [/yes\s*bank/i, 'Yes Bank'],
    [/federal\s*bank/i, 'Federal Bank'],
    [/uco\s*bank/i, 'UCO Bank'],
  ];

  const ifscBankMap: Record<string, string> = {
    PSIB: 'Punjab & Sind Bank',
    PUNB: 'Punjab National Bank',
    SBIN: 'State Bank of India',
    HDFC: 'HDFC Bank',
    ICIC: 'ICICI Bank',
    UTIB: 'Axis Bank',
    BARB: 'Bank of Baroda',
    CNRB: 'Canara Bank',
    UBIN: 'Union Bank of India',
    KKBK: 'Kotak Mahindra Bank',
    INDB: 'IndusInd Bank',
    IBKL: 'IDBI Bank',
    IDIB: 'Indian Bank',
    CBIN: 'Central Bank of India',
    BKID: 'Bank of India',
    YESB: 'Yes Bank',
    FDRL: 'Federal Bank',
    UCBA: 'UCO Bank',
  };

  const topRows = rawRows.slice(0, 35);
  for (const row of topRows) {
    if (!Array.isArray(row)) continue;
    const rowText = row.map(c => String(c ?? '').trim()).join(' | ');

    if (!detectedBank) {
      for (const [regex, name] of bankPatterns) {
        if (regex.test(rowText)) {
          detectedBank = name;
          break;
        }
      }
    }

    if (!detectedIfsc) {
      const ifscMatch = rowText.match(/\b([A-Z]{4}0[A-Z0-9]{6})\b/i);
      if (ifscMatch) {
        detectedIfsc = ifscMatch[1].toUpperCase();
        if (!detectedBank && ifscBankMap[detectedIfsc.slice(0, 4)]) {
          detectedBank = ifscBankMap[detectedIfsc.slice(0, 4)];
        }
      }
    }

    if (!detectedAccountNo) {
      const acctMatch = rowText.match(/(?:account\s*(?:no|num|number)?|a\/c\s*(?:no|num|number)?|acc\s*no|acct\s*no)[\s.:#-]*([0-9A-Z]{8,22})/i);
      if (acctMatch && !/date|ifsc|code/i.test(acctMatch[1])) {
        detectedAccountNo = acctMatch[1].trim();
      }
    }

    if (!detectedHolder) {
      const holderMatch = rowText.match(/(?:account\s*holder(?:\s*name)?|customer\s*name|name\s*of\s*account|a\/c\s*(?:holder|name)|holder\s*name|client\s*name)[\s.:#-]*([A-Za-z0-9\s&.,'-]{3,60})/i);
      if (holderMatch) {
        const candidate = holderMatch[1].replace(/\|.*$/, '').trim();
        if (candidate.length > 2 && !/balance|statement|account|number|date/i.test(candidate)) {
          detectedHolder = candidate;
        }
      }
    }
  }

  if (!detectedBank) {
    for (const [regex, name] of bankPatterns) {
      if (regex.test(fileName) || regex.test(sheetName)) {
        detectedBank = name;
        break;
      }
    }
  }

  if (!detectedAccountNo) {
    for (const row of topRows) {
      if (!Array.isArray(row)) continue;
      for (const cell of row) {
        const str = String(cell ?? '').trim();
        if (/^\d{9,18}$/.test(str)) {
          detectedAccountNo = str;
          break;
        }
      }
      if (detectedAccountNo) break;
    }
  }

  return {
    bankName: detectedBank || (detectedIfsc ? ifscBankMap[detectedIfsc.slice(0, 4)] : '') || 'Bank Account',
    accountNumber: detectedAccountNo || `AC-${Date.now().toString().slice(-6)}`,
    accountHolder: detectedHolder || fallbackBranchName || 'School / Institutional Account',
    ifsc: detectedIfsc || (detectedBank && detectedBank.includes('HDFC') ? 'HDFC0000001' : detectedBank && detectedBank.includes('State Bank') ? 'SBIN0000001' : 'NOT_PROVIDED'),
  };
}

function resolveBankGLAccount(description: string, isDeposit: boolean, accountsList: AccountHead[]): AccountHead {
  const text = description.toLowerCase();
  
  // 1. Staff Payroll, Salaries & Gratuity (Code 4010) or Statutory EPF/ESI (Code 2030)
  if (/epf|esi|provident|employee health/.test(text)) {
    const epfAcc = accountsList.find(a => a.code === '2030');
    if (epfAcc) return epfAcc;
  }
  if (/salary|payroll|wages|honorarium|stipend|gratuity|remuneration/.test(text)) {
    const salaryAcc = accountsList.find(a => a.code === '4010');
    if (salaryAcc) return salaryAcc;
  }

  // 2. Tuition & College Admission Fees (Code 3030)
  if (/fee|tuition|admission|student|scholarship|semester|exam|hostel fee/.test(text)) {
    const feeAcc = accountsList.find(a => a.code === '3030');
    if (feeAcc) return feeAcc;
  }

  // 3. Guru Ka Langar Ration & Provisions (Code 4020)
  if (/langar|grocery|ration|kitchen|food|wheat|atta|dal|oil|ghee|milk|rasoi|vegetable/.test(text)) {
    const langarAcc = accountsList.find(a => a.code === '4020');
    if (langarAcc) return langarAcc;
  }

  // 4. Electricity, Water & Generator Diesel (Code 4030)
  if (/electric|power|bijli|pspcl|water|utility|diesel|fuel|generator|bill pay/.test(text)) {
    const utilAcc = accountsList.find(a => a.code === '4030');
    if (utilAcc) return utilAcc;
  }

  // 5. Gurpurab & Religious Samagam Expenses (Code 4040)
  if (/gurpurab|samagam|kirtan|diwan|nagar kirtan|tent|sound|ragi|flower/.test(text)) {
    const samagamAcc = accountsList.find(a => a.code === '4040');
    if (samagamAcc) return samagamAcc;
  }

  // 6. Building Repair, White-wash & Maintenance (Code 4050)
  if (/repair|maintenance|whitewash|paint|cement|mason|hardware|construction|renovation/.test(text)) {
    const repairAcc = accountsList.find(a => a.code === '4050');
    if (repairAcc) return repairAcc;
  }

  // 7. IT Infrastructure & Biometric Terminals (Code 1140)
  if (/computer|laptop|biometric|hardware|server|printer|cctv|networking/.test(text)) {
    const itAcc = accountsList.find(a => a.code === '1140');
    if (itAcc) return itAcc;
  }

  // 8. Fleet & Institutional Vehicles (Code 1120)
  if (/bus|vehicle|fleet|tyre|auto|transport|petrol|ambulance/.test(text)) {
    const fleetAcc = accountsList.find(a => a.code === '1120');
    if (fleetAcc) return fleetAcc;
  }

  // 9. Golak & Gurdwara Offerings (Code 3010)
  if (/donation|offering|golak|bheta|charity|daswandh|dan/.test(text)) {
    const golakAcc = accountsList.find(a => a.code === '3010');
    if (golakAcc) return golakAcc;
  }

  // 10. Akhand Path & Ardas Bheta Bookings (Code 3020)
  if (/path|akhand|ardas|sehaj|hukamnama/.test(text)) {
    const pathAcc = accountsList.find(a => a.code === '3020');
    if (pathAcc) return pathAcc;
  }

  // 11. Sarai & Room Sewa Bheta (Code 3050)
  if (/sarai|room|guest house|yatri|stay/.test(text)) {
    const saraiAcc = accountsList.find(a => a.code === '3050');
    if (saraiAcc) return saraiAcc;
  }

  // 12. Special Endowment & Trust Grants (Code 3040)
  if (/grant|endowment|trust|ugc|scholarship grant|govt grant/.test(text)) {
    const grantAcc = accountsList.find(a => a.code === '3040');
    if (grantAcc) return grantAcc;
  }

  // 13. Office Stationery, Software & Audit Fees (Code 4060) or Sundry Creditors (Code 2010)
  if (/vendor|purchase|stationery|supply|supplier|contractor|audit|software|license|toner|paper/.test(text)) {
    const stationeryAcc = accountsList.find(a => a.code === '4060') || accountsList.find(a => a.code === '2010');
    if (stationeryAcc) return stationeryAcc;
  }

  // 14. Fallbacks strictly constrained to valid active General Ledger heads
  if (isDeposit) {
    // Default deposit / income head
    const defaultIncome = accountsList.find(a => a.category === 'Income' && a.code === '3010') ||
                          accountsList.find(a => a.category === 'Income');
    if (defaultIncome) return defaultIncome;
  } else {
    // Default withdrawal / expense head
    const defaultExpense = accountsList.find(a => a.category === 'Expense' && a.code === '4060') ||
                           accountsList.find(a => a.category === 'Expense');
    if (defaultExpense) return defaultExpense;
  }

  // Ultra-fallback to first account head if nothing else matches
  return accountsList[0];
}

function resolveBankAssetGLAccount(bankName: string, accountNumber: string, accountsList: AccountHead[]): AccountHead {
  const normBankName = (bankName || '').toLowerCase();
  const normAccNo = (accountNumber || '').replace(/\s+/g, '');

  // 1. Direct match with Bank accounts in Chart of Accounts
  const bankAccounts = accountsList.filter(a => a.subCategory === 'Bank Accounts' || (a.category === 'Asset' && /bank/i.test(a.name)));
  
  if (normAccNo) {
    const byAcc = bankAccounts.find(a => a.name.includes(normAccNo.slice(-4)) || (a.description || '').includes(normAccNo.slice(-4)));
    if (byAcc) return byAcc;
  }


  if (normBankName.includes('state bank') || normBankName.includes('sbi')) {
    const sbi = accountsList.find(a => a.code === '1020') || bankAccounts.find(a => /sbi|state bank/i.test(a.name));
    if (sbi) return sbi;
  }
  if (normBankName.includes('punjab national') || normBankName.includes('pnb')) {
    const pnb = accountsList.find(a => a.code === '1030') || bankAccounts.find(a => /pnb|punjab national/i.test(a.name));
    if (pnb) return pnb;
  }
  if (normBankName.includes('hdfc')) {
    const hdfc = accountsList.find(a => a.code === '1040') || bankAccounts.find(a => /hdfc/i.test(a.name));
    if (hdfc) return hdfc;
  }

  // Any matching bank account in chart of accounts
  if (bankAccounts.length > 0) {
    const matched = bankAccounts.find(a => a.name.toLowerCase().includes(normBankName.slice(0, 4)));
    if (matched) return matched;
    return bankAccounts[0];
  }

  // Fallback to primary bank head (Code 1020)
  const fallbackSbi = accountsList.find(a => a.code === '1020');
  if (fallbackSbi) return fallbackSbi;

  return accountsList[0];
}

function editDateValue(value: unknown): string {
    // Keep the stored calendar day when opening an ISO timestamp for editing.
    return safeFormatDate(typeof value === 'string' ? value.split('T')[0] : value, 'yyyy-MM-dd', '');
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
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Date</Label><Input type="date" name="date" required defaultValue={editDateValue(entry.entryDate)} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></div>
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
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Date</Label><Input type="date" name="date" required defaultValue={editDateValue(transaction.transactionDate)} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></div>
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
    bankStatementUploads,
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
    studentReceipts,
    salaries,
    bills,
    advances,
    cheques,
    updateBankStatementTransaction,
    updateStudentReceipt,
    updateExpense,
    updateAdvance,
    updateCheque,
    updateCashBookEntry,
  } = useData();
  
  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = React.useState('reconcile');
  const [rules, setRules] = React.useState<ReconciliationRuleConfig[]>(DEFAULT_SGPC_RECONCILIATION_RULES);
  const [isAutoReconciling, setIsAutoReconciling] = React.useState<boolean>(false);
  const [serverBrsLocks, setServerBrsLocks] = React.useState<Array<{ id: string; bankAccountId: string; periodStartDate: string; periodEndDate: string; isLocked: boolean; lockedAt?: string }>>([]);
  const [isLockingServerPeriod, setIsLockingServerPeriod] = React.useState<boolean>(false);

  React.useEffect(() => {
    let cancelled = false;
    getBranchReconciliationRules(currentBranchId || 'global').then((loaded) => {
      if (!cancelled && loaded?.length) setRules(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [currentBranchId]);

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

  const refreshServerBrsLocks = React.useCallback(async () => {
    if (!user || !selectedBankId) {
      setServerBrsLocks([]);
      return;
    }
    try {
      const token = await user.getIdToken();
      const params = new URLSearchParams({ bankAccountId: selectedBankId });
      if (currentBranchId) params.set('branchId', currentBranchId);
      const res = await fetch(`/api/banking/reconciliation-lock?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && Array.isArray(data.locks)) {
        setServerBrsLocks(data.locks);
      }
    } catch {
      // Keep UI responsive if offline
    }
  }, [user, selectedBankId, currentBranchId]);

  React.useEffect(() => {
    refreshServerBrsLocks();
  }, [refreshServerBrsLocks]);

  const isPeriodServerLocked = React.useMemo(() => {
    if (!selectedBankId) return false;
    return serverBrsLocks.some(
      (lock) =>
        lock.isLocked &&
        lock.bankAccountId === selectedBankId &&
        lock.periodStartDate <= endDate &&
        lock.periodEndDate >= startDate
    );
  }, [serverBrsLocks, selectedBankId, startDate, endDate]);
  
  // Dynamic state from Accounts section (Chart of Accounts, DayBook, Journal Vouchers)
  const [accountsList, setAccountsList] = React.useState<AccountHead[]>([]);
  const [dayBookList, setDayBookList] = React.useState<DayBookEntry[]>([]);
  const [journalVouchersList, setJournalVouchersList] = React.useState<JournalVoucher[]>([]);
  const [serverVouchers, setServerVouchers] = React.useState<JournalVoucher[]>([]);
  const allJournalVouchers = React.useMemo(() => [...serverVouchers, ...journalVouchersList], [serverVouchers, journalVouchersList]);

  React.useEffect(() => {
    const refreshLocalAccounts = () => {
      try {
        setAccountsList(getStoredAccounts());
        setDayBookList(getStoredDayBook());
        setJournalVouchersList(getStoredJournalVouchers());
      } catch (err) {
        console.warn('Could not read stored accounts data:', err);
      }
    };
    refreshLocalAccounts();
    window.addEventListener('sgpc:daybook-updated', refreshLocalAccounts);
    window.addEventListener('sgpc:accounts-updated', refreshLocalAccounts);
    window.addEventListener('sgpc:reconciliation-updated', refreshLocalAccounts);
    return () => {
      window.removeEventListener('sgpc:daybook-updated', refreshLocalAccounts);
      window.removeEventListener('sgpc:accounts-updated', refreshLocalAccounts);
      window.removeEventListener('sgpc:reconciliation-updated', refreshLocalAccounts);
    };
  }, []);

  // Listen to authoritative server-posted journals from Firestore
  React.useEffect(() => {
    if (!firestore) return;
    const role = String(currentUserProfile?.role || currentUserRole || '').toLowerCase();
    const canReadAll = ['superadmin', 'super-admin', 'admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'].includes(role);

    try {
      const q = canReadAll || !currentBranchId
        ? collection(firestore, 'accounting_journal_entries')
        : query(collection(firestore, 'accounting_journal_entries'), where('branchId', '==', currentBranchId));

      const unsub = onSnapshot(q, (snapshot) => {
        const mapped: JournalVoucher[] = snapshot.docs.filter((docSnap) => docSnap.data()?.status === 'posted').map((docSnap) => {
          const data = docSnap.data() as any;
          return {
            id: docSnap.id,
            voucherNumber: `ACC-${String(data.sourceModule || 'JOURNAL').toUpperCase()}-${docSnap.id.slice(0, 10)}`,
            date: String(data.accountingDate || ''),
            referenceNumber: String(data.sourceRecordId || data.eventId || docSnap.id),
            narration: String(data.narration || ''),
            entries: (Array.isArray(data.lines) ? data.lines : []).map((line: any, idx: number) => {
              const account = accountsList.find((item) => item.id === String(line.accountId || ''));
              return {
                id: String(line.lineNo || idx + 1),
                accountId: String(line.accountId || ''),
                accountName: account?.name || String(line.accountId || 'Bank/Cash Account'),
                accountCode: account?.code || '',
                debit: Number(line.debit || 0),
                credit: Number(line.credit || 0),
                particulars: line.narration || data.narration || '',
              };
            }),
            totalDebit: Number(data.totalDebit || 0),
            totalCredit: Number(data.totalCredit || 0),
            status: 'Approved',
            preparedBy: String(data.postedBy || 'System Accounting Engine'),
            branchId: String(data.branchId || ''),
            createdAt: String(data.postedAt || data.createdAt || new Date().toISOString()),
          };
        });
        setServerVouchers(mapped);
      }, (err) => console.warn('[BRS] Firestore journal listener failed:', err));

      return () => unsub();
    } catch (e) {
      console.warn('[BRS] Could not subscribe to server journals:', e);
    }
  }, [firestore, currentUserProfile?.role, currentUserRole, currentBranchId, accountsList]);
  
  const [stagingTarget, setStagingTarget] = React.useState<'bank' | 'cash'>('bank');
  const [stagedTransactions, setStagedTransactions] = React.useState<any[]>([]);
  const [uploadedFileUrl, setUploadedFileUrl] = React.useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = React.useState<string>('');
  const [uploadedEvidenceFile, setUploadedEvidenceFile] = React.useState<File | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);
  React.useEffect(() => {
    if (stagingTarget !== 'bank' || stagedTransactions.length === 0 || !startDate || !endDate) return;
    const ordered = [...stagedTransactions].filter((row) => row.date).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const inRange = ordered.filter((row) => row.date >= startDate && row.date <= endDate);
    if (!inRange.length) return;
    const first = inRange[0];
    const last = inRange[inRange.length - 1];
    const signed = (row: any) => row.type === 'Withdrawal' ? -Math.abs(Number(row.amount) || 0) : Math.abs(Number(row.amount) || 0);
    const ending = last.runningBalance !== null && last.runningBalance !== undefined && last.runningBalance !== ''
      ? Number(last.runningBalance)
      : (statementOpeningBalance || 0) + inRange.reduce((sum, row) => sum + signed(row), 0);
    setStatementFirstDate(first.date);
    setStatementLastDate(last.date);
    setStatementEndingBalance(Number.isFinite(ending) ? ending : 0);
  }, [stagingTarget, stagedTransactions, startDate, endDate, statementOpeningBalance]);

  const bankFileInputRef = React.useRef<HTMLInputElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);

  const [showCamera, setShowCamera] = React.useState(false);
  const [cameraMode, setCameraMode] = React.useState<'bank' | 'cash'>('bank');
  const [capturedProofs, setCapturedProofs] = React.useState<AdvanceProof[]>([]);

  const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
  const isAdmin = effectiveRole === 'admin';
  const isBranch = effectiveRole === 'branch';
  const canManageBRS = hasPermission('canManageBRS', effectiveRole, currentUserProfile?.assignedDuties);

  // Auto-fetch bank transactions from Accounts Section (Day Book & Journal Vouchers)
  const accountsBankTransactions = React.useMemo<BankStatementTransaction[]>(() => {
    const list: BankStatementTransaction[] = [];
    const seenRefs = new Set<string>();

    // Determine target bank account filter if one is selected
    const selectedBankDetail = bankDetails.find(b => b.id === selectedBankId);
    const selectedGLAccount = accountsList.find(a => a.id === selectedBankId || a.code === selectedBankId);

    const matchesAccount = (accountName: string, accountCode?: string) => {
      const lowerName = (accountName || '').toLowerCase();
      const code = accountCode || '';
      if (!selectedBankId || selectedBankId === 'all') {
        return (
          code.startsWith('102') || code.startsWith('103') || code.startsWith('104') ||
          lowerName.includes('bank') || lowerName.includes('sbi') || lowerName.includes('pnb') || lowerName.includes('hdfc')
        );
      }
      if (selectedBankDetail) {
        const bankNameLower = selectedBankDetail.bankName.toLowerCase();
        return lowerName.includes(bankNameLower) || (selectedBankDetail.accountNumber && lowerName.includes(String(selectedBankDetail.accountNumber).slice(-4)));
      }
      if (selectedGLAccount) {
        return (selectedGLAccount.code && code === selectedGLAccount.code) || lowerName.includes(selectedGLAccount.name.toLowerCase());
      }
      return true;
    };

    // 1. Ingest DayBook bank transactions
    (dayBookList || []).forEach(entry => {
      const isBankMode = entry.paymentMode === 'Bank' || entry.paymentMode === 'Cheque' || entry.paymentMode === 'Online';
      const debitMatches = matchesAccount(entry.debitAccount);
      const creditMatches = matchesAccount(entry.creditAccount);

      if (isBankMode || debitMatches || creditMatches) {
        const isDeposit = debitMatches || (!creditMatches && (entry.voucherType === 'Receipt' || entry.type === 'Receipt'));
        const refNo = entry.chequeOrRefNo || entry.voucherNumber || entry.id;
        const uniqueKey = `db-${entry.id}`;
        if (!seenRefs.has(uniqueKey)) {
          seenRefs.add(uniqueKey);
          list.push({
            id: uniqueKey,
            bankStatementUploadId: selectedBankId || 'auto-accounts',
            transactionDate: entry.date ? `${entry.date}T12:00:00.000Z` : new Date().toISOString(),
            description: entry.particulars || `${entry.voucherType || 'Entry'} - ${entry.accountHead || 'Bank Ledger'}`,
            amount: isDeposit ? Math.abs(entry.amount) : -Math.abs(entry.amount),
            bankReferenceNumber: refNo,
            isReconciled: false,
          });
        }
      }
    });

    // 2. Ingest Journal Vouchers bank entries (both local drafts and server-posted journals)
    (allJournalVouchers || []).forEach(jv => {
      (jv.entries || []).forEach((line, idx) => {
        if (matchesAccount(line.accountName, line.accountCode)) {
          const isDeposit = (line.debit || 0) > 0;
          const amount = isDeposit ? line.debit : line.credit;
          if (!amount) return;
          const uniqueKey = `jv-${jv.id}-${idx}`;
          if (!seenRefs.has(uniqueKey)) {
            seenRefs.add(uniqueKey);
            list.push({
              id: uniqueKey,
              bankStatementUploadId: selectedBankId || 'auto-accounts',
              transactionDate: jv.date ? `${jv.date}T12:00:00.000Z` : new Date().toISOString(),
              description: line.particulars || jv.narration || `JV ${jv.voucherNumber}`,
              amount: isDeposit ? Math.abs(amount) : -Math.abs(amount),
              bankReferenceNumber: jv.referenceNumber || jv.voucherNumber || jv.id,
              isReconciled: false,
            });
          }
        }
      });
    });

    return list;
  }, [dayBookList, allJournalVouchers, accountsList, bankDetails, selectedBankId]);

  const reconData = React.useMemo(() => {
    if (!startDate || !endDate) return null;
    const start = startOfDay(new Date(startDate));
    const end = endOfDay(new Date(endDate));

    // Combine any manually uploaded bank transactions with auto-fetched bank transactions from Accounts
    const uploadedTxs = (bankStatementTransactions || []).filter(t => 
      isWithinInterval(new Date(t.transactionDate), { start, end })
    );

    const autoAccountsTxs = (accountsBankTransactions || []).filter(t =>
      isWithinInterval(new Date(t.transactionDate), { start, end })
    );

    // Merge without duplicate reference numbers
    const uploadedRefs = new Set(uploadedTxs.map(t => t.bankReferenceNumber?.trim().toLowerCase()).filter(Boolean));
    const mergedBankTxs = [
      ...uploadedTxs,
      ...autoAccountsTxs.filter(t => !uploadedRefs.has(t.bankReferenceNumber?.trim().toLowerCase()))
    ];

    const bankTxs = mergedBankTxs;
    const cashTxs = (cashBookEntries || []).filter(t => 
        isWithinInterval(new Date(t.entryDate), { start, end })
    );

    // Extract multi-module ERP candidates across Fees, Payroll, Bills, Advances, Cheques, Cashbook
    const erpCandidates = extractErpCandidates({
      studentReceipts,
      salaries,
      bills,
      advances,
      cheques,
      cashBookEntries,
      branchId: currentBranchId,
    });

    // Run automated matching algorithm across all ERP candidates & active rules
    const batchResult = runBatchAutoReconciliation(bankTxs, erpCandidates, rules);

    // Verified matched pairs for the UI (Exact or High Confidence)
    const matchedPairs = batchResult.matches
      .filter((m) => m.matchedCandidate && (m.matchStatus === 'EXACT_MATCH' || m.matchStatus === 'HIGH_CONFIDENCE'))
      .map((m) => ({
        bank: m.bankTransaction,
        cash: {
          id: m.matchedCandidate!.id,
          entryDate: m.matchedCandidate!.date,
          description: m.matchedCandidate!.description,
          amount: m.matchedCandidate!.direction === 'Withdrawal' ? -Math.abs(m.matchedCandidate!.amount) : Math.abs(m.matchedCandidate!.amount),
          entryType: m.matchedCandidate!.direction === 'Deposit' ? 'Receipt' as const : 'Payment' as const,
          internalReference: m.matchedCandidate!.referenceNo,
          createdByUserId: 'system',
          branchId: m.matchedCandidate!.branchId || '',
          createdAt: m.matchedCandidate!.date,
          isMatched: true,
          reconciliationItemIds: [m.matchedCandidate!.recordId],
        },
        matchDetails: m,
      }));

    const probablePairs = batchResult.matches
      .filter((m) => m.matchStatus === 'PROBABLE_MATCH' || m.matchStatus === 'PARTIAL_MISMATCH');

    const unmatchedBank = batchResult.matches
      .filter((m) => m.matchStatus === 'UNMATCHED_BANK')
      .map((m) => m.bankTransaction);

    const matchedCandIds = new Set(
      batchResult.matches
        .filter((m) => m.matchedCandidate)
        .map((m) => m.matchedCandidate!.id)
    );

    const unmatchedCash = erpCandidates
      .filter((c) => !matchedCandIds.has(c.id) && !c.isAlreadyReconciled)
      .map((c) => ({
        id: c.id,
        entryDate: c.date,
        description: c.description,
        amount: c.direction === 'Withdrawal' ? -Math.abs(c.amount) : Math.abs(c.amount),
        entryType: c.direction === 'Deposit' ? 'Receipt' as const : 'Payment' as const,
        internalReference: c.referenceNo,
        createdByUserId: 'erp',
        branchId: c.branchId || '',
        createdAt: c.date,
        isMatched: false,
        reconciliationItemIds: [],
        module: c.module,
        candidateRecord: c,
      }));

    const bankBalance = bankTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const bookBalance = erpCandidates.reduce((sum, c) => {
      const signed = c.direction === 'Deposit' ? Math.abs(c.amount) : -Math.abs(c.amount);
      return sum + signed;
    }, 0);

    return { 
        bankTxs, 
        cashTxs, 
        unmatchedBank, 
        unmatchedCash,
        matchedPairs,
        probablePairs,
        allMatches: batchResult.matches,
        exactMatchesCount: batchResult.exactMatchesCount,
        highConfidenceCount: batchResult.highConfidenceCount,
        autoReconcilablePairs: batchResult.autoReconcilablePairs,
        bankBalance,
        bookBalance,
        isAutoFetched: autoAccountsTxs.length > 0 && uploadedTxs.length === 0,
        autoFetchedCount: autoAccountsTxs.length
    };
  }, [
    bankStatementTransactions,
    accountsBankTransactions,
    cashBookEntries,
    studentReceipts,
    salaries,
    bills,
    advances,
    cheques,
    currentBranchId,
    rules,
    startDate,
    endDate
  ]);

  const handleBatchAutoReconcile = async () => {
    if (!reconData?.autoReconcilablePairs?.length) {
      toast({
        title: 'No Verified Pairs',
        description: 'No matches currently meet the >=90% confidence threshold.',
      });
      return;
    }

    setIsAutoReconciling(true);
    try {
      const now = new Date().toISOString();
      let reconciledCount = 0;

      for (const pair of reconData.autoReconcilablePairs) {
        await updateBankStatementTransaction(pair.bankTxId, {
          isReconciled: true,
          isMatched: true,
          reconciliationItemIds: pair.recordId ? [pair.recordId] : undefined,
        });

        if (pair.module === 'fee_receipt' && pair.recordId) {
          await updateStudentReceipt(pair.recordId, { isBankReconciled: true } as any);
        } else if (pair.module === 'vendor_bill' && pair.recordId) {
          const billItem = (bills || []).find(b => b.id === pair.recordId);
          const uid = billItem?.userId || currentUserProfile?.id || '';
          await updateExpense(pair.recordId, uid, { isBankReconciled: true } as any);
        } else if (pair.module === 'staff_advance' && pair.recordId) {
          const advItem = (advances || []).find(a => a.id === pair.recordId);
          const uid = advItem?.userId || currentUserProfile?.id || '';
          await updateAdvance(pair.recordId, uid, { isBankReconciled: true } as any);
        } else if (pair.module === 'cheque_entry' && pair.recordId) {
          await updateCheque(pair.recordId, { status: 'Cleared', clearedDate: now } as any);
        } else if (pair.module === 'cashbook_entry' && pair.recordId) {
          await updateCashBookEntry(pair.recordId, { isMatched: true });
        }
        reconciledCount++;
      }

      if (selectedBankId) {
        await addReconciliationEntry({
          bankStatementUploadId: selectedBankId,
          periodStartDate: startDate,
          periodEndDate: endDate,
          bankStatementStartingBalance: statementOpeningBalance || 0,
          bankStatementEndingBalance: reconData.bankBalance || 0,
          cashBookStartingBalance: 0,
          cashBookEndingBalance: reconData.bookBalance || 0,
          reconciliationDate: now,
          status: 'Completed',
        }, []);
      }

      toast({
        title: 'Batch Auto-Reconciliation Complete',
        description: `Successfully reconciled ${reconciledCount} verified transaction pairs across Student Fees, Payroll, Bills, and Cheques.`,
      });
    } catch (err: unknown) {
      console.error('Batch reconciliation error:', err);
      toast({
        title: 'Reconciliation Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not complete batch reconciliation.',
        variant: 'destructive',
      });
    } finally {
      setIsAutoReconciling(false);
    }
  };

  const handleSingleConfirmReconcile = async (matchDetails: BankReconciliationMatch) => {
    try {
      const now = new Date().toISOString();
      await updateBankStatementTransaction(matchDetails.bankTransaction.id, {
        isReconciled: true,
        isMatched: true,
        reconciliationItemIds: matchDetails.matchedCandidate?.recordId ? [matchDetails.matchedCandidate.recordId] : undefined,
      });

      if (matchDetails.matchedCandidate) {
        const c = matchDetails.matchedCandidate;
        if (c.module === 'fee_receipt') {
          await updateStudentReceipt(c.recordId, { isBankReconciled: true } as any);
        } else if (c.module === 'vendor_bill') {
          const billItem = (bills || []).find(b => b.id === c.recordId);
          const uid = billItem?.userId || currentUserProfile?.id || '';
          await updateExpense(c.recordId, uid, { isBankReconciled: true } as any);
        } else if (c.module === 'staff_advance') {
          const advItem = (advances || []).find(a => a.id === c.recordId);
          const uid = advItem?.userId || currentUserProfile?.id || '';
          await updateAdvance(c.recordId, uid, { isBankReconciled: true } as any);
        } else if (c.module === 'cheque_entry') {
          await updateCheque(c.recordId, { status: 'Cleared', clearedDate: now } as any);
        } else if (c.module === 'cashbook_entry') {
          await updateCashBookEntry(c.recordId, { isMatched: true });
        }
      }

      toast({
        title: 'Transaction Reconciled',
        description: `Successfully reconciled ${currencyFormatter.format(Math.abs(matchDetails.bankTransaction.amount))}.`,
      });
    } catch (e: unknown) {
      toast({
        title: 'Reconciliation Error',
        description: (e instanceof Error ? e.message : String(e)) || 'Could not reconcile entry.',
        variant: 'destructive',
      });
    }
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
      setUploadedEvidenceFile(null);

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
    setUploadedEvidenceFile(file);
    
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const workbook = XLSX.read(e.target?.result, { type: 'array', cellDates: true });
            const sheet = workbook.Sheets[workbook.SheetNames[0]];
            const jsonData: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });
            if (!jsonData.length) throw new Error('The first worksheet contains no transaction rows.');
            const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
            const findValue = (row: any, aliases: string[]) => {
              const key = Object.keys(row || {}).find(k => aliases.includes(normalize(k)));
              return key ? row[key] : '';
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
              const dayFirst = text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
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
            
            // The user's explicit rule: consider the last entry of statement as opening balance
            const statementRawLastEntry = rows[rows.length - 1];
            let openingFromLastEntry = 0;
            if (statementRawLastEntry) {
              if (statementRawLastEntry.balance !== null && statementRawLastEntry.balance !== undefined && Number.isFinite(Number(statementRawLastEntry.balance))) {
                openingFromLastEntry = Number(statementRawLastEntry.balance);
              } else if (statementRawLastEntry.signedAmount !== 0 && Number.isFinite(Number(statementRawLastEntry.signedAmount))) {
                openingFromLastEntry = Math.abs(Number(statementRawLastEntry.signedAmount));
              }
            }

            // Order chronologically for ledger and timeline review
            rows.sort((a: any, b: any) => a.date.localeCompare(b.date));
            const first = rows[0], last = rows[rows.length - 1];
            const netFlow = rows.reduce((sum: number, row: any) => sum + row.signedAmount, 0);
            const ending = last.balance !== null && last.balance !== undefined && Number.isFinite(Number(last.balance))
              ? Number(last.balance)
              : openingFromLastEntry + netFlow;

            setStatementFirstDate(first.date);
            setStatementLastDate(last.date);
            setStatementOpeningBalance(openingFromLastEntry);
            setStatementEndingBalance(ending);
            setStartDate(first.date);
            setEndDate(last.date);

            if (target === 'bank') {
              const meta = extractBankStatementMetadata(workbook, file.name, currentUserProfile?.branchName);
              setNewBankName(meta.bankName);
              setNewAccountHolder(meta.accountHolder);
              setNewAccountNumber(meta.accountNumber);
              setNewIfsc(meta.ifsc);

              // Auto-match if an existing account in bankDetails matches the detected number
              const matchedExisting = bankDetails.find(b => {
                const bAcc = String(b.accountNumber || '').replace(/\s+/g, '');
                const detectedAcc = String(meta.accountNumber || '').replace(/\s+/g, '');
                if (detectedAcc && bAcc && (bAcc.endsWith(detectedAcc) || detectedAcc.endsWith(bAcc))) return true;
                return false;
              });
              if (matchedExisting) {
                setSelectedBankId(matchedExisting.id);
              } else {
                setSelectedBankId('');
              }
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
        } catch (error: unknown) { toast({ variant: 'destructive', title: 'Statement Parsing Error', description: (error instanceof Error ? error.message : String(error)) || 'Could not read this bank statement. Check its columns and file format.' }); }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleSaveStaged = async () => {
    if (isAdmin || stagedTransactions.length === 0) return;
    setIsSaving(true);
    try {
        if (stagingTarget === 'bank') {
            const bankId = selectedBankId;
            const existingBankDetail = bankDetails.find(bank => bank.id === bankId);
            if (!bankId || !existingBankDetail) {
              throw new Error('Select an existing bank account before importing a statement. Statement imports cannot create bank accounts.');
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
            let evidenceReference = uploadedFileUrl || '';
            if (uploadedEvidenceFile) {
              const safeName = uploadedEvidenceFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
              const evidencePath = `bank-statement-evidence/${currentBranchId || 'branch-unassigned'}/${Date.now()}-${safeName}`;
              const stored = await uploadBytes(storageRef(getStorage(), evidencePath), uploadedEvidenceFile, {
                contentType: uploadedEvidenceFile.type || 'application/octet-stream',
                customMetadata: { branchId: currentBranchId || '', bankAccountId: bankId, uploadedBy: currentUserProfile?.displayName || currentUserProfile?.email || 'branch user' },
              });
              evidenceReference = await getDownloadURL(stored.ref);
            }
            await addBankStatementUpload({
                uploadDate: new Date().toISOString(), bankAccountId: bankId, fileName: uploadedFileName || 'Manual Upload', fileType: uploadedEvidenceFile?.type || (uploadedFileName?.toLowerCase().endsWith('.csv') ? 'text/csv' : 'application/xlsx'),
                fileReference: evidenceReference, periodStartDate: new Date(statementFirstDate || startDate).toISOString(), periodEndDate: new Date(statementLastDate || endDate).toISOString(), startingBalance: statementOpeningBalance, endingBalance: statementEndingBalance,
                status: 'Processed'
            }, transactions);

            const journalVouchers = getStoredJournalVouchers();
            const dayBookEntries = getStoredDayBook();
            const existingCashRefs = new Set((cashBookEntries || []).map(entry => entry.internalReference).filter(Boolean));
            const existingServerRefs = new Set((serverVouchers || []).map(v => v.referenceNumber).filter(Boolean));
            const existingJournalRefs = new Set((journalVouchers || []).map(v => v.referenceNumber).filter(Boolean));
            const existingDayBookRefs = new Set((dayBookEntries || []).map(e => e.chequeOrRefNo).filter(Boolean));
            const accountsList = getStoredAccounts();
            const bankDetail = bankDetails.find(bank => bank.id === bankId);
            const bankName = bankDetail?.bankName || newBankName || 'Imported Bank Account';
            const bankGLAccount = resolveBankAssetGLAccount(bankName, bankDetail?.accountNumber || newAccountNumber || '', accountsList);
            const preparedBy = currentUserProfile?.displayName || 'Bank Statement Import';
            const newJournalVouchers: JournalVoucher[] = [];
            const newDayBookEntries: DayBookEntry[] = [];

            for (const transaction of transactions) {
                const reference = transaction.bankReferenceNumber;
                const automationReference = `BANK-IMPORT:${reference}`;
                // Authoritative duplicate prevention: Skip if already accounted for in server journals, local vouchers, daybook or cashbook
                if (
                    existingCashRefs.has(automationReference) ||
                    existingCashRefs.has(reference) ||
                    existingServerRefs.has(reference) ||
                    existingJournalRefs.has(reference) ||
                    existingDayBookRefs.has(reference)
                ) continue;
                const isDeposit = transaction.amount >= 0;
                const amount = Math.abs(transaction.amount);
                const glAccount = resolveBankGLAccount(transaction.description, isDeposit, accountsList);
                const voucherNumber = `IMPORT-${transaction.transactionDate.slice(0, 10).replace(/-/g, '')}-${reference.slice(-6)}`;
                
                // Bank leg strictly mapped to authentic Bank GL Account
                const bankEntry = {
                    id: uuidv4(),
                    accountId: bankGLAccount.id,
                    accountName: bankGLAccount.name,
                    accountCode: bankGLAccount.code,
                    debit: isDeposit ? amount : 0,
                    credit: isDeposit ? 0 : amount,
                    particulars: transaction.description,
                };
                
                // Counterpart leg strictly mapped to authentic Chart of Accounts Head
                const counterpartEntry = {
                    id: uuidv4(),
                    accountId: glAccount.id,
                    accountName: glAccount.name,
                    accountCode: glAccount.code,
                    debit: isDeposit ? 0 : amount,
                    credit: isDeposit ? amount : 0,
                    particulars: transaction.description,
                };
                newJournalVouchers.push({
                    id: uuidv4(), voucherNumber, date: transaction.transactionDate.slice(0, 10),
                    referenceNumber: reference, narration: `[Bank Import] ${transaction.description}`,
                    entries: [bankEntry, counterpartEntry], totalDebit: amount, totalCredit: amount,
                    status: 'Draft', preparedBy, branchId: currentBranchId || undefined, createdAt: new Date().toISOString(),
                });
                newDayBookEntries.push({
                    id: uuidv4(), date: transaction.transactionDate.slice(0, 10), time: new Date().toISOString().slice(11, 19),
                    voucherNumber, voucherNo: voucherNumber, voucherType: isDeposit ? 'Receipt' : 'Payment', type: isDeposit ? 'Receipt' : 'Payment',
                    debitAccount: isDeposit ? bankGLAccount.name : glAccount.name, creditAccount: isDeposit ? glAccount.name : bankGLAccount.name,
                    accountHead: glAccount.name, particulars: `[Bank Import] ${transaction.description}`, paymentMode: 'Bank', chequeOrRefNo: reference,
                    amount, sourceType: 'bank_statement', sourceId: transaction.bankReferenceNumber, branchId: currentBranchId || undefined,
                });
                await addCashBookEntry({
                    entryDate: transaction.transactionDate,
                    description: `[Bank Import] ${transaction.description}`,
                    amount: transaction.amount,
                    entryType: isDeposit ? 'Receipt' : 'Payment',
                    paymentMode: 'Bank',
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
                    entryType: t.type as any, paymentMode: 'Cash', internalReference: t.ref || '', reconciliationItemIds: [],
                    proofs: []
                });
            }
        }
        toast({ title: 'Saved & Accounted', description: stagingTarget === 'bank' ? 'Statement transactions were imported for reconciliation against the selected bank account.' : 'Records committed to the ledger.' });
        setStagedTransactions([]); setUploadedFileUrl(null); setUploadedEvidenceFile(null);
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
            paymentMode: 'Cash',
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
                <Select value={selectedBankId || 'all'} onValueChange={(val) => setSelectedBankId(val === 'all' ? '' : val)}>
                    <SelectTrigger className="w-[260px] border-none bg-muted/50 rounded-2xl font-bold h-10 text-slate-900">
                        <SelectValue placeholder="✨ All Institutional Bank Accounts" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl shadow-2xl max-h-80">
                        <SelectItem value="all" className="font-bold text-primary">✨ All Institutional Bank Accounts</SelectItem>
                        {accountsList.filter(a => a.subCategory?.toLowerCase().includes('bank') || a.code.startsWith('102') || a.code.startsWith('103') || a.code.startsWith('104')).map(acc => (
                            <SelectItem key={acc.id} value={acc.id}>
                                <div className="flex flex-col text-left">
                                    <span className="font-bold">{acc.name}</span>
                                    <span className="text-[10px] text-muted-foreground">GL Code: {acc.code} (Accounts Head)</span>
                                </div>
                            </SelectItem>
                        ))}
                        {bankDetails.map(b => (
                            <SelectItem key={b.id} value={b.id}>
                                {b.bankName} {b.accountNumber ? `(••••${String(b.accountNumber).slice(-4)})` : ''}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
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
                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary/70 flex items-center justify-between">
                    <span className="flex items-center gap-2">
                        <TrendingUp className="h-3 w-3" />
                        Bank Ledger (Accounts)
                    </span>
                    {reconData?.isAutoFetched && (
                        <Badge variant="outline" className="text-[8px] bg-primary/10 text-primary border-primary/20 font-black px-2 py-0">
                            AUTO-FETCHED ({reconData.autoFetchedCount})
                        </Badge>
                    )}
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-3xl font-black tracking-tighter text-slate-900">{currencyFormatter.format(reconData?.bankBalance || 0)}</div>
                <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Accounts Section Bank Inflow/Outflow</p>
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
              { id: 'reconcile', label: 'Audit Match', icon: Scale },
              { id: 'rules', label: 'Matching Rules', icon: Sliders },
              { id: 'cashbook', label: 'Office Ledger', icon: FileText },
              { id: 'upload', label: 'Import Evidence', icon: Upload },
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
          {isAdmin && (
            <Card className="mb-6 rounded-3xl border shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-xl"><ShieldCheck className="h-5 w-5 text-primary" /> Branch Statement Evidence</CardTitle>
                <CardDescription>Review original uploaded statement evidence and the statement-reported balances submitted by each branch. These figures are evidence for review, not a live bank connection.</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader><TableRow><TableHead>Uploaded</TableHead><TableHead>Branch</TableHead><TableHead>Account</TableHead><TableHead>Statement period</TableHead><TableHead className="text-right">Opening</TableHead><TableHead className="text-right">Closing</TableHead><TableHead>Status</TableHead><TableHead>Evidence</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {(bankStatementUploads || []).map((upload) => {
                      const account = (bankDetails || []).find((item) => item.id === upload.bankAccountId);
                      return <TableRow key={upload.id}>
                        <TableCell>{safeFormatDate(upload.uploadDate, 'dd MMM yyyy', '—')}</TableCell>
                        <TableCell>{safeNonAdminUsers.find((user) => user.uid === upload.branchId || user.uid === upload.uploadedByUserId)?.displayName || safeNonAdminUsers.find((user) => user.uid === upload.branchId || user.uid === upload.uploadedByUserId)?.email || upload.branchId || '—'}</TableCell>
                        <TableCell><div className="font-semibold">{account?.bankName || 'Bank account'}</div><div className="text-xs text-muted-foreground">{account?.accountNumber ? `••••${String(account.accountNumber).slice(-4)}` : upload.fileName}</div></TableCell>
                        <TableCell className="whitespace-nowrap">{safeFormatDate(upload.periodStartDate, 'dd MMM yyyy', '—')} – {safeFormatDate(upload.periodEndDate, 'dd MMM yyyy', '—')}</TableCell>
                        <TableCell className="text-right">{currencyFormatter.format(Number(upload.startingBalance) || 0)}</TableCell>
                        <TableCell className="text-right font-semibold">{currencyFormatter.format(Number(upload.endingBalance) || 0)}</TableCell>
                        <TableCell><Badge variant={upload.status === 'Processed' ? 'secondary' : 'outline'}>{upload.status}</Badge></TableCell>
                        <TableCell>{(upload.fileReference?.startsWith('https://') || upload.fileReference?.startsWith('data:')) ? <Button size="sm" variant="outline" onClick={() => window.open(upload.fileReference, '_blank', 'noopener,noreferrer')}><FileText className="mr-1 h-4 w-4" /> View</Button> : <span className="text-xs text-muted-foreground">File reference unavailable</span>}</TableCell>
                      </TableRow>;
                    })}
                    {(!bankStatementUploads || bankStatementUploads.length === 0) && <TableRow><TableCell colSpan={8} className="py-8 text-center text-muted-foreground">No statement evidence uploaded yet.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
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
                            {(!selectedBankId || selectedBankId === 'auto' || !startDate || !endDate) && (
                                <p className="text-xs font-black uppercase tracking-[0.2em] text-primary bg-primary/10 px-4 py-2 rounded-full border border-primary/20 flex items-center gap-2">
                                    <Sparkles className="w-4 h-4 text-primary" /> 
                                    {selectedBankId && selectedBankId !== 'auto' ? "Statement period will be read from the file" : "Select an existing Tally bank ledger before importing; statements cannot create bank accounts."}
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
                            <CardDescription className="text-sm font-medium">Verify imported data before committing. Bank imports automatically create categorized draft vouchers, day-book entries, and matching cash-book records.</CardDescription>
                            {stagingTarget === 'bank' && (<>
                            <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                              <div className="rounded-xl bg-muted/50 p-3"><span className="block text-muted-foreground">Opening boundary</span><strong>{statementFirstDate || '—'}</strong></div>
                              <div className="rounded-xl bg-muted/50 p-3"><span className="block text-muted-foreground">Closing boundary</span><strong>{statementLastDate || '—'}</strong></div>
                              <div className="rounded-xl bg-muted/50 p-3"><span className="block text-muted-foreground">Opening balance (From Last Entry)</span><strong className="text-primary font-black">{currencyFormatter.format(statementOpeningBalance)}</strong></div>
                              <div className="rounded-xl bg-muted/50 p-3"><span className="block text-muted-foreground">Closing balance</span><strong>{currencyFormatter.format(statementEndingBalance)}</strong></div>
                            </div>
                            {(!selectedBankId || selectedBankId === 'auto') && (
                              <div className="mt-3 p-3.5 rounded-2xl bg-primary/5 border border-primary/20 flex flex-wrap items-center justify-between gap-3 text-xs">
                                <div className="flex items-center gap-2.5">
                                  <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-black shrink-0">
                                    <Landmark className="h-5 w-5" />
                                  </div>
                                  <div>
                                    <div className="font-black text-slate-900 text-sm flex items-center gap-2">
                                      {newBankName || 'Auto-Detected Bank Account'}
                                      <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">Statement Auto-Setup</span>
                                    </div>
                                    <div className="text-muted-foreground font-medium">
                                      A/C: {newAccountNumber ? `••••${newAccountNumber.slice(-4)}` : 'Auto-assigned'} · IFSC: {newIfsc || 'Auto'} · Holder: {newAccountHolder || currentUserProfile?.branchName || 'Institutional'}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Opening Bal (Last Entry):</span>
                                  <Input
                                    type="number"
                                    value={statementOpeningBalance}
                                    onChange={e => setStatementOpeningBalance(Number(e.target.value) || 0)}
                                    className="w-32 h-8 text-right font-black text-xs rounded-xl bg-white dark:bg-slate-800 border-primary/30"
                                  />
                                </div>
                              </div>
                            )}
                            <div className="mt-3 grid grid-cols-1 gap-3 rounded-2xl border bg-muted/20 p-4 sm:grid-cols-2">
                              <div className="grid gap-1"><Label>Statement first entry date</Label><Input type="date" value={startDate} min={stagedTransactions.reduce((v, row) => row.date && (!v || row.date < v) ? row.date : v, '')} max={endDate || undefined} onChange={e => setStartDate(e.target.value)} /></div>
                              <div className="grid gap-1"><Label>Statement last entry date</Label><Input type="date" value={endDate} min={startDate || undefined} max={stagedTransactions.reduce((v, row) => row.date && (!v || row.date > v) ? row.date : v, '')} onChange={e => setEndDate(e.target.value)} /></div>
                            </div>
                            </>)}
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

        <TabsContent value="rules" className="m-0 focus-visible:ring-0">
          <ReconciliationRulesTab
            branchId={currentBranchId || 'global'}
            canEdit={canManageBRS}
          />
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
                                            <TableCell className="font-bold text-xs pl-8">{safeFormatDate(tx.entryDate, 'dd MMM yyyy', '—')}</TableCell>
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-slate-900">
              <Card className="rounded-[2.5rem] shadow-xl border-none overflow-hidden text-slate-900 bg-white/50 backdrop-blur-sm">
                <CardHeader className="bg-primary text-white py-6 px-8">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-xl font-black tracking-tight uppercase flex items-center gap-2">
                        <Landmark className="h-5 w-5" /> Bank Unmatched
                      </CardTitle>
                      <CardDescription className="text-white/70 text-xs font-semibold">
                        Auto-fetched from Accounts DayBook & Journal Vouchers
                      </CardDescription>
                    </div>
                    <Badge className="bg-white/20 border-none text-white font-black px-3 h-6">{reconData?.unmatchedBank.length || 0} ITEMS</Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-muted/50"><TableRow className="border-none"><TableHead className="pl-8 text-[10px] font-black uppercase py-4">Date</TableHead><TableHead className="text-[10px] font-black uppercase">Particulars</TableHead><TableHead className="text-right text-[10px] font-black uppercase pr-8">Amount</TableHead>{!isAdmin && <TableHead className="w-10"></TableHead>}</TableRow></TableHeader>
                    <TableBody>{reconData?.unmatchedBank.map(bt => (
                        <TableRow key={bt.id} className="bg-amber-50/30 hover:bg-primary/5 border-amber-100/50 transition-colors text-slate-900">
                            <TableCell className="pl-8 font-bold text-xs">{safeFormatDate(bt.transactionDate, 'dd/MM/yy', '—')}</TableCell>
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
                            <TableCell className="pl-8 font-bold text-xs">{safeFormatDate(ct.entryDate, 'dd/MM/yy', '—')}</TableCell>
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
                <CardHeader className="bg-indigo-600 text-white py-6 px-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <Handshake className="h-7 w-7" />
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-2">
                                Audit Confirmation: Multi-Module Matched Entries
                            </CardTitle>
                            <CardDescription className="text-white/70 font-medium text-xs">
                                Continuous automated pattern matching connecting statement lines to Student Fees, Payroll, Bills, Advances, and Cheques.
                            </CardDescription>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="secondary" className="bg-white/20 border-none text-white font-black px-3 h-7 text-xs">
                            {reconData?.matchedPairs.length || 0} VERIFIED PAIRS
                        </Badge>
                        {!isAdmin && canManageBRS && (reconData?.autoReconcilablePairs?.length || 0) > 0 && (
                            <Button
                                size="sm"
                                className="rounded-xl font-black text-xs uppercase tracking-wider bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg flex items-center gap-1.5 h-8 px-4"
                                onClick={handleBatchAutoReconcile}
                                disabled={isAutoReconciling}
                            >
                                <Zap className="h-4 w-4" />
                                {isAutoReconciling ? 'Reconciling...' : `Auto-Reconcile (${reconData?.autoReconcilablePairs.length})`}
                            </Button>
                        )}
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-muted/50">
                            <TableRow className="border-none text-slate-900">
                                <TableHead className="pl-8 text-[10px] font-black uppercase py-4">Match Confidence</TableHead>
                                <TableHead className="text-[10px] font-black uppercase">Bank Particulars</TableHead>
                                <TableHead className="text-[10px] font-black uppercase">ERP Matched Entry</TableHead>
                                <TableHead className="text-right text-[10px] font-black uppercase">Settled Value</TableHead>
                                {!isAdmin && <TableHead className="text-center text-[10px] font-black uppercase pr-8 w-28">Action</TableHead>}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {reconData?.matchedPairs.map((pair, idx) => {
                                const details = pair.matchDetails;
                                const cand = details?.matchedCandidate;
                                const isReconciled = Boolean(pair.bank.isReconciled);

                                return (
                                <TableRow key={idx} className="border-muted/50 hover:bg-green-50/20 transition-all text-slate-900">
                                    <TableCell className="pl-8 py-4">
                                        <div className="space-y-1">
                                            <Badge
                                                variant="outline"
                                                className={`font-black text-[9px] uppercase px-2.5 h-5 ${
                                                    details?.matchStatus === 'EXACT_MATCH'
                                                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                                        : 'bg-blue-50 border-blue-300 text-blue-800'
                                                }`}
                                            >
                                                {details?.confidenceScore || 90}% {details?.matchStatus === 'EXACT_MATCH' ? 'EXACT' : 'MATCH'}
                                            </Badge>
                                            {cand && (
                                                <Badge
                                                    variant="secondary"
                                                    className="block text-[8px] font-black uppercase tracking-wider px-2 h-4 w-fit"
                                                >
                                                    {cand.module.replace('_', ' ')}
                                                </Badge>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="font-black text-xs uppercase tracking-tight text-slate-900 line-clamp-1">{pair.bank.description}</div>
                                        <div className="text-[9px] font-bold text-muted-foreground uppercase">{safeFormatDate(pair.bank.transactionDate, 'dd MMM yyyy', '—')}</div>
                                        {pair.bank.bankReferenceNumber && (
                                            <div className="text-[9px] font-mono text-muted-foreground">Ref: {pair.bank.bankReferenceNumber}</div>
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        <div className="font-black text-xs uppercase tracking-tight text-slate-900 line-clamp-1">{pair.cash.description}</div>
                                        <div className="text-[9px] font-bold text-muted-foreground uppercase">{safeFormatDate(pair.cash.entryDate, 'dd MMM yyyy', '—')}</div>
                                        {details?.reasons?.[0] && (
                                            <div className="text-[9px] text-emerald-700 dark:text-emerald-400 font-medium line-clamp-1">
                                                {details.reasons[0]}
                                            </div>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right font-black text-sm text-green-600">
                                        {currencyFormatter.format(Math.abs(pair.bank.amount))}
                                    </TableCell>
                                    {!isAdmin && (
                                        <TableCell className="text-center pr-8">
                                            {isReconciled ? (
                                                <Badge variant="outline" className="bg-emerald-50 border-emerald-300 text-emerald-700 font-bold text-[9px] uppercase px-2 h-6">
                                                    <CheckCircle2 className="h-3 w-3 mr-1 inline" /> Reconciled
                                                </Badge>
                                            ) : (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-7 text-[10px] font-black uppercase rounded-lg border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/10 px-3"
                                                    onClick={() => handleSingleConfirmReconcile(details)}
                                                >
                                                    Confirm
                                                </Button>
                                            )}
                                        </TableCell>
                                    )}
                                </TableRow>
                                );
                            })}
                            {(!reconData?.matchedPairs || reconData.matchedPairs.length === 0) && (
                                <TableRow>
                                    <TableCell colSpan={isAdmin ? 4 : 5} className="h-32 text-center text-muted-foreground italic">
                                        No automatic matches identified in this window. Import bank statement evidence to initiate auto-matching.
                                    </TableCell>
                                </TableRow>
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
                        <div className="flex flex-col items-center gap-3 pt-6">
                            {isPeriodServerLocked && (
                                <Badge variant="secondary" className="gap-1.5 px-4 py-1.5 text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                    <Lock className="w-3.5 h-3.5" /> Server Period Locked ({startDate} to {endDate})
                                </Badge>
                            )}
                            <Button size="lg" disabled={isPeriodServerLocked || isLockingServerPeriod} className="h-16 px-12 rounded-[2rem] font-black text-lg shadow-2xl active:scale-95 transition-all gap-3 bg-primary text-white" onClick={async () => {
                                if (!selectedBankId) {
                                    toast({ variant: 'destructive', title: 'Select Bank', description: 'Please select an institutional bank account before committing.' });
                                    return;
                                }
                                setIsLockingServerPeriod(true);
                                try {
                                    const bankBal = reconData?.bankBalance || 0;
                                    const bookBal = reconData?.bookBalance || 0;
                                    const isZeroVariance = Math.abs(bankBal - bookBal) <= 0.01;
                                    await addReconciliationEntry({
                                        bankStatementUploadId: selectedBankId,
                                        periodStartDate: startDate,
                                        periodEndDate: endDate,
                                        bankStatementStartingBalance: 0,
                                        bankStatementEndingBalance: bankBal,
                                        cashBookStartingBalance: 0,
                                        cashBookEndingBalance: bookBal,
                                        reconciliationDate: new Date().toISOString(),
                                        status: isZeroVariance ? 'Completed' : 'Draft'
                                    }, []);
                                    if (isZeroVariance && user) {
                                        const token = await user.getIdToken();
                                        const lockRes = await fetch('/api/banking/reconciliation-lock', {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                                            body: JSON.stringify({
                                                branchId: currentBranchId,
                                                bankAccountId: selectedBankId,
                                                periodStartDate: startDate,
                                                periodEndDate: endDate,
                                                bankBalance: bankBal,
                                                bookBalance: bookBal,
                                                isLocked: true,
                                                reason: 'Zero-variance BRS settlement committed',
                                            }),
                                        });
                                        const lockData = await lockRes.json();
                                        if (!lockRes.ok || !lockData?.success) {
                                            throw new Error(lockData?.error || 'Could not lock BRS period on server.');
                                        }
                                        await refreshServerBrsLocks();
                                    }
                                    toast({ title: isZeroVariance ? 'Audit Session Saved & Server Locked' : 'Audit Session Saved', description: isZeroVariance ? 'Reconciliation log committed and period locked on server.' : 'Reconciliation draft saved to history (resolve variance to lock on server).' });
                                } catch (e: unknown) {
                                    toast({ variant: 'destructive', title: 'Commit Failed', description: (e instanceof Error ? e.message : String(e)) || 'Failed to save reconciliation log.' });
                                } finally {
                                    setIsLockingServerPeriod(false);
                                }
                            }}>
                                {isPeriodServerLocked ? <Lock className="w-7 h-7" /> : <ShieldCheck className="w-7 h-7" />} {isPeriodServerLocked ? 'Period Locked on Server' : 'Commit Settlement Log'}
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
                                    <TableCell className="font-black text-xs pl-8">{safeFormatDate(re.reconciliationDate, 'dd/MM/yyyy', '—')}</TableCell>
                                    <TableCell className="font-bold text-xs uppercase text-muted-foreground/80">{safeFormatDate(re.periodStartDate, 'MMM yy', '—')} — {safeFormatDate(re.periodEndDate, 'MMM yy', '—')}</TableCell>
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
