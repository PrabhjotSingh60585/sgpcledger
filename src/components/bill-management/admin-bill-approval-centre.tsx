'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { inrRoundedFormatter as inr } from '@/lib/indian-number-formatters';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  FileCheck2,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Building2,
  Calendar,
  Scale,
  Receipt,
  CreditCard,
  FileSpreadsheet,
  History,
  ShieldCheck,
} from 'lucide-react';

type BillRecord = {
  id?: string;
  billNumber?: string;
  billNo?: string;
  vendorName?: string;
  partyName?: string;
  branchId?: string;
  entityId?: string;
  financialYear?: string;
  amount?: number;
  totalAmount?: number;
  netAmount?: number;
  status?: string;
  approvalStatus?: string;
  paymentStatus?: string;
  date?: string;
  billDate?: string;
  quotationRef?: string;
  remarks?: string;
  updatedAt?: string;
  approvedBy?: string;
};

type BranchRecord = {
  id: string;
  name?: string;
  shortName?: string;
};

type ApprovalRequestRecord = {
  id?: string;
  module?: string;
  type?: string;
  status?: string;
  branchId?: string;
  title?: string;
  requestedBy?: string;
  createdAt?: string;
};

function getBillAmount(b: BillRecord): number {
  return Number(b.netAmount ?? b.totalAmount ?? b.amount ?? 0) || 0;
}

function getBillStatus(b: BillRecord): string {
  return String(b.approvalStatus || b.status || 'Pending').trim();
}

