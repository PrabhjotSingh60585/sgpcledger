'use client';

import { useWorkspaceTab } from '@/hooks/use-workspace-tab';
import Link from 'next/link';
import { reviewCategory } from '@/lib/admin-review-queue';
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
  uploadDate?: string;
  quotationRef?: string;
  remarks?: string;
  updatedAt?: string;
  approvedBy?: string;
};

function getBillAmount(b: BillRecord): number | null {
  const raw = b.netAmount ?? b.totalAmount ?? b.amount;
  if (raw == null || !String(raw).trim() || !Number.isFinite(Number(raw))) return null;
  return Number(raw);
}

function getBillStatus(b: BillRecord): string {
  return b.approvalStatus?.trim() || b.status?.trim() || 'Unknown';
}

function isPaid(b: BillRecord): boolean {
  const status = b.paymentStatus?.trim() || b.status?.trim() || getBillStatus(b);
  return /^(paid|fully paid|disbursed)$/i.test(status);
}

function billTotal(rows: BillRecord[]) {
  let result = 0;
  for (const row of rows) {
    const amount = getBillAmount(row);
    if (amount === null) return null;
    result += amount;
  }
  return rows.length ? result : null;
}

function displayAmount(value: number | null) {
  return value === null ? 'Unavailable' : inr.format(value);
}

