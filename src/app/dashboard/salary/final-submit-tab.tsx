

'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Salary, UserProfile, Employee } from '@/lib/types';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Trash2, Send, PauseCircle, Undo, AlertCircle, CheckCircle2, QrCode, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { exportSalariesToExcel, exportSalariesToPdf, exportApprovedSalaryWithQr, exportSingleSalaryToPdf } from '@/lib/salary-export-helpers';
import { resolveAuthenticatedBranchName } from '@/lib/reporting/report-formatters';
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
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { SalaryPreviewDialog } from '@/components/salary/salary-preview-dialog';
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { BookOpen, Landmark, AlertTriangle, ShieldCheck, Scale, ArrowRight } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getStoredJournalVouchers, saveStoredJournalVouchers, getStoredAccounts } from '@/lib/accounts-store';
import { TransactionControlPanel } from '@/components/accounting/transaction-control-panel';
import { cn } from '@/lib/utils';
import { integerDecimalFormatter as currencyFormatter } from '@/lib/indian-number-formatters';



function HoldSalaryDialog({ salary, onConfirm }: { salary: Salary, onConfirm: (reason: string) => void }) {
    const [reason, setReason] = React.useState('');
    const [open, setOpen] = React.useState(false);

    const handleConfirm = () => {
        onConfirm(reason);
        setOpen(false);
        setReason('');
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                    <PauseCircle className="mr-2 h-4 w-4" />
                    Hold
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Hold Salary</DialogTitle>
                    <DialogDescription>
                        Place this salary on hold. It will be moved to the &quot;On Hold&quot; section and attendance will be zeroed out.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    <div className="grid gap-2">
                        <Label htmlFor="hold-reason">Reason for Holding</Label>
                        <Textarea
                            id="hold-reason"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="e.g., Awaiting SGPC Ledger permission for this employee."
                        />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                    <Button onClick={handleConfirm} disabled={!reason}>Confirm Hold</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}


interface PostSalaryJournalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  approvedSalaries: Salary[];
  branchId?: string;
  creatorName?: string;
  onSuccess?: () => void;
}