export function AdminBillApprovalCentre() {
  const { bills = [], branches = [], approvalRequests = [], getEntityName } = useData() as {
    bills?: BillRecord[];
    branches?: BranchRecord[];
    approvalRequests?: ApprovalRequestRecord[];
    getEntityName?: (id?: string) => string;
  };
  const { selectedFinancialYear } = useFinancialYear();

  const [selectedBranchId, setSelectedBranchId] = React.useState<string>('ALL');
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [activeTab, setActiveTab] = React.useState<string>('overview');

  const resolveBranchName = React.useCallback(
    (branchId?: string) => {
      if (!branchId) return 'Unassigned Institution';
      if (getEntityName) {
        const resolved = getEntityName(branchId);
        if (resolved) return resolved;
      }
      const found = branches.find((b) => b.id === branchId);
      return found?.name || found?.shortName || branchId;
    },
    [branches, getEntityName]
  );

  const filteredBills = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bills.filter((bill) => {
      const bBranch = bill.branchId || bill.entityId || '';
      if (selectedBranchId !== 'ALL' && bBranch !== selectedBranchId) return false;
      if (selectedFinancialYear && bill.financialYear && bill.financialYear !== selectedFinancialYear) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        bill.billNumber,
        bill.billNo,
        bill.vendorName,
        bill.partyName,
        resolveBranchName(bBranch),
        getBillStatus(bill),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [bills, selectedBranchId, selectedFinancialYear, searchQuery, resolveBranchName]);

  const categorized = React.useMemo(() => {
    const pending: BillRecord[] = [];
    const approved: BillRecord[] = [];
    const returnedOrRejected: BillRecord[] = [];
    const paid: BillRecord[] = [];

    for (const b of filteredBills) {
      const s = getBillStatus(b).toLowerCase();
      const p = String(b.paymentStatus || '').toLowerCase();
      if (s.includes('reject') || s.includes('return')) {
        returnedOrRejected.push(b);
      } else if (s.includes('approv') || s.includes('verif') || s.includes('post')) {
        approved.push(b);
      } else {
        pending.push(b);
      }
      if (p.includes('paid') || p.includes('disburs') || s.includes('paid')) {
        paid.push(b);
      }
    }

    const totalAmount = filteredBills.reduce((acc, b) => acc + getBillAmount(b), 0);
    const pendingAmount = pending.reduce((acc, b) => acc + getBillAmount(b), 0);
    const approvedAmount = approved.reduce((acc, b) => acc + getBillAmount(b), 0);

    return {
      pending,
      approved,
      returnedOrRejected,
      paid,
      totalAmount,
      pendingAmount,
      approvedAmount,
    };
  }, [filteredBills]);

  const billApprovalRequests = React.useMemo(() => {
    return approvalRequests.filter((req) => {
      const mod = String(req.module || req.type || '').toLowerCase();
      if (!mod.includes('bill') && !mod.includes('expenditure') && !mod.includes('voucher')) {
        return false;
      }
      if (selectedBranchId !== 'ALL' && req.branchId && req.branchId !== selectedBranchId) {
        return false;
      }
      return true;
    });
  }, [approvalRequests, selectedBranchId]);

  const renderBillRows = (rows: BillRecord[], emptyText: string) => {
    if (rows.length === 0) {
      return (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {emptyText}
        </div>
      );
    }
    return (
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5">Bill No</th>
              <th className="px-3 py-2.5">Institution</th>
              <th className="px-3 py-2.5">Vendor / Party</th>
              <th className="px-3 py-2.5">Date</th>
              <th className="px-3 py-2.5 text-right">Amount</th>
              <th className="px-3 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.slice(0, 100).map((b, idx) => (
              <tr key={b.id || `${b.billNumber || b.billNo || 'bill'}-${idx}`} className="hover:bg-muted/30">
                <td className="px-3 py-2 font-medium">{b.billNumber || b.billNo || b.id || '—'}</td>
                <td className="px-3 py-2">{resolveBranchName(b.branchId || b.entityId)}</td>
                <td className="px-3 py-2">{b.vendorName || b.partyName || '—'}</td>
                <td className="px-3 py-2">{b.billDate || b.date || '—'}</td>
                <td className="px-3 py-2 text-right font-medium">{inr.format(getBillAmount(b))}</td>
                <td className="px-3 py-2">
                  <Badge variant="outline">{getBillStatus(b)}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <Card className="border-primary/20 bg-gradient-to-r from-primary/5 via-background to-background">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                <CardTitle className="text-xl">Central Bill Verification &amp; Approval Centre</CardTitle>
              </div>
              <CardDescription className="mt-1">
                Admin &amp; Auditor governance desk for bill verification, quotation checks, approvals, and disbursement audit.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="gap-1">
                <Calendar className="h-3.5 w-3.5" />
                FY {selectedFinancialYear || 'Current'}
              </Badge>
              <Badge variant="outline" className="gap-1">
                <Building2 className="h-3.5 w-3.5" />
                {selectedBranchId === 'ALL' ? 'All Institutions' : resolveBranchName(selectedBranchId)}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="w-full md:w-72">
              <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                <SelectTrigger>
                  <SelectValue placeholder="Filter by Institution" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Institutions</SelectItem>
                  {branches.map((branch) => (
                    <SelectItem key={branch.id} value={branch.id}>
                      {branch.name || branch.shortName || branch.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search bill number, vendor, institution, or status..."
                className="pl-9"
              />
            </div>
            {searchQuery && (
              <Button variant="ghost" size="sm" onClick={() => setSearchQuery('')}>
                Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Bills (Filtered)</CardDescription>
            <CardTitle className="text-2xl">{filteredBills.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Total Value: {inr.format(categorized.totalAmount)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pending Approvals</CardDescription>
            <CardTitle className="text-2xl text-amber-600">{categorized.pending.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Pending Value: {inr.format(categorized.pendingAmount)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Approved Bills</CardDescription>
            <CardTitle className="text-2xl text-emerald-600">{categorized.approved.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Approved Value: {inr.format(categorized.approvedAmount)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Returned &amp; Rejected</CardDescription>
            <CardTitle className="text-2xl text-rose-600">{categorized.returnedOrRejected.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Approval Queue Items: {billApprovalRequests.length}
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start gap-1 bg-muted/60 p-1">
          <TabsTrigger value="overview" className="gap-1.5">
            <FileCheck2 className="h-3.5 w-3.5" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="pending-approvals" className="gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            Pending Approvals
          </TabsTrigger>
          <TabsTrigger value="quotation-rate-check" className="gap-1.5">
            <Scale className="h-3.5 w-3.5" />
            Quotation &amp; Rate Check
          </TabsTrigger>
          <TabsTrigger value="bill-verification" className="gap-1.5">
            <Receipt className="h-3.5 w-3.5" />
            Bill Verification
          </TabsTrigger>
          <TabsTrigger value="returned-rejected" className="gap-1.5">
            <XCircle className="h-3.5 w-3.5" />
            Returned &amp; Rejected
          </TabsTrigger>
          <TabsTrigger value="approved-bills" className="gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Approved Bills
          </TabsTrigger>
          <TabsTrigger value="payment-disbursement" className="gap-1.5">
            <CreditCard className="h-3.5 w-3.5" />
            Payment &amp; Disbursement
          </TabsTrigger>
          <TabsTrigger value="consolidated-reports" className="gap-1.5">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Consolidated Reports
          </TabsTrigger>
          <TabsTrigger value="audit-trail" className="gap-1.5">
            <History className="h-3.5 w-3.5" />
            Audit Trail
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <Card>
            <CardHeader>
              <CardTitle>Institution-wise Bill Processing Overview</CardTitle>
              <CardDescription>Consolidated bill status across selected institutions.</CardDescription>
            </CardHeader>
            <CardContent>{renderBillRows(filteredBills, 'No bills found for the selected filters.')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pending-approvals">
          <Card>
            <CardHeader>
              <CardTitle>Pending Approvals</CardTitle>
              <CardDescription>Bills awaiting Admin/Auditor verification and approval.</CardDescription>
            </CardHeader>
            <CardContent>{renderBillRows(categorized.pending, 'No pending bills awaiting approval.')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="quotation-rate-check">
          <Card>
            <CardHeader>
              <CardTitle>Quotation &amp; Rate Check</CardTitle>
              <CardDescription>Verify approved quotation references and rate compliance.</CardDescription>
            </CardHeader>
            <CardContent>
              {renderBillRows(
                filteredBills.filter((b) => Boolean(b.quotationRef)),
                'No bills with linked quotation references in current filter.'
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="bill-verification">
          <Card>
            <CardHeader>
              <CardTitle>Bill Verification</CardTitle>
              <CardDescription>Line-item, vendor, and amount verification desk.</CardDescription>
            </CardHeader>
            <CardContent>{renderBillRows(filteredBills, 'No bills available for verification.')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="returned-rejected">
          <Card>
            <CardHeader>
              <CardTitle>Returned &amp; Rejected</CardTitle>
              <CardDescription>Bills returned to branches for correction or rejected by Audit.</CardDescription>
            </CardHeader>
            <CardContent>{renderBillRows(categorized.returnedOrRejected, 'No returned or rejected bills.')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="approved-bills">
          <Card>
            <CardHeader>
              <CardTitle>Approved Bills</CardTitle>
              <CardDescription>Verified and approved institutional bills.</CardDescription>
            </CardHeader>
            <CardContent>{renderBillRows(categorized.approved, 'No approved bills found.')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payment-disbursement">
          <Card>
            <CardHeader>
              <CardTitle>Payment &amp; Disbursement</CardTitle>
              <CardDescription>Verify bank payment evidence and disbursement status.</CardDescription>
            </CardHeader>
            <CardContent>{renderBillRows(categorized.paid, 'No disbursed/paid bills found.')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="consolidated-reports">
          <Card>
            <CardHeader>
              <CardTitle>Consolidated Reports</CardTitle>
              <CardDescription>Institution-wise and financial-year bill summary.</CardDescription>
            </CardHeader>
            <CardContent>{renderBillRows(filteredBills, 'No bill data available for reporting.')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit-trail">
          <Card>
            <CardHeader>
              <CardTitle>Audit Trail</CardTitle>
              <CardDescription>Approval history, status transitions, and responsible reviewers.</CardDescription>
            </CardHeader>
            <CardContent>
              {renderBillRows(
                filteredBills.filter((b) => Boolean(b.approvedBy || b.updatedAt || b.remarks)),
                'No audit trail entries recorded for the selected filters.'
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
