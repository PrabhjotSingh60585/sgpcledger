'use client';

import Link from 'next/link';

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
import { useToast } from '@/hooks/use-toast';
import { 
  FileCheck2, 
  Search, 
  Plus, 
  Download, 
  Printer, 
  Trash2, 
  CheckCircle2, 
  AlertCircle, 
  Eye, 
  Scale, 
  ShieldCheck, 
  Calendar,
  Building2,
  FileSpreadsheet,
  Lock,
  Unlock,
  Save,
  CheckSquare,
  Paperclip,
  Upload,
  Receipt,
  FileText,
  X,
  ExternalLink,
  History
} from 'lucide-react';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { JournalVoucher, JournalVoucherEntry, VoucherAttachment, DayBookEntry } from '@/lib/types';
import { useData } from '@/context/data-context';
import { resolveAuthenticatedBranchName, isRawIdentifier } from '@/lib/reporting/report-formatters';
import { getStoredJournalVouchers, saveStoredJournalVouchers, getStoredAccounts, saveStoredAccounts, getStoredDayBook, saveStoredDayBook } from '@/lib/accounts-store';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export default function JournalVouchersPage() {
  const { toast } = useToast();
  const { currentUser, currentUserProfile, currentBranchId, branches } = useData();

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

  const handleDownloadVoucherPdf = (voucherItem: JournalVoucher) => {
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      doc.setDrawColor(217, 119, 6);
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
      const entryBranchId = voucherItem.branchId;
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

      doc.setFontSize(13);
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text('OFFICIAL DOUBLE-ENTRY JOURNAL VOUCHER (JV)', 105, 50, { align: 'center' });

      doc.setDrawColor(226, 232, 240);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(16, 54, 178, 26, 2, 2, 'FD');

      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text('VOUCHER NUMBER:', 20, 61);
      doc.text('VOUCHER DATE:', 115, 61);
      doc.text('STATUS:', 20, 69);
      doc.text('SANCTION / REF NO:', 115, 69);
      doc.text('BRANCH / DEPT:', 20, 76);
      doc.text('PREPARED BY:', 115, 76);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(String(voucherItem.voucherNumber || voucherItem.id), 58, 61);
      doc.text(String(voucherItem.date), 155, 61);
      doc.text(String(voucherItem.status || 'Posted'), 58, 69);
      doc.text(String(voucherItem.referenceNumber || 'N/A'), 155, 69);
      doc.text(String(voucherSchoolName).slice(0, 24), 58, 76);
      doc.text(String(voucherItem.preparedBy || 'Accounting Service').slice(0, 20), 155, 76);

      const tableStartY = 85;
      const bodyRows = voucherItem.entries.map((entry, idx) => [
        `Line ${idx + 1}: ${entry.accountCode ? `[${entry.accountCode}] ` : ''}${entry.accountName}\nParticulars: ${entry.particulars || voucherItem.narration}`,
        entry.debit > 0 ? `Rs. ${Number(entry.debit).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-',
        entry.credit > 0 ? `Rs. ${Number(entry.credit).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-'
      ]);

      bodyRows.push([
        'TOTAL AMOUNT',
        `Rs. ${Number(voucherItem.totalDebit).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        `Rs. ${Number(voucherItem.totalCredit).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      ]);

      (doc as any).autoTable({
        startY: tableStartY,
        margin: { left: 16, right: 16 },
        head: [['Particulars & Account Head', 'Debit (Dr - Rs.)', 'Credit (Cr - Rs.)']],
        body: bodyRows,
        theme: 'grid',
        headStyles: {
          fillColor: [15, 23, 42],
          textColor: [255, 255, 255],
          fontSize: 8.5,
          fontStyle: 'bold',
        },
        styles: {
          fontSize: 8,
          cellPadding: 3,
          valign: 'middle',
          overflow: 'linebreak',
        },
        columnStyles: {
          0: { cellWidth: 108 },
          1: { cellWidth: 35, halign: 'right', fontStyle: 'bold' },
          2: { cellWidth: 35, halign: 'right', fontStyle: 'bold' },
        }
      });

      const finalY = (doc as any).lastAutoTable?.finalY || 160;

      doc.setDrawColor(226, 232, 240);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(16, finalY + 4, 178, 18, 2, 2, 'FD');
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text('NARRATION (ਵਿਸਤਾਰ):', 20, finalY + 10);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(String(voucherItem.narration).slice(0, 120), 20, finalY + 16);

      const sigY = finalY + 38;
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.3);

      doc.line(22, sigY, 68, sigY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('PREPARED BY', 45, sigY + 5, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(String(voucherItem.preparedBy || 'Accounts Clerk'), 45, sigY + 9, { align: 'center' });

      doc.line(82, sigY, 128, sigY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('CHECKED BY', 105, sigY + 5, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Chief Accountant', 105, sigY + 9, { align: 'center' });

      doc.line(142, sigY, 188, sigY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('SANCTIONED BY', 165, sigY + 5, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(String((voucherItem as any).approvedBy || 'Principal / Internal Auditor'), 165, sigY + 9, { align: 'center' });

      const sanitizedBranch = resolvedBranchName.replace(/[^a-zA-Z0-9]/g, '_');
      doc.save(`JV_${voucherItem.voucherNumber || voucherItem.id}_${sanitizedBranch}.pdf`);
      toast({
        title: 'Voucher PDF Downloaded',
        description: `Official journal voucher ${voucherItem.voucherNumber} exported.`,
      });
    } catch (err: any) {
      console.error('Error generating JV PDF:', err);
      toast({
        variant: 'destructive',
        title: 'PDF Generation Failed',
        description: err.message || 'Could not build voucher PDF.',
      });
    }
  };
  const [localVouchers, setLocalVouchers] = useState<JournalVoucher[]>([]);
  const [serverVouchers, setServerVouchers] = useState<JournalVoucher[]>([]);
  const vouchers = useMemo(() => [...serverVouchers, ...localVouchers], [serverVouchers, localVouchers]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedVoucherForPrint, setSelectedVoucherForPrint] = useState<JournalVoucher | null>(null);

  const accounts = useMemo(() => getStoredAccounts(), []);

  // Form State for Multi-Line Journal Entry
  const [formDate, setFormDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [formRef, setFormRef] = useState('');
  const [formNarration, setFormNarration] = useState('');
  const [isHistoricalExpense, setIsHistoricalExpense] = useState(false);
  const [formAttachments, setFormAttachments] = useState<VoucherAttachment[]>([]);
  const [attachmentDocType, setAttachmentDocType] = useState<VoucherAttachment['docType']>('bill');
  const [lines, setLines] = useState<JournalVoucherEntry[]>([
    { id: '1', accountId: '', accountName: '', accountCode: '', debit: 0, credit: 0, particulars: '' },
    { id: '2', accountId: '', accountName: '', accountCode: '', debit: 0, credit: 0, particulars: '' },
  ]);

  // Selected file preview modal (for viewing full image/pdf in dialog)
  const [previewAttachment, setPreviewAttachment] = useState<VoucherAttachment | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    files.forEach(file => {
      if (file.size > 8 * 1024 * 1024) {
        toast({ variant: 'destructive', title: 'File Too Large', description: `${file.name} exceeds 8MB limit.` });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          const newDoc: VoucherAttachment = {
            id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            name: file.name,
            dataUrl: reader.result,
            type: file.type || 'application/pdf',
            size: file.size,
            uploadedAt: new Date().toISOString(),
            docType: attachmentDocType || 'bill',
          };
          setFormAttachments(prev => [...prev, newDoc]);
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleRemoveAttachment = (attId: string) => {
    setFormAttachments(prev => prev.filter(a => a.id !== attId));
  };

  useEffect(() => {
    setLocalVouchers(getStoredJournalVouchers());
  }, []);

  // Server-posted entries are the authoritative accounting feed. They are displayed
  // here as read-only vouchers; legacy localStorage vouchers remain separate.
  useEffect(() => {
    let cancelled = false;
    const loadServerVouchers = async () => {
      if (!currentUser) {
        setServerVouchers([]);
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
          throw new Error(result.error || 'Unable to load server-posted accounting journals.');
        }
        const mapped: JournalVoucher[] = result.entries.map((journal: any) => ({
          id: `server-jv:${String(journal.id || journal.eventId || '')}`,
          voucherNumber: `ACC-${String(journal.sourceModule || 'JOURNAL').toUpperCase()}-${String(journal.id || journal.eventId || '').slice(0, 12)}`,
          date: String(journal.accountingDate || ''),
          referenceNumber: String(journal.sourceRecordId || ''),
          narration: String(journal.narration || ''),
          entries: (Array.isArray(journal.lines) ? journal.lines : []).map((line: any, index: number) => {
            const account = accounts.find(item => item.id === String(line.accountId || ''));
            return {
              id: String(line.lineNo || index + 1),
              accountId: String(line.accountId || ''),
              accountName: account?.name || String(line.accountId || 'Unmapped account'),
              accountCode: account?.code || '',
              debit: Number(line.debit || 0),
              credit: Number(line.credit || 0),
              particulars: String(line.narration || journal.narration || ''),
            };
          }),
          totalDebit: Number(journal.totalDebit || 0),
          totalCredit: Number(journal.totalCredit || 0),
          status: 'Posted',
          preparedBy: String(journal.postedBy || 'Accounting service'),
          branchId: String(journal.branchId || ''),
          createdAt: String(journal.postedAt || journal.createdAt || ''),
        }));
        if (!cancelled) setServerVouchers(mapped);
      } catch (error) {
        if (!cancelled) {
          setServerVouchers([]);
          console.error('[Journal Vouchers] Server journal feed unavailable', error);
        }
      }
    };
    void loadServerVouchers();
    return () => { cancelled = true; };
  }, [currentUser, currentBranchId, accounts]);

  const handleSave = (updated: JournalVoucher[]) => {
    const onlyLocal = updated.filter(voucher => !String(voucher.id || '').startsWith('server-jv:'));
    setLocalVouchers(onlyLocal);
    saveStoredJournalVouchers(onlyLocal);
  };

  const toPaise = (value: unknown) => Math.round((Number(value) || 0) * 100);
  const fromPaise = (paise: number) => paise / 100;

  const applyVoucherToBalances = (source: typeof accounts, voucher: JournalVoucher, direction: 1 | -1) =>
    source.map(account => {
      const debitNormal = account.category === 'Asset' || account.category === 'Expense';
      const normalSide: 'Dr' | 'Cr' = debitNormal ? 'Dr' : 'Cr';
      // Balances are compared in paise so a missing or fractional balance can never
      // poison the chart with NaN or drift by floating-point fractions of a rupee.
      const storedBalance = toPaise(account.currentBalance);
      const currentNormalBalance = account.balanceType === normalSide ? storedBalance : -storedBalance;
      const delta = voucher.entries
        .filter(entry => entry.accountId === account.id)
        .reduce((sum, entry) => sum + (debitNormal ? entry.debit - entry.credit : entry.credit - entry.debit), 0);
      if (!delta) return account;
      const nextNormalBalance = currentNormalBalance + toPaise(delta) * direction;
      return {
        ...account,
        currentBalance: fromPaise(Math.abs(nextNormalBalance)),
        balanceType: nextNormalBalance >= 0 ? normalSide : (normalSide === 'Dr' ? 'Cr' : 'Dr'),
      };
    });

  const totalDebit = useMemo(() => lines.reduce((sum, l) => sum + (Number(l.debit) || 0), 0), [lines]);
  const totalCredit = useMemo(() => lines.reduce((sum, l) => sum + (Number(l.credit) || 0), 0), [lines]);
  // Compare in paise: raw float equality rejects vouchers that are balanced to the
  // paisa but differ by a floating-point fraction (e.g. 1234.56 + 1.10 vs 1235.66).
  const isBalanced = toPaise(totalDebit) > 0 && toPaise(totalDebit) === toPaise(totalCredit);

  const handleAddLine = () => {
    setLines([
      ...lines,
      { id: String(Date.now()), accountId: '', accountName: '', accountCode: '', debit: 0, credit: 0, particulars: '' }
    ]);
  };

  const handleRemoveLine = (index: number) => {
    if (lines.length <= 2) {
      toast({ variant: 'destructive', title: 'Cannot Remove', description: 'A double-entry voucher requires at least 2 lines.' });
      return;
    }
    setLines(lines.filter((_, idx) => idx !== index));
  };

  const handleLineAccountChange = (index: number, accountId: string) => {
    const acc = accounts.find(a => a.id === accountId);
    if (!acc) return;
    const next = [...lines];
    next[index] = {
      ...next[index],
      accountId: acc.id,
      accountName: acc.name,
      accountCode: acc.code,
    };
    setLines(next);
  };

  const handleLineDebitChange = (index: number, val: string) => {
    const next = [...lines];
    const num = parseFloat(val) || 0;
    next[index] = { ...next[index], debit: num, credit: num > 0 ? 0 : next[index].credit };
    setLines(next);
  };

  const handleLineCreditChange = (index: number, val: string) => {
    const next = [...lines];
    const num = parseFloat(val) || 0;
    next[index] = { ...next[index], credit: num, debit: num > 0 ? 0 : next[index].debit };
    setLines(next);
  };

  const handleLineParticularsChange = (index: number, val: string) => {
    const next = [...lines];
    next[index] = { ...next[index], particulars: val };
    setLines(next);
  };

  const handleCreateVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isBalanced) {
      toast({ 
        variant: 'destructive', 
        title: 'Unbalanced Voucher', 
        description: `Total Debit (₹${totalDebit}) must equal Total Credit (₹${totalCredit}). Difference: ₹${Math.abs(totalDebit - totalCredit)}.` 
      });
      return;
    }

    if (!formNarration.trim()) {
      toast({ variant: 'destructive', title: 'Narration Required', description: 'Please enter voucher narration / purpose.' });
      return;
    }

    // Check all lines have accounts
    if (lines.some(l => !l.accountName)) {
      toast({ variant: 'destructive', title: 'Select Accounts', description: 'Every line item must have an Account Head selected.' });
      return;
    }

    // Serial numbers follow the highest voucher already recorded for the year, so
    // deleting an older voucher can never make the next one reuse its number.
    const voucherYear = new Date().getFullYear();
    const voucherPrefix = `JV-${voucherYear}-`;
    const highestSequence = vouchers.reduce((highest, voucher) => {
      const number = String(voucher.voucherNumber || '');
      if (!number.startsWith(voucherPrefix)) return highest;
      const parsed = Number(number.slice(voucherPrefix.length));
      return Number.isFinite(parsed) && parsed > highest ? parsed : highest;
    }, 0);
    const nextVchNumber = `${voucherPrefix}${String(highestSequence + 1).padStart(4, '0')}`;

    // Store every line at paise precision so ledger totals reconcile exactly.
    const roundedLines = lines.map(line => ({
      ...line,
      debit: fromPaise(toPaise(line.debit)),
      credit: fromPaise(toPaise(line.credit)),
    }));
    const roundedTotalDebit = fromPaise(toPaise(totalDebit));
    const roundedTotalCredit = fromPaise(toPaise(totalCredit));

    // Determine if this voucher represents an expense
    const hasExpenseLine = roundedLines.some(l => {
      const acc = accounts.find(a => a.id === l.accountId);
      return acc?.category === 'Expense';
    });
    const isExpenseVch = isHistoricalExpense || hasExpenseLine;

    const newVoucher: JournalVoucher = {
      id: `jv-${Date.now()}`,
      voucherNumber: nextVchNumber,
      date: formDate,
      referenceNumber: formRef.trim() || undefined,
      narration: formNarration.trim(),
      entries: roundedLines,
      totalDebit: roundedTotalDebit,
      totalCredit: roundedTotalCredit,
      status: 'Posted',
      preparedBy: 'Chief Accountant',
      createdAt: new Date().toISOString(),
      isHistorical: isHistoricalExpense,
      isExpense: isExpenseVch,
      attachments: formAttachments.length > 0 ? formAttachments : undefined,
    };

    const updated = [newVoucher, ...vouchers];
    handleSave(updated);
    saveStoredAccounts(applyVoucherToBalances(getStoredAccounts(), newVoucher, 1));

    // When the historical/expense voucher has bills/supporting evidence, sync it to Day Book
    // so it shows up in daily registers with the attached documents and popover viewer
    if (isExpenseVch) {
      try {
        const currentDayBook = getStoredDayBook();
        const primaryDebit = roundedLines.find(l => l.debit > 0)?.accountName || 'Expense Account';
        const primaryCredit = roundedLines.find(l => l.credit > 0)?.accountName || 'Cash in Hand';
        const dayBookEntry: DayBookEntry = {
          id: `db-jv-${newVoucher.id}`,
          date: formDate,
          time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
          voucherNumber: nextVchNumber,
          voucherNo: nextVchNumber,
          voucherType: 'Payment',
          type: 'Payment',
          debitAccount: primaryDebit,
          creditAccount: primaryCredit,
          accountHead: primaryDebit,
          particulars: `${isHistoricalExpense ? '[Historical Expense JV] ' : '[JV Expense] '}${formNarration.trim()}${formRef ? ` (Ref: ${formRef})` : ''}`,
          paymentMode: primaryCredit.toLowerCase().includes('bank') ? 'Bank' : 'Cash',
          chequeOrRefNo: formRef.trim() || undefined,
          amount: roundedTotalDebit,
          sourceType: 'voucher',
          sourceId: newVoucher.id,
          branchId: currentBranchId || currentUserProfile?.branchId,
          attachments: formAttachments.length > 0 ? formAttachments : undefined,
          isHistorical: isHistoricalExpense,
        };
        saveStoredDayBook([dayBookEntry, ...currentDayBook]);
      } catch (dbErr) {
        console.warn('Could not mirror JV to Day Book:', dbErr);
      }
    }

    toast({ 
      title: 'Voucher Posted', 
      description: `${nextVchNumber} posted successfully in double-entry ledger${isExpenseVch ? ' and mirrored to Day Book' : ''}.` 
    });
    setIsCreateOpen(false);

    // Reset form
    setFormDate(new Date().toISOString().split('T')[0]);
    setFormRef('');
    setFormNarration('');
    setIsHistoricalExpense(false);
    setFormAttachments([]);
    setLines([
      { id: '1', accountId: '', accountName: '', accountCode: '', debit: 0, credit: 0, particulars: '' },
      { id: '2', accountId: '', accountName: '', accountCode: '', debit: 0, credit: 0, particulars: '' },
    ]);
  };

  const [selectedVoucherIds, setSelectedVoucherIds] = useState<string[]>([]);

  // Toggle individual voucher lock status
  const handleToggleLock = (id: string, currentLockState: boolean) => {
    if (String(id).startsWith('server-jv:')) {
      toast({ variant: 'destructive', title: 'Server Journal', description: 'Server-synchronized journals are audit locked by default.' });
      return;
    }
    const updated = vouchers.map(v => {
      if (v.id === id) {
        return {
          ...v,
          isLocked: !currentLockState,
          lockedAt: !currentLockState ? new Date().toISOString() : undefined,
          lockedBy: !currentLockState ? (currentUserProfile?.displayName || currentUser?.email || 'Authorized Auditor') : undefined,
        };
      }
      return v;
    });
    handleSave(updated);
    toast({
      title: !currentLockState ? 'Voucher Locked 🔒' : 'Voucher Unlocked 🔓',
      description: `Journal voucher ${!currentLockState ? 'has been locked to prevent deletion or alteration.' : 'has been unlocked.'}`,
    });
  };

  // Lock all vouchers
  const handleLockAll = () => {
    const mutableVouchers = vouchers.filter(v => !String(v.id).startsWith('server-jv:'));
    if (mutableVouchers.length === 0) {
      toast({ title: 'No Vouchers', description: 'No local journal vouchers available to lock.' });
      return;
    }
    const updated = vouchers.map(v => {
      if (String(v.id).startsWith('server-jv:')) return v;
      return {
        ...v,
        isLocked: true,
        lockedAt: new Date().toISOString(),
        lockedBy: currentUserProfile?.displayName || currentUser?.email || 'Authorized Auditor',
      };
    });
    handleSave(updated);
    toast({
      title: 'All Vouchers Locked 🔒',
      description: `All ${mutableVouchers.length} journal vouchers have been locked and protected against modifications.`,
    });
  };

  // Unlock all vouchers
  const handleUnlockAll = () => {
    const updated = vouchers.map(v => {
      if (String(v.id).startsWith('server-jv:')) return v;
      return {
        ...v,
        isLocked: false,
        lockedAt: undefined,
        lockedBy: undefined,
      };
    });
    handleSave(updated);
    toast({
      title: 'All Vouchers Unlocked 🔓',
      description: 'All editable journal vouchers have been unlocked.',
    });
  };

  // Delete all unlocked vouchers (Bulk Clean / Delete All)
  const handleDeleteAllUnlocked = () => {
    const deletable = vouchers.filter(v => !String(v.id).startsWith('server-jv:') && !v.isLocked);
    const lockedCount = vouchers.filter(v => !String(v.id).startsWith('server-jv:') && v.isLocked).length;

    if (deletable.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Cannot Delete',
        description: lockedCount > 0 
          ? `All ${lockedCount} vouchers are locked. Unlock them first if you wish to remove them.`
          : 'No editable journal vouchers to delete.',
      });
      return;
    }

    if (!confirm(`Are you sure you want to delete ${deletable.length} unlocked journal vouchers? ${lockedCount > 0 ? `(${lockedCount} locked vouchers will be safely preserved).` : ''}`)) {
      return;
    }

    // Revert balance changes for all deleted vouchers
    let currentAccounts = getStoredAccounts();
    deletable.forEach(voucher => {
      if (voucher.status !== 'Draft' && voucher.status !== 'Voided') {
        currentAccounts = applyVoucherToBalances(currentAccounts, voucher, -1);
      }
    });
    saveStoredAccounts(currentAccounts);

    const remaining = vouchers.filter(v => String(v.id).startsWith('server-jv:') || v.isLocked);
    handleSave(remaining);
    setSelectedVoucherIds([]);
    toast({
      title: 'Vouchers Removed',
      description: `Deleted ${deletable.length} unlocked voucher(s). Account balances updated.`,
    });
  };

  // Delete selected vouchers
  const handleDeleteSelected = () => {
    if (selectedVoucherIds.length === 0) return;
    const selectedVouchers = vouchers.filter(v => selectedVoucherIds.includes(v.id));
    const lockedSelected = selectedVouchers.filter(v => v.isLocked || String(v.id).startsWith('server-jv:'));
    
    if (lockedSelected.length > 0) {
      toast({
        variant: 'destructive',
        title: 'Locked Vouchers Selected',
        description: `${lockedSelected.length} of the selected voucher(s) are locked or server-controlled and cannot be deleted. Unlock them first.`,
      });
      return;
    }

    if (!confirm(`Delete ${selectedVouchers.length} selected journal voucher(s)?`)) return;

    let currentAccounts = getStoredAccounts();
    selectedVouchers.forEach(voucher => {
      if (voucher.status !== 'Draft' && voucher.status !== 'Voided') {
        currentAccounts = applyVoucherToBalances(currentAccounts, voucher, -1);
      }
    });
    saveStoredAccounts(currentAccounts);

    const remaining = vouchers.filter(v => !selectedVoucherIds.includes(v.id));
    handleSave(remaining);
    setSelectedVoucherIds([]);
    toast({
      title: 'Selected Vouchers Deleted',
      description: `Successfully deleted ${selectedVouchers.length} voucher(s).`,
    });
  };

  // Lock selected vouchers
  const handleLockSelected = (lockState: boolean) => {
    if (selectedVoucherIds.length === 0) return;
    const updated = vouchers.map(v => {
      if (selectedVoucherIds.includes(v.id) && !String(v.id).startsWith('server-jv:')) {
        return {
          ...v,
          isLocked: lockState,
          lockedAt: lockState ? new Date().toISOString() : undefined,
          lockedBy: lockState ? (currentUserProfile?.displayName || currentUser?.email || 'Authorized Auditor') : undefined,
        };
      }
      return v;
    });
    handleSave(updated);
    toast({
      title: lockState ? 'Selected Vouchers Locked 🔒' : 'Selected Vouchers Unlocked 🔓',
      description: `Updated lock status for ${selectedVoucherIds.length} voucher(s).`,
    });
  };

  // Toggle selection for all filtered vouchers
  const handleToggleSelectAll = () => {
    if (selectedVoucherIds.length === filteredVouchers.length) {
      setSelectedVoucherIds([]);
    } else {
      setSelectedVoucherIds(filteredVouchers.map(v => v.id));
    }
  };

  // Toggle single selection
  const handleToggleSelectOne = (id: string) => {
    setSelectedVoucherIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleDelete = (id: string, vchNo: string) => {
    if (String(id).startsWith('server-jv:')) {
      toast({ variant: 'destructive', title: 'Server Journal Is Read-Only', description: 'Server-posted accounting journals cannot be voided from the legacy voucher screen. Use the audited reversal workflow.' });
      return;
    }
    const target = vouchers.find(v => v.id === id);
    if (!target) return;
    if (target.isLocked) {
      toast({ variant: 'destructive', title: 'Voucher Is Locked 🔒', description: `${vchNo} is locked. You must unlock it before deleting or reversing.` });
      return;
    }
    if (target.status === 'Voided') {
      toast({ variant: 'destructive', title: 'Already Voided', description: 'This voucher has already been voided and cannot be changed again.' });
      return;
    }
    const isPosted = target.status !== 'Draft';
    const message = isPosted
      ? `Void ${vchNo} by creating a permanent reversal? The original voucher will remain in the audit trail.`
      : `Delete draft ${vchNo}? Drafts have no posted ledger effect.`;
    if (!confirm(message)) return;

    if (!isPosted) {
      handleSave(vouchers.filter(v => v.id !== id));
      toast({ title: 'Draft Deleted', description: `${vchNo} draft removed.` });
      return;
    }

    const reversalId = `jv-reversal-${target.id}`;
    if (vouchers.some(v => v.id === reversalId)) {
      toast({ variant: 'destructive', title: 'Reversal Already Exists', description: 'A reversal for this voucher is already recorded.' });
      return;
    }
    const reversal: JournalVoucher = {
      ...target,
      id: reversalId,
      voucherNumber: `JV-REV-${target.voucherNumber}`,
      referenceNumber: target.voucherNumber,
      narration: `Reversal of ${target.voucherNumber}: ${target.narration}`,
      entries: target.entries.map((line, index) => ({
        ...line,
        id: `rev-${index + 1}-${line.id}`,
        debit: Number(line.credit || 0),
        credit: Number(line.debit || 0),
        particulars: `Reversal: ${line.particulars || target.narration}`,
      })),
      status: 'Posted',
      preparedBy: 'System Reversal',
      createdAt: new Date().toISOString(),
    };
    const voidedOriginal: JournalVoucher = { ...target, status: 'Voided' };
    handleSave([reversal, ...vouchers.map(v => v.id === id ? voidedOriginal : v)]);
    // Apply the reversal once to the legacy balance cache. The original and its
    // reversal remain visible in the register, so reports can audit the net-zero pair.
    saveStoredAccounts(applyVoucherToBalances(getStoredAccounts(), target, -1));
    toast({ title: 'Voucher Reversed', description: `${vchNo} retained as voided; ${reversal.voucherNumber} records the reversing entry.` });
  };

  const filteredVouchers = useMemo(() => {
    return vouchers.filter(v => {
      const matchesStatus = statusFilter === 'ALL' || v.status.toUpperCase() === statusFilter;
      const matchesSearch = 
        v.voucherNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
        v.narration.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (v.referenceNumber && v.referenceNumber.toLowerCase().includes(searchTerm.toLowerCase())) ||
        v.entries.some(e => e.accountName.toLowerCase().includes(searchTerm.toLowerCase()));
      return matchesStatus && matchesSearch;
    });
  }, [vouchers, statusFilter, searchTerm]);

  return (
    <div className="space-y-6 text-slate-900 pb-16">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-500/20 text-amber-600 flex items-center justify-center font-black shadow-inner">
              ੴ
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-slate-900">
                Journal Vouchers (JVs)
              </h1>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                ਜਰਨਲ ਵਾਊਚਰ ਰਜਿਸਟਰ • Double-Entry Voucher Postings & Audited General Journal
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* BULK ACTIONS FOR ALL / SELECTED VOUCHERS */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleLockAll}
              className="h-8 px-2.5 rounded-xl text-xs font-black uppercase text-amber-900 hover:bg-amber-100 hover:text-amber-950 flex items-center gap-1"
              title="Lock all journal vouchers to protect from deletion and edits"
            >
              <Lock className="h-3.5 w-3.5 text-amber-700" />
              <span>Lock All</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleUnlockAll}
              className="h-8 px-2.5 rounded-xl text-xs font-black uppercase text-slate-700 hover:bg-slate-200 flex items-center gap-1"
              title="Unlock all journal vouchers"
            >
              <Unlock className="h-3.5 w-3.5 text-slate-600" />
              <span>Unlock All</span>
            </Button>

            <div className="h-4 w-px bg-slate-300 mx-0.5" />

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleDeleteAllUnlocked}
              className="h-8 px-2.5 rounded-xl text-xs font-black uppercase text-rose-600 hover:bg-rose-100 hover:text-rose-700 flex items-center gap-1"
              title="Delete all unlocked vouchers (locked vouchers remain safe)"
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
              <span>Delete All (Unlocked)</span>
            </Button>
          </div>

          <Link href="/dashboard/accounts/tally-integration">
            <Button
              variant="outline"
              size="sm"
              className="h-10 px-3.5 rounded-xl font-black text-xs uppercase tracking-wider border-orange-500/50 hover:bg-orange-50 text-orange-800 shadow-sm flex items-center gap-1.5"
            >
              <FileSpreadsheet className="h-4 w-4 text-orange-600" />
              <span>Import Tally Vouchers</span>
            </Button>
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm"
          >
            <Printer className="h-3.5 w-3.5 mr-2" /> Print Register
          </Button>

          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button className="h-10 px-5 rounded-xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md">
                <Plus className="h-4 w-4 mr-2" /> Create Journal Voucher
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-[850px] rounded-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="text-xl font-black uppercase">
                  New Double-Entry Journal Voucher (JV)
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground font-medium">
                  Enter multi-line ledger accounts. Total Debit must equal Total Credit.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleCreateVoucher} className="space-y-4 pt-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Voucher Date *</Label>
                    <Input 
                      type="date"
                      value={formDate} 
                      onChange={e => setFormDate(e.target.value)}
                      required
                      className="h-10 rounded-xl font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Reference / Bill # (Optional)</Label>
                    <Input 
                      placeholder="e.g. BILL-9941 or SANCTION-SGPC" 
                      value={formRef} 
                      onChange={e => setFormRef(e.target.value)}
                      className="h-10 rounded-xl"
                    />
                  </div>
                </div>

                {/* LINE ITEMS TABLE */}
                <div className="rounded-2xl border border-slate-200 overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-50">
                      <TableRow>
                        <TableHead className="text-[10px] font-black uppercase">Account Head</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Line Particulars</TableHead>
                        <TableHead className="w-[120px] text-[10px] font-black uppercase text-right">Debit (Dr) ₹</TableHead>
                        <TableHead className="w-[120px] text-[10px] font-black uppercase text-right">Credit (Cr) ₹</TableHead>
                        <TableHead className="w-[50px]"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lines.map((line, idx) => (
                        <TableRow key={line.id}>
                          <TableCell className="p-2">
                            <Select 
                              value={line.accountId} 
                              onValueChange={accId => handleLineAccountChange(idx, accId)}
                            >
                              <SelectTrigger className="h-9 rounded-xl font-bold text-xs">
                                <SelectValue placeholder="Select Account" />
                              </SelectTrigger>
                              <SelectContent className="max-h-60">
                                {accounts.map(a => (
                                  <SelectItem key={a.id} value={a.id} className="text-xs">
                                    {a.code} - {a.name} ({a.category})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>

                          <TableCell className="p-2">
                            <Input
                              placeholder="Line item note..."
                              value={line.particulars || ''}
                              onChange={e => handleLineParticularsChange(idx, e.target.value)}
                              className="h-9 rounded-xl text-xs"
                            />
                          </TableCell>

                          <TableCell className="p-2 text-right">
                            <Input
                              type="number"
                              placeholder="0"
                              value={line.debit || ''}
                              onChange={e => handleLineDebitChange(idx, e.target.value)}
                              className="h-9 rounded-xl text-xs font-mono font-bold text-right"
                            />
                          </TableCell>

                          <TableCell className="p-2 text-right">
                            <Input
                              type="number"
                              placeholder="0"
                              value={line.credit || ''}
                              onChange={e => handleLineCreditChange(idx, e.target.value)}
                              className="h-9 rounded-xl text-xs font-mono font-bold text-right"
                            />
                          </TableCell>

                          <TableCell className="p-2 text-center">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleRemoveLine(idx)}
                              className="h-8 w-8 text-rose-500 hover:text-rose-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddLine}
                    className="rounded-xl font-bold text-xs"
                  >
                    <Plus className="h-3.5 w-3.5 mr-1.5" /> Add Entry Line
                  </Button>

                  {/* BALANCE AUDIT INDICATOR */}
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-[11px] font-bold text-slate-600">
                        Total Dr: <span className="font-mono font-black text-slate-900">{currencyFormatter.format(totalDebit)}</span> | 
                        Total Cr: <span className="font-mono font-black text-slate-900">{currencyFormatter.format(totalCredit)}</span>
                      </div>
                      <div className="text-[10px] font-bold">
                        {isBalanced ? (
                          <span className="text-emerald-700 flex items-center justify-end gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Perfectly Balanced
                          </span>
                        ) : (
                          <span className="text-rose-600 flex items-center justify-end gap-1">
                            <AlertCircle className="h-3.5 w-3.5 text-rose-600" /> Difference: ₹{Math.abs(totalDebit - totalCredit)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Voucher Narration (ਵਿਸਤਾਰ) *</Label>
                  <textarea
                    rows={3}
                    placeholder="Being invoice passed for ... / Being inter-account adjustment approved per committee resolution..."
                    value={formNarration}
                    onChange={e => setFormNarration(e.target.value)}
                    required
                    className="w-full rounded-2xl border border-slate-300 p-3 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {/* HISTORICAL EXPENSE & DOCUMENT EVIDENCE UPLOADER */}
                <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200/60 pb-2.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="historical-expense-checkbox"
                        checked={isHistoricalExpense}
                        onChange={e => setIsHistoricalExpense(e.target.checked)}
                        className="rounded border-amber-400 text-amber-600 focus:ring-amber-500 cursor-pointer h-4 w-4"
                      />
                      <label htmlFor="historical-expense-checkbox" className="text-xs font-black uppercase tracking-wider text-amber-950 cursor-pointer flex items-center gap-1.5">
                        <History className="h-4 w-4 text-amber-600" />
                        <span>Mark as Historical Expense Voucher</span>
                      </label>
                    </div>
                    <Badge variant="outline" className="text-[10px] font-bold border-amber-300 text-amber-800 bg-white/70 w-fit">
                      Auto-syncs to Day Book with Bill Attachments
                    </Badge>
                  </div>

                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Attach multiple bills, store receipts, sanction orders, or supporting evidence for this expense. Attachments are saved with the voucher, mirrored to Day Book, and viewable in an interactive popover previewer.
                  </p>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <Select value={attachmentDocType} onValueChange={(val: any) => setAttachmentDocType(val)}>
                      <SelectTrigger className="h-8 w-44 rounded-xl text-xs font-bold bg-white border-amber-200">
                        <SelectValue placeholder="Document Type" />
                      </SelectTrigger>
                      <SelectContent className="text-xs rounded-xl">
                        <SelectItem value="bill">Original Bill / Invoice</SelectItem>
                        <SelectItem value="store_receipt">Store Receipt / GRN</SelectItem>
                        <SelectItem value="supporting_evidence">Supporting Evidence</SelectItem>
                        <SelectItem value="sanction_order">Sanction Order</SelectItem>
                        <SelectItem value="quotation">Vendor Quotation</SelectItem>
                        <SelectItem value="other">Other Document</SelectItem>
                      </SelectContent>
                    </Select>

                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                      multiple
                      accept="image/*,application/pdf"
                      className="hidden"
                    />

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-8 rounded-xl text-xs font-black uppercase tracking-wider border-amber-400 bg-white hover:bg-amber-100 text-amber-900 flex items-center gap-1.5 shadow-xs"
                    >
                      <Upload className="h-3.5 w-3.5 text-amber-700" />
                      <span>Upload Multiple Documents</span>
                    </Button>
                    <span className="text-[10px] text-slate-500 font-medium">PDF, JPG, PNG up to 8MB each</span>
                  </div>

                  {/* ATTACHED DOCUMENTS CHIPS */}
                  {formAttachments.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                        Attached Documents ({formAttachments.length}):
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {formAttachments.map(att => (
                          <div
                            key={att.id}
                            className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-amber-300 text-xs shadow-xs"
                          >
                            <Paperclip className="h-3 w-3 text-amber-600 shrink-0" />
                            <span className="font-bold text-slate-800 max-w-[150px] truncate" title={att.name}>
                              {att.name}
                            </span>
                            <Badge className="text-[9px] px-1 py-0 bg-amber-100 text-amber-800 uppercase font-black">
                              {att.docType?.replace('_', ' ')}
                            </Badge>
                            <button
                              type="button"
                              onClick={() => setPreviewAttachment(att)}
                              className="text-indigo-600 hover:text-indigo-800 p-0.5 ml-0.5"
                              title="Preview Document"
                            >
                              <Eye className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveAttachment(att.id)}
                              className="text-rose-500 hover:text-rose-700 p-0.5"
                              title="Remove"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <DialogFooter className="pt-2">
                  <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)} className="rounded-xl font-bold">
                    Cancel
                  </Button>
                  <Button 
                    type="submit" 
                    disabled={!isBalanced}
                    className="rounded-xl font-bold bg-orange-600 hover:bg-orange-500 text-white disabled:opacity-50"
                  >
                    Post Journal Voucher
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* REGISTER CARD */}
      <Card className="rounded-2xl shadow-sm border-slate-200">
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="relative w-full md:w-96">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search JV #, narration, accounts, or ref..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="pl-9 h-10 rounded-xl font-medium border-slate-200"
              />
            </div>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-10 rounded-xl font-bold text-xs w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="POSTED">Posted</SelectItem>
                <SelectItem value="APPROVED">Approved</SelectItem>
                <SelectItem value="DRAFT">Draft</SelectItem>
              </SelectContent>
            </Select>

            {/* SELECTION BAR WHEN ROWS ARE CHECKED */}
            {selectedVoucherIds.length > 0 && (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-50 border border-blue-200 rounded-xl animate-in fade-in">
                <span className="text-xs font-bold text-blue-900">
                  {selectedVoucherIds.length} Selected
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleLockSelected(true)}
                  className="h-7 px-2 text-[10px] font-black uppercase text-amber-800 border-amber-300 hover:bg-amber-100 flex items-center gap-1"
                >
                  <Lock className="h-3 w-3" />
                  <span>Lock</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleLockSelected(false)}
                  className="h-7 px-2 text-[10px] font-black uppercase text-slate-700 hover:bg-slate-100 flex items-center gap-1"
                >
                  <Unlock className="h-3 w-3" />
                  <span>Unlock</span>
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={handleDeleteSelected}
                  className="h-7 px-2 text-[10px] font-black uppercase flex items-center gap-1"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Delete</span>
                </Button>
              </div>
            )}
          </div>

          <div className="rounded-xl border overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="w-[40px] text-center">
                    <input 
                      type="checkbox"
                      checked={filteredVouchers.length > 0 && selectedVoucherIds.length === filteredVouchers.length}
                      onChange={handleToggleSelectAll}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer h-4 w-4"
                      title="Select all vouchers"
                    />
                  </TableHead>
                  <TableHead className="w-[120px] text-[10px] font-black uppercase">Voucher #</TableHead>
                  <TableHead className="w-[100px] text-[10px] font-black uppercase">Date</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Debit / Credit Split</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Narration & Ref</TableHead>
                  <TableHead className="w-[100px] text-[10px] font-black uppercase text-center">Evidence / Bills</TableHead>
                  <TableHead className="w-[130px] text-[10px] font-black uppercase text-right">Voucher Amount</TableHead>
                  <TableHead className="w-[110px] text-[10px] font-black uppercase text-center">Status & Lock</TableHead>
                  <TableHead className="w-[120px] text-[10px] font-black uppercase text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredVouchers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-muted-foreground font-bold">
                      No journal vouchers found. Click "Create Journal Voucher" to post.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredVouchers.map(jv => {
                    const isSelected = selectedVoucherIds.includes(jv.id);
                    const isServer = String(jv.id).startsWith('server-jv:');
                    return (
                    <TableRow 
                      key={jv.id} 
                      className={`hover:bg-slate-50/70 transition-colors ${
                        isSelected ? 'bg-blue-50/60' : jv.isLocked ? 'bg-amber-50/20' : ''
                      }`}
                    >
                      <TableCell className="text-center">
                        <input 
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectOne(jv.id)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer h-4 w-4"
                        />
                      </TableCell>

                      <TableCell className="font-mono font-black text-xs text-slate-800">
                        <div className="flex items-center gap-1.5">
                          <span>{jv.voucherNumber}</span>
                          {jv.isLocked && (
                            <span title={`Locked by ${jv.lockedBy || 'Auditor'}`}>
                              <Lock className="h-3 w-3 text-amber-600 shrink-0" />
                            </span>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="font-mono text-xs text-slate-700">
                        {jv.date}
                      </TableCell>

                      <TableCell>
                        <div className="space-y-1">
                          {jv.entries.map((entry, idx) => (
                            <div key={idx} className="text-xs flex items-center justify-between gap-4 font-mono">
                              <span className={entry.debit > 0 ? "font-bold text-slate-900" : "text-slate-500 pl-3"}>
                                {entry.debit > 0 ? 'Dr:' : 'To'} {entry.accountName}
                              </span>
                              <span className="font-black text-slate-800">
                                {currencyFormatter.format(entry.debit > 0 ? entry.debit : entry.credit)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="flex flex-col max-w-md">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-medium text-slate-800 line-clamp-2">{jv.narration}</span>
                            {jv.isHistorical && (
                              <Badge variant="outline" className="text-[9px] font-black uppercase px-1.5 py-0 border-amber-400 text-amber-800 bg-amber-50">
                                Historical
                              </Badge>
                            )}
                            {jv.isExpense && (
                              <Badge variant="outline" className="text-[9px] font-black uppercase px-1.5 py-0 border-rose-300 text-rose-700 bg-rose-50">
                                Expense
                              </Badge>
                            )}
                          </div>
                          {jv.referenceNumber && (
                            <span className="text-[10px] font-mono text-muted-foreground">Ref: {jv.referenceNumber}</span>
                          )}
                        </div>
                      </TableCell>

                      {/* EVIDENCE / BILLS COLUMN WITH POPOVER VIEW */}
                      <TableCell className="text-center">
                        {jv.attachments && jv.attachments.length > 0 ? (
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-[10px] font-bold rounded-lg border-amber-300 bg-amber-50/70 hover:bg-amber-100 text-amber-900 flex items-center gap-1 shadow-xs"
                              >
                                <Receipt className="h-3.5 w-3.5 text-amber-600" />
                                <span>{jv.attachments.length} {jv.attachments.length === 1 ? 'Bill' : 'Bills'}</span>
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-80 p-3 rounded-2xl shadow-xl border-amber-200 bg-white" align="center">
                              <div className="space-y-2.5">
                                <div className="flex items-center justify-between border-b pb-1.5">
                                  <div className="flex items-center gap-1.5 text-xs font-black uppercase text-amber-950">
                                    <Receipt className="h-4 w-4 text-amber-600" />
                                    <span>Voucher Evidence ({jv.attachments.length})</span>
                                  </div>
                                  <Badge variant="outline" className="text-[9px] font-mono">
                                    {jv.voucherNumber}
                                  </Badge>
                                </div>
                                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                  {jv.attachments.map((att, attIdx) => (
                                    <div
                                      key={att.id || attIdx}
                                      className="p-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-amber-50/50 transition-colors flex items-center justify-between gap-2 text-xs"
                                    >
                                      <div className="min-w-0">
                                        <p className="font-bold text-slate-800 truncate" title={att.name}>
                                          {att.name}
                                        </p>
                                        <p className="text-[10px] text-slate-400 capitalize">
                                          {att.docType ? att.docType.replace('_', ' ') : 'Supporting Bill'}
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

                      <TableCell className="text-right font-mono font-black text-sm text-slate-900">
                        {currencyFormatter.format(jv.totalDebit)}
                      </TableCell>

                      <TableCell className="text-center">
                        <div className="flex flex-col items-center gap-1">
                          <Badge variant="outline" className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md ${
                            jv.status === 'Approved' ? 'bg-emerald-50 text-emerald-700 border-emerald-300' :
                            'bg-amber-50 text-amber-700 border-amber-300'
                          }`}>
                            {jv.status}
                          </Badge>
                          {jv.isLocked ? (
                            <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-[8px] font-black uppercase px-1.5 py-0 flex items-center gap-0.5">
                              <Lock className="h-2.5 w-2.5" /> Locked
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-slate-500 border-slate-200 text-[8px] font-black uppercase px-1.5 py-0">
                              Unlocked
                            </Badge>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* LOCK / UNLOCK TOGGLE FOR EACH VOUCHER */}
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={isServer}
                            className={`h-7 w-7 rounded-lg ${
                              jv.isLocked 
                                ? 'text-amber-600 hover:text-amber-800 hover:bg-amber-50' 
                                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                            }`}
                            onClick={() => handleToggleLock(jv.id, Boolean(jv.isLocked))}
                            title={jv.isLocked ? "Unlock this voucher" : "Lock this voucher"}
                          >
                            {jv.isLocked ? (
                              <Lock className="h-3.5 w-3.5" />
                            ) : (
                              <Unlock className="h-3.5 w-3.5" />
                            )}
                          </Button>

                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-7 w-7 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                            onClick={() => setSelectedVoucherForPrint(jv)}
                            title="View & Print Official Voucher Slip"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-7 w-7 rounded-lg text-amber-600 hover:text-amber-800 hover:bg-amber-50"
                            onClick={() => handleDownloadVoucherPdf(jv)}
                            title="Download Voucher PDF"
                          >
                            <Download className="h-4 w-4" />
                          </Button>

                          <Button 
                            variant="ghost" 
                            size="icon" 
                            disabled={jv.isLocked || isServer}
                            className="h-7 w-7 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-30 disabled:cursor-not-allowed"
                            onClick={() => handleDelete(jv.id, jv.voucherNumber)}
                            title={jv.isLocked ? "Voucher is locked. Unlock to delete" : "Void / Delete Voucher"}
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
          </div>
        </CardContent>
      </Card>

      {/* PRINTABLE OFFICIAL VOUCHER SLIP MODAL */}
      {selectedVoucherForPrint && (
        <Dialog open={!!selectedVoucherForPrint} onOpenChange={open => !open && setSelectedVoucherForPrint(null)}>
          <DialogContent className="max-w-[700px] p-6 rounded-3xl print:p-0 print:border-none">
            <div className="space-y-6 print:space-y-4">
              {/* SLIP LETTERHEAD */}
              <div className="border-b pb-4 text-center space-y-1">
                <div className="text-2xl font-black tracking-wider text-amber-600">ੴ ਸ੍ਰੀ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹਿ</div>
                <h2 className="text-lg font-black uppercase text-slate-900">
                  SHIROMANI GURDWARA PARBANDHAK COMMITTEE, SRI AMRITSAR SAHIB
                </h2>
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-700">
                  DIRECTORATE OF EDUCATION
                </p>
                <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 mt-1">
                  <p className="text-xs font-black uppercase text-amber-950 font-bold">
                    🏛️ {resolvedBranchName}
                  </p>
                </div>
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">
                  OFFICIAL DOUBLE-ENTRY JOURNAL VOUCHER (ਜਰਨਲ ਵਾਊਚਰ)
                </p>
              </div>

              {/* VOUCHER META */}
              <div className="grid grid-cols-2 text-xs font-bold bg-slate-50 p-3 rounded-2xl border">
                <div>
                  <span className="text-muted-foreground">Voucher No: </span>
                  <span className="font-mono font-black text-slate-900">{selectedVoucherForPrint.voucherNumber}</span>
                </div>
                <div className="text-right">
                  <span className="text-muted-foreground">Date: </span>
                  <span className="font-mono font-black text-slate-900">{selectedVoucherForPrint.date}</span>
                </div>
                {selectedVoucherForPrint.referenceNumber && (
                  <div className="col-span-2 mt-1">
                    <span className="text-muted-foreground">Reference / Sanction No: </span>
                    <span className="font-mono text-slate-900">{selectedVoucherForPrint.referenceNumber}</span>
                  </div>
                )}
              </div>

              {/* ENTRIES */}
              <div className="border rounded-2xl overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-100">
                    <TableRow>
                      <TableHead className="text-[10px] font-black uppercase">Particulars & Account Head</TableHead>
                      <TableHead className="w-[130px] text-[10px] font-black uppercase text-right">Debit (Dr) ₹</TableHead>
                      <TableHead className="w-[130px] text-[10px] font-black uppercase text-right">Credit (Cr) ₹</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedVoucherForPrint.entries.map((entry, idx) => (
                      <TableRow key={idx}>
                        <TableCell className="text-xs font-bold text-slate-900">
                          <div>
                            <span>{entry.debit > 0 ? 'Dr:' : 'To'} {entry.accountName}</span>
                            {entry.particulars && (
                              <p className="text-[10px] text-muted-foreground font-normal">{entry.particulars}</p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono font-black text-xs">
                          {entry.debit > 0 ? currencyFormatter.format(entry.debit) : '-'}
                        </TableCell>
                        <TableCell className="text-right font-mono font-black text-xs">
                          {entry.credit > 0 ? currencyFormatter.format(entry.credit) : '-'}
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-slate-50 font-black">
                      <TableCell className="text-xs uppercase">Total</TableCell>
                      <TableCell className="text-right font-mono text-xs">{currencyFormatter.format(selectedVoucherForPrint.totalDebit)}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{currencyFormatter.format(selectedVoucherForPrint.totalCredit)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              {/* NARRATION */}
              <div className="p-3 rounded-2xl bg-slate-50 border text-xs">
                <span className="font-black uppercase text-[10px] text-muted-foreground block mb-1">Narration (ਵਿਸਤਾਰ)</span>
                <p className="font-medium text-slate-800">{selectedVoucherForPrint.narration}</p>
              </div>

              {/* SIGNATURES */}
              <div className="grid grid-cols-3 pt-12 text-center text-xs font-bold text-slate-800 border-t">
                <div>
                  <div className="border-t border-slate-400 w-36 mx-auto pt-2">Prepared By</div>
                  <p className="text-[10px] font-normal text-muted-foreground">{selectedVoucherForPrint.preparedBy}</p>
                </div>
                <div>
                  <div className="border-t border-slate-400 w-36 mx-auto pt-2">Checked By</div>
                  <p className="text-[10px] font-normal text-muted-foreground">Chief Accountant</p>
                </div>
                <div>
                  <div className="border-t border-slate-400 w-36 mx-auto pt-2">Sanctioned By</div>
                  <p className="text-[10px] font-normal text-muted-foreground">{selectedVoucherForPrint.approvedBy || 'Internal Auditor'}</p>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 no-print border-t">
                <Button variant="outline" onClick={() => setSelectedVoucherForPrint(null)} className="rounded-xl font-bold">
                  Close
                </Button>
                <Button 
                  onClick={() => handleDownloadVoucherPdf(selectedVoucherForPrint)} 
                  className="rounded-xl font-bold bg-amber-600 hover:bg-amber-500 text-white flex items-center gap-1.5"
                >
                  <Download className="h-4 w-4 mr-2" /> Download PDF
                </Button>
                <Button onClick={() => window.print()} className="rounded-xl font-bold bg-orange-600 hover:bg-orange-500 text-white">
                  <Printer className="h-4 w-4 mr-2" /> Print Official Voucher
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {/* ATTACHMENT PREVIEW MODAL */}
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
              Uploaded evidence · Click download to save original file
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
