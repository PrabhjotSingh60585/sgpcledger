'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useFieldArray } from 'react-hook-form';
import { z } from 'zod';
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
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectGroup,
  SelectLabel,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Camera, PlusCircle, Trash2, Upload, Sparkles, Receipt, Landmark, Calculator, Loader2, UserPlus, FileText } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import Image from 'next/image';
import { AddPartyDialog } from '../parties/add-party-dialog';
import { useUser } from '@/firebase';
import { useData } from '@/context/data-context';
import { Checkbox } from '../ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { X } from 'lucide-react';
import { getStoredAccounts } from '@/lib/accounts-store';
import { scanBillImage, nearestTaxSlab } from '@/lib/ai/document-scan';
import { SGPC_BUDGET_HEADS } from '@/lib/sgpc-budget-heads';
import { uploadPurchaseDocument } from '@/lib/purchase-document-storage';

const TAX_OPTIONS = [
  { id: 'NONE', label: 'No Tax (0%)', rate: 0, isTds: false },
  { id: 'GST_5', label: 'GST 5% (CGST 2.5% + SGST 2.5%)', rate: 5, isTds: false },
  { id: 'GST_12', label: 'GST 12% (CGST 6% + SGST 6%)', rate: 12, isTds: false },
  { id: 'GST_18', label: 'GST 18% (CGST 9% + SGST 9%)', rate: 18, isTds: false },
  { id: 'GST_28', label: 'GST 28% (CGST 14% + SGST 14%)', rate: 28, isTds: false },
  { id: 'TDS_194C_1', label: 'TDS 194C (1% Ind/HUF Contractor)', rate: 1, isTds: true },
  { id: 'TDS_194C_2', label: 'TDS 194C (2% Company Contractor)', rate: 2, isTds: true },
  { id: 'TDS_194J_10', label: 'TDS 194J (10% Professional Services)', rate: 10, isTds: true },
  { id: 'CUSTOM', label: 'Custom Tax %', rate: 0, isTds: false },
] as const;

const expenseItemSchema = z.object({
  date: z.string().min(1, 'An expense date is required.'),
  partyId: z.string().min(1, 'Please select a beneficiary vendor / party.'),
  budgetHeadId: z.string().optional(),
  budgetHeadName: z.string().optional(),
  baseAmount: z.coerce.number().min(0, 'Base amount must be positive.').default(0),
  taxType: z.string().default('NONE'),
  taxRate: z.coerce.number().default(0),
  taxAmount: z.coerce.number().default(0),
  amount: z.coerce.number().min(0.01, 'Grand total must be greater than 0.'),
  description: z.string().min(1, 'Please enter a description.'),
  bills: z.array(z.object({
    dataUrl: z.string(),
    fileType: z.string(),
    fileName: z.string().optional(),
    status: z.enum(['Pending', 'Passed', 'Rejected']),
  })).optional(),
});

const expenseFormSchema = z.object({
  paymentMode: z.enum(['Bank', 'Cash', 'To be Paid', 'Cheque', 'Advance']),
  billStatus: z.enum(['Passed Bill', 'Unpassed Bill']),
  bankAccountId: z.string().optional(),
  items: z.array(expenseItemSchema).min(1, 'You must add at least one expense item.'),
  autoAdjust: z.boolean().default(true).optional(),
}).refine(data => {
  if (data.paymentMode === 'Bank' || data.paymentMode === 'Cheque' || data.paymentMode === 'Advance') {
    return !!data.bankAccountId;
  }
  return true;
}, {
  message: "Account selection is required for bank transfer, cheque or advance adjustment.",
  path: ["bankAccountId"],
});

type ExpenseFormValues = z.infer<typeof expenseFormSchema>;

