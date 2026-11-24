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
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useFinancialYear } from '@/context/financial-year-context';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { 
  Calendar, 
  Search, 
  Plus, 
  Download, 
  Printer, 
  ArrowDownLeft, 
  ArrowUpRight, 
  RefreshCw, 
  CheckCircle2, 
  Building2, 
  FileText, 
  Wallet, 
  CreditCard,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  FileSpreadsheet,
  UploadCloud,
  ExternalLink,
  Eye,
  Filter,
  Sparkles,
  Layers,
  Landmark,
  FileCheck2,
  LockKeyhole,
  UnlockKeyhole,
  Trash2,
  Paperclip,
  Receipt,
  ShieldAlert,
  X
} from 'lucide-react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { DayBookEntry, VoucherAttachment } from '@/lib/types';
import { useData } from '@/context/data-context';
import { getStoredDayBook, saveStoredDayBook, getStoredAccounts, saveStoredAccounts } from '@/lib/accounts-store';
import { parseExcelTallyData, parseTallyXml, autoMapTallyLedgers, commitTallyImportBatch, downloadTallyImportTemplate, getFinancialYear } from '@/lib/tally-importer';
import { resolveAuthenticatedBranchName, isRawIdentifier } from '@/lib/reporting/report-formatters';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

function numberToWordsINR(amount: number): string {
  if (isNaN(amount) || amount === 0) return 'Zero Rupees Only';
  const units = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  
  function numToWords(n: number): string {
    let str = '';
    if (n >= 10000000) {
      str += numToWords(Math.floor(n / 10000000)) + ' Crore ';
      n %= 10000000;
    }
    if (n >= 100000) {
      str += numToWords(Math.floor(n / 100000)) + ' Lakh ';
      n %= 100000;
    }
    if (n >= 1000) {
      str += numToWords(Math.floor(n / 1000)) + ' Thousand ';
      n %= 1000;
    }
    if (n >= 100) {
      str += numToWords(Math.floor(n / 100)) + ' Hundred ';
      n %= 100;
    }
    if (n > 0) {
      if (str !== '') str += 'and ';
      if (n < 20) {
        str += units[n] + ' ';
      } else {
        str += tens[Math.floor(n / 10)] + ' ' + (n % 10 > 0 ? units[n % 10] + ' ' : '');
      }
    }
    return str.trim();
  }

  const integerPart = Math.floor(Math.abs(amount));
  const decimalPart = Math.round((Math.abs(amount) - integerPart) * 100);

  let result = numToWords(integerPart) + ' Rupees';
  if (decimalPart > 0) {
    result += ' and ' + numToWords(decimalPart) + ' Paise';
  }
  return result + ' Only';
}

