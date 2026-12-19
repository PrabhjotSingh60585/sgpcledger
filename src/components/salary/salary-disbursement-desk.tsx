'use client';

import * as React from 'react';
import { useState, useMemo } from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import {
  UploadCloud,
  FileCheck2,
  FileText,
  Landmark,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Mail,
  RefreshCw,
  Search,
  ExternalLink,
  Lock,
} from 'lucide-react';
import { format } from 'date-fns';
import { executeVerifiedSettlement } from '@/lib/financial-settlement-service';
import { resolveSafeNetSalary, validateSettlementPrerequisites } from '@/lib/salary-admin-controls';
import {
  registerFinancialEvidence,
  matchStaffSalaryEvidence,
  StaffDisbursementMatchResult,
} from '@/lib/evidence/central-evidence-service';
import { getStoredAccounts } from '@/lib/accounts-store';
import { isCentralOversightUser, resolveBranchKeys, matchesBranchKeys } from '@/lib/branch-alias-resolver';
import { RaiseAuditObjectionButton } from '@/components/audit/audit-objection-dialog';
import { getPayrollPeriod } from '@/lib/admin-salary-navigation';

const inr = (amount: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);

export function SalaryDisbursementDesk() {
  const { salaries, employees, branches, allUsers, currentUser, currentUserRole, currentUserProfile, currentBranchId, selectedUserIdForAdmin, bankDetails, updateSalaryStatus } = useData();
  const { toast } = useToast();

  const [activeEvidenceType, setActiveEvidenceType] = useState<'letter' | 'statement' | 'gmail'>('letter');
  const [evidenceFileName, setEvidenceFileName] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isPostingSettlement, setIsPostingSettlement] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Matched' | 'Mismatch' | 'Pending'>('ALL');

  const isCentralAdmin = isCentralOversightUser(currentUserRole, currentUserProfile, currentUser);

  const now = useMemo(() => new Date(), []);
  const [filterMonth, setFilterMonth] = useState<number>(now.getMonth() + 1);
  const [filterYear, setFilterYear] = useState<number>(now.getFullYear());

  // Filter approved salaries for selected month/year and single branch (resolving branch aliases)
  const approvedSalaries = useMemo(() => {
    const scopeTarget = isCentralAdmin ? selectedUserIdForAdmin : (currentBranchId || currentUserProfile?.branchId);
    if (isCentralAdmin && !scopeTarget) return [];
    const branchKeys = scopeTarget
      ? resolveBranchKeys(scopeTarget, { allUsers, branches, currentUserProfile, currentUser })
      : null;

    return (salaries || []).filter((s) => {
      const st = String(s.status || (s as any).approvalStatus || '').toLowerCase().trim();
      if (st !== 'approved') return false;
      const p = getPayrollPeriod(s);
      if (!p || p.month !== filterMonth || p.year !== filterYear) return false;
      if (!branchKeys || branchKeys.size === 0) return false;
      const emp = (employees || []).find((e) => e.id === s.employeeId);
      return matchesBranchKeys(s, branchKeys, emp?.branchId);
    });
  }, [salaries, employees, branches, allUsers, currentUser, currentUserProfile, currentBranchId, selectedUserIdForAdmin, isCentralAdmin, filterMonth, filterYear]);

  // Prepared staff data for matching (never falls back to grossSalary for 0 net or fabricates bank accounts)
  const staffToMatch = useMemo(() => {
    return approvedSalaries.map((sal) => {
      const emp = (employees || []).find((e) => e.id === sal.employeeId);
      const acct = String((emp as any)?.bankAccountNo || (sal as any).bankAccountNo || '').trim();
      return {
        id: sal.id,
        employeeId: sal.employeeId,
        netSalary: resolveSafeNetSalary(sal),
        employeeName: emp?.name || `Staff ${sal.employeeId}`,
        bankAccountNo: acct,
      };
    });
  }, [approvedSalaries, employees]);

  // Mock initial evidence or user uploaded extraction
  const [extractedTransfers, setExtractedTransfers] = useState<
    Array<{ accountNo?: string; amount: number; utr?: string; beneficiaryName?: string }>
  >([]);

  // Calculate Match Results
  const matchData = useMemo(() => {
    if (extractedTransfers.length === 0) {
      // Default initial state: all pending verification
      const results: StaffDisbursementMatchResult[] = staffToMatch.map((sal) => {
        const last4 = sal.bankAccountNo ? String(sal.bankAccountNo).slice(-4) : 'MISSING';
        return {
          salaryId: sal.id,
          staffName: sal.employeeName,
          employeeId: sal.employeeId,
          maskedAccount: sal.bankAccountNo ? `••${last4}` : 'Missing Bank A/C',
          approvedNetSalary: sal.netSalary,
          actualTransferredAmount: 0,
          status: 'Pending',
          remarks: sal.netSalary === 0 ? 'Zero net payable (non-payable)' : 'Awaiting verified bank statement / UTR evidence',
        };
      });
      const totalApprovedAmount = staffToMatch.reduce((sum, s) => sum + s.netSalary, 0);
      return {
        results,
        summary: {
          totalApprovedAmount,
          totalVerifiedAmount: 0,
          pendingAmount: totalApprovedAmount,
          matchedCount: 0,
          mismatchCount: 0,
          pendingCount: results.length,
        },
      };
    }
    return matchStaffSalaryEvidence(staffToMatch, extractedTransfers);
  }, [staffToMatch, extractedTransfers]);

  // Register actual bank evidence without fabricating simulated UTRs or transfers
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const resolvedBranch = isCentralAdmin ? selectedUserIdForAdmin : (currentBranchId || currentUserProfile?.branchId);
    if (!resolvedBranch) {
      toast({
        variant: 'destructive',
        title: 'Branch Selection Required',
        description: 'Select one specific branch and payroll month before staging bank evidence.',
      });
      return;
    }

    setIsVerifying(true);
    setEvidenceFileName(file.name);

    const fyLabel = filterMonth >= 4 ? `${filterYear}-${filterYear + 1}` : `${filterYear - 1}-${filterYear}`;
    registerFinancialEvidence({
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type || 'application/pdf',
      branchId: resolvedBranch,
      financialYear: fyLabel,
      sourceModule: 'salary',
      evidenceType: activeEvidenceType === 'letter' ? 'bank_stamped_letter' : 'bank_statement',
      uploadedBy: currentUserProfile?.name || currentUserProfile?.uid || 'Payroll Officer',
      notes: `Uploaded bank evidence for ${filterYear}-${String(filterMonth).padStart(2, '0')} (${approvedSalaries.length} approved records). Simulated transfer matching is disabled in production.`,
    });

    // Clear any prior transfers; simulated UTR fabrication is disabled.
    setExtractedTransfers([]);
    setIsVerifying(false);

    toast({
      title: 'Bank Evidence Staged for Review',
      description: `"${file.name}" recorded. Independent bank statement line parsing or manual UTR verification is required before settlement posting.`,
    });
  };

  // Post Verified Salary Settlement to Accounting Engine
  const handlePostVerifiedSalary = async () => {
    const matchedItems = matchData.results.filter((r) => r.status === 'Matched');
    const resolvedBranch = isCentralAdmin ? selectedUserIdForAdmin : (currentBranchId || currentUserProfile?.branchId);
    const accounts = getStoredAccounts();
    const bankAcc = accounts.find((a) => a.category === 'Asset' && /bank/i.test(a.subCategory));
    const payableAcc = accounts.find((a) => a.category === 'Liability' && /salary payable/i.test(a.name));

    const precheck = validateSettlementPrerequisites({
      branchId: resolvedBranch,
      month: filterMonth,
      year: filterYear,
      bankAccountId: bankAcc?.id,
      payableAccountId: payableAcc?.id,
      verifiedCount: matchedItems.length,
    });

    if (!precheck.ok || !bankAcc || !payableAcc || !resolvedBranch) {
      toast({
        variant: 'destructive',
        title: 'Settlement Blocked',
        description: precheck.error || 'Only verified bank-matched transfers with configured ledger accounts can be posted.',
      });
      return;
    }

    setIsPostingSettlement(true);
    try {
      const verifiedAmount = matchedItems.reduce((sum, item) => sum + item.actualTransferredAmount, 0);
      const cycleKey = `${filterYear}-${String(filterMonth).padStart(2, '0')}`;
      const batchRef = `SAL-DISB-${cycleKey}-${resolvedBranch.slice(0, 12)}`;

      // Execute verified settlement via central settlement engine
      const res = await executeVerifiedSettlement({
        sourceId: `BATCH-${cycleKey}-${resolvedBranch}`,
        sourceModule: 'salary',
        branchId: resolvedBranch,
        authorizedAmount: matchData.summary.totalApprovedAmount,
        settledAmount: verifiedAmount,
        paymentMode: 'BANK',
        bankAccountId: bankAcc.id,
        payableAccountId: payableAcc.id,
        paymentReference: batchRef,
        evidenceType: 'bank_statement',
        evidenceRef: evidenceFileName || 'Bank Stamped Salary Letter',
        narration: `Verified Salary Settlement (${cycleKey}): Disbursed to ${matchedItems.length} matched staff members via ${bankAcc.name}. (Unverified pending: ${inr(matchData.summary.pendingAmount)})`,
        actorUid: currentUserProfile?.uid || currentUser?.uid || '',
        actorName: currentUserProfile?.name || 'Payroll Disburser',
      });

      if (res.success) {
        // Mark settled salary records as disbursed
        for (const item of matchedItems) {
          try {
            await updateSalaryStatus?.(item.salaryId, 'disbursed', {
              isDisbursed: true,
              disbursedAt: new Date().toISOString(),
              disbursementVoucherId: batchRef,
            });
          } catch (e) {
            console.warn(`[Salary Disbursement] Could not update status for salary ${item.salaryId}:`, e);
          }
        }
        toast({
          title: 'Verified Salary Settlement Posted 🟢',
          description: `Successfully posted ${inr(verifiedAmount)} to general ledger (Dr Salary Payable / Cr Bank). ${matchData.summary.pendingCount} staff remain pending.`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Settlement Blocked 🛑',
          description: res.message,
        });
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Settlement Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Failed to post verified settlement.',
      });
    } finally {
      setIsPostingSettlement(false);
    }
  };

  const filteredResults = useMemo(() => {
    return matchData.results.filter((item) => {
      const matchesSearch =
        !searchQuery ||
        item.staffName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.employeeId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.maskedAccount.includes(searchQuery);
      const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [matchData.results, searchQuery, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl border border-indigo-200/80 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                Evidence-Based Financial Accounting
              </span>
            </div>
            <h1 className="text-2xl font-black tracking-tight text-white flex items-center gap-2.5">
              <Landmark className="h-6 w-6 text-indigo-400" />
              Salary Disbursement Desk
            </h1>
            <p className="text-xs text-slate-300">
              {format(new Date(), 'MMMM yyyy')} • Institutional Payroll Settlement &amp; Bank Evidence Verification
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <RaiseAuditObjectionButton
              preset={{
                module: 'Salary Management',
                amount: Math.max(0, matchData.summary.totalApprovedAmount - matchData.summary.totalVerifiedAmount),
                transactionRef: `PAYROLL-${format(new Date(), 'yyyy-MM')}`,
                observation: `Salary disbursement verification discrepancy: Approved ₹${matchData.summary.totalApprovedAmount.toLocaleString('en-IN')} vs Bank-confirmed ₹${matchData.summary.totalVerifiedAmount.toLocaleString('en-IN')}.`,
              }}
            />
            <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-mono text-xs px-3 py-1">
              Accrual ≠ Disbursement Shield Active
            </Badge>
          </div>
        </div>

        {/* 4 Primary Financial Status Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mt-6">
          <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-md border border-white/10 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 block">Approved Salary</span>
            <span className="text-2xl font-black text-white block truncate">{inr(matchData.summary.totalApprovedAmount)}</span>
            <span className="text-[10px] text-slate-400 font-medium">Obligation recognized</span>
          </div>
          <div className="p-4 rounded-2xl bg-emerald-500/15 backdrop-blur-md border border-emerald-500/30 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 block">Bank Verified</span>
            <span className="text-2xl font-black text-emerald-300 block truncate">{inr(matchData.summary.totalVerifiedAmount)}</span>
            <span className="text-[10px] text-emerald-200/80 font-medium">{matchData.summary.matchedCount} staff matched</span>
          </div>
          <div className="p-4 rounded-2xl bg-amber-500/15 backdrop-blur-md border border-amber-500/30 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 block">Pending Disbursement</span>
            <span className="text-2xl font-black text-amber-300 block truncate">{inr(matchData.summary.pendingAmount)}</span>
            <span className="text-[10px] text-amber-200/80 font-medium">{matchData.summary.pendingCount} staff pending</span>
          </div>
          <div className="p-4 rounded-2xl bg-rose-500/15 backdrop-blur-md border border-rose-500/30 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-300 block">Verification Exceptions</span>
            <span className="text-2xl font-black text-rose-300 block truncate">{matchData.summary.mismatchCount}</span>
            <span className="text-[10px] text-rose-200/80 font-medium">Requires audit review</span>
          </div>
        </div>
      </div>

      {/* Upload Financial Evidence Section */}
      <Card className="rounded-2xl border-slate-200 shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/70 border-b border-slate-100 pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-black uppercase text-slate-900 flex items-center gap-2">
                <UploadCloud className="h-4 w-4 text-indigo-600" />
                Upload Financial Evidence &amp; Bank Settlement Report
              </CardTitle>
              <CardDescription className="text-xs">
                Upload bank execution reports to perform automated staff-wise OCR verification.
              </CardDescription>
            </div>
            <div className="flex items-center gap-1.5 bg-slate-200/60 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveEvidenceType('letter')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${activeEvidenceType === 'letter' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                Bank-Stamped Letter
              </button>
              <button
                type="button"
                onClick={() => setActiveEvidenceType('statement')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${activeEvidenceType === 'statement' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                Bank Statement
              </button>
              <button
                type="button"
                onClick={() => setActiveEvidenceType('gmail')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${activeEvidenceType === 'gmail' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                Gmail Bank Feed
              </button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-5">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/40">
            <div className="space-y-1 text-center sm:text-left">
              <span className="text-xs font-bold text-slate-900 block">
                {activeEvidenceType === 'letter'
                  ? 'Bank-Stamped Salary Disbursement Order (PDF, Scanned Image)'
                  : activeEvidenceType === 'statement'
                    ? 'Official Bank Statement (PDF, CSV, Excel)'
                    : 'Official Gmail Bank Notification Feed'}
              </span>
              <p className="text-[11px] text-muted-foreground">
                Document must confirm successful execution of beneficiary credits with debited bank account.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="cursor-pointer">
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.csv,.xlsx,.xls"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isVerifying}
                  className="h-9 px-4 rounded-xl text-xs font-black bg-white hover:bg-slate-100 border-indigo-300 text-indigo-700 shadow-xs pointer-events-none"
                >
                  {isVerifying ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin text-indigo-600" />
                      Extracting &amp; Matching...
                    </>
                  ) : (
                    <>
                      <UploadCloud className="h-3.5 w-3.5 mr-1.5 text-indigo-600" />
                      Select Evidence Document
                    </>
                  )}
                </Button>
              </label>
              {evidenceFileName && (
                <Badge variant="outline" className="text-xs font-mono border-emerald-300 bg-emerald-50 text-emerald-800">
                  <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-600" />
                  {evidenceFileName}
                </Badge>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Staff-Wise Verification Table */}
      <Card className="rounded-2xl border-slate-200 shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/70 border-b border-slate-100 pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-black uppercase text-slate-900 flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-emerald-600" />
                Staff-Wise Verification Register ({filteredResults.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Only verified disbursements are eligible for general ledger payment posting.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                <Input
                  placeholder="Filter staff or account..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 pl-8 text-xs rounded-xl w-[180px]"
                />
              </div>
              <div className="flex items-center gap-1 bg-slate-200/60 p-0.5 rounded-lg">
                {(['ALL', 'Matched', 'Mismatch', 'Pending'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${statusFilter === s ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <Button
                size="sm"
                onClick={handlePostVerifiedSalary}
                disabled={isPostingSettlement || matchData.summary.matchedCount === 0}
                className="h-8 px-3 rounded-xl text-xs font-black bg-emerald-700 hover:bg-emerald-600 text-white shadow-xs"
              >
                {isPostingSettlement ? (
                  <>
                    <RefreshCw className="h-3 w-3 mr-1 animate-spin" />
                    Posting...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5 mr-1" />
                    Post Verified Settlement ({inr(matchData.summary.totalVerifiedAmount)})
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-100/60 text-[11px] font-black uppercase text-slate-600">
                  <TableHead className="w-12">Sr</TableHead>
                  <TableHead>Staff Member</TableHead>
                  <TableHead>Account No</TableHead>
                  <TableHead className="text-right">Approved Net Salary</TableHead>
                  <TableHead className="text-right">Actual Transferred</TableHead>
                  <TableHead>UTR / Reference</TableHead>
                  <TableHead className="text-center">Verification Status</TableHead>
                  <TableHead>Audit Remarks</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredResults.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8 text-xs text-muted-foreground">
                      No staff salary records match the selected filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredResults.map((row, idx) => (
                    <TableRow key={row.salaryId} className="hover:bg-slate-50/80 text-xs">
                      <TableCell className="font-mono text-slate-400">{idx + 1}</TableCell>
                      <TableCell>
                        <div className="font-bold text-slate-900">{row.staffName}</div>
                        <div className="text-[10px] font-mono text-slate-400">{row.employeeId}</div>
                      </TableCell>
                      <TableCell className="font-mono text-slate-700">{row.maskedAccount}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-slate-900">
                        {inr(row.approvedNetSalary)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold">
                        {row.actualTransferredAmount > 0 ? (
                          <span className="text-emerald-700">{inr(row.actualTransferredAmount)}</span>
                        ) : (
                          <span className="text-slate-400">₹0</span>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-slate-600">
                        {row.utrOrReference || '—'}
                      </TableCell>
                      <TableCell className="text-center">
                        {row.status === 'Matched' ? (
                          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px] font-black">
                            <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-600" /> Matched
                          </Badge>
                        ) : row.status === 'Mismatch' ? (
                          <Badge className="bg-rose-100 text-rose-800 border-rose-200 text-[10px] font-black">
                            <AlertTriangle className="h-3 w-3 mr-1 text-rose-600" /> Mismatch
                          </Badge>
                        ) : (
                          <Badge className="bg-slate-100 text-slate-700 border-slate-200 text-[10px] font-black">
                            <Clock className="h-3 w-3 mr-1 text-slate-500" /> Pending
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-[11px] text-slate-500">{row.remarks}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
        <CardFooter className="bg-slate-50/50 border-t border-slate-100 p-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            <strong>Golden Accounting Rule:</strong> Unverified staff salaries stay pending in Salary Disbursement. They do not debit the bank balance.
          </span>
          <div className="flex items-center gap-3 font-mono font-semibold">
            <span>Matched: {matchData.summary.matchedCount}</span>
            <span>Mismatched: {matchData.summary.mismatchCount}</span>
            <span>Pending: {matchData.summary.pendingCount}</span>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
