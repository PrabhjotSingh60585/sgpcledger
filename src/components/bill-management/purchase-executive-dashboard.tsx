'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
  ShoppingBag,
  TrendingUp,
  Clock,
  ShieldCheck,
  ShieldAlert,
  Users,
  Building2,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  FileText,
  DollarSign,
  Download,
  Filter,
  Search,
  ArrowUpRight,
  Store,
  Layers,
} from 'lucide-react';
import { useData } from '@/context/data-context';
import type { PurchaseOrder } from '@/lib/types';
import { getVerifiedStudentCount, getBranchPurchaseLimit } from '@/lib/purchase-limit-service';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function PurchaseExecutiveDashboard({
  onCreatePoClick,
}: {
  onCreatePoClick?: () => void;
}) {
  const { purchaseOrders = [], students = [], currentBranchId, parties = [] } = useData();

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('ALL');

  // Student strength and branch tier
  const verifiedStudentsCount = React.useMemo(() => {
    return getVerifiedStudentCount(students, currentBranchId || undefined);
  }, [students, currentBranchId]);

  const branchLimit = React.useMemo(() => {
    return getBranchPurchaseLimit(verifiedStudentsCount);
  }, [verifiedStudentsCount]);

  // Aggregate metrics
  const metrics = React.useMemo(() => {
    const totalOrders = purchaseOrders.length;
    let totalCommittedValue = 0;
    let pendingSanctionsCount = 0;
    let storeReceivedCount = 0;
    let completedPaidCount = 0;
    let ordersExceedingCap = 0;

    purchaseOrders.forEach((po) => {
      const orderVal =
        po.purchaseDetails?.totalBillAmount ||
        po.items?.reduce((s, it) => s + (Number(it.estimatedAmount) || 0), 0) ||
        0;

      totalCommittedValue += orderVal;

      if (['Submitted', 'With Branch Manager', 'With Purchase Committee', 'Awaiting Final Approval'].includes(po.status)) {
        pendingSanctionsCount++;
      }
      if (po.status === 'With Store' || po.storeDetails?.grnNumber) {
        storeReceivedCount++;
      }
      if (['Paid', 'Closed'].includes(po.status)) {
        completedPaidCount++;
      }
      if (orderVal > branchLimit.maxDirectLimit) {
        ordersExceedingCap++;
      }
    });

    return {
      totalOrders,
      totalCommittedValue,
      pendingSanctionsCount,
      storeReceivedCount,
      completedPaidCount,
      ordersExceedingCap,
    };
  }, [purchaseOrders, branchLimit]);

  // Filtered orders list
  const filteredOrders = React.useMemo(() => {
    return purchaseOrders.filter((po) => {
      if (statusFilter !== 'ALL' && po.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const matchPurpose = (po.purpose || '').toLowerCase().includes(q);
        const matchId = (po.id || '').toLowerCase().includes(q);
        const matchKey = (po.physicalVerificationKey || '').toLowerCase().includes(q);
        const matchVendor = (po.purchaseDetails?.vendorName || '').toLowerCase().includes(q);
        return matchPurpose || matchId || matchKey || matchVendor;
      }
      return true;
    });
  }, [purchaseOrders, statusFilter, search]);

  return (
    <div className="space-y-6">
      {/* 1. Executive Procurement Control Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Tier & Direct Authority Card */}
        <Card className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              Purchasing Delegation Slab
            </span>
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100">
              {branchLimit.tier}
            </div>
            <div className="flex items-center justify-between text-xs font-bold text-amber-700 dark:text-amber-400">
              <span>Cap: ₹{branchLimit.maxDirectLimit.toLocaleString('en-IN')}</span>
              <span>{verifiedStudentsCount} Enrolled</span>
            </div>
            <p className="text-[10px] text-slate-400 leading-tight pt-1">
              Direct Principal authorization ceiling in presence of senior teachers.
            </p>
          </CardContent>
        </Card>

        {/* Total Committed Requisition Value */}
        <Card className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              Committed Order Value
            </span>
            <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-600">
              <DollarSign className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-xl sm:text-2xl font-black text-sky-700 dark:text-sky-400">
              {currencyFormatter.format(metrics.totalCommittedValue)}
            </div>
            <p className="text-xs font-bold text-slate-500">
              {metrics.totalOrders} Cumulative Indents
            </p>
            <p className="text-[10px] text-slate-400 leading-tight pt-1">
              {metrics.completedPaidCount} disbursed &amp; verified in cash book.
            </p>
          </CardContent>
        </Card>

        {/* Pending Sanctions & Committee Review */}
        <Card className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              Pending Clearance
            </span>
            <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600">
              <Clock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-xl sm:text-2xl font-black text-rose-700 dark:text-rose-400">
              {metrics.pendingSanctionsCount} Orders
            </div>
            <p className="text-xs font-bold text-slate-500">
              {metrics.ordersExceedingCap} Required HO Letters
            </p>
            <p className="text-[10px] text-slate-400 leading-tight pt-1">
              Awaiting 3-member committee sanction or Directorate approval.
            </p>
          </CardContent>
        </Card>

        {/* Store & GRN Inward Register */}
        <Card className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              Store Inward (GRN)
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600">
              <Store className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-xl sm:text-2xl font-black text-emerald-700 dark:text-emerald-400">
              {metrics.storeReceivedCount} Inwarded
            </div>
            <p className="text-xs font-bold text-slate-500">
              Goods Received &amp; Stock Folio Checked
            </p>
            <p className="text-[10px] text-slate-400 leading-tight pt-1">
              Physical stock receipts authenticated with 8-digit key.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 2. Procurement Audit & Compliance Tracker */}
      <Card className="rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <CardHeader className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-black flex items-center gap-2">
                <Layers className="w-4 h-4 text-primary" />
                Live Purchase Orders &amp; Audit Status
              </CardTitle>
              <CardDescription className="text-xs">
                Real-time tracking of branch requisitions, 8-digit security keys, HO permissions, and store receipts.
              </CardDescription>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                className="rounded-xl text-xs font-bold h-9 gap-1.5"
              >
                Print Summary
              </Button>
              {onCreatePoClick && (
                <Button
                  onClick={onCreatePoClick}
                  size="sm"
                  className="bg-primary text-white font-bold text-xs h-9 px-4 rounded-xl shadow-xs"
                >
                  + New Requisition
                </Button>
              )}
            </div>
          </div>

          {/* Search & Filter pills */}
          <div className="flex flex-col sm:flex-row items-center gap-2 pt-3">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search purpose, PO key, vendor..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9 text-xs rounded-xl"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
              {['ALL', 'Submitted', 'With Store', 'Paid', 'Draft'].map((st) => (
                <Button
                  key={st}
                  variant={statusFilter === st ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setStatusFilter(st)}
                  className="rounded-xl text-[11px] font-bold h-8"
                >
                  {st === 'ALL' ? 'All Orders' : st}
                </Button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filteredOrders.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag className="w-8 h-8 text-slate-300 mx-auto" />
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                No Purchase Orders found
              </h4>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Create a new purchase order requisition to begin the multi-tier approval workflow.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredOrders.map((po) => {
                const totalAmt =
                  po.purchaseDetails?.totalBillAmount ||
                  po.items?.reduce((s, it) => s + (Number(it.estimatedAmount) || 0), 0) ||
                  0;
                const isExceeded = totalAmt > branchLimit.maxDirectLimit;

                return (
                  <div
                    key={po.id}
                    className="p-4 sm:p-5 hover:bg-slate-50/80 dark:hover:bg-slate-900/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[11px] font-black text-slate-600 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                          KEY: {po.physicalVerificationKey || 'PENDING'}
                        </span>
                        <Badge
                          className={
                            po.status === 'Paid'
                              ? 'bg-emerald-500 text-white text-[10px]'
                              : po.status === 'With Store'
                              ? 'bg-sky-500 text-white text-[10px]'
                              : 'bg-amber-500 text-slate-950 text-[10px]'
                          }
                        >
                          {po.status}
                        </Badge>
                        {isExceeded && (
                          <Badge variant="outline" className="text-[10px] border-rose-300 text-rose-700 bg-rose-50">
                            HO Sanction Required
                          </Badge>
                        )}
                        {po.studentCappedDetails?.permissionLetterRefNo && (
                          <Badge className="bg-emerald-600 text-white text-[9px] font-bold">
                            Sanction: {po.studentCappedDetails.permissionLetterRefNo}
                          </Badge>
                        )}
                      </div>

                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {po.purpose}
                      </h4>

                      <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                        <span>
                          <strong>Items:</strong> {po.items?.length || 0} line item(s)
                        </span>
                        <span>•</span>
                        <span>
                          <strong>Date:</strong> {po.createdAt ? po.createdAt.slice(0, 10) : '—'}
                        </span>
                        {po.purchaseDetails?.vendorName && (
                          <>
                            <span>•</span>
                            <span>
                              <strong>Vendor:</strong> {po.purchaseDetails.vendorName}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="text-left sm:text-right shrink-0 pt-2 sm:pt-0 border-t sm:border-0 border-slate-100">
                      <div className="text-base font-black text-slate-900 dark:text-slate-100">
                        {currencyFormatter.format(totalAmt)}
                      </div>
                      <p className="text-[10px] text-slate-400 font-medium">
                        {po.budgetHeadId || 'General Budget Head'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