export default function DayBookPage() {
  const { toast } = useToast();
  const { currentUser, currentUserProfile, currentBranchId, branches } = useData();
  const { selectedFinancialYear, setSelectedFinancialYear } = useFinancialYear();
  useEffect(() => {
    if (selectedFinancialYear === 'ALL') {
      const start = Number(getFinancialYear(new Date()).slice(0, 4));
      setSelectedFinancialYear(`${start}-${start + 1}`);
    }
  }, [selectedFinancialYear, setSelectedFinancialYear]);

  // Resolved authoritative branch name (always human-readable school name, never raw ID)
  const resolvedBranchName = useMemo(() => {
    const res = resolveAuthenticatedBranchName(
      currentUserProfile,
      branches,
      currentBranchId,
      'BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA'
    );
    return res.name;
  }, [currentUserProfile, currentBranchId, branches]);

  // Date Filter Mode: 'single' | 'range'
  const [dateFilterMode, setDateFilterMode] = useState<'single' | 'range'>('single');
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [startDate, setStartDate] = useState<string>(todayStr);
  const [endDate, setEndDate] = useState<string>(todayStr);

  const [localEntries, setLocalEntries] = useState<DayBookEntry[]>([]);
  const [serverEntries, setServerEntries] = useState<DayBookEntry[]>([]);
  const entries = useMemo(() => [...serverEntries, ...localEntries], [serverEntries, localEntries]);
  
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [registerTab, setRegisterTab] = useState<'ALL' | 'CASH' | 'BANK'>('ALL');
  const lockKey = `sgpc_daybook_locked_${currentBranchId || currentUserProfile?.branchId || 'central'}_${selectedDate}`;
  const [isDayLocked, setIsDayLocked] = useState(false);
  useEffect(() => { setIsDayLocked(localStorage.getItem(lockKey) === '1'); }, [lockKey]);
  const toggleDayLock = () => {
    const next = !isDayLocked;
    if (next) localStorage.setItem(lockKey, '1'); else localStorage.removeItem(lockKey);
    setIsDayLocked(next);
    toast({ title: next ? 'Day book locked' : 'Day book unlocked', description: `${selectedDate} is ${next ? 'protected from new local entries' : 'open for editing'}.` });
  };
  const deleteDisplayedEntries = () => {
    if (isDayLocked) return;
    const deletable = dateEntries.filter(entry => !String(entry.id || '').startsWith('accounting-journal:'));
    if (!deletable.length) return;
    if (!window.confirm(`Delete ${deletable.length} local voucher(s) from the displayed date range? Server-posted journals are retained.`)) return;
    const deletedIds = new Set(deletable.map(entry => entry.id));
    handleSaveEntries(localEntries.filter(entry => !deletedIds.has(entry.id)));
    toast({ title: 'Displayed vouchers deleted', description: `${deletable.length} local voucher(s) removed.` });
  };

  // Dialog States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedVoucherForModal, setSelectedVoucherForModal] = useState<DayBookEntry | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<VoucherAttachment | null>(null);
  const [isTallyImportOpen, setIsTallyImportOpen] = useState(false);
  const [isParsingTally, setIsParsingTally] = useState(false);
  const [isImportingTally, setIsImportingTally] = useState(false);
  const [tallyFile, setTallyFile] = useState<File | null>(null);
  const [parsedTallyData, setParsedTallyData] = useState<{
    vouchers: any[];
    ledgers: any[];
    companyName: string;
    receiptsCount: number;
    paymentsCount: number;
    cashCount: number;
    totalAmount: number;
  } | null>(null);
  const [importTargetOption, setImportTargetOption] = useState<'DAY_BOOK_CASH' | 'ALL_MODULES'>('ALL_MODULES');

  // Form State for New Voucher
  const [formData, setFormData] = useState({
    voucherType: 'Receipt' as 'Receipt' | 'Payment' | 'Contra' | 'Journal',
    debitAccount: '',
    creditAccount: '',
    particulars: '',
    paymentMode: 'Cash' as 'Cash' | 'Bank' | 'Cheque' | 'Online' | 'Journal',
    chequeOrRefNo: '',
    amount: '',
  });

  const accounts = useMemo(() => getStoredAccounts(), []);

  useEffect(() => {
    setLocalEntries(getStoredDayBook());
  }, []);

  // Server-posted journals load
  useEffect(() => {
    let cancelled = false;
    const loadServerJournals = async () => {
      if (!currentUser) {
        setServerEntries([]);
        return;
      }
      try {
        const token = await currentUser.getIdToken();
        const branchQuery = currentBranchId ? `?branchId=${encodeURIComponent(currentBranchId)}&limit=500` : '?limit=500';
        const response = await fetch(`/api/accounting/post${branchQuery}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.entries)) {
          throw new Error(result.error || 'Unable to load server-posted journals.');
        }
        const mapped: DayBookEntry[] = result.entries.flatMap((journal: any) =>
          (Array.isArray(journal.lines) ? journal.lines : []).map((line: any, index: number) => ({
            id: `accounting-journal:${journal.id}:${line.lineNo || index + 1}`,
            date: String(journal.accountingDate || ''),
            time: String(journal.postedAt || ''),
            voucherNumber: String(journal.id || journal.eventId || ''),
            voucherNo: String(journal.id || journal.eventId || ''),
            voucherType: 'Journal' as const,
            debitAccount: Number(line.debit || 0) > 0 ? String(line.accountId || '') : '',
            creditAccount: Number(line.credit || 0) > 0 ? String(line.accountId || '') : '',
            particulars: String(line.narration || journal.narration || ''),
            paymentMode: 'Journal' as const,
            chequeOrRefNo: String(journal.sourceRecordId || ''),
            amount: Math.max(Number(line.debit || 0), Number(line.credit || 0)),
            sourceType: 'manual' as const,
            sourceId: `accounting-journal:${journal.id}`,
            branchId: String(journal.branchId || ''),
          }))
        );
        if (!cancelled) setServerEntries(mapped);
      } catch (error) {
        if (!cancelled) {
          setServerEntries([]);
          console.error('[Day Book] Server journal feed unavailable', error);
        }
      }
    };
    void loadServerJournals();
    return () => { cancelled = true; };
  }, [currentUser, currentBranchId]);

  const handleSaveEntries = (updated: DayBookEntry[]) => {
    const onlyLocalEntries = updated.filter(entry => !String(entry.id || '').startsWith('accounting-journal:'));
    setLocalEntries(onlyLocalEntries);
    saveStoredDayBook(onlyLocalEntries);
  };

  // Quick Date Navigation / Presets
  const changeDate = (days: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + days);
    const newD = d.toISOString().split('T')[0];
    setSelectedDate(newD);
    setStartDate(newD);
    setEndDate(newD);
  };

  const setPreset = (preset: 'today' | 'yesterday' | 'week' | 'month' | 'fy2026' | 'all') => {
    const now = new Date();
    if (preset === 'today') {
      const d = now.toISOString().split('T')[0];
      setSelectedDate(d);
      setStartDate(d);
      setEndDate(d);
      setDateFilterMode('single');
    } else if (preset === 'yesterday') {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const d = y.toISOString().split('T')[0];
      setSelectedDate(d);
      setStartDate(d);
      setEndDate(d);
      setDateFilterMode('single');
    } else if (preset === 'week') {
      const past = new Date();
      past.setDate(past.getDate() - 7);
      setStartDate(past.toISOString().split('T')[0]);
      setEndDate(now.toISOString().split('T')[0]);
      setDateFilterMode('range');
    } else if (preset === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      setStartDate(start);
      setEndDate(now.toISOString().split('T')[0]);
      setDateFilterMode('range');
    } else if (preset === 'fy2026') {
      setStartDate('2026-04-01');
      setEndDate('2027-03-31');
      setDateFilterMode('range');
    } else if (preset === 'all') {
      setStartDate('2020-01-01');
      setEndDate('2030-12-31');
      setDateFilterMode('range');
    }
  };

  // Date-to-Date Filtered Entries
  const dateEntries = useMemo(() => {
    return entries.filter(e => {
      // Date condition
      const entryDate = String(e.date || '').slice(0, 10);
      let matchesDate = false;
      if (dateFilterMode === 'single') {
        matchesDate = entryDate === selectedDate;
      } else {
        matchesDate = (!startDate || entryDate >= startDate) && (!endDate || entryDate <= endDate);
      }

      // Type condition
      const matchesType = typeFilter === 'ALL' || e.voucherType.toUpperCase() === typeFilter;

      // Register Tab (Cash Book vs Bank Book vs All)
      let matchesRegister = true;
      const lowerDebit = String(e.debitAccount || '').toLowerCase();
      const lowerCredit = String(e.creditAccount || '').toLowerCase();
      const lowerMode = String(e.paymentMode || '').toLowerCase();
      const isCash = lowerDebit.includes('cash') || lowerCredit.includes('cash') || lowerMode === 'cash';
      const isBank = lowerDebit.includes('bank') || lowerCredit.includes('bank') || ['bank', 'cheque', 'online', 'upi'].includes(lowerMode);

      if (registerTab === 'CASH') matchesRegister = isCash;
      if (registerTab === 'BANK') matchesRegister = isBank;

      // Search condition
      const q = searchTerm.toLowerCase();
      const matchesSearch = !q ||
        e.voucherNumber.toLowerCase().includes(q) ||
        e.particulars.toLowerCase().includes(q) ||
        e.debitAccount.toLowerCase().includes(q) ||
        e.creditAccount.toLowerCase().includes(q) ||
        (Boolean(e.chequeOrRefNo) && String(e.chequeOrRefNo).toLowerCase().includes(q));

      return matchesDate && matchesType && matchesRegister && matchesSearch;
    });
  }, [entries, dateFilterMode, selectedDate, startDate, endDate, typeFilter, registerTab, searchTerm]);

  // Summary Metrics for the filtered period
  const periodSummary = useMemo(() => {
    const receipts = dateEntries
      .filter(e => e.voucherType === 'Receipt' || (e.voucherType === 'Contra' && e.debitAccount.toLowerCase().includes('cash')))
      .reduce((sum, e) => sum + e.amount, 0);
    const payments = dateEntries
      .filter(e => e.voucherType === 'Payment' || (e.voucherType === 'Contra' && e.creditAccount.toLowerCase().includes('cash')))
      .reduce((sum, e) => sum + e.amount, 0);
    const openingEstimate = accounts.find(a => a.name.toLowerCase().includes('cash in hand'))?.openingBalance || 0;
    const closingEstimate = openingEstimate + receipts - payments;
    return { receipts, payments, openingEstimate, closingEstimate, totalVouchers: dateEntries.length };
  }, [dateEntries, accounts]);

  // Download Individual Voucher PDF with Branch Name
  const handleDownloadVoucherPdf = (entry: DayBookEntry) => {
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      
      // Page styling & Border
      doc.setDrawColor(217, 119, 6); // Amber border
      doc.setLineWidth(1.2);
      doc.rect(8, 8, 194, 281);
      doc.setDrawColor(245, 158, 11);
      doc.setLineWidth(0.3);
      doc.rect(10, 10, 190, 277);

      // Institutional Header
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14.5);
      doc.setTextColor(15, 23, 42);
      doc.text('SHIROMANI GURDWARA PARBANDHAK COMMITTEE, SRI AMRITSAR SAHIB', 105, 20.5, { align: 'center' });

      doc.setFontSize(10.5);
      doc.setTextColor(217, 119, 6);
      doc.text('DIRECTORATE OF EDUCATION', 105, 26.5, { align: 'center' });

      // Resolve branch/school name for this voucher (always real school name, never raw ID)
      let voucherSchoolName = resolvedBranchName;
      const entryBranchId = (entry as any).branchId;
      if (entryBranchId && (!voucherSchoolName || isRawIdentifier(voucherSchoolName) || voucherSchoolName === 'BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA')) {
        const matched = branches?.find((b: any) => b.id === entryBranchId || b.branchId === entryBranchId || b.code === entryBranchId || b.branchCode === entryBranchId);
        const mName = matched?.name || matched?.branchName || (matched as any)?.schoolName || (matched as any)?.displayName;
        if (mName && !isRawIdentifier(mName)) {
          voucherSchoolName = mName.trim();
        }
      }
      if (!voucherSchoolName || isRawIdentifier(voucherSchoolName)) {
        voucherSchoolName = 'BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA';
      }

      // School / Institution Name in prominent bold box
      doc.setFillColor(254, 243, 199);
      doc.roundedRect(16, 31, 178, 12, 2, 2, 'F');
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(120, 53, 15);
      doc.text(voucherSchoolName.toUpperCase(), 105, 38.5, { align: 'center' });

      // Voucher Title Banner
      doc.setFontSize(13);
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      const vchHeading = `OFFICIAL ${entry.voucherType.toUpperCase()} VOUCHER RECEIPT`;
      doc.text(vchHeading, 105, 50, { align: 'center' });

      // Voucher Metadata Grid (Boxed)
      doc.setDrawColor(226, 232, 240);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(16, 54, 178, 26, 2, 2, 'FD');

      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text('VOUCHER NUMBER:', 20, 61);
      doc.text('VOUCHER DATE:', 115, 61);
      doc.text('VOUCHER TYPE:', 20, 69);
      doc.text('PAYMENT MODE:', 115, 69);
      doc.text('REFERENCE / CHQ NO:', 20, 76);
      doc.text('RECORDED TIME:', 115, 76);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(String(entry.voucherNumber || entry.id), 58, 61);
      doc.text(String(entry.date), 147, 61);
      doc.text(String(entry.voucherType), 58, 69);
      doc.text(String(entry.paymentMode || 'Bank'), 147, 69);
      doc.text(String(entry.chequeOrRefNo || 'N/A'), 58, 76);
      doc.text(String(entry.time || '10:00 AM'), 147, 76);

      // Ledger Table with Clear Double-Entry Presentation and Formatted Amounts
      const tableStartY = 85;
      const formattedAmount = `Rs. ${Number(entry.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

      (doc as any).autoTable({
        startY: tableStartY,
        margin: { left: 16, right: 16 },
        head: [['Particulars & Account Heads', 'Code / Ref', 'Debit (Dr - Rs.)', 'Credit (Cr - Rs.)']],
        body: [
          [
            `Dr. ${entry.debitAccount || 'Debit Account'}`,
            entry.chequeOrRefNo || 'N/A',
            formattedAmount,
            '-'
          ],
          [
            `Cr. ${entry.creditAccount || 'Credit Account'}\n\nNarration:\n${entry.particulars || 'Transaction posted into General Ledger.'}`,
            entry.chequeOrRefNo || 'N/A',
            '-',
            formattedAmount
          ],
          [
            'TOTAL VOUCHER AMOUNT',
            '',
            formattedAmount,
            formattedAmount
          ]
        ],
        theme: 'grid',
        headStyles: {
          fillColor: [15, 23, 42],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8.5,
          halign: 'left',
        },
        columnStyles: {
          0: { cellWidth: 88, fontSize: 8.5 },
          1: { cellWidth: 24, fontSize: 8, halign: 'center' },
          2: { cellWidth: 33, fontSize: 8.5, halign: 'right', fontStyle: 'bold' },
          3: { cellWidth: 33, fontSize: 8.5, halign: 'right', fontStyle: 'bold' },
        },
        styles: {
          cellPadding: 3,
          valign: 'middle',
          overflow: 'linebreak',
        }
      });

      const finalY = (doc as any).lastAutoTable?.finalY || 140;

      // Amount in Words Box
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(16, finalY + 4, 178, 14, 2, 2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text('AMOUNT IN WORDS:', 20, finalY + 10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      const words = numberToWordsINR(Number(entry.amount));
      doc.text(words, 58, finalY + 10, { maxWidth: 132 });

      // Audit Stamp Box
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(16, finalY + 22, 178, 18, 2, 2, 'D');
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text('Authenticated transaction posted into SGPC General Ledger double-entry books with complete audit trail.', 20, finalY + 28);
      doc.text(`Generated securely from SGPC Cloud Portal on ${new Date().toLocaleString('en-IN')}.`, 20, finalY + 34);

      // Three Official Signature Blocks
      const sigY = finalY + 54;
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.4);

      // 1. Prepared by Cashier
      doc.line(22, sigY, 68, sigY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('PREPARED BY', 45, sigY + 5, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Cashier / Accounts Clerk', 45, sigY + 9, { align: 'center' });

      // 2. Verified by Bursar
      doc.line(82, sigY, 128, sigY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('VERIFIED BY', 105, sigY + 5, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Bursar / Accountant', 105, sigY + 9, { align: 'center' });

      // 3. Approved by Principal
      doc.line(142, sigY, 188, sigY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('SANCTIONED BY', 165, sigY + 5, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Principal / Head of Inst.', 165, sigY + 9, { align: 'center' });

      // Save PDF
      const sanitizedBranch = voucherSchoolName.replace(/[^a-zA-Z0-9]/g, '_');
      doc.save(`Voucher_${entry.voucherNumber || entry.id}_${sanitizedBranch}.pdf`);
      toast({
        title: 'Voucher PDF Downloaded',
        description: `Official voucher receipt for ${entry.voucherNumber} exported.`,
      });
    } catch (err: any) {
      console.error('Error generating voucher PDF:', err);
      toast({
        variant: 'destructive',
        title: 'PDF Generation Failed',
        description: err.message || 'Could not build voucher PDF.',
      });
    }
  };

  // Download Date-to-Date Register PDF
  const handleDownloadRegisterPdf = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const sanitizedBranch = resolvedBranchName.toUpperCase();
      const dateRangeText = dateFilterMode === 'single'
        ? `Date: ${selectedDate}`
        : `Period: ${startDate} to ${endDate}`;

      // Header
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.text('SHIROMANI GURDWARA PARBANDHAK COMMITTEE, SRI AMRITSAR SAHIB', 148, 11, { align: 'center' });

      doc.setFontSize(10.5);
      doc.setTextColor(217, 119, 6);
      doc.text('DIRECTORATE OF EDUCATION', 148, 16, { align: 'center' });

      doc.setFontSize(11);
      doc.setTextColor(120, 53, 15);
      doc.text(sanitizedBranch, 148, 21.5, { align: 'center' });

      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`OFFICIAL DAY BOOK & CASH REGISTER (${dateRangeText}) • Register: ${registerTab}`, 148, 26.5, { align: 'center' });

      const tableData = dateEntries.map((e, idx) => [
        idx + 1,
        e.date,
        e.time || '10:00 AM',
        e.voucherNumber,
        e.voucherType,
        e.debitAccount,
        e.creditAccount,
        e.particulars,
        e.paymentMode,
        e.chequeOrRefNo || '-',
        `Rs. ${Number(e.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      ]);

      (doc as any).autoTable({
        startY: 30,
        margin: { left: 10, right: 10 },
        head: [['#', 'Date', 'Time', 'Voucher #', 'Type', 'Debit Account', 'Credit Account', 'Particulars & Narration', 'Mode', 'Ref No', 'Amount (INR)']],
        body: tableData,
        theme: 'grid',
        headStyles: {
          fillColor: [15, 23, 42],
          textColor: [255, 255, 255],
          fontSize: 7.5,
          fontStyle: 'bold',
        },
        styles: {
          fontSize: 7,
          cellPadding: 2,
          valign: 'middle',
        },
        columnStyles: {
          0: { cellWidth: 8, halign: 'center' },
          1: { cellWidth: 16 },
          2: { cellWidth: 14 },
          3: { cellWidth: 22, fontStyle: 'bold' },
          4: { cellWidth: 16, halign: 'center' },
          5: { cellWidth: 34 },
          6: { cellWidth: 34 },
          7: { cellWidth: 58 },
          8: { cellWidth: 16, halign: 'center' },
          9: { cellWidth: 18, halign: 'center' },
          10: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
        }
      });

      const finalY = (doc as any).lastAutoTable?.finalY || 160;

      // Summary on bottom
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(`Total Vouchers: ${dateEntries.length} | Total Receipts (Dr): Rs. ${periodSummary.receipts.toLocaleString('en-IN', { minimumFractionDigits: 2 })} | Total Payments (Cr): Rs. ${periodSummary.payments.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 12, finalY + 6);

      // Signatures
      if (finalY < 185) {
        doc.setDrawColor(100, 116, 139);
        doc.setLineWidth(0.3);
        doc.line(20, finalY + 18, 65, finalY + 18);
        doc.text('Prepared by Cashier', 42, finalY + 22, { align: 'center' });

        doc.line(125, finalY + 18, 170, finalY + 18);
        doc.text('Verified by Bursar', 147, finalY + 22, { align: 'center' });

        doc.line(230, finalY + 18, 275, finalY + 18);
        doc.text('Approved by Principal', 252, finalY + 22, { align: 'center' });
      }

      doc.save(`DayBook_${sanitizedBranch}_${dateFilterMode === 'single' ? selectedDate : `${startDate}_to_${endDate}`}.pdf`);
      toast({
        title: 'Register PDF Downloaded',
        description: `Exported ${dateEntries.length} records to PDF.`,
      });
    } catch (err: any) {
      console.error('Error exporting register PDF:', err);
      toast({
        variant: 'destructive',
        title: 'Register PDF Failed',
        description: err.message || 'Could not export register.',
      });
    }
  };

  // Add Voucher Submit
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isDayLocked) {
      toast({ variant: 'destructive', title: 'Day book is locked', description: 'Unlock this date before posting a voucher.' });
      return;
    }
    const rawAmount = parseFloat(formData.amount);
    // Post at paise precision so day-book totals always reconcile with the ledger.
    const amt = Math.round((Number(rawAmount) || 0) * 100) / 100;
    const debitAccount = accounts.find(account => account.name === formData.debitAccount);
    const creditAccount = accounts.find(account => account.name === formData.creditAccount);
    if (!amt || amt <= 0 || !formData.particulars.trim() || !debitAccount || !creditAccount) {
      toast({
        variant: 'destructive',
        title: 'Invalid or Unmapped Entry',
        description: 'Amount, particulars, and valid debit and credit accounts selected from the Chart of Accounts are required.',
      });
      return;
    }
    if (debitAccount.id === creditAccount.id) {
      toast({
        variant: 'destructive',
        title: 'Same Account on Both Sides',
        description: 'Debit and credit must be two different account heads; a voucher cannot post an account against itself.',
      });
      return;
    }

    // Cash in Hand must strictly update from counter settlement, never manual entries
    const isCashInHand = (name: string) => /cash in hand|counter cash|rokar|general golak/i.test(name);
    if (isCashInHand(debitAccount.name) || isCashInHand(creditAccount.name)) {
      toast({
        variant: 'destructive',
        title: 'Manual Cash in Hand Entry Blocked',
        description: 'Cash in Hand cannot be modified manually. All cash movements must originate exclusively from Fee Counter settlements or verified bank deposits.',
      });
      return;
    }

    const postDate = dateFilterMode === 'single' ? selectedDate : endDate || todayStr;
    const newVoucherNumber = `${formData.voucherType.substring(0, 3).toUpperCase()}-${postDate.replace(/-/g, '')}-${String(dateEntries.length + 1).padStart(3, '0')}`;
    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    const newEntry: DayBookEntry = {
      id: `db-${Date.now()}`,
      date: postDate,
      time: nowTime,
      voucherNumber: newVoucherNumber,
      voucherType: formData.voucherType,
      debitAccount: debitAccount.name,
      creditAccount: creditAccount.name,
      particulars: formData.particulars.trim(),
      paymentMode: formData.paymentMode,
      chequeOrRefNo: formData.chequeOrRefNo.trim() || undefined,
      amount: amt,
      sourceType: 'manual',
    };

    const updated = [newEntry, ...entries];
    handleSaveEntries(updated);
    
    // Update account balances
    const updatedAccounts = accounts.map(account => {
      const debitNormal = account.category === 'Asset' || account.category === 'Expense';
      const normalSide: 'Dr' | 'Cr' = debitNormal ? 'Dr' : 'Cr';
      // Work in paise: an unset balance must not become NaN and corrupt the chart.
      const storedBalance = Math.round((Number(account.currentBalance) || 0) * 100);
      const currentNormalBalance = account.balanceType === normalSide ? storedBalance : -storedBalance;
      const debit = account.id === debitAccount.id ? amt : 0;
      const credit = account.id === creditAccount.id ? amt : 0;
      const delta = Math.round((debitNormal ? debit - credit : credit - debit) * 100);
      if (!delta) return account;
      const nextNormalBalance = currentNormalBalance + delta;
      return {
        ...account,
        currentBalance: Math.abs(nextNormalBalance) / 100,
        balanceType: nextNormalBalance >= 0 ? normalSide : (normalSide === 'Dr' ? 'Cr' : 'Dr'),
      };
    });
    saveStoredAccounts(updatedAccounts);

    toast({ title: 'Voucher Posted', description: `${newVoucherNumber} posted successfully into Day Book.` });
    setIsAddOpen(false);
    setFormData({
      voucherType: 'Receipt',
      debitAccount: '',
      creditAccount: '',
      particulars: '',
      paymentMode: 'Cash',
      chequeOrRefNo: '',
      amount: '',
    });
  };

  const handleExportXLSX = () => {
    try {
      const headers = ['Date', 'Time', 'Voucher No', 'Type', 'Debit Account', 'Credit Account', 'Particulars', 'Payment Mode', 'Reference No', 'Amount (INR)'];
      const data = dateEntries.map(e => [
        e.date,
        e.time || '',
        e.voucherNumber,
        e.voucherType,
        e.debitAccount,
        e.creditAccount,
        e.particulars,
        e.paymentMode,
        e.chequeOrRefNo || '',
        e.amount,
      ]);
      const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `DayBook_${dateFilterMode === 'single' ? selectedDate : 'Range'}`);
      XLSX.writeFile(wb, `SGPC_DayBook_${resolvedBranchName.replace(/\s+/g, '_')}_${dateFilterMode === 'single' ? selectedDate : `${startDate}_${endDate}`}.xlsx`);
      toast({ title: 'Excel Exported', description: `Day Book records saved as XLSX.` });
    } catch {
      toast({ variant: 'destructive', title: 'Export Failed', description: 'Could not generate Excel file.' });
    }
  };

  const handleTallyFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsingTally(true);
    setTallyFile(file);
    try {
      let vouchers: any[] = [];
      let ledgers: any[] = [];
      let company = 'Tally Import';

      const fileName = file.name.toLowerCase();
      if (fileName.endsWith('.xml')) {
        const text = await file.text();
        const parsed = parseTallyXml(text);
        vouchers = parsed.vouchers;
        ledgers = parsed.ledgers;
        company = parsed.companyName;
      } else {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const rows: any[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
        const parsed = parseExcelTallyData(rows, file.name.replace(/\.[^.]+$/, ''));
        vouchers = parsed.vouchers;
        ledgers = parsed.ledgers;
        company = file.name.replace(/\.[^.]+$/, '');
      }

      const receiptsCount = vouchers.filter(v => /receipt|rcpt|income|sale/i.test(v.voucherType)).length;
      const paymentsCount = vouchers.filter(v => /payment|pmt|purchase|expense/i.test(v.voucherType)).length;
      const cashCount = vouchers.filter(v => v.entries.some((entry: any) => /cash|rokar|petty cash/i.test(entry.ledgerName))).length;
      const totalAmount = vouchers.reduce((s, v) => s + (v.totalDebit || 0), 0);

      setParsedTallyData({
        vouchers,
        ledgers,
        companyName: company,
        receiptsCount,
        paymentsCount,
        cashCount,
        totalAmount,
      });

      toast({
        title: 'Tally File Parsed Successfully',
        description: `Found ${vouchers.length} vouchers (${cashCount} Cash Book, ${receiptsCount} Receipts, ${paymentsCount} Payments).`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Parse Failed',
        description: err.message || 'Could not parse selected Tally spreadsheet or XML.',
      });
      setParsedTallyData(null);
    } finally {
      setIsParsingTally(false);
    }
  };

  const handleCommitTallyDayBook = async () => {
    if (!parsedTallyData || parsedTallyData.vouchers.length === 0) return;
    setIsImportingTally(true);
    try {
      const mapped = autoMapTallyLedgers(parsedTallyData.ledgers, accounts).map(l => {
        if (!l.mappedAccountId) {
          return { ...l, isNewAccountProposed: true };
        }
        return l;
      });

      const targets = importTargetOption === 'ALL_MODULES'
        ? (['ALL_MODULES'] as any)
        : (['DAY_BOOK', 'CASH_BOOK'] as any);

      const res = await commitTallyImportBatch({
        vouchers: parsedTallyData.vouchers,
        ledgers: mapped,
        companyName: parsedTallyData.companyName,
        sourceFileName: tallyFile?.name || 'DayBook_Import.xlsx',
        financialYear: selectedFinancialYear === 'ALL' ? `${Number(getFinancialYear(new Date()).slice(0, 4))}-${Number(getFinancialYear(new Date()).slice(0, 4)) + 1}` : selectedFinancialYear,
        formatType: tallyFile?.name.endsWith('.xml') ? 'TALLY_XML' : 'TALLY_EXCEL_CSV',
        currentBranchId: currentBranchId || currentUserProfile?.branchId || undefined,
        currentUserName: currentUser?.displayName || 'Day Book Accountant',
        importMode: 'BOTH',
        targetModules: targets,
      });

      if (res.success) {
        setLocalEntries(getStoredDayBook());
        toast({
          title: 'Import Successful! 🟢',
          description: `${res.postedDayBookCount} Day Book entries and ${res.postedCashBookCount} Cash Book records posted.`,
        });
        setIsTallyImportOpen(false);
        setParsedTallyData(null);
        setTallyFile(null);
      } else {
        toast({
          variant: 'destructive',
          title: 'Import Failed',
          description: res.message,
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Import Error',
        description: err.message || 'Failed to post Tally records into Day Book.',
      });
    } finally {
      setIsImportingTally(false);
    }
  };

  return (
    <div className="space-y-6 text-slate-900 pb-16">
      {/* INSTITUTIONAL HEADER & BRANCH IDENTIFICATION */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-amber-500/20 text-amber-700 flex items-center justify-center font-black text-xl shadow-inner border border-amber-300">
              ੴ
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-slate-900">
                  Day Book & Cash Book
                </h1>
                <Badge className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase tracking-wider">
                  Official Register
                </Badge>
              </div>
              <p className="text-xs font-black text-slate-700 uppercase tracking-wider mt-0.5">
                🏛️ {resolvedBranchName}
              </p>
              <p className="text-[11px] font-medium text-muted-foreground">
                ਰੋਜ਼ਨਾਮਚਾ ਅਤੇ ਕੈਸ਼ ਬੁੱਕ • Authoritative double-entry daily registers with voucher receipts & date-to-date audit trail.
              </p>
            </div>
          </div>
        </div>

        {/* TOP ACTION BUTTONS */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={toggleDayLock} className="h-10 px-3 rounded-xl font-bold text-xs gap-1.5">
            {isDayLocked ? <UnlockKeyhole className="h-4 w-4" /> : <LockKeyhole className="h-4 w-4" />}
            {isDayLocked ? `Unlock ${selectedDate}` : `Lock ${selectedDate}`}
          </Button>
          <Button variant="outline" size="sm" onClick={deleteDisplayedEntries} disabled={isDayLocked || !dateEntries.some(entry => !String(entry.id || '').startsWith('accounting-journal:'))} className="h-10 px-3 rounded-xl font-bold text-xs gap-1.5 text-destructive border-destructive/30">
            <Trash2 className="h-4 w-4" /> Delete displayed local entries
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadRegisterPdf}
            className="h-10 px-3.5 rounded-xl font-black text-xs uppercase tracking-wider border-rose-500/40 hover:bg-rose-50 text-rose-800 shadow-sm flex items-center gap-1.5"
          >
            <Download className="h-4 w-4 text-rose-600" />
            <span>Download PDF Register</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportXLSX}
            className="h-10 px-3.5 rounded-xl font-black text-xs uppercase tracking-wider border-blue-500/40 hover:bg-blue-50 text-blue-800 shadow-sm flex items-center gap-1.5"
          >
            <FileSpreadsheet className="h-4 w-4 text-blue-600" />
            <span>Export .xlsx</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsTallyImportOpen(true)}
            className="h-10 px-3.5 rounded-xl font-black text-xs uppercase tracking-wider border-orange-500/50 hover:bg-orange-50 text-orange-800 shadow-sm flex items-center gap-1.5"
          >
            <UploadCloud className="h-4 w-4 text-orange-600" />
            <span>Import Tally</span>
          </Button>

          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button disabled={isDayLocked} className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md flex items-center gap-1.5">
                <Plus className="h-4 w-4" />
                <span>Post Voucher</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[550px] rounded-3xl">
              <DialogHeader>
                <DialogTitle className="text-xl font-black uppercase text-slate-900">
                  Add Daily Cash / Bank Voucher
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground font-medium">
                  Direct entry into institutional day book for {resolvedBranchName}.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleSubmit} className="space-y-4 pt-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Voucher Type *</Label>
                    <Select 
                      value={formData.voucherType} 
                      onValueChange={(v: any) => setFormData({ ...formData, voucherType: v })}
                    >
                      <SelectTrigger className="h-10 rounded-xl font-bold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Receipt">Receipt (ਆਮਦਨ / ਕੈਸ਼ ਇਨ)</SelectItem>
                        <SelectItem value="Payment">Payment (ਭੁਗਤਾਨ / ਕੈਸ਼ ਆਊਟ)</SelectItem>
                        <SelectItem value="Contra">Contra (ਬੈਂਕ-ਕੈਸ਼ ਬਦਲੀ)</SelectItem>
                        <SelectItem value="Journal">Journal Voucher (JV)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Payment Mode *</Label>
                    <Select 
                      value={formData.paymentMode} 
                      onValueChange={(v: any) => setFormData({ ...formData, paymentMode: v })}
                    >
                      <SelectTrigger className="h-10 rounded-xl font-bold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Cash">Cash (ਰੋਕੜ)</SelectItem>
                        <SelectItem value="Bank">Bank Transfer / NEFT</SelectItem>
                        <SelectItem value="Cheque">Bank Cheque</SelectItem>
                        <SelectItem value="Online">Online Gateway / UPI</SelectItem>
                        <SelectItem value="Journal">Book Adjustment</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Debit Account</Label>
                    <Select 
                      value={formData.debitAccount} 
                      onValueChange={v => setFormData({ ...formData, debitAccount: v })}
                    >
                      <SelectTrigger className="h-10 rounded-xl font-bold text-xs truncate">
                        <SelectValue placeholder="Select Debit Account" />
                      </SelectTrigger>
                      <SelectContent className="max-h-60">
                        {accounts.map(a => {
                          const isCash = /cash in hand|counter cash|rokar|general golak/i.test(a.name);
                          return (
                            <SelectItem key={a.id} value={a.name} disabled={isCash} className="text-xs">
                              {a.code} - {a.name} {isCash ? '(Counter Only - Manual Blocked)' : ''}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Credit Account</Label>
                    <Select 
                      value={formData.creditAccount} 
                      onValueChange={v => setFormData({ ...formData, creditAccount: v })}
                    >
                      <SelectTrigger className="h-10 rounded-xl font-bold text-xs truncate">
                        <SelectValue placeholder="Select Credit Account" />
                      </SelectTrigger>
                      <SelectContent className="max-h-60">
                        {accounts.map(a => {
                          const isCash = /cash in hand|counter cash|rokar|general golak/i.test(a.name);
                          return (
                            <SelectItem key={a.id} value={a.name} disabled={isCash} className="text-xs">
                              {a.code} - {a.name} {isCash ? '(Counter Only - Manual Blocked)' : ''}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-[11px] text-amber-900 flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0" />
                  <span>
                    <strong>Statutory Cash Policy:</strong> Cash in Hand updates strictly from Fee Counter daily closures. Manual journal creation for Cash in Hand is blocked.
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Amount (₹) *</Label>
                    <Input 
                      type="number"
                      placeholder="e.g. 25000" 
                      value={formData.amount} 
                      onChange={e => setFormData({ ...formData, amount: e.target.value })}
                      required
                      className="h-10 rounded-xl font-bold text-lg"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Cheque / Reference No.</Label>
                    <Input 
                      placeholder="e.g. CHQ-99410 or UTR" 
                      value={formData.chequeOrRefNo} 
                      onChange={e => setFormData({ ...formData, chequeOrRefNo: e.target.value })}
                      className="h-10 rounded-xl"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Narration / Particulars *</Label>
                  <Input 
                    placeholder="e.g. Daily Fee collection, library books purchase, salary disbursement" 
                    value={formData.particulars} 
                    onChange={e => setFormData({ ...formData, particulars: e.target.value })}
                    required
                    className="h-10 rounded-xl font-medium"
                  />
                </div>

                <DialogFooter className="pt-3">
                  <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)} className="rounded-xl font-bold">
                    Cancel
                  </Button>
                  <Button type="submit" className="rounded-xl font-bold bg-orange-600 hover:bg-orange-500 text-white">
                    Post to Day Book
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* DATE-TO-DATE RANGE FILTER BAR WITH PRESETS */}
      <Card className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Mode Selector & Inputs */}
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setDateFilterMode('single')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${dateFilterMode === 'single' ? 'bg-white shadow text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  Single Day
                </button>
                <button
                  type="button"
                  onClick={() => setDateFilterMode('range')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${dateFilterMode === 'range' ? 'bg-orange-500 shadow text-white' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  Date-to-Date Range
                </button>
              </div>

              {dateFilterMode === 'single' ? (
                <div className="flex items-center bg-slate-50 rounded-xl px-2 py-1 border border-slate-200">
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-7 w-7 rounded-lg text-slate-600 hover:text-slate-900"
                    onClick={() => changeDate(-1)}
                    title="Previous Day"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <div className="flex items-center gap-2 px-2">
                    <Calendar className="h-4 w-4 text-orange-600" />
                    <Input
                      type="date"
                      value={selectedDate}
                      onChange={e => {
                        setSelectedDate(e.target.value);
                        setStartDate(e.target.value);
                        setEndDate(e.target.value);
                      }}
                      className="h-7 w-32 border-none bg-transparent font-black text-xs p-0 focus-visible:ring-0"
                    />
                  </div>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-7 w-7 rounded-lg text-slate-600 hover:text-slate-900"
                    onClick={() => changeDate(1)}
                    title="Next Day"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2 bg-slate-50 rounded-xl p-1.5 border border-slate-200">
                  <div className="flex items-center gap-1.5 px-2">
                    <span className="text-[10px] font-black uppercase text-slate-500">From:</span>
                    <Input
                      type="date"
                      value={startDate}
                      onChange={e => setStartDate(e.target.value)}
                      className="h-7 w-32 border border-slate-200 bg-white font-black text-xs px-2 rounded-lg"
                    />
                  </div>
                  <span className="text-slate-400 font-bold">→</span>
                  <div className="flex items-center gap-1.5 px-2">
                    <span className="text-[10px] font-black uppercase text-slate-500">To:</span>
                    <Input
                      type="date"
                      value={endDate}
                      onChange={e => setEndDate(e.target.value)}
                      className="h-7 w-32 border border-slate-200 bg-white font-black text-xs px-2 rounded-lg"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Quick Range Presets */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-black uppercase text-muted-foreground mr-1">Presets:</span>
              <button
                type="button"
                onClick={() => setPreset('today')}
                className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setPreset('yesterday')}
                className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => setPreset('week')}
                className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                Last 7 Days
              </button>
              <button
                type="button"
                onClick={() => setPreset('month')}
                className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => setPreset('fy2026')}
                className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300"
              >
                FY 2026-27
              </button>
              <button
                type="button"
                onClick={() => setPreset('all')}
                className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                All Records
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* PERIOD AUDIT SUMMARY CARDS */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="rounded-2xl border-slate-200 bg-slate-50/50 shadow-sm">
          <CardContent className="p-4">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Period Vouchers</p>
            <h3 className="text-xl md:text-2xl font-black text-slate-800 mt-1 font-mono">
              {periodSummary.totalVouchers} Records
            </h3>
            <p className="text-[10px] font-bold text-slate-400 mt-0.5">
              {dateFilterMode === 'single' ? selectedDate : `${startDate} to ${endDate}`}
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-emerald-500/20 bg-emerald-50/40 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Total Receipts (Dr)</p>
              <h3 className="text-xl md:text-2xl font-black text-emerald-800 mt-1 font-mono">
                + {currencyFormatter.format(periodSummary.receipts)}
              </h3>
              <p className="text-[10px] font-bold text-emerald-600 mt-0.5">Fees, Counter & Inflows</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-500/20 text-emerald-700 flex items-center justify-center">
              <ArrowDownLeft className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-rose-500/20 bg-rose-50/40 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-rose-700">Total Payments (Cr)</p>
              <h3 className="text-xl md:text-2xl font-black text-rose-800 mt-1 font-mono">
                - {currencyFormatter.format(periodSummary.payments)}
              </h3>
              <p className="text-[10px] font-bold text-rose-600 mt-0.5">Disbursements & Expenses</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-500/20 text-rose-700 flex items-center justify-center">
              <ArrowUpRight className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-amber-500/30 bg-gradient-to-br from-amber-50 to-orange-50 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-amber-800">Net Flow</p>
              <h3 className="text-xl md:text-2xl font-black text-slate-900 mt-1 font-mono">
                {currencyFormatter.format(periodSummary.receipts - periodSummary.payments)}
              </h3>
              <div className="flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                <span className="text-[10px] font-bold text-emerald-700">Double-Entry Verified</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500/20 text-amber-700 flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* FILTER TABS & TRANSACTIONS TABLE */}
      <Card className="rounded-2xl shadow-sm border-slate-200">
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            {/* Search Input */}
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search voucher #, narration, account..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="pl-9 h-10 rounded-xl font-medium border-slate-200"
              />
            </div>

            {/* Register Tab: All / Cash Book / Bank Book */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="bg-slate-100 p-1 rounded-xl flex items-center border border-slate-200">
                <button
                  type="button"
                  onClick={() => setRegisterTab('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${registerTab === 'ALL' ? 'bg-white shadow text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  All Entries
                </button>
                <button
                  type="button"
                  onClick={() => setRegisterTab('CASH')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${registerTab === 'CASH' ? 'bg-amber-500 shadow text-white' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  Cash Book
                </button>
                <button
                  type="button"
                  onClick={() => setRegisterTab('BANK')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${registerTab === 'BANK' ? 'bg-blue-600 shadow text-white' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  Bank Book
                </button>
              </div>

              {/* Type Filter */}
              <Tabs value={typeFilter} onValueChange={setTypeFilter} className="w-full md:w-auto">
                <TabsList className="bg-slate-100 p-1 rounded-xl h-10">
                  <TabsTrigger value="ALL" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">All Types</TabsTrigger>
                  <TabsTrigger value="RECEIPT" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-emerald-700">Receipts</TabsTrigger>
                  <TabsTrigger value="PAYMENT" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-rose-700">Payments</TabsTrigger>
                  <TabsTrigger value="CONTRA" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-purple-700">Contra</TabsTrigger>
                  <TabsTrigger value="JOURNAL" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-blue-700">JV</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </div>

          {/* VOUCHER TABLE */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <Table className="min-w-[900px]">
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="w-[85px] text-[10px] font-black uppercase">Date / Time</TableHead>
                  <TableHead className="w-[125px] text-[10px] font-black uppercase">Voucher #</TableHead>
                  <TableHead className="w-[85px] text-[10px] font-black uppercase">Type</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Debit Account / Credit Account</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Particulars & Reference</TableHead>
                  <TableHead className="w-[90px] text-[10px] font-black uppercase text-center">Mode</TableHead>
                  <TableHead className="w-[120px] text-[10px] font-black uppercase text-right">Amount (₹)</TableHead>
                  <TableHead className="w-[90px] text-[10px] font-black uppercase text-center">Bills & Evidence</TableHead>
                  <TableHead className="w-[100px] text-[10px] font-black uppercase text-center">Receipt PDF</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dateEntries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-muted-foreground font-bold">
                      No transactions recorded in Day Book for the selected period. Click "Post Voucher" to add.
                    </TableCell>
                  </TableRow>
                ) : (
                  dateEntries.map(entry => {
                    const isReceipt = entry.voucherType === 'Receipt';
                    const isPayment = entry.voucherType === 'Payment';
                    const isContra = entry.voucherType === 'Contra';

                    return (
                      <TableRow key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          <div>{entry.date}</div>
                          <div className="text-[10px] text-slate-400">{entry.time || '10:00 AM'}</div>
                        </TableCell>

                        <TableCell className="font-mono font-black text-xs text-slate-800">
                          {entry.voucherNumber}
                        </TableCell>

                        <TableCell>
                          <Badge 
                            variant="outline" 
                            className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md ${
                              isReceipt ? 'bg-emerald-50 text-emerald-700 border-emerald-300' :
                              isPayment ? 'bg-rose-50 text-rose-700 border-rose-300' :
                              isContra ? 'bg-purple-50 text-purple-700 border-purple-300' :
                              'bg-blue-50 text-blue-700 border-blue-300'
                            }`}
                          >
                            {entry.voucherType}
                          </Badge>
                        </TableCell>

                        <TableCell>
                          <div className="flex flex-col text-xs font-bold">
                            <span className="text-slate-900">Dr: {entry.debitAccount}</span>
                            <span className="text-slate-500 font-medium">Cr: {entry.creditAccount}</span>
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium text-xs text-slate-800">{entry.particulars}</span>
                            {entry.chequeOrRefNo && (
                              <span className="text-[10px] font-mono text-muted-foreground">Ref: {entry.chequeOrRefNo}</span>
                            )}
                          </div>
                        </TableCell>

                        {/* BILLS & EVIDENCE POPOVER */}
                        <TableCell className="text-center">
                          {entry.attachments && entry.attachments.length > 0 ? (
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8 px-2 text-[10px] font-bold rounded-lg border-amber-300 bg-amber-50/70 hover:bg-amber-100 text-amber-900 flex items-center gap-1 shadow-xs"
                                >
                                  <Receipt className="h-3.5 w-3.5 text-amber-600" />
                                  <span>{entry.attachments.length} {entry.attachments.length === 1 ? 'Bill' : 'Bills'}</span>
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-80 p-3 rounded-2xl shadow-xl border-amber-200 bg-white" align="center">
                                <div className="space-y-2.5">
                                  <div className="flex items-center justify-between border-b pb-1.5">
                                    <div className="flex items-center gap-1.5 text-xs font-black uppercase text-amber-950">
                                      <Receipt className="h-4 w-4 text-amber-600" />
                                      <span>Voucher Evidence ({entry.attachments.length})</span>
                                    </div>
                                    <span className="text-[10px] font-mono text-slate-500 font-bold">
                                      {entry.voucherNumber}
                                    </span>
                                  </div>
                                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                    {entry.attachments.map((att, attIdx) => (
                                      <div
                                        key={att.id || attIdx}
                                        className="p-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-amber-50/50 transition-colors flex items-center justify-between gap-2 text-xs"
                                      >
                                        <div className="min-w-0">
                                          <p className="font-bold text-slate-800 truncate" title={att.name}>
                                            {att.name}
                                          </p>
                                          <p className="text-[10px] text-slate-400 capitalize">
                                            {att.docType ? att.docType.replace('_', ' ') : 'Supporting Evidence'}
                                          </p>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                          <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => setPreviewAttachment(att)}
                                            className="h-7 w-7 p-0 rounded-lg text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50"
                                            title="View Document Preview"
                                          >
                                            <Eye className="h-3.5 w-3.5" />
                                          </Button>
                                          <a
                                            href={att.dataUrl}
                                            download={att.name}
                                            className="inline-flex items-center justify-center h-7 w-7 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-200"
                                            title="Download File"
                                          >
                                            <Download className="h-3.5 w-3.5" />
                                          </a>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </PopoverContent>
                            </Popover>
                          ) : (
                            <span className="text-slate-300 text-[11px] font-mono">—</span>
                          )}
                        </TableCell>

                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedVoucherForModal(entry)}
                              className="h-8 px-2 rounded-lg text-xs font-bold border-amber-300 bg-amber-50/50 hover:bg-amber-100 text-amber-900 flex items-center gap-1"
                              title="View Official Voucher Receipt"
                            >
                              <FileText className="h-3.5 w-3.5 text-amber-700" />
                              <span>View</span>
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDownloadVoucherPdf(entry)}
                              className="h-8 w-8 rounded-lg text-amber-700 hover:text-amber-900 hover:bg-amber-100"
                              title="Download Voucher PDF"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* VOUCHER RECEIPT DIALOG WITH BRANCH NAME & PDF DOWNLOAD BUTTON */}
      <Dialog open={Boolean(selectedVoucherForModal)} onOpenChange={open => !open && setSelectedVoucherForModal(null)}>
        {selectedVoucherForModal && (
          <DialogContent className="sm:max-w-[620px] rounded-3xl p-6">
            <DialogHeader className="border-b pb-4">
              <div className="text-center space-y-1">
                <div className="flex items-center justify-center gap-2">
                  <span className="text-amber-600 font-black text-lg">ੴ</span>
                  <span className="text-xs font-black uppercase tracking-widest text-slate-700">
                    Shiromani Gurdwara Parbandhak Committee, Sri Amritsar Sahib
                  </span>
                </div>
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-700">
                  Directorate of Education
                </p>
                <div className="p-2 rounded-xl bg-amber-50 border border-amber-200">
                  <p className="text-xs font-black uppercase text-amber-950">
                    🏛️ {resolvedBranchName}
                  </p>
                </div>
                <DialogTitle className="text-lg font-black uppercase text-slate-900 pt-1">
                  Official {selectedVoucherForModal.voucherType} Voucher
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground font-mono">
                  Voucher #{selectedVoucherForModal.voucherNumber} • Date: {selectedVoucherForModal.date}
                </DialogDescription>
              </div>
            </DialogHeader>

            <div className="space-y-4 pt-3 text-xs">
              {/* Metadata Grid */}
              <div className="grid grid-cols-2 gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <div>
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Voucher Type</span>
                  <p className="font-bold text-slate-900 mt-0.5">{selectedVoucherForModal.voucherType}</p>
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Payment Mode</span>
                  <p className="font-bold text-slate-900 mt-0.5">{selectedVoucherForModal.paymentMode}</p>
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Cheque / Ref No.</span>
                  <p className="font-mono font-bold text-slate-900 mt-0.5">{selectedVoucherForModal.chequeOrRefNo || 'N/A'}</p>
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Transaction Time</span>
                  <p className="font-mono font-bold text-slate-900 mt-0.5">{selectedVoucherForModal.time || '10:00 AM'}</p>
                </div>
              </div>

              {/* Accounts Table */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 font-black uppercase text-[10px] text-slate-700">
                    <tr>
                      <th className="p-2.5 text-left">Account Particulars</th>
                      <th className="p-2.5 text-right w-24">Debit (Dr)</th>
                      <th className="p-2.5 text-right w-24">Credit (Cr)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="p-2.5">
                        <span className="font-bold text-slate-900">Dr: {selectedVoucherForModal.debitAccount}</span>
                        <p className="text-[11px] text-slate-600 mt-0.5">{selectedVoucherForModal.particulars}</p>
                      </td>
                      <td className="p-2.5 text-right font-mono font-black text-emerald-700">
                        {currencyFormatter.format(selectedVoucherForModal.amount)}
                      </td>
                      <td className="p-2.5 text-right font-mono text-slate-400">-</td>
                    </tr>
                    <tr>
                      <td className="p-2.5">
                        <span className="font-bold text-slate-900">Cr: {selectedVoucherForModal.creditAccount}</span>
                      </td>
                      <td className="p-2.5 text-right font-mono text-slate-400">-</td>
                      <td className="p-2.5 text-right font-mono font-black text-rose-700">
                        {currencyFormatter.format(selectedVoucherForModal.amount)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Amount in words */}
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80">
                <span className="text-[10px] font-black uppercase text-amber-800">Amount in Words:</span>
                <p className="font-bold text-slate-900 mt-0.5 italic">
                  {numberToWordsINR(selectedVoucherForModal.amount)}
                </p>
              </div>

              {/* Signatures stamp */}
              <div className="grid grid-cols-3 gap-2 pt-4 text-center border-t border-slate-200 text-[10px] text-slate-600 font-bold">
                <div className="border-t border-dashed border-slate-300 pt-2">Prepared By: Cashier</div>
                <div className="border-t border-dashed border-slate-300 pt-2">Verified By: Bursar</div>
                <div className="border-t border-dashed border-slate-300 pt-2">Sanctioned By: Principal</div>
              </div>
            </div>

            <DialogFooter className="pt-4 border-t mt-4 flex items-center justify-between sm:justify-between">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSelectedVoucherForModal(null)}
                className="rounded-xl font-bold text-xs"
              >
                Close
              </Button>

              <Button
                type="button"
                onClick={() => handleDownloadVoucherPdf(selectedVoucherForModal)}
                className="rounded-xl font-black text-xs uppercase bg-orange-600 hover:bg-orange-500 text-white shadow-md flex items-center gap-1.5"
              >
                <Download className="h-4 w-4" />
                <span>Download Official PDF Voucher</span>
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* TALLY DIRECT IMPORTER MODAL */}
      <Dialog open={isTallyImportOpen} onOpenChange={setIsTallyImportOpen}>
        <DialogContent className="sm:max-w-[650px] rounded-3xl p-6">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-bold">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-black uppercase text-slate-900">
                  Import Tally Day Book & Cash Book
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground font-medium">
                  Direct extraction from TallyPrime XML, Day Book sheets, or Cash Register spreadsheets for {resolvedBranchName}.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Financial year for import</Label>
              <Select value={selectedFinancialYear === 'ALL' ? `${Number(getFinancialYear(new Date()).slice(0, 4))}-${Number(getFinancialYear(new Date()).slice(0, 4)) + 1}` : selectedFinancialYear} onValueChange={setSelectedFinancialYear}>
                <SelectTrigger className="h-9 rounded-xl font-bold text-xs bg-white"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 12 }, (_, index) => {
                    const start = new Date().getFullYear() - (new Date().getMonth() < 3 ? 1 : 0) - index;
                    const value = `${start}-${start + 1}`;
                    return <SelectItem key={value} value={value}>FY {value}</SelectItem>;
                  })}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-slate-500">Only vouchers dated within this financial year can be posted.</p>
            </div>
            <div className="relative border-2 border-dashed border-orange-200 hover:border-orange-400 bg-orange-50/30 rounded-2xl p-6 text-center transition-all cursor-pointer">
              <input
                type="file"
                accept=".xlsx,.xls,.csv,.xml"
                onChange={handleTallyFileSelect}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
              <div className="h-12 w-12 mx-auto rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mb-2">
                <UploadCloud className="h-6 w-6" />
              </div>
              <p className="font-bold text-xs uppercase tracking-wider text-slate-800">
                {tallyFile ? tallyFile.name : 'Select or Drop Tally Day Book / Cash Book (.xlsx, .csv, .xml)'}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Supports official Tally XML exports, standard Day Book sheets, and Cash Register sheets
              </p>
            </div>

            {parsedTallyData && (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-slate-900">Parsed Batch Summary:</span>
                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 font-mono text-[10px]">
                    {parsedTallyData.vouchers.length} Vouchers Ready
                  </Badge>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="p-2 rounded-xl bg-white border border-slate-200">
                    <span className="text-[9px] font-black uppercase text-muted-foreground">Receipts</span>
                    <p className="text-base font-black text-emerald-700 font-mono">{parsedTallyData.receiptsCount}</p>
                  </div>
                  <div className="p-2 rounded-xl bg-white border border-slate-200">
                    <span className="text-[9px] font-black uppercase text-muted-foreground">Payments</span>
                    <p className="text-base font-black text-rose-700 font-mono">{parsedTallyData.paymentsCount}</p>
                  </div>
                  <div className="p-2 rounded-xl bg-white border border-slate-200">
                    <span className="text-[9px] font-black uppercase text-muted-foreground">Cash Book</span>
                    <p className="text-base font-black text-amber-700 font-mono">{parsedTallyData.cashCount}</p>
                  </div>
                  <div className="p-2 rounded-xl bg-white border border-slate-200">
                    <span className="text-[9px] font-black uppercase text-muted-foreground">Total Vol.</span>
                    <p className="text-base font-black text-slate-900 font-mono">₹{parsedTallyData.totalAmount.toLocaleString('en-IN')}</p>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Import Destination</Label>
                  <Select 
                    value={importTargetOption} 
                    onValueChange={(v: any) => setImportTargetOption(v)}
                  >
                    <SelectTrigger className="h-9 rounded-xl font-bold text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL_MODULES">🌐 All Modules (Day Book + Cash Book + General Ledger JV)</SelectItem>
                      <SelectItem value="DAY_BOOK_CASH">📗 Day Book & Cash Book Register Only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between text-xs pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadTallyImportTemplate('DAYBOOK')}
                  className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-1"
                >
                  <Download className="h-3 w-3" /> Day Book Template
                </button>
                <span className="text-slate-300">•</span>
                <button
                  type="button"
                  onClick={() => downloadTallyImportTemplate('CASHBOOK')}
                  className="text-[11px] font-bold text-emerald-600 hover:underline flex items-center gap-1"
                >
                  <Download className="h-3 w-3" /> Cash Book Template
                </button>
              </div>

              <Link
                href="/dashboard/accounts/tally-integration"
                className="text-[11px] font-bold text-orange-600 hover:underline flex items-center gap-1"
              >
                Advanced Tally Hub <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </div>

          <DialogFooter className="pt-4 border-t mt-2">
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => setIsTallyImportOpen(false)} 
              className="rounded-xl font-bold text-xs"
            >
              Cancel
            </Button>
            <Button
              onClick={handleCommitTallyDayBook}
              disabled={!parsedTallyData || parsedTallyData.vouchers.length === 0 || isImportingTally}
              className="rounded-xl font-black text-xs uppercase bg-orange-600 hover:bg-orange-500 text-white shadow-md"
            >
              {isImportingTally ? 'Posting Records...' : 'Post into Day Book & Cash Book'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* ATTACHMENT PREVIEW MODAL FOR DAY BOOK */}
      <Dialog open={Boolean(previewAttachment)} onOpenChange={open => !open && setPreviewAttachment(null)}>
        <DialogContent className="max-w-3xl rounded-3xl p-6">
          <DialogHeader className="border-b pb-3">
            <div className="flex items-center justify-between gap-2">
              <DialogTitle className="text-base font-black text-slate-900 truncate">
                {previewAttachment?.name}
              </DialogTitle>
              <Badge className="bg-amber-100 text-amber-800 uppercase font-black text-[9px]">
                {previewAttachment?.docType?.replace('_', ' ') || 'Document'}
              </Badge>
            </div>
            <DialogDescription className="text-xs text-muted-foreground">
              Day Book supporting bill & voucher evidence
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 flex items-center justify-center min-h-[300px] max-h-[65vh] overflow-auto bg-slate-50 rounded-2xl border">
            {previewAttachment?.type?.includes('pdf') ? (
              <div className="text-center p-6 space-y-3">
                <FileText className="h-16 w-16 text-rose-500 mx-auto" />
                <p className="font-bold text-xs text-slate-700">{previewAttachment.name}</p>
                <a
                  href={previewAttachment.dataUrl}
                  download={previewAttachment.name}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700"
                >
                  <Download className="h-4 w-4" /> Download PDF Document
                </a>
              </div>
            ) : (
              <img
                src={previewAttachment?.dataUrl}
                alt={previewAttachment?.name}
                className="max-h-[60vh] max-w-full object-contain rounded-xl shadow-xs"
              />
            )}
          </div>

          <DialogFooter className="border-t pt-3 flex justify-between items-center sm:justify-between">
            {previewAttachment && (
              <a
                href={previewAttachment.dataUrl}
                download={previewAttachment.name}
                className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800"
              >
                <Download className="h-3.5 w-3.5" /> Save File
              </a>
            )}
            <Button
              type="button"
              onClick={() => setPreviewAttachment(null)}
              className="rounded-xl font-bold text-xs h-9 px-4"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
