'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Award, Bus, Package, ShieldCheck } from 'lucide-react';
import {
  buildAdminGrantGovernanceSummary,
  buildAdminInventoryGovernanceSummary,
  buildAdminTransportGovernanceSummary,
} from '@/lib/admin-itg-governance-engine';

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

interface SecretaryItgExposurePanelProps {
  selectedBranchId: string;
  selectedFy: string;
}

/**
 * Executive Read-Only Projection of Inventory, Transport Fleet, and Restricted Grant Exposure.
 * Reuses the canonical Admin ITG Governance Engine without duplicating operating desks
 * or allowing operational mutations.
 */
export function SecretaryItgExposurePanel({
  selectedBranchId,
  selectedFy,
}: SecretaryItgExposurePanelProps) {
  const data = useData();
  const branches = React.useMemo(() => data.branches || [], [data.branches]);
  const rawData = data as unknown as Record<string, unknown>;

  const inv = React.useMemo(
    () =>
      buildAdminInventoryGovernanceSummary({
        branches,
        storeItems: data.storeItems || [],
        purchaseOrders: data.purchaseOrders || [],
        selectedBranchId,
      }),
    [branches, data.storeItems, data.purchaseOrders, selectedBranchId]
  );

  const trp = React.useMemo(
    () =>
      buildAdminTransportGovernanceSummary({
        branches,
        vehicles: (rawData.vehicles as Array<Record<string, unknown>>) || [],
        routes: (rawData.routes as Array<Record<string, unknown>>) || [],
        students: (data.students || []) as unknown as Array<Record<string, unknown>>,
        receipts: (data.studentReceipts || []) as unknown as Array<Record<string, unknown>>,
        expenses: data.expenses || [],
        selectedBranchId,
      }),
    [branches, rawData.vehicles, rawData.routes, data.students, data.studentReceipts, data.expenses, selectedBranchId]
  );

  const grant = React.useMemo(
    () =>
      buildAdminGrantGovernanceSummary({
        branches,
        grants: (data.parties || []).filter((p) => p.type === 'Grant'),
        permissions: data.purchasePermissions || [],
        expenses: data.expenses || [],
        purchaseOrders: data.purchaseOrders || [],
        advances: data.advances || [],
        allocations: (rawData.grantAllocations as never[]) || [],
        bills: data.bills || [],
        selectedBranchId,
      }),
    [branches, data.parties, data.purchasePermissions, data.expenses, data.purchaseOrders, data.advances, rawData.grantAllocations, data.bills, selectedBranchId]
  );

  const totalStockVal = inv.rows.reduce((s, r) => s + r.stockValuation, 0);
  const totalNetAssetVal = inv.rows.reduce((s, r) => s + r.netBookValue, 0);
  const totalInvAlerts = inv.rows.reduce(
    (s, r) => s + r.unverifiedReceiptsCount + r.unresolvedVarianceCount + r.transfersInTransitCount,
    0
  );

  const totalActiveVehicles = trp.rows.reduce((s, r) => s + r.activeVehicles, 0);
  const totalOffRoadVehicles = trp.rows.reduce((s, r) => s + r.offRoadVehicles, 0);
  const totalTransportFee = trp.rows.reduce((s, r) => s + r.actualFeeReceived, 0);
  const totalTransportCost = trp.rows.reduce((s, r) => s + r.verifiedOperatingCost, 0);

  const totalSanctioned = grant.rows.reduce((s, r) => s + r.sanctionedAmount, 0);
  const totalVerifiedReceipts = grant.rows.reduce((s, r) => s + r.verifiedReceivedAmount, 0);
  const totalUtilization = grant.rows.reduce((s, r) => s + r.postedEligibleUtilization, 0);
  const totalRestrictedUnspent = grant.rows.reduce((s, r) => s + r.restrictedUnspentBalance, 0);
  const totalOverdueUc = grant.rows.reduce((s, r) => s + r.overdueUcCount, 0);

  return (
    <div data-testid="secretary-itg-exposure-panel" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-950">
        <div className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="h-4 w-4 text-emerald-700" />
          <span>
            Executive Read-Only Projection · FY {selectedFy} · Grant-specific funds are isolated from user access/security permissions.
          </span>
        </div>
        <Badge variant="outline" className="text-[11px] font-bold">
          No operational mutations
        </Badge>
      </div>

      {/* 3 Executive Domain Exposure Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-black flex items-center gap-2">
              <Package className="h-4 w-4 text-indigo-600" /> Inventory &amp; Asset Exposure
            </CardTitle>
            <CardDescription className="text-xs">
              Reporting: {inv.reportingCount} / {inv.expectedCount} institutions
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Stock Valuation</span>
              <span className="font-mono font-bold">{inr.format(totalStockVal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Net Fixed Asset Value</span>
              <span className="font-mono font-bold">{inr.format(totalNetAssetVal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Open GRN / Variance / Transit Alerts</span>
              <span className="font-mono font-bold text-amber-700">{totalInvAlerts}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-black flex items-center gap-2">
              <Bus className="h-4 w-4 text-sky-600" /> Transport Fleet Exposure
            </CardTitle>
            <CardDescription className="text-xs">
              Reporting: {trp.reportingCount} / {trp.expectedCount} institutions
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Active / Off-Road Vehicles</span>
              <span className="font-mono font-bold">{totalActiveVehicles} / {totalOffRoadVehicles}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Realized Transport Fee</span>
              <span className="font-mono font-bold text-emerald-700">{inr.format(totalTransportFee)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Verified Operating Cost</span>
              <span className="font-mono font-bold text-rose-700">{inr.format(totalTransportCost)}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-black flex items-center gap-2">
              <Award className="h-4 w-4 text-amber-600" /> Restricted Grant Fund Position
            </CardTitle>
            <CardDescription className="text-xs">
              Reporting: {grant.reportingCount} / {grant.expectedCount} institutions
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sanctioned / Verified Receipts</span>
              <span className="font-mono font-bold">{inr.format(totalSanctioned)} / {inr.format(totalVerifiedReceipts)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Eligible Utilization</span>
              <span className="font-mono font-bold">{inr.format(totalUtilization)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Restricted Unspent (Overdue UC: {totalOverdueUc})</span>
              <span className={`font-mono font-bold ${totalRestrictedUnspent < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                {inr.format(totalRestrictedUnspent)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Consolidated Grant Fund Table */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-black uppercase tracking-tight">
            Institution-Wise Grant &amp; Asset Exposure Snapshot
          </CardTitle>
          <CardDescription className="text-xs">
            Canonical ID-matched grant balances and missing-data-aware readiness status.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Institution</TableHead>
                <TableHead>Grant Status</TableHead>
                <TableHead className="text-right">Sanctioned</TableHead>
                <TableHead className="text-right">Verified Receipts</TableHead>
                <TableHead className="text-right">Utilization</TableHead>
                <TableHead className="text-right">Restricted Unspent</TableHead>
                <TableHead className="text-right">Utilization %</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {grant.rows.map((row) => (
                <TableRow key={row.branchId}>
                  <TableCell className="text-xs font-semibold">{row.branchName}</TableCell>
                  <TableCell>
                    <Badge variant={row.readinessStatus === 'Verified' ? 'default' : row.readinessStatus === 'Action required' ? 'destructive' : 'secondary'} className="text-[10px]">
                      {row.readinessStatus}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right text-xs font-mono">{inr.format(row.sanctionedAmount)}</TableCell>
                  <TableCell className="text-right text-xs font-mono">{inr.format(row.verifiedReceivedAmount)}</TableCell>
                  <TableCell className="text-right text-xs font-mono">{inr.format(row.postedEligibleUtilization)}</TableCell>
                  <TableCell className="text-right text-xs font-mono">{inr.format(row.restrictedUnspentBalance)}</TableCell>
                  <TableCell className="text-right text-xs font-mono">
                    {row.utilizationPercent === null ? 'N/A' : `${row.utilizationPercent}%`}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