function PostSalaryJournalDialog({
  open,
  onOpenChange,
  approvedSalaries,
  branchId,
  creatorName,
  onSuccess,
}: PostSalaryJournalDialogProps) {
  const { toast } = useToast();
  const { syncApprovedSalaryAccrual } = useData();
  const [isPosting, setIsPosting] = React.useState(false);
  const [postingMode, setPostingMode] = React.useState<'ACCRUAL_ONLY' | 'ACCRUAL_AND_DISBURSEMENT'>('ACCRUAL_ONLY');
  const [bankAccountId, setBankAccountId] = React.useState('');
  const [paymentRef, setPaymentRef] = React.useState('');
  const [disbursedInput, setDisbursedInput] = React.useState('');
  const [holdReason, setHoldReason] = React.useState('Bank liquidity limit / fund shortage; balance held as liability');

  const accounts = React.useMemo(() => getStoredAccounts(), [open]);
  const bankAccounts = React.useMemo(() => {
    return accounts.filter(a => 
      (a.subCategory === 'Bank Accounts' || a.category === 'Asset') && 
      /bank|treasury|account/i.test(a.name) && 
      a.isActive
    );
  }, [accounts]);

  const totalGross = React.useMemo(() => {
    return approvedSalaries.reduce((sum, s) => sum + (Number(s.grossSalary) || Number(s.netSalary) || 0), 0);
  }, [approvedSalaries]);

  const totalPf = React.useMemo(() => {
    return approvedSalaries.reduce((sum, s) => sum + (Number((s as any).epfDeduction) || Number((s as any).pfDeduction) || 0), 0);
  }, [approvedSalaries]);

  const totalTds = React.useMemo(() => {
    return approvedSalaries.reduce((sum, s) => sum + (Number((s as any).tdsDeduction) || 0), 0);
  }, [approvedSalaries]);

  const totalDeductions = React.useMemo(() => {
    return approvedSalaries.reduce((sum, s) => sum + (Number(s.otherDeductions) || 0), 0);
  }, [approvedSalaries]);

  const totalNetApproved = React.useMemo(() => {
    return approvedSalaries.reduce((sum, s) => sum + (Number(s.netSalary) || 0), 0);
  }, [approvedSalaries]);

  React.useEffect(() => {
    if (open) {
      if (bankAccounts.length > 0 && !bankAccountId) {
        setBankAccountId(bankAccounts[0].id);
      }
      setDisbursedInput(String(totalNetApproved));
    }
  }, [open, totalNetApproved, bankAccounts, bankAccountId]);

  const numericDisbursed = postingMode === 'ACCRUAL_ONLY' ? 0 : Math.max(0, Math.min(totalNetApproved, Number(disbursedInput) || 0));
  const heldSalaryLiability = postingMode === 'ACCRUAL_ONLY' ? totalNetApproved : Math.max(0, totalNetApproved - numericDisbursed);
  const hasFundShortage = postingMode === 'ACCRUAL_AND_DISBURSEMENT' && heldSalaryLiability > 0;

  const salaryExpenseAcc = accounts.find(a => /salary|staff payment|honorarium/i.test(a.name) && a.category === 'Expense') || 
    accounts.find(a => a.category === 'Expense') || 
    { id: 'acc-salary-exp', name: 'Staff Salary Expense' };

  const selectedBankAcc = bankAccounts.find(a => a.id === bankAccountId) || 
    bankAccounts[0] || 
    { id: 'acc-bank-main', name: 'State Bank of India (Treasury A/c)' };

  const salaryPayableLiabilityAcc = accounts.find(a => 
    a.category === 'Liability' && 
    (a.accountGroup === 'Salary Payable' || /salary payable|held salary/i.test(a.name))
  ) || { id: 'acc-2050', name: 'Salary Payable / Held Salary Liability', code: '2050' };

  const handleConfirmPost = async () => {
    if (approvedSalaries.length === 0) return;
    setIsPosting(true);
    try {
      const voucherId = 'JV-SAL-' + Date.now().toString().slice(-6);
      const isAccrualOnly = postingMode === 'ACCRUAL_ONLY';
      const voucherNarration = isAccrualOnly
        ? `[Monthly Payroll Accrual Recognized] Sanctioned salary for ${approvedSalaries.length} staff members. Gross: ₹${totalGross.toLocaleString('en-IN')}, Net Salary Liability: ₹${totalNetApproved.toLocaleString('en-IN')}. (Bank disbursement pending verified transfer).`
        : `[Monthly Payroll Disbursed & Liability Booking] Sanctioned salary for ${approvedSalaries.length} staff members. Gross: ₹${totalGross.toLocaleString('en-IN')}, Bank Transfer: ₹${numericDisbursed.toLocaleString('en-IN')}${paymentRef ? ` (Ref: ${paymentRef})` : ''}${hasFundShortage ? `, Held Salary Liability: ₹${heldSalaryLiability.toLocaleString('en-IN')} (${holdReason})` : ''}`;

      const newVoucher = {
        id: voucherId,
        voucherNumber: voucherId,
        voucherType: 'Journal',
        date: new Date().toISOString().split('T')[0],
        reference: 'PAYROLL-' + new Date().toISOString().slice(0, 7),
        narration: voucherNarration,
        branchId: branchId || 'main_branch',
        totalDebit: totalGross,
        totalCredit: totalGross,
        status: 'Posted',
        entries: [
          {
            accountId: salaryExpenseAcc.id,
            accountName: salaryExpenseAcc.name,
            debit: totalGross,
            credit: 0,
            narration: 'Gross staff salary expense authorized',
          },
          ...(totalPf > 0 ? [{
            accountId: 'acc-pf-payable',
            accountName: 'Provident Fund (PF) Payable',
            debit: 0,
            credit: totalPf,
            narration: 'Employee PF contribution deduction',
          }] : []),
          ...(totalTds > 0 ? [{
            accountId: 'acc-tds-payable',
            accountName: 'TDS Payable (Section 192)',
            debit: 0,
            credit: totalTds,
            narration: 'Income tax TDS deduction',
          }] : []),
          ...(totalDeductions > 0 ? [{
            accountId: 'acc-advance-recovery',
            accountName: 'Staff Advance & Other Recoveries',
            debit: 0,
            credit: totalDeductions,
            narration: 'Salary advance & welfare deduction recovery',
          }] : []),
          ...(!isAccrualOnly && numericDisbursed > 0 ? [{
            accountId: selectedBankAcc.id,
            accountName: selectedBankAcc.name,
            debit: 0,
            credit: numericDisbursed,
            narration: 'Actual salary payment debited from ' + selectedBankAcc.name + (paymentRef ? ` (Ref: ${paymentRef})` : ''),
          }] : []),
          ...(heldSalaryLiability > 0 ? [{
            accountId: salaryPayableLiabilityAcc.id,
            accountName: salaryPayableLiabilityAcc.name,
            debit: 0,
            credit: heldSalaryLiability,
            narration: isAccrualOnly
              ? 'Net salary payable to staff (Accrual recognized, awaiting verified bank transfer)'
              : 'Undisbursed salary held due to fund shortage: ' + holdReason,
          }] : []),
        ],
        createdAt: new Date().toISOString(),
        createdBy: creatorName || 'Principal / Bursar',
        preparedBy: creatorName || 'Principal / Bursar',
      };

      const existingJVs = getStoredJournalVouchers();
      saveStoredJournalVouchers([newVoucher as any, ...existingJVs]);
      await syncApprovedSalaryAccrual(approvedSalaries.map((s) => s.id));

      if (typeof window !== 'undefined') {
        window.localStorage.setItem('sgpc_last_held_salary_info', JSON.stringify({
          voucherId,
          heldSalaryLiability,
          numericDisbursed,
          totalNetApproved,
          postingMode,
          timestamp: new Date().toISOString(),
        }));
        window.dispatchEvent(new CustomEvent('sgpc-salary-voucher-posted'));
      }

      toast({
        title: isAccrualOnly ? 'Payroll Accrual Recognized 🎉' : 'Payroll Posted to Journal 🎉',
        description: isAccrualOnly
          ? `Accrual voucher ${voucherId} created. Salary Liability: ₹${totalNetApproved.toLocaleString('en-IN')}. Bank balance untouched (₹0 movement).`
          : `Balanced voucher ${voucherId} created. Bank debited: ₹${numericDisbursed.toLocaleString('en-IN')}${hasFundShortage ? `, Held Liability: ₹${heldSalaryLiability.toLocaleString('en-IN')}` : ''}.`,
      });
      onSuccess?.();
      onOpenChange(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Journal Posting Failed', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl rounded-3xl p-6">
        <DialogHeader className="pb-2 border-b">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-blue-50 text-blue-700">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-black text-slate-900">
                Post Payroll to Accounting Journal
              </DialogTitle>
              <DialogDescription className="text-xs font-semibold text-slate-500">
                Double-entry voucher with bank debit &amp; held salary liability accounting.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-3">
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-2xl bg-slate-50 border text-center">
              <p className="text-[10px] font-black uppercase text-slate-500">Approved Staff</p>
              <p className="text-base font-black text-slate-900 mt-0.5">{approvedSalaries.length}</p>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 border text-center">
              <p className="text-[10px] font-black uppercase text-slate-500">Gross Authorized</p>
              <p className="text-base font-black text-slate-900 mt-0.5">₹{currencyFormatter.format(totalGross)}</p>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 border text-center">
              <p className="text-[10px] font-black uppercase text-slate-500">Deductions (PF/Tax)</p>
              <p className="text-base font-black text-amber-700 mt-0.5">₹{currencyFormatter.format(totalPf + totalTds + totalDeductions)}</p>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
              <p className="text-[10px] font-black uppercase text-emerald-800">Net Approved</p>
              <p className="text-base font-black text-emerald-900 mt-0.5">₹{currencyFormatter.format(totalNetApproved)}</p>
            </div>
          </div>

          {/* Posting Mode Selector: Accrual vs Verified Bank Disbursement */}
          <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => setPostingMode('ACCRUAL_ONLY')}
              className={cn(
                "py-2.5 px-3 rounded-xl text-xs font-black transition-all flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer",
                postingMode === 'ACCRUAL_ONLY'
                  ? "bg-white text-indigo-950 shadow-sm border border-slate-200"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <span>1. Accrual Recognition (Standard)</span>
              <span className="text-[10px] font-medium text-slate-500">Dr Expense / Cr Payable (Bank: ₹0)</span>
            </button>
            <button
              type="button"
              onClick={() => setPostingMode('ACCRUAL_AND_DISBURSEMENT')}
              className={cn(
                "py-2.5 px-3 rounded-xl text-xs font-black transition-all flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer",
                postingMode === 'ACCRUAL_AND_DISBURSEMENT'
                  ? "bg-white text-emerald-950 shadow-sm border border-slate-200"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <span>2. Verified Bank Disbursement</span>
              <span className="text-[10px] font-medium text-slate-500">Dr Expense / Cr Bank (With UTR/Ref)</span>
            </button>
          </div>

          {postingMode === 'ACCRUAL_ONLY' ? (
            <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-black text-indigo-950">
                <ShieldCheck className="h-4 w-4 text-indigo-600" />
                Accrual Recognition Mode (SGPC Ledger Core Principle)
              </div>
              <p className="text-[11px] text-indigo-900/80 leading-relaxed">
                Posts authorized salary expenditure and statutory liabilities without prematurely moving bank or treasury balances. <strong>₹{currencyFormatter.format(totalNetApproved)}</strong> will be booked under <strong>{salaryPayableLiabilityAcc.name}</strong> until confirmed bank payment evidence is verified.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Bank Account Selection */}
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Landmark className="h-3.5 w-3.5 text-blue-600" />
                  Disbursing Bank Account
                </Label>
                <Select value={bankAccountId} onValueChange={setBankAccountId}>
                  <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-slate-50">
                    <SelectValue placeholder="Select Bank Account" />
                  </SelectTrigger>
                  <SelectContent>
                    {bankAccounts.map(b => (
                      <SelectItem key={b.id} value={b.id} className="text-xs font-bold">
                        {b.name} ({b.code || 'Bank'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Payment Verification Reference */}
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">
                  Payment Verification Reference / UTR / Cheque No.
                </Label>
                <Input
                  value={paymentRef}
                  onChange={e => setPaymentRef(e.target.value)}
                  placeholder="e.g. UTR-20261124-9841 or Cheque #440192"
                  className="h-10 rounded-xl text-xs bg-slate-50"
                />
              </div>

              {/* Actual Bank Disbursed Amount & Less Fund Adjustment */}
              <div className="space-y-1.5 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-black text-slate-900">
                    Actual Bank Disbursed / Cleared Amount (₹)
                  </Label>
                  <span className="text-[11px] font-bold text-muted-foreground">
                    Approved Net: ₹{currencyFormatter.format(totalNetApproved)}
                  </span>
                </div>
                <div className="relative">
                  <Input
                    type="number"
                    min={0}
                    max={totalNetApproved}
                    value={disbursedInput}
                    onChange={e => setDisbursedInput(e.target.value)}
                    placeholder="Enter amount cleared by bank"
                    className="h-10 rounded-xl font-mono font-bold text-sm bg-white"
                  />
                </div>
                <p className="text-[10px] text-slate-500 font-medium">
                  If the bank transfers only a partial amount, enter the actual debited amount. The remaining balance will automatically be booked as an outstanding liability under <strong>{salaryPayableLiabilityAcc.name}</strong>.
                </p>
              </div>

              {/* Held Salary / Fund Shortage Alert */}
              {hasFundShortage && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 space-y-2 animate-in fade-in-50">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-amber-900 flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                      Bank Fund Shortage / Held Salary Detected: ₹{currencyFormatter.format(heldSalaryLiability)}
                    </span>
                    <Badge variant="outline" className="bg-amber-100 text-amber-900 border-amber-300 text-[10px] font-black">
                      Active Liability
                    </Badge>
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Because bank balance is less than approved salary, <strong>₹{currencyFormatter.format(numericDisbursed)}</strong> will credit the Bank Account, and the remaining <strong>₹{currencyFormatter.format(heldSalaryLiability)}</strong> will credit <strong>{salaryPayableLiabilityAcc.name}</strong> as an unsettled obligation.
                  </p>
                  <div className="pt-1">
                    <Label className="text-[11px] font-bold text-amber-900">Reason for Holding Salary:</Label>
                    <Input
                      value={holdReason}
                      onChange={e => setHoldReason(e.target.value)}
                      className="h-8 text-xs font-medium rounded-xl mt-1 bg-white border-amber-200"
                      placeholder="e.g. Bank fund shortage / temporary liquidity limit"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Double-Entry Balancing Preview */}
          <div className="rounded-2xl border p-3 bg-white space-y-1.5 text-xs">
            <div className="flex items-center justify-between font-black text-slate-900 pb-1.5 border-b text-[11px]">
              <span>Voucher Double-Entry Balancing</span>
              <span className="text-emerald-700 flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" /> Strictly Balanced: ₹{currencyFormatter.format(totalGross)}
              </span>
            </div>
            <div className="space-y-1 font-mono text-[11px]">
              <div className="flex justify-between text-indigo-950 font-bold">
                <span>[Dr] {salaryExpenseAcc.name}</span>
                <span>₹{currencyFormatter.format(totalGross)}</span>
              </div>
              {totalPf > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>[Cr] Provident Fund (PF) Payable</span>
                  <span>₹{currencyFormatter.format(totalPf)}</span>
                </div>
              )}
              {totalTds > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>[Cr] TDS Payable (Section 192)</span>
                  <span>₹{currencyFormatter.format(totalTds)}</span>
                </div>
              )}
              {totalDeductions > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>[Cr] Advance &amp; Welfare Recoveries</span>
                  <span>₹{currencyFormatter.format(totalDeductions)}</span>
                </div>
              )}
              {postingMode === 'ACCRUAL_ONLY' ? (
                <div className="flex justify-between text-indigo-900 font-bold bg-indigo-50/60 px-1 py-0.5 rounded">
                  <span>[Cr] {salaryPayableLiabilityAcc.name} (Net Payable)</span>
                  <span>₹{currencyFormatter.format(totalNetApproved)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between text-emerald-800 font-bold">
                    <span>[Cr] {selectedBankAcc.name} (Disbursed)</span>
                    <span>₹{currencyFormatter.format(numericDisbursed)}</span>
                  </div>
                  {heldSalaryLiability > 0 && (
                    <div className="flex justify-between text-amber-700 font-bold bg-amber-50/60 px-1 py-0.5 rounded">
                      <span>[Cr] {salaryPayableLiabilityAcc.name} (Held)</span>
                      <span>₹{currencyFormatter.format(heldSalaryLiability)}</span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="pt-2 border-t flex items-center justify-between sm:justify-between">
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)} className="rounded-xl font-bold text-xs">
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleConfirmPost}
            disabled={isPosting || approvedSalaries.length === 0}
            className="rounded-xl font-black text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
          >
            {isPosting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BookOpen className="h-3.5 w-3.5" />}
            Confirm &amp; Post Journal Voucher
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


const SalaryTable = ({ 
    salaries, 
    allSalaries,
    getEmployee, 
    onAction,
    actions,
    onDownloadPdf,
}: { 
    salaries: Salary[], 
    allSalaries: Salary[],
    getEmployee: (id: string) => Employee | undefined,
    onAction: (salaryId: string, action: 'submit' | 'delete' | 'retract' | 'hold', reason?: string) => void,
    actions: ('submit' | 'delete' | 'retract' | 'hold' | 'preview' | 'downloadPdf' | 'control')[],
    onDownloadPdf?: (salary: Salary) => void;
}) => (
    <Table>
        <TableHeader>
            <TableRow>
                <TableHead>Sr. No.</TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Month/Year</TableHead>
                <TableHead className='text-right'>Net Salary</TableHead>
                <TableHead>Status</TableHead>
                {actions.length > 0 && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
        </TableHeader>
        <TableBody>
            {salaries.length > 0 ? (
                salaries.map(salary => {
                    const employee = getEmployee(salary.employeeId);
                     const prevMonth = salary.month === 1 ? 12 : salary.month - 1;
                    const prevYear = salary.month === 1 ? salary.year - 1 : salary.year;
                    const previousSalary = allSalaries.find(s => 
                        s.employeeId === salary.employeeId && 
                        s.month === prevMonth && 
                        s.year === prevYear &&
                        s.status === 'approved'
                    );

                    const netSalary = salary.netSalary || 0;
                    const prevNetSalary = previousSalary?.netSalary || 0;
                    const difference = netSalary - prevNetSalary;
                    const percentageChange = prevNetSalary > 0 ? (difference / prevNetSalary) * 100 : 0;
                    
                    return (
                        <TableRow key={salary.id}>
                            <TableCell>{employee?.srNo}</TableCell>
                            <TableCell>
                                <p>{employee?.name || 'Unknown'}</p>
                                {salary.status === 'pending' && salary.pendingReason && (
                                    <p className='text-xs text-muted-foreground'>Reason: {salary.pendingReason}</p>
                                )}
                            </TableCell>
                            <TableCell>{salary.month}/{salary.year}</TableCell>
                            <TableCell className='text-right font-semibold'>
                                {salary.status === 'pending' && salary.pendingReason ? (
                                    <span className="text-destructive text-xs italic font-normal">{salary.pendingReason}</span>
                                ) : (
                                     <div className="flex items-center justify-end gap-2">
                                        {currencyFormatter.format(netSalary)}
                                        {previousSalary && difference !== 0 && (
                                            <TooltipProvider>
                                                <Tooltip>
                                                    <TooltipTrigger>
                                                        <AlertCircle className="h-4 w-4 text-amber-500" />
                                                    </TooltipTrigger>
                                                    <TooltipContent>
                                                        <p>Previous: {currencyFormatter.format(prevNetSalary)}</p>
                                                        <p>Change: {currencyFormatter.format(difference)} ({percentageChange.toFixed(1)}%)</p>
                                                    </TooltipContent>
                                                </Tooltip>
                                            </TooltipProvider>
                                        )}
                                    </div>
                                )}
                            </TableCell>
                            <TableCell>
                                <Badge variant={
                                    salary.status === 'draft' || salary.status === 'review' ? 'outline' :
                                    salary.status === 'submitted' ? 'secondary' :
                                    salary.status === 'approved' ? 'default' : 
                                    salary.status === 'pending' ? 'destructive' : 'destructive'
                                }>{salary.status === 'submitted' ? 'Pending Approval' : salary.status}</Badge>
                            </TableCell>
                            {actions.length > 0 && (
                                <TableCell className="flex justify-end gap-2">
                                     {actions.includes('preview') && employee && <SalaryPreviewDialog salary={salary} employee={employee} />}
                                     {actions.includes('control') && (
                                         <Dialog>
                                             <DialogTrigger asChild>
                                                 <Button variant="outline" size="sm" className="h-9 px-2.5 text-xs font-bold border-indigo-200 text-indigo-700 hover:bg-indigo-50">
                                                     <ShieldCheck className="h-3.5 w-3.5 mr-1 text-indigo-600" /> Control
                                                 </Button>
                                             </DialogTrigger>
                                             <DialogContent className="max-w-2xl p-0 border-none bg-transparent">
                                                 <TransactionControlPanel
                                                     sourceId={salary.id}
                                                     sourceModule="salary"
                                                     branchId={salary.branchId || 'main'}
                                                     authorizedAmount={Number(salary.netSalary || salary.grossSalary || 0)}
                                                     status={salary.status}
                                                     subtitle={`Staff: ${employee?.name || salary.employeeId || 'Staff Member'} (${salary.month}/${salary.year})`}
                                                     budgetHeadName="Staff Payroll, Salaries & Gratuity"
                                                 />
                                             </DialogContent>
                                         </Dialog>
                                     )}
                                     {actions.includes('downloadPdf') && employee && (
                                         <Button variant="outline" size="icon" className="h-9 w-9 border-rose-300 text-rose-700 hover:bg-rose-50" title="Download individual salary slip PDF" onClick={() => onDownloadPdf?.(salary)}>
                                             <FileText className="h-4 w-4" />
                                         </Button>
                                     )}
                                    {actions.includes('submit') && (
                                        <Button variant="outline" size="sm" onClick={() => onAction(salary.id, 'submit')}>
                                            <Send className="mr-2 h-4 w-4" />
                                            Submit for Approval
                                        </Button>
                                    )}
                                     {actions.includes('hold') && (
                                       <HoldSalaryDialog salary={salary} onConfirm={(reason) => onAction(salary.id, 'hold', reason)} />
                                    )}
                                    {actions.includes('retract') && (
                                        <Button variant="outline" size="sm" onClick={() => onAction(salary.id, 'retract')}>
                                            <Undo className="mr-2 h-4 w-4" />
                                            To Drafts
                                        </Button>
                                    )}
                                    {actions.includes('delete') && (
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                            <Button variant="destructive" size="icon" className="h-9 w-9">
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                    <AlertDialogDescription>
                                                    This will permanently delete this salary record. This action cannot be undone.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => onAction(salary.id, 'delete')}>Delete</AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    )}
                                </TableCell>
                            )}
                        </TableRow>
                    )
                })
            ) : (
                <TableRow>
                    <TableCell colSpan={6} className="h-24 text-center">
                        No salaries in this category.
                    </TableCell>
                </TableRow>
            )}
        </TableBody>
    </Table>
);


export default function FinalSubmitTab({ navigateToTab }: { navigateToTab: (tab: string) => void; }) {
  const { salaries, employees, branches, currentBranchId, currentUser, currentUserProfile, currentUserRole, deleteSalary, updateSalaryStatus, syncApprovedSalaryAccrual } = useData();
  const { toast } = useToast();
  const [postJournalDialogOpen, setPostJournalDialogOpen] = React.useState(false);

  const userSalaries = React.useMemo(() => {
    let relevantSalaries = salaries || [];
    const isBabaAjapalUser = (currentUser?.email?.toLowerCase() === 'babaajapalsingh@gmail.com') || (currentUserProfile?.email?.toLowerCase() === 'babaajapalsingh@gmail.com');
    if (currentUserRole !== 'admin' || isBabaAjapalUser) {
        relevantSalaries = relevantSalaries.filter(s => 
            s.createdBy === currentUser?.uid || 
            s.branchId === currentUserProfile?.branchId || 
            s.branchId === 'babaajapalsingh@gmail.com' ||
            (isBabaAjapalUser && (s.branchId === 'babaajapalsingh@gmail.com' || s.createdBy === currentUser?.uid))
        );
    }
    return relevantSalaries.sort((a, b) => (employees.find(e => e.id === a.employeeId)?.srNo || 9999) - (employees.find(e => e.id === b.employeeId)?.srNo || 9999));
  }, [salaries, currentUser, currentUserRole, currentUserProfile, employees]);
  
  const draftSalaries = React.useMemo(() => userSalaries.filter(s => s.status === 'draft'), [userSalaries]);
  const reviewSalaries = React.useMemo(() => userSalaries.filter(s => s.status === 'review'), [userSalaries]);
  const submittedSalaries = React.useMemo(() => userSalaries.filter(s => s.status === 'submitted'), [userSalaries]);
  const approvedSalaries = React.useMemo(() => userSalaries.filter(s => s.status === 'approved'), [userSalaries]);
  const pendingSalaries = React.useMemo(() => userSalaries.filter(s => s.status === 'pending'), [userSalaries]);
  
  const getEmployee = (employeeId: string) => {
    return employees.find(e => e.id === employeeId);
  };
  
  const handleAction = (salaryId: string, action: 'submit' | 'delete' | 'retract' | 'hold', reason?: string) => {
      if (action === 'submit') {
          updateSalaryStatus(salaryId, 'submitted');
          toast({ title: 'Submitted', description: 'Salary record has been submitted for approval.' });
      } else if (action === 'delete') {
          deleteSalary(salaryId);
          toast({ title: 'Deleted', description: 'Salary record has been deleted.' });
      } else if (action === 'retract') {
        updateSalaryStatus(salaryId, 'draft');
        toast({ title: 'Retracted', description: 'Salary record has been moved back to drafts for editing.' });
      } else if (action === 'hold') {
          const salary = salaries.find(s => s.id === salaryId);
          if (salary && reason) {
              updateSalaryStatus(salaryId, 'pending', { pendingReason: reason });
              toast({ title: 'On Hold', description: 'Salary has been put on hold.' });
          }
      }
  };

  const [isExportingQr, setIsExportingQr] = React.useState(false);

  const handleExportApproved = async (formatType: 'excel' | 'pdf' | 'pdf-qr') => {
    if (!approvedSalaries.length) {
      toast({ variant: 'destructive', title: 'No Records', description: 'No approved salary records to export.' });
      return;
    }
    const year = approvedSalaries[0]?.year || new Date().getFullYear();
    const month = approvedSalaries[0]?.month || new Date().getMonth() + 1;
    const periodText = `${format(new Date(year, month - 1, 1), 'MMMM yyyy')}`;
    const schoolDetails = resolveAuthenticatedBranchName(currentUserProfile, branches, currentBranchId);
    const branchName = schoolDetails.name;

    if (formatType === 'excel') {
      exportSalariesToExcel(approvedSalaries, employees, (salaries as any)?.employeeGroups || [], {
        title: 'Approved Salary Disbursement Register',
        filename: `Approved_Salaries_${year}_M${month}`,
        periodText,
        branchName,
        branchAddress: schoolDetails.address,
        branchCode: schoolDetails.code,
        branchPhone: schoolDetails.phone,
        branchEmail: schoolDetails.email,
        statusType: 'Approved',
      });
      toast({ title: 'Excel Exported', description: 'Approved salary register downloaded successfully.' });
    } else if (formatType === 'pdf-qr') {
      setIsExportingQr(true);
      try {
        await exportApprovedSalaryWithQr(approvedSalaries, employees, (salaries as any)?.employeeGroups || [], {
          periodText,
          branchName,
          filename: `Approved_Salary_with_QR_Code_${year}_M${month}`,
          userId: currentUser?.uid,
          branchId: currentUserProfile?.branchId,
        });
        toast({ title: 'Approved Salary with QR Code Downloaded', description: 'Official sanctioned order with verification QR code downloaded successfully.' });
      } catch (err: unknown) {
        toast({ variant: 'destructive', title: 'QR Download Failed', description: (err instanceof Error ? err.message : String(err)) || 'Error creating QR PDF' });
      } finally {
        setIsExportingQr(false);
      }
    } else {
      await exportSalariesToPdf(approvedSalaries, employees, (salaries as any)?.employeeGroups || [], {
        title: 'Consolidated Salary Disbursement Register',
        filename: `Approved_Salaries_${year}_M${month}`,
        periodText,
        branchName,
        statusType: 'Approved',
        includeQrCode: false,
      });
      toast({ title: 'PDF Exported', description: 'Approved salary PDF order downloaded successfully.' });
    }
  };
  
  const handleDownloadSinglePdf = async (salary: Salary) => {
    const employee = employees.find(e => e.id === salary.employeeId);
    const periodText = format(new Date(salary.year, salary.month - 1, 1), 'MMMM yyyy');
    const branchName = currentUserProfile?.branchName || currentUserProfile?.displayName || 'Payroll Desk';
    try {
      await exportSingleSalaryToPdf(salary, employees, (salaries as any)?.employeeGroups || [], {
        periodText,
        branchName,
        filename: `Salary_Slip_${employee?.srNo || salary.employeeId}_${format(new Date(salary.year, salary.month - 1, 1), 'MMM_yyyy')}`,
      });
      toast({ title: 'PDF Exported', description: `Salary slip for ${employee?.name || 'employee'} downloaded.` });
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'PDF Failed', description: (err instanceof Error ? err.message : String(err)) || 'Error creating salary slip PDF' });
    }
  };

  const [isPostingJournal, setIsPostingJournal] = React.useState(false);

  const handlePostApprovedToJournal = async () => {
    if (approvedSalaries.length === 0) return;
    setIsPostingJournal(true);
    try {
      const totalGross = approvedSalaries.reduce((sum, s) => sum + (Number(s.grossSalary) || Number(s.netSalary) || 0), 0);
      const totalPf = approvedSalaries.reduce((sum, s) => sum + (Number((s as any).epfDeduction) || Number((s as any).pfDeduction) || 0), 0);
      const totalTds = approvedSalaries.reduce((sum, s) => sum + (Number((s as any).tdsDeduction) || 0), 0);
      const totalDeductions = approvedSalaries.reduce((sum, s) => sum + (Number(s.otherDeductions) || 0), 0);
      const totalNet = approvedSalaries.reduce((sum, s) => sum + (Number(s.netSalary) || 0), 0);

      const accounts = getStoredAccounts();
      const salaryExpenseAcc = accounts.find(a => /salary|staff payment|honorarium/i.test(a.name) && a.category === 'Expense') || accounts.find(a => a.category === 'Expense') || { id: 'acc-salary-exp', name: 'Staff Salary Expense' };
      const salaryPayableAcc = accounts.find(a => 
        a.category === 'Liability' && 
        (a.accountGroup === 'Salary Payable' || /salary payable|held salary/i.test(a.name))
      ) || { id: 'acc-2050', name: 'Salary Payable Liability', code: '2050' };

      const voucherId = `JV-SAL-${Date.now().toString().slice(-6)}`;
      const newVoucher = {
        id: voucherId,
        voucherNumber: voucherId,
        voucherType: 'Journal' as const,
        date: new Date().toISOString().split('T')[0],
        reference: `PAYROLL-${new Date().toISOString().slice(0, 7)}`,
        narration: `[Monthly Payroll Accrual Recognized] Sanctioned salary for ${approvedSalaries.length} staff members. Gross: ₹${totalGross.toLocaleString('en-IN')}, Net Salary Liability: ₹${totalNet.toLocaleString('en-IN')}. (Bank disbursement pending verified transfer).`,
        branchId: currentUserProfile?.branchId || 'main_branch',
        totalDebit: totalGross,
        totalCredit: totalGross,
        status: 'Posted' as const,
        entries: [
          {
            accountId: salaryExpenseAcc.id,
            accountName: salaryExpenseAcc.name,
            debit: totalGross,
            credit: 0,
            narration: 'Gross staff salary expense authorized',
          },
          ...(totalPf > 0 ? [{
            accountId: 'acc-pf-payable',
            accountName: 'Provident Fund (PF) Payable',
            debit: 0,
            credit: totalPf,
            narration: 'Employee PF contribution deduction',
          }] : []),
          ...(totalTds > 0 ? [{
            accountId: 'acc-tds-payable',
            accountName: 'TDS Payable (Section 192)',
            debit: 0,
            credit: totalTds,
            narration: 'Income tax TDS deduction',
          }] : []),
          ...(totalDeductions > 0 ? [{
            accountId: 'acc-advance-recovery',
            accountName: 'Staff Advance & Other Recoveries',
            debit: 0,
            credit: totalDeductions,
            narration: 'Salary advance & welfare deduction recovery',
          }] : []),
          {
            accountId: salaryPayableAcc.id,
            accountName: salaryPayableAcc.name,
            debit: 0,
            credit: totalNet,
            narration: 'Net salary payable to staff (Accrual recognized, awaiting verified bank transfer)',
          },
        ],
        createdAt: new Date().toISOString(),
        createdBy: currentUserProfile?.displayName || 'Principal / Bursar',
      };

      const existingJVs = getStoredJournalVouchers();
      saveStoredJournalVouchers([newVoucher as any, ...existingJVs]);
      await syncApprovedSalaryAccrual(approvedSalaries.map((s) => s.id));

      toast({
        title: 'Payroll Posted to Journal 🎉',
        description: `Balanced double-entry voucher ${voucherId} created with Gross ₹${totalGross.toLocaleString('en-IN')}.`,
      });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Journal Posting Failed', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsPostingJournal(false);
    }
  };

  const isFinalApprover = (currentUserProfile?.role as string) === 'final-approver';

  if (isFinalApprover) {
    // Simplified view for final approver
     return (
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-white text-slate-900">
            <CardHeader className="p-8 pb-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <CardTitle className="text-2xl font-black">Institutional Approvals Desk</CardTitle>
                        <CardDescription className="font-semibold text-xs text-muted-foreground mt-1">
                        Review and authorize branch salaries, inspect draft submissions, or place items on hold.
                        </CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-8 pt-0">
                <Accordion type="multiple" defaultValue={['ready-to-submit', 'approved']} className="w-full">
                    <AccordionItem value="ready-to-submit">
                        <AccordionTrigger>
                            <div className='flex items-center gap-2'>
                                <h3 className='text-lg font-semibold'>Ready for Approval</h3>
                                <Badge variant="secondary">{reviewSalaries.length + submittedSalaries.length}</Badge>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent>
                            <SalaryTable salaries={[...reviewSalaries, ...submittedSalaries]} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction} actions={['submit', 'hold', 'delete', 'retract', 'downloadPdf']} onDownloadPdf={handleDownloadSinglePdf} />
                        </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="approved">
                        <div className="flex items-center group">
                            <AccordionTrigger className="flex-1">
                                <div className='flex items-center gap-2'>
                                    <CheckCircle2 className="h-5 w-5 text-green-600" />
                                    <h3 className='text-lg font-semibold'>Approved Salaries (Disbursed Ledger)</h3>
                                    <Badge className="bg-green-600 text-white font-bold">{approvedSalaries.length}</Badge>
                                </div>
                            </AccordionTrigger>
                            {approvedSalaries.length > 0 && (
                                <div className="mr-6 flex items-center gap-2">
                                    <Button
                                      size="sm"
                                      onClick={(e: React.MouseEvent) => { e.stopPropagation(); handleExportApproved('pdf-qr'); }}
                                      disabled={isExportingQr}
                                      className="h-8 rounded-xl font-bold text-[10px] uppercase gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                                    >
                                      {isExportingQr ? <Loader2 className="h-3 w-3 animate-spin" /> : <QrCode className="h-3 w-3" />}
                                      Download with QR Code
                                    </Button>
                                    <Button
                                      size="sm"
                                      onClick={(e: React.MouseEvent) => { e.stopPropagation(); setPostJournalDialogOpen(true); }}
                                      disabled={isPostingJournal}
                                      className="h-8 rounded-xl font-bold text-[10px] uppercase gap-1.5 bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
                                    >
                                      {isPostingJournal ? <Loader2 className="h-3 w-3 animate-spin" /> : <BookOpen className="h-3 w-3" />}
                                      Post to Accounting Journal
                                    </Button>
                                </div>
                            )}
                        </div>
                        <AccordionContent>
                            <SalaryTable salaries={approvedSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction} actions={['preview', 'control', 'delete', 'downloadPdf']} onDownloadPdf={handleDownloadSinglePdf} />
                        </AccordionContent>
                    </AccordionItem>
                </Accordion>
            </CardContent>
        </Card>
     )
  }

  // Full view for regular users
  return (
    <Card className="rounded-[2.5rem] border-none shadow-xl bg-white text-slate-900">
      <CardHeader className="p-8 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
            <div>
                <CardTitle className="text-2xl font-black">Approvals & Workflow Status</CardTitle>
                <CardDescription className="font-semibold text-xs text-muted-foreground mt-1">
                  Submit draft records for approval, monitor audit queue progress, and access sanctioned registers with verification QR stamps.
                </CardDescription>
            </div>
            {approvedSalaries.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 mt-4 sm:mt-0">
                <Button
                  size="sm"
                  onClick={() => handleExportApproved('pdf-qr')}
                  disabled={isExportingQr}
                  className="h-10 rounded-2xl font-bold text-xs gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-md active:scale-95 transition-all"
                >
                  {isExportingQr ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <QrCode className="h-3.5 w-3.5" />}
                  Download Approved (with QR Code)
                </Button>
                <Button
                  size="sm"
                  onClick={() => setPostJournalDialogOpen(true)}
                  disabled={isPostingJournal}
                  className="h-10 rounded-2xl font-bold text-xs gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-md active:scale-95 transition-all"
                >
                  {isPostingJournal ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BookOpen className="h-3.5 w-3.5" />}
                  Post to Accounting Journal
                </Button>
              </div>
            )}
        </div>
      </CardHeader>
      <CardContent className="p-8 pt-0">
         <Accordion type="multiple" defaultValue={['ready-to-submit', 'drafts', 'approved']} className="w-full">
            <AccordionItem value="ready-to-submit">
                <AccordionTrigger>
                    <div className='flex items-center gap-2'>
                        <h3 className='text-lg font-semibold'>Ready for Approval</h3>
                        <Badge variant="secondary">{reviewSalaries.length}</Badge>
                    </div>
                </AccordionTrigger>
                <AccordionContent>
                    <SalaryTable salaries={reviewSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction} actions={['submit', 'hold', 'delete', 'retract', 'downloadPdf']} onDownloadPdf={handleDownloadSinglePdf} />
                </AccordionContent>
            </AccordionItem>
            <AccordionItem value="drafts">
                <AccordionTrigger>
                    <div className='flex items-center gap-2'>
                        <h3 className='text-lg font-semibold'>Drafts (Working Ledger)</h3>
                        <Badge variant="outline">{draftSalaries.length}</Badge>
                    </div>
                </AccordionTrigger>
                <AccordionContent>
                    <SalaryTable salaries={draftSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction} actions={['submit', 'delete', 'downloadPdf']} onDownloadPdf={handleDownloadSinglePdf} />
                </AccordionContent>
            </AccordionItem>
            <AccordionItem value="pending-approval">
                <AccordionTrigger>
                     <div className='flex items-center gap-2'>
                        <h3 className='text-lg font-semibold'>Pending Approval</h3>
                        <Badge variant="secondary">{submittedSalaries.length}</Badge>
                    </div>
                </AccordionTrigger>
                <AccordionContent>
                    <p className='text-sm text-muted-foreground mb-4'>Salaries you have submitted and are waiting for an admin to approve. You can retract them back to drafts if needed.</p>
                    <SalaryTable salaries={submittedSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction} actions={['retract', 'hold', 'downloadPdf']} onDownloadPdf={handleDownloadSinglePdf} />
                </AccordionContent>
            </AccordionItem>
            <AccordionItem value="on-hold">
                <AccordionTrigger>
                     <div className='flex items-center gap-2'>
                        <h3 className='text-lg font-semibold'>On Hold</h3>
                        <Badge variant="destructive">{pendingSalaries.length}</Badge>
                    </div>
                </AccordionTrigger>
                <AccordionContent>
                    <p className='text-sm text-muted-foreground mb-4'>Salaries that are manually on hold. You can move them back to drafts or delete them.</p>
                    <SalaryTable salaries={pendingSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction} actions={['retract', 'delete', 'downloadPdf']} onDownloadPdf={handleDownloadSinglePdf} />
                </AccordionContent>
            </AccordionItem>
            <AccordionItem value="approved">
                <div className="flex items-center group">
                    <AccordionTrigger className="flex-1">
                        <div className='flex items-center gap-2'>
                            <CheckCircle2 className="h-5 w-5 text-green-600" />
                            <h3 className='text-lg font-semibold'>Approved Salaries (Disbursed Ledger)</h3>
                            <Badge className="bg-green-600 text-white font-bold">{approvedSalaries.length}</Badge>
                        </div>
                    </AccordionTrigger>
                    {approvedSalaries.length > 0 && (
                        <div className="mr-6 flex items-center gap-2">
                            <Button
                              size="sm"
                              onClick={(e: React.MouseEvent) => { e.stopPropagation(); handleExportApproved('pdf-qr'); }}
                              disabled={isExportingQr}
                              className="h-8 rounded-xl font-bold text-[10px] uppercase gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                            >
                              {isExportingQr ? <Loader2 className="h-3 w-3 animate-spin" /> : <QrCode className="h-3 w-3" />}
                              Download with QR Code
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e: React.MouseEvent) => { e.stopPropagation(); handleExportApproved('pdf'); }}
                              className="h-8 rounded-xl font-bold text-[10px] uppercase gap-1.5 border-rose-300 text-rose-700 hover:bg-rose-50"
                            >
                              <FileText className="h-3 w-3" /> PDF
                            </Button>

                        </div>
                    )}
                </div>
                <AccordionContent>
                    <p className='text-sm text-muted-foreground mb-4'>Official sanctioned payroll records authorized for bank release and disbursal.</p>
                    <SalaryTable salaries={approvedSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction} actions={['preview', 'delete', 'downloadPdf']} onDownloadPdf={handleDownloadSinglePdf} />
                </AccordionContent>
            </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  );
}