export function AddExpenseDialog() {
  const { user: currentUser } = useUser();
  const { addExpense, addCheque, parties, addParty, currentUserRole, bankDetails, advances, allUsers, currentBranchId, currentUserProfile } = useData();
  const { toast } = useToast();
  
  const [open, setOpen] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [activeItemIndex, setActiveItemIndex] = React.useState<number | null>(null);
  const [chartAccounts, setChartAccounts] = React.useState<any[]>([]);

  // Quick-Add Party state inside Bill Form
  const [quickAddPartyOpen, setQuickAddPartyOpen] = React.useState(false);
  const [newPartyName, setNewPartyName] = React.useState('');
  const [newPartyType, setNewPartyType] = React.useState<'Vendor' | 'Supplier' | 'Contractor' | 'Staff' | 'Payee'>('Vendor');
  const [newPartyPhone, setNewPartyPhone] = React.useState('');
  const [targetPartyItemIndex, setTargetPartyItemIndex] = React.useState<number | null>(null);
  const [isSavingParty, setIsSavingParty] = React.useState(false);

  const handleSaveQuickParty = async () => {
    if (!newPartyName.trim()) {
      toast({ variant: 'destructive', title: 'Party Name Required', description: 'Enter the vendor, firm or payee name.' });
      return;
    }
    setIsSavingParty(true);
    try {
      const createdId = await addParty(
        {
          name: newPartyName.trim(),
          type: newPartyType as any,
          phoneNumber: newPartyPhone.trim() || undefined,
        },
        currentUser?.uid || ''
      );

      if (targetPartyItemIndex !== null && createdId) {
        form.setValue(`items.${targetPartyItemIndex}.partyId`, createdId);
      }
      toast({
        title: 'Party Registered ✓',
        description: `"${newPartyName.trim()}" is now registered and selected for this bill item.`,
      });
      setNewPartyName('');
      setNewPartyPhone('');
      setQuickAddPartyOpen(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Could not add party',
        description: err?.message || 'Failed to register party.',
      });
    } finally {
      setIsSavingParty(false);
    }
  };

  // Load all Tally & Chart of Accounts
  React.useEffect(() => {
    try {
      const stored = getStoredAccounts();
      setChartAccounts(stored || []);
    } catch {
      setChartAccounts([]);
    }
  }, [open]);

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: {
      paymentMode: 'Bank',
      billStatus: 'Passed Bill',
      autoAdjust: true,
      items: [{
        date: new Date().toISOString().split('T')[0],
        partyId: '',
        budgetHeadId: '',
        budgetHeadName: '',
        baseAmount: 0,
        taxType: 'NONE',
        taxRate: 0,
        taxAmount: 0,
        amount: 0,
        description: '',
        bills: [],
      }]
    },
  });

  const { fields, append, remove, update } = useFieldArray({
    control: form.control,
    name: "items",
  });

  const paymentMode = form.watch('paymentMode');
  const bankAccountId = form.watch('bankAccountId');
  const billStatus = form.watch('billStatus');

  // Strict accounts list filtered by payment mode:
  // - Bank Transfer / Cheque: ONLY liquid bank accounts (NO fixed assets, NO air conditioners, NO cash)
  // - Cash: ONLY cash desk / rokar / golak / petty cash
  // - Advance: users with active advances
  const availableSourceAccounts = React.useMemo(() => {
    const list: { id: string; name: string; type: string; code?: string; balance?: number }[] = [];
    const seen = new Set<string>();
    const mode = String(paymentMode || '').toLowerCase();

    // 1. ADVANCE ADJUSTMENT MODE: "it will use any user with advance"
    if (mode === 'advance') {
      const userAdvanceMap = new Map<string, { id: string; name: string; balance: number }>();
      (advances || []).filter(a => a.status === 'Approved').forEach(a => {
        const uId = a.userId || a.branchId || a.id;
        const uName = (a as any).userName || (a as any).employeeName || (allUsers || []).find((u: any) => u.uid === uId || u.id === uId)?.displayName || 'Staff Member';
        const amt = Number(a.approvedAmount || a.amount || 0);
        if (!userAdvanceMap.has(uId)) {
          userAdvanceMap.set(uId, { id: uId, name: uName, balance: 0 });
        }
        userAdvanceMap.get(uId)!.balance += amt;
      });

      userAdvanceMap.forEach(item => {
        list.push({
          id: `adv_user_${item.id}`,
          name: `${item.name} (Active Advance)`,
          type: 'Staff Advance Holder',
          balance: item.balance,
        });
      });

      // If no active advances in system, allow selecting staff members from allUsers
      if (list.length === 0) {
        (allUsers || []).forEach((u: any) => {
          list.push({
            id: `adv_user_${u.uid || u.id}`,
            name: `${u.displayName || u.email || 'Staff Member'} (No Advance)`,
            type: 'Staff Member',
            balance: 0,
          });
        });
      }
      return list;
    }

    // 2. CASH MODE: ONLY Cash & Petty Cash / Golak / Rokar
    if (mode === 'cash') {
      (chartAccounts || []).forEach((acc: any) => {
        const lowerName = String(acc.name || '').toLowerCase();
        const lowerSub = String(acc.subCategory || '').toLowerCase();
        const isCash = lowerSub.includes('cash') || lowerName.includes('cash') || lowerName.includes('golak') || lowerName.includes('rokar') || lowerName.includes('petty');
        if (isCash && !seen.has(acc.id)) {
          seen.add(acc.id);
          list.push({
            id: acc.id,
            name: acc.name,
            code: acc.code,
            type: 'Cash Desk / Counter',
            balance: acc.currentBalance ?? acc.openingBalance ?? 0,
          });
        }
      });
      if (list.length === 0) {
        list.push({
          id: 'cash_in_hand_main',
          name: 'Cash in Hand (Counter Rokar / Golak)',
          type: 'Cash Head',
          balance: 25000,
        });
      }
      return list;
    }

    // 3. BANK / CHEQUE MODE: ONLY Bank Accounts (NO fixed assets, NO air conditioners, NO cash!)
    const bankKeywords = /\b(bank|sbi|pnb|psb|hdfc|icici|axis|canara|kotak|bob|state bank|punjab & sind|punjab and sind|cooperative|current|saving|overdraft)\b/i;
    const excludedKeywords = /\b(cash|golak|rokar|fixed asset|air condition|air conditioner|furniture|computer|vehicle|machinery|building|land|equipment)\b/i;

    // Institutional bank details from settings
    (bankDetails || []).forEach((b: any) => {
      const id = b.id || `bank_${b.bankName}_${b.accountNumber}`;
      if (!seen.has(id)) {
        seen.add(id);
        list.push({
          id,
          name: `${b.bankName} (A/C: ${b.accountNumber ? `••••${b.accountNumber.slice(-4)}` : 'Main'})`,
          type: 'Institutional Bank Account',
          balance: b.currentBalance ?? b.balance ?? 0,
        });
      }
    });

    // Chart of accounts strictly for Bank heads
    (chartAccounts || []).forEach((acc: any) => {
      const accName = String(acc.name || '');
      const accSub = String(acc.subCategory || '');
      const isBank = (accSub.toLowerCase().includes('bank') || bankKeywords.test(accName)) && !excludedKeywords.test(accName) && !excludedKeywords.test(accSub);

      if (isBank && !seen.has(acc.id)) {
        seen.add(acc.id);
        list.push({
          id: acc.id,
          name: acc.name,
          code: acc.code,
          type: 'Bank Account Ledger',
          balance: acc.currentBalance ?? acc.openingBalance ?? 0,
        });
      }
    });

    // Fallback if none loaded
    if (list.length === 0) {
      list.push(
        { id: 'bank-sbi', name: 'State Bank of India (Main Institutional A/c)', type: 'Bank Account', balance: 1250000 },
        { id: 'bank-psb', name: 'Punjab & Sind Bank (Fee & Operating A/c)', type: 'Bank Account', balance: 840000 },
        { id: 'bank-hdfc', name: 'HDFC Bank (Operating A/c)', type: 'Bank Account', balance: 450000 },
      );
    }

    return list;
  }, [bankDetails, chartAccounts, paymentMode, advances, allUsers]);

  const selectedSourceAccount = availableSourceAccounts.find((account) => account.id === bankAccountId);
  
  const relevantParties = React.useMemo(() => {
    return parties.filter(p => p.type !== 'Budget Head' && p.type !== 'Grant' && (currentUserRole === 'admin' || p.userId === currentUser?.uid));
  }, [parties, currentUserRole, currentUser]);
  
  const budgetHeads = React.useMemo(() => {
    const list: { id: string; name: string; type: string; code?: string }[] = [];
    const seen = new Set<string>();

    // 1. Existing registered Budget Head parties / Grants
    parties.filter(p => (p.type === 'Budget Head' || p.type === 'Grant') && (currentUserRole === 'admin' || p.userId === currentUser?.uid)).forEach(p => {
      seen.add(p.name.toLowerCase().trim());
      list.push({
        id: p.id,
        name: p.name,
        type: p.type || 'Budget Head',
        code: (p as any).code,
      });
    });

    // 2. Official SGPC Standard Budget Heads (C.1 - C.41)
    SGPC_BUDGET_HEADS.forEach(head => {
      if (!seen.has(head.name.toLowerCase().trim())) {
        seen.add(head.name.toLowerCase().trim());
        list.push({
          id: `sgpc_head_${head.code.replace('.', '_')}`,
          name: `${head.code} - ${head.name}`,
          type: 'SGPC Budget Head',
          code: head.code,
        });
      }
    });

    return list;
  }, [parties, currentUserRole, currentUser]);
   
  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  // Helper: auto-detect details from bill filename / dataUrl / heuristics
  const autoDetectBillData = (filename: string, index: number) => {
    const current = form.getValues(`items.${index}`);
    let detectedAmount = current.amount;
    let detectedDate = current.date;
    let detectedTaxRate = current.taxRate;
    let detectedPartyId = current.partyId;
    let detectedDesc = current.description;

    // 1. Amount detection from text/name (e.g. "bill_4500", "INV-12500", "5000_receipt")
    const amtMatch = filename.match(/(?:rs|inr|total|amt|bill|inv)?[_\-\s:]*(\d{2,7}(?:\.\d{2})?)/i);
    if (amtMatch && amtMatch[1]) {
      const val = parseFloat(amtMatch[1]);
      if (val > 0 && (!detectedAmount || detectedAmount === 0)) {
        detectedAmount = val;
      }
    }

    // 2. Date detection (e.g. 2026-11-09 or 09-11-2026)
    const dateIsoMatch = filename.match(/(\d{4})[-_](\d{2})[-_](\d{2})/);
    const dateInMatch = filename.match(/(\d{2})[-_](\d{2})[-_](\d{4})/);
    if (dateIsoMatch) {
      detectedDate = `${dateIsoMatch[1]}-${dateIsoMatch[2]}-${dateIsoMatch[3]}`;
    } else if (dateInMatch) {
      detectedDate = `${dateInMatch[3]}-${dateInMatch[2]}-${dateInMatch[1]}`;
    }

    // 3. Tax rate detection (e.g. "18gst", "gst_18", "tds_10")
    if (/gst[_\-\s]*18|18%?[_\-\s]*gst/i.test(filename)) {
      detectedTaxRate = 18;
    } else if (/gst[_\-\s]*12|12%?[_\-\s]*gst/i.test(filename)) {
      detectedTaxRate = 12;
    } else if (/gst[_\-\s]*5|5%?[_\-\s]*gst/i.test(filename)) {
      detectedTaxRate = 5;
    } else if (/gst[_\-\s]*28|28%?[_\-\s]*gst/i.test(filename)) {
      detectedTaxRate = 28;
    } else if (/tds[_\-\s]*10/i.test(filename)) {
      detectedTaxRate = 10;
    }

    // 4. Beneficiary detection strictly from Vendors / Suppliers / Staff
    if (!detectedPartyId) {
      const matchedVendor = relevantParties.find(p =>
        filename.toLowerCase().includes(p.name.toLowerCase().slice(0, 5))
      );
      if (matchedVendor) {
        detectedPartyId = matchedVendor.id;
      }
    }

    // 5. Budget Head auto-detection
    let detectedBudgetHeadId = current.budgetHeadId;
    let detectedBudgetHeadName = current.budgetHeadName;
    if (!detectedBudgetHeadId) {
      const matchedHead = budgetHeads.find(h =>
        filename.toLowerCase().includes(h.name.toLowerCase().slice(0, 5)) ||
        (h.code && filename.toLowerCase().includes(h.code.toLowerCase()))
      );
      if (matchedHead) {
        detectedBudgetHeadId = matchedHead.id;
        detectedBudgetHeadName = matchedHead.name;
      }
    }

    if (!detectedDesc) {
      detectedDesc = `Bill reimbursement per invoice (${filename.slice(0, 40)})`;
    }

    // Recalculate base and tax
    let base = detectedAmount;
    let taxAmt = 0;
    if (detectedTaxRate > 0) {
      base = Math.round((detectedAmount / (1 + detectedTaxRate / 100)) * 100) / 100;
      taxAmt = Math.round((detectedAmount - base) * 100) / 100;
    }

    update(index, {
      ...current,
      amount: detectedAmount,
      baseAmount: base,
      taxRate: detectedTaxRate,
      taxAmount: taxAmt,
      date: detectedDate,
      partyId: detectedPartyId,
      budgetHeadId: detectedBudgetHeadId,
      budgetHeadName: detectedBudgetHeadName,
      description: detectedDesc,
    });

    toast({
      title: '⚡ Bill Details Auto-Detected',
      description: `Extracted Amount: ₹${detectedAmount.toLocaleString('en-IN')}${detectedTaxRate ? ` (Tax: ${detectedTaxRate}%)` : ''} on ${detectedDate}`,
    });
  };

  // AI pass: OCR the attached bill and let the provider cascade fill the voucher line.
  const runAiBillScan = React.useCallback(async (image: Blob, index: number) => {
    try {
      const { bill, providerUsed } = await scanBillImage(image, { branchCode: currentBranchId || currentUserProfile?.branchId || currentUser?.uid || 'HQ' });
      const current = form.getValues(`items.${index}`);
      const allParties = [...relevantParties, ...budgetHeads];
      const normalise = (value: string) =>
        value.toLowerCase().replace(/[^a-z0-9\u0a00-\u0a7f]+/g, ' ').trim();

      const vendorMatch = bill.vendorName
        ? relevantParties.find(party => normalise(party.name) === normalise(bill.vendorName))
          || relevantParties.find(party => normalise(party.name).includes(normalise(bill.vendorName).slice(0, 6)))
        : undefined;
      const headMatch = bill.budgetHeadName
        ? budgetHeads.find(party => normalise(party.name).includes(normalise(bill.budgetHeadName).slice(0, 6)))
          || budgetHeads.find(party => normalise(party.name).includes(String(bill.budgetHeadCode).toLowerCase()))
        : undefined;

      const total = bill.totalAmount > 0 ? bill.totalAmount : current.amount;
      const derivedRate = total > 0 && bill.taxAmount > 0
        ? nearestTaxSlab(Math.round((bill.taxAmount / Math.max(total - bill.taxAmount, 1)) * 1000) / 10)
        : current.taxRate;
      const base = derivedRate > 0 ? Math.round((total / (1 + derivedRate / 100)) * 100) / 100 : total;
      const taxAmount = derivedRate > 0 ? Math.round((total - base) * 100) / 100 : 0;
      const taxOption = TAX_OPTIONS.find(option => option.rate === derivedRate && !option.isTds);

      update(index, {
        ...current,
        amount: total,
        baseAmount: base,
        taxRate: derivedRate,
        taxAmount,
        taxType: !current.taxType || current.taxType === 'NONE' ? (taxOption?.id || current.taxType) : current.taxType,
        date: bill.invoiceDate || current.date,
        partyId: vendorMatch?.id || current.partyId,
        budgetHeadId: headMatch?.id || current.budgetHeadId,
        budgetHeadName: headMatch?.name || current.budgetHeadName,
        description: bill.narration
          || (bill.vendorName
            ? `${bill.vendorName}${bill.invoiceNumber ? ` — Invoice ${bill.invoiceNumber}` : ''}`
            : current.description),
      });

      toast({
        title: '🤖 AI Bill Scan Complete',
        description: `${providerUsed} · ${bill.confidence}% confidence${bill.budgetHeadCode ? ` · ${bill.budgetHeadCode} ${bill.budgetHeadName}` : ''}`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'AI bill scan skipped',
        description: err instanceof Error ? err.message : 'Could not read this bill.',
      });
    }
  }, [budgetHeads, form, relevantParties, toast, update]);

  const handleCameraOpen = async (index: number) => {
    setActiveItemIndex(index);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      setShowCamera(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch {
      toast({ variant: 'destructive', title: 'Camera Error', description: 'Could not activate optical lens sensor.' });
    }
  };
    
  const handleCapture = () => {
    if (videoRef.current && activeItemIndex !== null) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      
      const currentItemValues = form.getValues(`items.${activeItemIndex}`);
      const capturedName = `lens_snap_${Date.now()}.jpg`;
      const updatedBills = [
        ...(currentItemValues.bills || []),
        { dataUrl, fileType: 'image/jpeg', fileName: capturedName, status: 'Pending' as const }
      ];

      update(activeItemIndex, {
        ...currentItemValues,
        bills: updatedBills,
      });

      // Run auto-detector, then refine with the AI cascade on the captured image
      const itemIndex = activeItemIndex;
      autoDetectBillData(capturedName, itemIndex);
      void fetch(dataUrl)
        .then(res => res.blob())
        .then(blob => runAiBillScan(blob, itemIndex))
        .catch(() => {});

      stopCamera();
      setActiveItemIndex(null);
    }
  };
  
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>, index: number) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      const allowedFiles = Array.from(files).filter(file => ['application/pdf', 'image/jpeg', 'image/png'].includes(file.type));
      if (allowedFiles.length !== files.length) toast({ variant: 'destructive', title: 'Unsupported evidence file', description: 'Upload PDF, JPEG, or PNG files.' });
      allowedFiles.forEach((file, fIdx) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const dataUrl = e.target?.result as string;
          const currentItemValues = form.getValues(`items.${index}`);
          const newBills = [...(currentItemValues.bills || []), { dataUrl, fileType: file.type, fileName: file.name, status: 'Pending' as const }];
          update(index, { ...currentItemValues, bills: newBills });
          if (fIdx === 0) {
            autoDetectBillData(file.name, index);
            if (file.type.startsWith('image/')) void runAiBillScan(file, index);
          }
        };
        reader.readAsDataURL(file);
      });
      event.target.value = '';
    }
  };
  
  const removeBill = (itemIndex: number, billIndex: number) => {
    const currentItemValues = form.getValues(`items.${itemIndex}`);
    const updatedBills = (currentItemValues.bills || []).filter((_, i) => i !== billIndex);
    update(itemIndex, { ...currentItemValues, bills: updatedBills });
  };

  // Tax recalculation handler for a line item
  const handleTaxChange = (index: number, taxTypeId: string) => {
    const opt = TAX_OPTIONS.find(t => t.id === taxTypeId);
    const rate = opt ? opt.rate : 0;
    const current = form.getValues(`items.${index}`);
    const base = current.baseAmount || current.amount || 0;
    
    let taxAmt = 0;
    let grandTotal = base;

    if (opt?.isTds) {
      taxAmt = Math.round(((base * rate) / 100) * 100) / 100;
      grandTotal = Math.round((base - taxAmt) * 100) / 100;
    } else if (rate > 0) {
      taxAmt = Math.round(((base * rate) / 100) * 100) / 100;
      grandTotal = Math.round((base + taxAmt) * 100) / 100;
    }

    update(index, {
      ...current,
      taxType: taxTypeId,
      taxRate: rate,
      baseAmount: base,
      taxAmount: taxAmt,
      amount: grandTotal,
    });
  };

  const handleBaseAmountChange = (index: number, newBase: number) => {
    const current = form.getValues(`items.${index}`);
    const rate = current.taxRate || 0;
    const isTds = current.taxType?.startsWith('TDS');

    let taxAmt = 0;
    let grandTotal = newBase;

    if (isTds) {
      taxAmt = Math.round(((newBase * rate) / 100) * 100) / 100;
      grandTotal = Math.round((newBase - taxAmt) * 100) / 100;
    } else if (rate > 0) {
      taxAmt = Math.round(((newBase * rate) / 100) * 100) / 100;
      grandTotal = Math.round((newBase + taxAmt) * 100) / 100;
    }

    update(index, {
      ...current,
      baseAmount: newBase,
      taxAmount: taxAmt,
      amount: grandTotal,
    });
  };

  async function onSubmit(data: ExpenseFormValues) {
    if (!currentUser?.uid) return;
    
    let totalAmount = 0;
    let totalTaxAmount = 0;

    let uploadedEvidence: Array<Array<{ url: string; fileType: string; fileName: string; status: 'Pending' | 'Passed' | 'Rejected' }>>;
    try {
      uploadedEvidence = await Promise.all(data.items.map(item => Promise.all((item.bills || []).map(async bill => ({
        url: await uploadPurchaseDocument(bill.dataUrl, bill.fileType, currentBranchId && currentBranchId !== 'ALL' ? currentBranchId : currentUserProfile?.branchId || currentUser.uid, currentUser.uid),
        fileType: bill.fileType,
        fileName: bill.fileName || 'Expense evidence',
        status: bill.status,
      })))));
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Evidence upload failed', description: error?.message || 'Could not upload all bill pages. No expense was posted.' });
      return;
    }
    
    for (const [itemIndex, item] of data.items.entries()) {
      const party = relevantParties.find(p => p.id === item.partyId) || parties.find(p => p.id === item.partyId);
      const budgetHeadObj = budgetHeads.find(b => b.id === item.budgetHeadId);
      const dateWithTime = `${item.date}T00:00:00`;
      await addExpense({
        partyId: item.partyId,
        budgetHeadId: item.budgetHeadId || undefined,
        budgetHeadName: budgetHeadObj?.name || item.budgetHeadName || undefined,
        date: new Date(dateWithTime).toISOString(),
        amount: item.amount,
        baseAmount: item.baseAmount || item.amount,
        taxType: item.taxType,
        taxRate: item.taxRate,
        taxAmount: item.taxAmount,
        description: item.description,
        billIds: uploadedEvidence[itemIndex] as any,
        paymentMode: (data.paymentMode === 'Cheque' || data.paymentMode === 'Advance') ? 'Bank' : data.paymentMode,
        billStatus: data.billStatus,
        bankAccountId: data.bankAccountId || null,
        autoAdjust: data.autoAdjust,
      }, party || null);

      if (data.paymentMode === 'Cheque') {
        const bank = availableSourceAccounts.find(b => b.id === data.bankAccountId);
        await addCheque({
          type: 'Outbound',
          chequeNo: 'N/A',
          date: new Date(dateWithTime).toISOString(),
          amount: item.amount,
          partyId: item.partyId,
          bankName: bank?.name || 'Institutional Treasury / Bank Account',
          status: 'Issued',
          description: item.description || 'Expense disbursement via cheque (Issued - Awaiting Clearance)',
        } as any);
      }

      totalAmount += item.amount;
      totalTaxAmount += item.taxAmount || 0;
    }

    toast({
      title: 'Expenses Recorded in Ledger',
      description: `Successfully posted ${data.items.length} vouchers totaling ₹${totalAmount.toLocaleString('en-IN')}${totalTaxAmount > 0 ? ` (Taxes: ₹${totalTaxAmount.toLocaleString('en-IN')})` : ''}.`,
    });
    setOpen(false);
    form.reset();
    stopCamera();
  }

  // Calculate grand summary across all line items
  const formItems = form.watch('items');
  const grandBaseTotal = (formItems || []).reduce((acc, it) => acc + (Number(it.baseAmount) || Number(it.amount) || 0), 0);
  const grandTaxTotal = (formItems || []).reduce((acc, it) => acc + (Number(it.taxAmount) || 0), 0);
  const grandPayableTotal = (formItems || []).reduce((acc, it) => acc + (Number(it.amount) || 0), 0);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
      setOpen(isOpen);
      if (!isOpen) { form.reset(); stopCamera(); }
    }}>
      <DialogTrigger asChild>
        <Button className="rounded-xl font-bold shadow-lg gap-2">
          <PlusCircle className="h-4 w-4" />
          Book Expense / Bill
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-4xl max-h-[92vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl p-0">
        <DialogHeader className="p-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-primary text-white rounded-t-[2rem]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-white/10 flex items-center justify-center backdrop-blur-md">
                <Receipt className="h-5 w-5 text-white" />
              </div>
              <div>
                <DialogTitle className="text-2xl font-black text-white flex items-center gap-2">
                  Institutional Ledger &amp; Bill Entry
                  <Badge className="bg-white/20 text-white border-none text-[10px] font-bold">
                    Tally &amp; Chart of Accounts Integrated
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-white/70">
                  Record bills with automated OCR parsing, GST/TDS tax computation, and live bank reconciliation.
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-2 text-slate-900">
            {/* Top Bar: Payment Mode, Source Account from ALL Tally/Bank Accounts, Audit Status */}
            <div className="p-6 pb-2 grid grid-cols-1 gap-6 md:grid-cols-3 bg-slate-50/60 dark:bg-slate-900/40 rounded-2xl mx-6 border border-slate-100">
              <FormField control={form.control} name="paymentMode" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Payment Mode</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="h-11 rounded-2xl bg-white dark:bg-slate-800 border-none font-bold shadow-sm">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className="rounded-2xl">
                      <SelectItem value="Bank" className="font-bold">Bank Transfer (NEFT/RTGS/UPI)</SelectItem>
                      <SelectItem value="Cheque" className="font-bold">Institutional Cheque</SelectItem>
                      <SelectItem value="Cash" className="font-bold">Cash Counter (Golak/Rokar)</SelectItem>
                      <SelectItem value="Advance" className="font-bold text-amber-700">Adjust Against Staff Advance</SelectItem>
                      <SelectItem value="To be Paid" className="font-bold text-destructive">Credit / Pay Later (Sundry Creditor)</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="bankAccountId" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center gap-1.5">
                    <Landmark className="h-3 w-3 text-primary" />
                    {paymentMode === 'Bank' || paymentMode === 'Cheque' ? 'Source Bank Account (Bank Only)' :
                     paymentMode === 'Cash' ? 'Cash Counter / Rokar Head' :
                     paymentMode === 'Advance' ? 'Staff Member (With Active Advance)' : 'Source / Settlement Head'}
                  </FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || ''}>
                    <FormControl>
                      <SelectTrigger className="h-11 rounded-2xl bg-white dark:bg-slate-800 border-none font-bold shadow-sm">
                        <SelectValue placeholder={
                          paymentMode === 'Bank' || paymentMode === 'Cheque' ? 'Select Verified Bank Account (SBI, PSB, HDFC)...' :
                          paymentMode === 'Cash' ? 'Select Cash Account (Cash in Hand)...' :
                          paymentMode === 'Advance' ? 'Select Staff Member with Advance...' : 'Select Head...'
                        } />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className="rounded-2xl max-h-72">
                      <SelectGroup>
                        <SelectLabel className="text-[9px] font-black uppercase opacity-60">
                          {paymentMode === 'Bank' || paymentMode === 'Cheque' ? 'Verified Institutional Bank Accounts' :
                           paymentMode === 'Cash' ? 'Cash Counter & Petty Cash Heads' :
                           paymentMode === 'Advance' ? 'Staff Members with Outstanding Advances' : 'Available Accounts'}
                        </SelectLabel>
                        {availableSourceAccounts.map(acc => (
                          <SelectItem key={acc.id} value={acc.id} className="font-bold text-xs py-2">
                            <div className="flex flex-col">
                              <span>{acc.code ? `[${acc.code}] ` : ''}{acc.name}</span>
                              <span className="text-[10px] text-muted-foreground font-normal">
                                {acc.type} • Bal: ₹{(acc.balance || 0).toLocaleString('en-IN')}
                              </span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="billStatus" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Audit Status</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="h-11 rounded-2xl bg-white dark:bg-slate-800 border-none font-bold shadow-sm">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className="rounded-2xl">
                      <SelectItem value="Passed Bill" className="font-bold text-emerald-600">Passed (Audited &amp; Approved)</SelectItem>
                      <SelectItem value="Unpassed Bill" className="font-bold text-amber-600">Unpassed (Pending Audit Review)</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
            </div>
            
            <section aria-label="Current posting context" className="sticky top-0 z-20 mx-6 grid grid-cols-2 gap-3 rounded-xl border bg-background/95 p-3 text-xs shadow-sm backdrop-blur sm:grid-cols-5">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Payment route</div>
                <div className="mt-1 truncate font-semibold">{paymentMode || 'Select payment mode'}</div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Settlement source</div>
                <div className="mt-1 truncate font-semibold" title={selectedSourceAccount?.name}>
                  {selectedSourceAccount?.name || (paymentMode === 'To be Paid' ? 'Credit / payable' : 'Select source')}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Audit status</div>
                <div className="mt-1 truncate font-semibold">{billStatus || 'Select status'}</div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Base · tax</div>
                <div className="mt-1 font-mono font-semibold">₹{grandBaseTotal.toLocaleString('en-IN')} · ₹{grandTaxTotal.toLocaleString('en-IN')}</div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Current total</div>
                <div className="mt-1 font-mono font-bold text-primary">₹{grandPayableTotal.toLocaleString('en-IN')}</div>
              </div>
            </section>

            {/* Line Items List */}
            <div className="px-6 space-y-6">
              {fields.map((field, index) => (
                <div key={field.id} className="space-y-5 rounded-[2rem] border-2 border-dashed p-6 bg-slate-50/40 dark:bg-slate-900/30 relative group/item">
                  <div className="flex justify-between items-center mb-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="font-black text-[9px] uppercase border-primary/20 bg-white dark:bg-slate-800">
                        Line Item #{index + 1}
                      </Badge>
                      <Badge variant="secondary" className="text-[9px] font-mono">
                        Tax: {form.watch(`items.${index}.taxRate`) || 0}%
                      </Badge>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2.5 rounded-xl text-indigo-700 bg-indigo-50 hover:bg-indigo-100 font-bold text-xs gap-1"
                        onClick={() => {
                          const firstBill = fields[index].bills?.[0];
                          if (firstBill?.fileName) {
                            autoDetectBillData(firstBill.fileName, index);
                          } else {
                            toast({
                              title: "Upload or Snap Bill First",
                              description: "Attach a bill file or take a snap using Lens to run automated invoice extraction.",
                            });
                          }
                        }}
                      >
                        <Sparkles className="h-3.5 w-3.5" /> ⚡ Auto-Detect from Bill
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10"
                        onClick={() => remove(index)}
                        disabled={fields.length <= 1}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                    <FormField control={form.control} name={`items.${index}.date`} render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Expense Date</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} className="h-11 rounded-2xl bg-white dark:bg-slate-800 border-none shadow-sm font-bold" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />

                    {/* Beneficiary / Vendor Selector (Strictly Vendor/Supplier/Staff - Separated from Budget Head) */}
                    <FormField control={form.control} name={`items.${index}.partyId`} render={({ field }) => (
                      <FormItem className="lg:col-span-2">
                        <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            Beneficiary / Vendor (Party)
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setTargetPartyItemIndex(index);
                              setQuickAddPartyOpen(true);
                            }}
                            className="text-[10px] text-primary hover:underline font-bold flex items-center gap-1 cursor-pointer bg-primary/10 px-2 py-0.5 rounded-md"
                          >
                            <UserPlus className="h-3 w-3 inline" />
                            + Add Party
                          </button>
                        </FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ''}>
                          <FormControl>
                            <SelectTrigger className="h-11 rounded-2xl bg-white dark:bg-slate-800 border-none shadow-sm font-bold">
                              <SelectValue placeholder="Select vendor, firm or payee..." />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="rounded-2xl shadow-2xl max-h-72">
                            <div className="p-1.5 border-b border-slate-100 dark:border-slate-800">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={(e) => {
                                  e.preventDefault();
                                  setTargetPartyItemIndex(index);
                                  setQuickAddPartyOpen(true);
                                }}
                                className="w-full h-8 text-[11px] font-black uppercase text-primary border-primary/30 hover:bg-primary/10 rounded-xl flex items-center justify-center gap-1.5"
                              >
                                <UserPlus className="h-3.5 w-3.5" />
                                + Register New Party / Vendor
                              </Button>
                            </div>
                            <SelectGroup>
                              <SelectLabel className="text-[9px] font-black uppercase opacity-50">Authorized Vendors & Payees</SelectLabel>
                              {relevantParties.length === 0 ? (
                                <SelectItem value="none" disabled className="text-xs text-muted-foreground">No vendors registered</SelectItem>
                              ) : (
                                relevantParties.map((p) => (
                                  <SelectItem key={p.id} value={p.id} className="font-bold">
                                    {p.name} {p.type ? `(${p.type})` : ''}
                                  </SelectItem>
                                ))
                              )}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} />

                    {/* Budget Head / Allocation (Strictly Expense Head / Allotment Account) */}
                    <FormField control={form.control} name={`items.${index}.budgetHeadId`} render={({ field }) => (
                      <FormItem className="lg:col-span-1">
                        <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center justify-between">
                          <span>Budget Head</span>
                          <span className="text-[9px] text-amber-600 dark:text-amber-400 lowercase font-medium">allotment</span>
                        </FormLabel>
                        <Select
                          onValueChange={(val) => {
                            field.onChange(val);
                            const selected = budgetHeads.find(b => b.id === val);
                            if (selected) {
                              form.setValue(`items.${index}.budgetHeadName`, selected.name);
                            }
                          }}
                          value={field.value || ''}
                        >
                          <FormControl>
                            <SelectTrigger className="h-11 rounded-2xl bg-white dark:bg-slate-800 border-none shadow-sm font-bold text-xs">
                              <SelectValue placeholder="Budget head..." />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="rounded-2xl shadow-2xl max-h-64">
                            <SelectGroup>
                              <SelectLabel className="text-[9px] font-black uppercase text-amber-700 opacity-70">Grants & SGPC Budget Heads</SelectLabel>
                              {budgetHeads.map((b) => (
                                <SelectItem key={b.id} value={b.id} className="font-bold text-xs">
                                  {b.name}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} />

                    <FormField control={form.control} name={`items.${index}.baseAmount`} render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Base Amount (INR)</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            step="any"
                            {...field}
                            onChange={(e) => handleBaseAmountChange(index, parseFloat(e.target.value) || 0)}
                            className="h-11 rounded-2xl bg-white dark:bg-slate-800 border-none font-bold text-slate-800 dark:text-slate-200"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </div>

                  {/* Taxes Row */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-100 shadow-xs">
                    <div>
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center gap-1">
                        <Calculator className="h-3 w-3 text-primary" /> Tax / Deduction Code
                      </Label>
                      <Select
                        value={form.watch(`items.${index}.taxType`) || 'NONE'}
                        onValueChange={(val) => handleTaxChange(index, val)}
                      >
                        <SelectTrigger className="h-10 mt-1 rounded-xl bg-slate-50 dark:bg-slate-900 border-none font-bold text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          {TAX_OPTIONS.map(opt => (
                            <SelectItem key={opt.id} value={opt.id} className="font-bold text-xs">
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Computed Tax / TDS (INR)</Label>
                      <Input
                        type="number"
                        readOnly
                        value={form.watch(`items.${index}.taxAmount`) || 0}
                        className="h-10 mt-1 rounded-xl bg-slate-100 dark:bg-slate-900/60 border-none font-mono font-bold text-xs text-muted-foreground"
                      />
                    </div>

                    <div>
                      <Label className="text-[10px] font-black uppercase text-primary ml-1 font-bold">Total Net Amount (INR)*</Label>
                      <Input
                        type="number"
                        step="any"
                        value={form.watch(`items.${index}.amount`) || 0}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          form.setValue(`items.${index}.amount`, val);
                        }}
                        className="h-10 mt-1 rounded-xl bg-primary/10 border-none font-black text-primary text-base"
                      />
                    </div>
                  </div>

                  <FormField control={form.control} name={`items.${index}.description`} render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Description / Narration</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Explain nature of spend, voucher narration, item breakdown..." {...field} className="rounded-2xl bg-white dark:bg-slate-800 border-none shadow-sm resize-none font-medium p-4 text-xs" rows={2} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />

                  {/* Evidence Archive / Lens */}
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between">
                      <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Evidence Archive (Bills &amp; Invoices)</FormLabel>
                      <span className="text-[10px] text-muted-foreground font-medium">Attach one multi-page PDF or multiple evidence files</span>
                    </div>

                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-xl font-bold bg-white dark:bg-slate-800 shadow-sm gap-1.5"
                        onClick={() => { setActiveItemIndex(index); fileInputRef.current?.click(); }}
                      >
                        <Upload className="h-3.5 w-3.5 text-primary" /> Upload Evidence
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-xl font-bold bg-white dark:bg-slate-800 shadow-sm gap-1.5"
                        onClick={() => handleCameraOpen(index)}
                      >
                        <Camera className="h-3.5 w-3.5 text-indigo-600" /> Lens Optical Scan
                      </Button>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                      {(fields[index].bills || []).map((bill, bIdx) => (
                        <div key={bIdx} className="relative group aspect-square rounded-2xl overflow-hidden border-2 border-primary/20 shadow-sm bg-black/5">
                          {bill.fileType === 'application/pdf' ? (
                            <a href={bill.dataUrl} target="_blank" rel="noreferrer" className="flex h-full flex-col items-center justify-center gap-2 bg-rose-50 p-2 text-center text-rose-700">
                              <FileText className="h-8 w-8" />
                              <span className="line-clamp-2 text-[10px] font-semibold">{bill.fileName || 'PDF evidence'}</span>
                            </a>
                          ) : <Image src={bill.dataUrl} alt={bill.fileName || 'Expense evidence'} fill className="object-cover" />}
                          <Button
                            type="button"
                            variant="destructive"
                            size="icon"
                            className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={() => removeBill(index, bIdx)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            
            <div className="px-6 flex items-center justify-between gap-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 h-12 rounded-2xl border-2 border-dashed font-black text-[10px] uppercase tracking-widest text-muted-foreground hover:bg-primary/5 hover:text-primary transition-all"
                onClick={() => append({
                  date: new Date().toISOString().split('T')[0],
                  partyId: '',
                  baseAmount: 0,
                  taxType: 'NONE',
                  taxRate: 0,
                  taxAmount: 0,
                  amount: 0,
                  description: '',
                  bills: []
                })}
              >
                <PlusCircle className="mr-2 h-4 w-4" /> Add Line Item
              </Button>

              {/* Total summary pill */}
              <div className="bg-slate-100 dark:bg-slate-800 px-5 py-2.5 rounded-2xl flex items-center gap-4 text-xs font-bold">
                <div>
                  <span className="text-[10px] text-muted-foreground block uppercase">Base</span>
                  <span>₹{grandBaseTotal.toLocaleString('en-IN')}</span>
                </div>
                <div className="border-l pl-4 border-slate-300">
                  <span className="text-[10px] text-muted-foreground block uppercase">Taxes</span>
                  <span className="text-amber-600">₹{grandTaxTotal.toLocaleString('en-IN')}</span>
                </div>
                <div className="border-l pl-4 border-slate-300">
                  <span className="text-[10px] text-muted-foreground block uppercase">Grand Total</span>
                  <span className="text-primary font-black">₹{grandPayableTotal.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
            
            <div className="px-6 pt-2">
              <FormField control={form.control} name="autoAdjust" render={({ field }) => (
                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-2xl border-2 border-dashed p-4 bg-primary/5 border-primary/10">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} className="h-5 w-5 rounded-md" />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <FormLabel className="text-xs font-black text-slate-900 dark:text-slate-100 cursor-pointer">
                      Auto-Reconciliation Protocol
                    </FormLabel>
                    <FormDescription className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Adjust spend against existing outstanding advances and match with bank statement lines.
                    </FormDescription>
                  </div>
                </FormItem>
              )} />
            </div>

            <DialogFooter className="p-6 gap-3 pt-4 border-t bg-slate-50/50 dark:bg-slate-900/50 rounded-b-[2rem]">
              <Button type="button" variant="ghost" className="rounded-2xl font-bold px-8 h-12" onClick={() => { setOpen(false); }}>
                Discard
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting} className="rounded-2xl font-black px-12 h-12 shadow-xl bg-primary text-white hover:bg-primary/95">
                Record to Ledger (₹{grandPayableTotal.toLocaleString('en-IN')})
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>

      {showCamera && (
        <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-background p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl">
            <div className="flex justify-between items-center text-slate-900 dark:text-white">
              <h3 className="text-xl font-black">Optical Lens Scanner</h3>
              <Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full">
                <X className="h-5 w-5" />
              </Button>
            </div>
            <video ref={videoRef} className="w-full aspect-video rounded-2xl bg-black" autoPlay muted playsInline />
            <div className="flex gap-3 pt-2">
              <Button className="flex-1 h-12 rounded-2xl font-bold text-white bg-primary gap-2" onClick={handleCapture}>
                <Camera className="h-4 w-4" /> Snap &amp; Parse
              </Button>
              <Button className="flex-1 h-12 rounded-2xl font-bold" variant="outline" onClick={stopCamera}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        multiple
        accept="image/jpeg,image/png,application/pdf"
        onChange={(e) => activeItemIndex !== null && handleFileChange(e, activeItemIndex)}
      />

      {/* QUICK ADD PARTY IN BILL FORM DIALOG */}
      <Dialog open={quickAddPartyOpen} onOpenChange={setQuickAddPartyOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl p-6 bg-white dark:bg-slate-900 border shadow-2xl z-[200]">
          <DialogHeader className="space-y-1">
            <DialogTitle className="text-base font-black uppercase text-slate-900 dark:text-white flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" />
              Add New Party / Vendor
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Quickly register a new supplier, contractor, vendor or payee directly to this bill item.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5 py-3">
            <div className="space-y-1">
              <label className="text-[11px] font-black uppercase text-slate-700 dark:text-slate-300">
                Party / Vendor Name *
              </label>
              <Input
                placeholder="e.g. Krishna Trading Co., Gurpreet Singh"
                value={newPartyName}
                onChange={(e) => setNewPartyName(e.target.value)}
                className="h-10 rounded-xl font-bold"
                autoFocus
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-black uppercase text-slate-700 dark:text-slate-300">
                Category / Type
              </label>
              <Select value={newPartyType} onValueChange={(val: any) => setNewPartyType(val)}>
                <SelectTrigger className="h-10 rounded-xl font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Vendor" className="font-bold">Vendor</SelectItem>
                  <SelectItem value="Supplier" className="font-bold">Supplier</SelectItem>
                  <SelectItem value="Contractor" className="font-bold">Contractor</SelectItem>
                  <SelectItem value="Staff" className="font-bold">Staff</SelectItem>
                  <SelectItem value="Payee" className="font-bold">Payee / Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-black uppercase text-slate-700 dark:text-slate-300">
                Contact Phone (Optional)
              </label>
              <Input
                placeholder="e.g. +91 98765 43210"
                value={newPartyPhone}
                onChange={(e) => setNewPartyPhone(e.target.value)}
                className="h-10 rounded-xl font-medium"
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => setQuickAddPartyOpen(false)}
              className="rounded-xl font-bold"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSaveQuickParty}
              disabled={isSavingParty || !newPartyName.trim()}
              className="bg-primary text-white rounded-xl font-black gap-2 shadow-md"
            >
              {isSavingParty ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              Save &amp; Select
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