export function AdminBillApprovalCentre() {
  const { bills, branches, approvalRequests, getEntityName, purchaseOrders, branchRecordStatuses,
    selectedUserIdForAdmin, currentBranchId, setSelectedUserIdForAdmin } = useData();
  const { selectedFinancialYear, isDateInSelectedFinancialYear } = useFinancialYear();
  const selectedBranchId = selectedUserIdForAdmin ? currentBranchId || selectedUserIdForAdmin : 'ALL';
  const matchesBranch = React.useCallback((id?: string) => selectedBranchId === 'ALL' || id === selectedBranchId, [selectedBranchId]);
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [activeTab, setActiveTab] = useWorkspaceTab(['overview', 'pending-approvals', 'quotation-rate-check', 'purchase-orders', 'bill-verification', 'returned-rejected', 'approved-bills', 'payment-disbursement', 'consolidated-reports', 'audit-trail'] as const, 'overview');

  const resolveBranchName = React.useCallback(
    (branchId?: string) => {
      if (!branchId) return 'Unassigned Institution';
      const found = branches.find(b => b.id === branchId || b.branchId === branchId);
      return found?.name || found?.branchName || getEntityName(branchId) || branchId;
    },
    [branches, getEntityName]
  );

  // Keep the admin desk's normalized view type after filtering. `bills` comes
  // from the shared context as `Bill[]`, while this slide also reads legacy
  // and workflow metadata that is optional on `BillRecord`.
  const filteredBills = React.useMemo<BillRecord[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    return bills.filter((bill: BillRecord) => {
      const bBranch = bill.branchId || bill.entityId || '';
      if (!matchesBranch(bBranch)) return false;
      if (selectedFinancialYear !== 'ALL' && (bill.financialYear
        ? bill.financialYear !== selectedFinancialYear
        : !isDateInSelectedFinancialYear(bill.billDate || bill.date || bill.uploadDate))) return false;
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
  }, [bills, matchesBranch, isDateInSelectedFinancialYear, selectedFinancialYear, searchQuery, resolveBranchName]);

  const categorized = React.useMemo(() => {
    const pending: BillRecord[] = [];
    const approved: BillRecord[] = [];
    const returnedOrRejected: BillRecord[] = [];
    const paid: BillRecord[] = [];

    for (const b of filteredBills) {
      const s = getBillStatus(b).toLowerCase();
      if (/^(rejected|returned|sent back)\b/.test(s)) {
        returnedOrRejected.push(b);
      } else if (['approved', 'passed', 'posted', 'paid', 'disbursed'].includes(s)) {
        approved.push(b);
      } else if (/^(pending|submitted|awaiting)\b/.test(s)) {
        pending.push(b);
      }
      if (isPaid(b)) paid.push(b);
    }

    const totalAmount = billTotal(filteredBills);
    const pendingAmount = billTotal(pending);
    const approvedAmount = billTotal(approved);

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

  const orders = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return purchaseOrders.filter(order => {
      if (!matchesBranch(order.branchId) || !isDateInSelectedFinancialYear(order.createdAt)) return false;
      return !query || [order.id, order.purpose, order.status, order.purchaseDetails?.vendorName,
        order.purchaseDetails?.billNumber, resolveBranchName(order.branchId), ...(order.items ?? []).map(item => item.name)]
        .join(' ').toLowerCase().includes(query);
    });
  }, [purchaseOrders, searchQuery, matchesBranch, isDateInSelectedFinancialYear, resolveBranchName]);

  const billApprovalRequests = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return approvalRequests.filter(req =>
      reviewCategory(req) === 'bills' &&
      String(req.status || '').trim().toLowerCase() === 'pending' &&
      matchesBranch(req.branchId) && isDateInSelectedFinancialYear(req.createdAt) &&
      (!q || [req.referenceTitle, req.referenceId, req.status, resolveBranchName(req.branchId)].join(' ').toLowerCase().includes(q))
    );
  }, [approvalRequests, matchesBranch, isDateInSelectedFinancialYear, searchQuery, resolveBranchName]);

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
            {rows.map((b, idx) => (
              <tr key={b.id || `${b.billNumber || b.billNo || 'bill'}-${idx}`} className="hover:bg-muted/30">
                <td className="px-3 py-2 font-medium">{b.billNumber || b.billNo || b.id || '—'}</td>
                <td className="px-3 py-2">{resolveBranchName(b.branchId || b.entityId)}</td>
                <td className="px-3 py-2">{b.vendorName || b.partyName || '—'}</td>
                <td className="px-3 py-2">{b.billDate || b.date || b.uploadDate || '—'}</td>
                <td className="px-3 py-2 text-right font-medium">{displayAmount(getBillAmount(b))}</td>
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
                Bills use the recorded financial year, bill date or upload date. Orders and workflow requests use creation date. Undated records require all years.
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
              <Select value={selectedBranchId} onValueChange={id => setSelectedUserIdForAdmin(id === 'ALL' ? null : id)}>
                <SelectTrigger>
                  <SelectValue placeholder="Filter by Institution" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Institutions</SelectItem>
                  {branches.map((branch) => (
                    <SelectItem key={branch.id} value={branch.branchId || branch.id}>
                      {branch.name || branch.branchName || branch.id}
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
                placeholder="Search bill, order, vendor, institution or status"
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

      {activeTab !== 'purchase-orders' && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Bills (Filtered)</CardDescription>
            <CardTitle className="text-2xl">{filteredBills.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Total Value: {displayAmount(categorized.totalAmount)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pending Approvals</CardDescription>
            <CardTitle className="text-2xl text-amber-600">{categorized.pending.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Pending Value: {displayAmount(categorized.pendingAmount)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Approved Bills</CardDescription>
            <CardTitle className="text-2xl text-emerald-600">{categorized.approved.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Approved Value: {displayAmount(categorized.approvedAmount)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Returned &amp; Rejected</CardDescription>
            <CardTitle className="text-2xl text-rose-600">{categorized.returnedOrRejected.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Pending workflow requests: {billApprovalRequests.length}
          </CardContent>
        </Card>
      </div>}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="overflow-x-auto pb-1">
          <TabsList className="inline-flex h-auto min-w-full justify-start gap-1.5 rounded-2xl border bg-card p-1.5 shadow-sm">
            <TabsTrigger value="overview" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <FileCheck2 className="h-3.5 w-3.5" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="pending-approvals" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <Clock className="h-3.5 w-3.5" />
              Pending Approvals
              {categorized.pending.length > 0 && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-amber-800">{categorized.pending.length}</span>}
            </TabsTrigger>
            <TabsTrigger value="quotation-rate-check" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <Scale className="h-3.5 w-3.5" />
              Quotation &amp; Rate Check
            </TabsTrigger>
            <TabsTrigger value="purchase-orders" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              Purchase Orders
            </TabsTrigger>
            <TabsTrigger value="bill-verification" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <Receipt className="h-3.5 w-3.5" />
              Bill Verification
            </TabsTrigger>
            <TabsTrigger value="returned-rejected" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <XCircle className="h-3.5 w-3.5" />
              Returned &amp; Rejected
              {categorized.returnedOrRejected.length > 0 && <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-rose-800">{categorized.returnedOrRejected.length}</span>}
            </TabsTrigger>
            <TabsTrigger value="approved-bills" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Approved Bills
              {categorized.approved.length > 0 && <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-emerald-800">{categorized.approved.length}</span>}
            </TabsTrigger>
            <TabsTrigger value="payment-disbursement" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <CreditCard className="h-3.5 w-3.5" />
              Payment &amp; Disbursement
              {categorized.paid.length > 0 && <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-sky-800">{categorized.paid.length}</span>}
            </TabsTrigger>
            <TabsTrigger value="consolidated-reports" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Consolidated Reports
            </TabsTrigger>
            <TabsTrigger value="audit-trail" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <History className="h-3.5 w-3.5" />
              Audit Trail
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview">
          <Card>
            <CardHeader>
              <CardTitle>Institution-wise Bill Processing Overview</CardTitle>
              <CardDescription>Consolidated bill status across selected institutions.</CardDescription>
            </CardHeader>
            <CardContent>{renderBillRows(filteredBills, 'No bills found for the selected filters.')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pending-approvals" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Pending Approvals</CardTitle>
              <CardDescription>Bills awaiting Admin/Auditor verification and approval.</CardDescription>
            </CardHeader>
            <CardContent>{renderBillRows(categorized.pending, 'No pending bills awaiting approval.')}</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Pending Bill &amp; Purchase Requests</CardTitle>
              <CardDescription>Workflow requests recorded for bills, purchases or expenditure.</CardDescription>
            </CardHeader>
            <CardContent>
              {billApprovalRequests.length === 0 ? (
                <p className="text-sm text-muted-foreground">No pending bill or purchase workflow requests.</p>
              ) : (
                <div className="space-y-2">
                  {billApprovalRequests.map(req => (
                    <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
                      <div>
                        <p className="font-semibold">{req.referenceTitle || req.id}</p>
                        <p className="text-xs text-muted-foreground">
                          {resolveBranchName(req.branchId)} · Stage: {req.approvalStage || 'pending'} · {displayAmount(Number.isFinite(req.amount) ? req.amount : null)}
                        </p>
                      </div>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/dashboard?tab=approvals&queue=bills&request=${encodeURIComponent(req.id)}`}>Review in Central Approvals</Link>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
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

        <TabsContent value="purchase-orders">
          <Card>
            <CardHeader>
              <CardTitle>Purchase Orders</CardTitle>
              <CardDescription>Read-only purchase records by creation date. Expand an order to inspect item estimates and linked bill details.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {branchRecordStatuses.purchaseOrders === 'loading' ? <p role="status">Loading orders…</p> :
                branchRecordStatuses.purchaseOrders === 'error' ? <p role="alert">Could not load purchase orders.</p> :
                !orders.length ? <p>No matching purchase orders.</p> : orders.map(order => (
                  <details key={order.id} className="rounded-lg border px-3 py-2 text-sm">
                    <summary className="cursor-pointer break-words">
                      <strong>{order.id}</strong> · {resolveBranchName(order.branchId)} · {order.createdAt || 'Date unavailable'} · {order.status || 'Unknown'}
                    </summary>
                    <p className="my-2">{order.purpose || 'No purpose recorded'}</p>
                    {order.items?.length ? (
                      <ul className="divide-y">
                        {order.items.map(item => (
                          <li key={item.id} className="flex flex-wrap justify-between gap-2 py-2">
                            <span>{item.name} · Quantity {item.quantity ?? 'unknown'}</span>
                            <span>Estimate {displayAmount(getBillAmount({ amount: item.estimatedAmount }))}</span>
                          </li>
                        ))}
                      </ul>
                    ) : <p>No item details available.</p>}
                    {order.purchaseDetails && (
                      <p className="mt-2 text-muted-foreground">
                        {order.purchaseDetails.vendorName || 'Vendor unavailable'} · Bill {order.purchaseDetails.billNumber || 'unavailable'} ·
                        {' '}{displayAmount(getBillAmount({ amount: order.purchaseDetails.totalBillAmount }))}
                      </p>
                    )}
                  </details>
                ))}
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
