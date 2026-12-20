'use client';

import { useWorkspaceTab } from '@/hooks/use-workspace-tab';
import * as React from 'react';
import { useData } from '@/context/data-context';
import { getCurrentFinancialYear, useFinancialYear } from '@/context/financial-year-context';
import { inrRoundedFormatter as inr } from '@/lib/indian-number-formatters';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { reviewFeePositions, reviewReceipts, receiptStatus as getFeeStatus, type ReviewReceipt as FeePaymentRecord } from '@/lib/admin-fee-review';
import { resolveBranchKeys } from '@/lib/branch-alias-resolver';
import {
  FileCheck2,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Building2,
  Calendar,
  Percent,
  Receipt,
  Landmark,
  FileSpreadsheet,
  History,
  ShieldCheck,
} from 'lucide-react';

function money(amount: number | null) {
  return amount !== null && Number.isFinite(amount) ? inr.format(amount) : '—';
}

export function AdminFeeApprovalCentre() {
  const data = useData();
  const { branches, studentReceipts, currentBranchId, branchRecordStatuses } = data;
  const { selectedFinancialYear, isDateInSelectedFinancialYear: inYear } = useFinancialYear();
  const selectedBranchId = currentBranchId || 'ALL';
  const branchKeys = React.useMemo(() => resolveBranchKeys(selectedBranchId, { branches }), [selectedBranchId, branches]);
  const inScope = React.useCallback((id: string) => !!id && (selectedBranchId === 'ALL' || branchKeys.has(id)), [branchKeys, selectedBranchId]);
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [activeTab, setActiveTab] = useWorkspaceTab(['overview', 'demand', 'outstanding', 'inactive-outstanding', 'pending-approvals', 'fee-structure-concessions', 'collection-verification', 'returned-rejected', 'approved-receipts', 'reconciliation-deposits', 'consolidated-reports', 'audit-trail'] as const, 'overview');

  const resolveBranchName = React.useCallback((id: string) => {
    const branch = branches.find(row => row.id === id || row.branchId === id || row.branchCode === id);
    return branch?.branchName || branch?.name || id;
  }, [branches]);
  const query = searchQuery.trim().toLowerCase();
  const scopedReceipts = React.useMemo(() => studentReceipts.filter(p =>
    inScope(p.branchId) && inYear(p.receiptDate || p.transactionDate || p.receivedOn || p.createdAt)
  ), [studentReceipts, inScope, inYear]);
  const filteredPayments = React.useMemo(() => scopedReceipts.filter(p => !query ||
    [p.receiptNo, p.receiptNumber, p.studentName, p.admissionNo, p.className, p.studentId,
      resolveBranchName(p.branchId), getFeeStatus(p)].join(' ').toLowerCase().includes(query)
  ), [scopedReceipts, query, resolveBranchName]);
  const categorized = React.useMemo(() => reviewReceipts(filteredPayments), [filteredPayments]);
  const positionsTab = ['demand', 'outstanding', 'inactive-outstanding', 'fee-structure-concessions'].includes(activeTab);
  const currentYear = selectedFinancialYear === getCurrentFinancialYear();
  const positions = React.useMemo(() => positionsTab && currentYear
    ? reviewFeePositions(data, scopedReceipts, inScope) : [], [positionsTab, currentYear, data, scopedReceipts, inScope]);
  const positionsView = () => {
    if (!currentYear) return <p>Choose the current financial year. Fee structures have no historical version in this source.</p>;
    const matching = positions.filter(({ student }) => !query ||
      [student.name, student.id, student.admissionNo, student.className, resolveBranchName(student.branchId)].join(' ').toLowerCase().includes(query)
    );
    const rows = matching.filter(({ position, inactive }) => {
      if (activeTab === 'demand') return true;
      if (!position) return false;
      if (activeTab === 'fee-structure-concessions') return position.concession > 0;
      return position.outstanding > 0 && (activeTab !== 'inactive-outstanding' || inactive);
    });
    return <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Current fee structures, class fees, discounts and realized receipts through this month.
        {' '}Missing fee schedules for {matching.filter(row => !row.position).length} of {matching.length} matching students.</p>
      {!rows.length ? <p>No matching student positions available.</p> :
        <div className="max-h-[60vh] overflow-auto"><table className="w-full text-sm">
          <thead className="sticky top-0 bg-muted text-left"><tr>{['Institution','Student','Status','Demand','Concession','Paid','Outstanding'].map(label =>
            <th key={label} className="p-2">{label}</th>)}</tr></thead>
          <tbody>{rows.map(({ student, position }) => <tr key={student.branchId + '/' + student.id} className="border-t">
            <td className="p-2">{resolveBranchName(student.branchId)}</td>
            <td className="p-2">{student.name} · {student.admissionNo || student.id}</td>
            <td className="p-2">{student.status || 'Unknown'}</td>
            {[position?.demand, position?.concession, position?.paid, position?.outstanding].map((value, index) =>
              <td className="p-2 tabular-nums" key={index}>{money(value ?? null)}</td>)}
          </tr>)}</tbody>
        </table></div>}
    </div>;
  };

  if (branchRecordStatuses.studentReceipts === 'loading') return <p role="status">Loading fee receipts…</p>;
  if (branchRecordStatuses.studentReceipts === 'error') return <p role="alert">Fee receipts unavailable. Refresh to retry.</p>;

  const closings = activeTab === 'reconciliation-deposits' ? data.dailyClosings.filter(row => inScope(row.branchId) && inYear(row.closingDate) &&
                [resolveBranchName(row.branchId), row.closingDate, row.status].join(' ').toLowerCase().includes(query)
              ).map(row => <div className="border-b py-3 text-sm" key={row.branchId + '/' + row.id}>
                <strong>{resolveBranchName(row.branchId)} · {row.closingDate} · {row.status}</strong>
                <p>Physical cash {money(row.actualPhysicalCash)} · Variance {money(row.cashVariance)} · Bank receipts {money(row.bankReceiptsToday)} · Gateway {money(row.digitalGatewayCollectionsToday)}</p>
              </div>) : [];

  const renderPaymentRows = (rows: FeePaymentRecord[], emptyText: string) => {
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
              <th className="px-3 py-2.5">Receipt No</th>
              <th className="px-3 py-2.5">Institution</th>
              <th className="px-3 py-2.5">Student / Class</th>
              <th className="px-3 py-2.5">Date</th>
              <th className="px-3 py-2.5 text-right">Amount</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">Mode and evidence</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((p, idx) => (
              <tr key={p.id || `${p.receiptNo || p.receiptNumber || 'fee'}-${idx}`} className="hover:bg-muted/30">
                <td className="px-3 py-2 font-medium">{p.receiptNo || p.receiptNumber || p.id || '—'}</td>
                <td className="px-3 py-2">{resolveBranchName(p.branchId)}</td>
                <td className="px-3 py-2">
                  {p.studentName || p.admissionNo || '—'}
                  {p.className ? ` (${p.className})` : ''}
                </td>
                <td className="px-3 py-2">{p.receiptDate || p.transactionDate || p.receivedOn || '—'}</td>
                <td className="px-3 py-2 text-right font-medium">{money(p.amount)}</td>
                <td className="px-3 py-2">
                  <Badge variant="outline">{getFeeStatus(p)}</Badge>
                </td>
                <td className="px-3 py-2">{[p.mode, p.referenceNo || p.utrNumber || p.transactionId,
                  p.approvedBy || p.authorizedBy, p.cancellationReason, p.cancelledAt || p.updatedAt].filter(Boolean).join(' · ') || '—'}</td>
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
                <CardTitle className="text-xl">Central Fee Verification &amp; Approval Centre</CardTitle>
              </div>
              <CardDescription className="mt-1">
                Read-only student receipts. Realized collections exclude pending and reversed payments. Approval requires explicit evidence. A dash indicates unavailable data.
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
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label="Search fee records" value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search receipt number, student, class, institution, or status..."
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

      {!positionsTab && activeTab !== 'reconciliation-deposits' && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Receipts (Filtered)</CardDescription>
            <CardTitle className="text-2xl">{filteredPayments.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Realized amount  {money(categorized.totalAmount)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pending Approvals</CardDescription>
            <CardTitle className="text-2xl text-amber-600">{categorized.pending.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Pending amount  {money(categorized.pendingAmount)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Approved Receipts</CardDescription>
            <CardTitle className="text-2xl text-emerald-600">{categorized.approved.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Approved amount  {money(categorized.approvedAmount)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Returned or cancelled</CardDescription>
            <CardTitle className="text-2xl text-rose-600">{categorized.returnedOrRejected.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Includes rejected and reversed receipts.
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
            <TabsTrigger value="demand" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              Fee Demand &amp; Collection
            </TabsTrigger>
            <TabsTrigger value="outstanding" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              Outstanding Fees
            </TabsTrigger>
            <TabsTrigger value="inactive-outstanding" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              Inactive Student Dues
            </TabsTrigger>
            <TabsTrigger value="pending-approvals" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <Clock className="h-3.5 w-3.5" />
              Pending Approvals
              {categorized.pending.length > 0 && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-amber-800">{categorized.pending.length}</span>}
            </TabsTrigger>
            <TabsTrigger value="fee-structure-concessions" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <Percent className="h-3.5 w-3.5" />
              Fee Structure &amp; Concessions
            </TabsTrigger>
            <TabsTrigger value="collection-verification" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <Receipt className="h-3.5 w-3.5" />
              Collection Verification
            </TabsTrigger>
            <TabsTrigger value="returned-rejected" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <XCircle className="h-3.5 w-3.5" />
              Returned &amp; Rejected
              {categorized.returnedOrRejected.length > 0 && <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-rose-800">{categorized.returnedOrRejected.length}</span>}
            </TabsTrigger>
            <TabsTrigger value="approved-receipts" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Approved Receipts
              {categorized.approved.length > 0 && <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-emerald-800">{categorized.approved.length}</span>}
            </TabsTrigger>
            <TabsTrigger value="reconciliation-deposits" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">
              <Landmark className="h-3.5 w-3.5" />
              Reconciliation &amp; Deposits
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
              <CardTitle>Institution-wise Fee Collection Overview</CardTitle>
              <CardDescription>Consolidated fee receipts across selected institutions.</CardDescription>
            </CardHeader>
            <CardContent>{renderPaymentRows(filteredPayments, 'No fee receipts found for the selected filters.')}</CardContent>
          </Card>
        </TabsContent>

        {['demand', 'outstanding', 'inactive-outstanding'].map(key =>
          <TabsContent key={key} value={key}><Card><CardContent className="p-4">{activeTab === key && positionsView()}</CardContent></Card></TabsContent>)}

        <TabsContent value="pending-approvals">
          <Card>
            <CardHeader>
              <CardTitle>Pending Approvals</CardTitle>
              <CardDescription>Receipts marked pending or under review.</CardDescription>
            </CardHeader>
            <CardContent>{renderPaymentRows(categorized.pending, 'No pending fee approvals.')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fee-structure-concessions">
          <Card>
            <CardHeader>
              <CardTitle>Fee Structure &amp; Concessions</CardTitle>
              <CardDescription>Verify fee concessions, discounts, and authorized waivers.</CardDescription>
            </CardHeader>
            <CardContent>
              {activeTab === 'fee-structure-concessions' && positionsView()}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="collection-verification">
          <Card>
            <CardHeader>
              <CardTitle>Collection Verification</CardTitle>
              <CardDescription>Verify receipt amounts, payment modes, and student ledger postings.</CardDescription>
            </CardHeader>
            <CardContent>{renderPaymentRows(filteredPayments, 'No fee collections available for verification.')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="returned-rejected">
          <Card>
            <CardHeader>
              <CardTitle>Returned &amp; Rejected</CardTitle>
              <CardDescription>Cancelled, returned, or rejected fee receipts.</CardDescription>
            </CardHeader>
            <CardContent>{renderPaymentRows(categorized.returnedOrRejected, 'No returned or rejected receipts.')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="approved-receipts">
          <Card>
            <CardHeader>
              <CardTitle>Approved Receipts</CardTitle>
              <CardDescription>Verified and approved institutional fee receipts.</CardDescription>
            </CardHeader>
            <CardContent>{renderPaymentRows(categorized.approved, 'No approved fee receipts found.')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reconciliation-deposits">
          <Card>
            <CardHeader>
              <CardTitle>Reconciliation &amp; Deposits</CardTitle>
              <CardDescription>Daily closing records include all channels. A closing alone does not prove a bank deposit.</CardDescription>
            </CardHeader>
            <CardContent>{closings.length ? closings : <p>No matching daily closings available.</p>}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="consolidated-reports">
          <Card>
            <CardHeader>
              <CardTitle>Consolidated Reports</CardTitle>
              <CardDescription>Receipt register for the selected institutions and year.</CardDescription>
            </CardHeader>
            <CardContent>{renderPaymentRows(filteredPayments, 'No fee data available for reporting.')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit-trail">
          <Card>
            <CardHeader>
              <CardTitle>Audit Trail</CardTitle>
              <CardDescription>Receipts with authorization, update or cancellation evidence.</CardDescription>
            </CardHeader>
            <CardContent>
              {renderPaymentRows(
                filteredPayments.filter((p: FeePaymentRecord) => Boolean(p.approvedBy || p.updatedAt || p.cancellationReason || p.cancelledAt || p.authorizedBy)),
                'No audit trail entries recorded for the selected filters.'
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
