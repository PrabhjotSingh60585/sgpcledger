'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  AlertTriangle,
  Award,
  Bus,
  ExternalLink,
  FileSpreadsheet,
  Package,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  ADMIN_ITG_REGISTER_CATALOG,
  buildAdminGrantGovernanceSummary,
  buildAdminInventoryGovernanceSummary,
  buildAdminTransportGovernanceSummary,
  type InstitutionReadinessStatus,
} from '@/lib/admin-itg-governance-engine';
import { inrRoundedFormatter as inr } from '@/lib/indian-number-formatters';


function ReadinessBadge({ status }: { status: InstitutionReadinessStatus }) {
  const variant =
    status === 'Verified'
      ? 'default'
      : status === 'Action required' || status === 'Failed'
      ? 'destructive'
      : 'secondary';
  return (
    <Badge variant={variant} className="text-[10px] font-bold whitespace-nowrap">
      {status}
    </Badge>
  );
}

export interface AdminItgControlCentresProps {
  initialDomain?: 'inventory' | 'transport' | 'grant';
}

export function AdminItgControlCentres({ initialDomain = 'inventory' }: AdminItgControlCentresProps) {
  const data = useData();
  const { selectedFinancialYear } = useFinancialYear();

  const [domain, setDomain] = React.useState<'inventory' | 'transport' | 'grant'>(initialDomain);
  const globalBranchId = String(data.currentBranchId || '').trim();
  const normalizedGlobalBranch = globalBranchId && globalBranchId !== 'central' && globalBranchId !== 'ALL' ? globalBranchId : 'ALL';
  const [selectedBranchId, setSelectedBranchId] = React.useState<string>(normalizedGlobalBranch);
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [issueOnly, setIssueOnly] = React.useState<boolean>(false);

  React.useEffect(() => {
    setDomain(initialDomain);
  }, [initialDomain]);

  React.useEffect(() => {
    setSelectedBranchId(normalizedGlobalBranch);
  }, [normalizedGlobalBranch]);

  const branches = React.useMemo(() => data.branches || [], [data.branches]);
  const rawData = data as unknown as Record<string, unknown>;

  const invSummary = React.useMemo(
    () =>
      buildAdminInventoryGovernanceSummary({
        branches,
        storeItems: data.storeItems || [],
        purchaseOrders: data.purchaseOrders || [],
        selectedBranchId,
      }),
    [branches, data.storeItems, data.purchaseOrders, selectedBranchId]
  );

  const trpSummary = React.useMemo(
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

  const grantSummary = React.useMemo(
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

  const filterRow = React.useCallback(
    (name: string, status: InstitutionReadinessStatus) => {
      if (issueOnly && status === 'Verified') return false;
      if (searchQuery.trim()) {
        return name.toLowerCase().includes(searchQuery.trim().toLowerCase());
      }
      return true;
    },
    [issueOnly, searchQuery]
  );

  const filteredInvRows = invSummary.rows.filter((r) => filterRow(r.branchName, r.readinessStatus));
  const filteredTrpRows = trpSummary.rows.filter((r) => filterRow(r.branchName, r.readinessStatus));
  const filteredGrantRows = grantSummary.rows.filter((r) => filterRow(r.branchName, r.readinessStatus));

  return (
    <div className="space-y-4">
      {/* Shared Scope & Filter Bar */}
      <Card className="rounded-2xl border shadow-xs">
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={domain === 'inventory' ? 'default' : 'outline'}
              onClick={() => setDomain('inventory')}
              className="gap-1.5"
            >
              <Package className="h-4 w-4" /> Inventory Control Centre (18 Registers)
            </Button>
            <Button
              type="button"
              size="sm"
              variant={domain === 'transport' ? 'default' : 'outline'}
              onClick={() => setDomain('transport')}
              className="gap-1.5"
            >
              <Bus className="h-4 w-4" /> Transport Control Centre (13 Registers)
            </Button>
            <Button
              type="button"
              size="sm"
              variant={domain === 'grant' ? 'default' : 'outline'}
              onClick={() => setDomain('grant')}
              className="gap-1.5"
            >
              <Award className="h-4 w-4" /> Grant Control Centre
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
              <SelectTrigger className="w-[220px] h-9 text-xs">
                <SelectValue placeholder="Select Institution" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Institutions ({branches.length})</SelectItem>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name || (b as Record<string, unknown>).branchName as string || b.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search institution..."
                className="pl-8 h-9 w-[180px] text-xs"
              />
            </div>

            <Button
              type="button"
              size="sm"
              variant={issueOnly ? 'destructive' : 'outline'}
              onClick={() => setIssueOnly((v) => !v)}
              className="gap-1 text-xs h-9"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {issueOnly ? 'Issues Only' : 'All Statuses'}
            </Button>

            <Badge variant="outline" className="text-xs font-bold">
              FY {selectedFinancialYear}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {selectedBranchId === 'ALL' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-950 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            <strong>ALL-Institution Scope (Read-Only Aggregate):</strong> Operational stock, vehicle closing, and grant mutations are blocked in ALL view. Select a specific institution or use approved workflows. Missing records are marked <em>Unknown/Incomplete</em> (never zero).
          </span>
        </div>
      )}

      {/* 1. CENTRAL INVENTORY CONTROL CENTRE */}
      {domain === 'inventory' && (
        <Tabs defaultValue="matrix" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TabsList className="flex-wrap h-auto">
              <TabsTrigger value="matrix">Institution Stock Matrix</TabsTrigger>
              <TabsTrigger value="registers">18 Inventory Registers</TabsTrigger>
            </TabsList>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">
                Reporting: {invSummary.reportingCount} / {invSummary.expectedCount} Institutions
              </Badge>
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/inventory">
                  Open Branch Inventory Workspace <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </div>

          <TabsContent value="matrix">
            <Card className="rounded-2xl border shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-black">Central Inventory &amp; Fixed Asset Matrix</CardTitle>
                <CardDescription className="text-xs">
                  Mixed measurement units are grouped separately by unit; incompatible units are never summed.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Institution</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Stock by Unit</TableHead>
                      <TableHead className="text-right">Stock Valuation</TableHead>
                      <TableHead className="text-right">Net Asset Value</TableHead>
                      <TableHead className="text-right">Pending GRNs</TableHead>
                      <TableHead className="text-right">Variances</TableHead>
                      <TableHead className="text-right">In Transit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredInvRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-6 text-xs text-muted-foreground">
                          No institutions match the current filter.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredInvRows.map((row) => (
                        <TableRow key={row.branchId}>
                          <TableCell className="font-semibold text-xs">{row.branchName}</TableCell>
                          <TableCell><ReadinessBadge status={row.readinessStatus} /></TableCell>
                          <TableCell className="text-xs">
                            {row.stockByUnit.length === 0
                              ? 'No stock rows'
                              : row.stockByUnit.map((u) => `${u.totalQuantity} ${u.unit}`).join(' · ')}
                          </TableCell>
                          <TableCell className="text-right text-xs font-mono">{inr.format(row.stockValuation)}</TableCell>
                          <TableCell className="text-right text-xs font-mono">{inr.format(row.netBookValue)}</TableCell>
                          <TableCell className="text-right text-xs font-mono">{row.unverifiedReceiptsCount}</TableCell>
                          <TableCell className="text-right text-xs font-mono">{row.unresolvedVarianceCount}</TableCell>
                          <TableCell className="text-right text-xs font-mono">{row.transfersInTransitCount}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="registers">
            <Card className="rounded-2xl border shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-black">All 18 Central Inventory Registers</CardTitle>
                <CardDescription className="text-xs">
                  Bilingual (English / ਪੰਜਾਬੀ) register catalog mapped to existing branch inventory sources.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {ADMIN_ITG_REGISTER_CATALOG.inventory.map((reg) => (
                  <Link
                    key={reg.id}
                    href={`/dashboard/inventory?register=${reg.id}`}
                    className="rounded-xl border p-3 hover:bg-slate-50 transition-colors flex flex-col justify-between gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[10px] font-bold">#{reg.number}</Badge>
                      <FileSpreadsheet className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="text-xs font-bold">{reg.title}</p>
                      <p className="text-[11px] text-slate-600">{reg.punjabiTitle}</p>
                      <p className="text-[11px] text-muted-foreground mt-1">{reg.description}</p>
                    </div>
                  </Link>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {/* 2. CENTRAL TRANSPORT CONTROL CENTRE */}
      {domain === 'transport' && (
        <Tabs defaultValue="fleet-matrix" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TabsList className="flex-wrap h-auto">
              <TabsTrigger value="fleet-matrix">Fleet &amp; Financial Matrix</TabsTrigger>
              <TabsTrigger value="registers">13 Transport Registers</TabsTrigger>
            </TabsList>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">
                Reporting: {trpSummary.reportingCount} / {trpSummary.expectedCount} Institutions
              </Badge>
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/fleet">
                  Open Fleet Workspace <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </div>

          <TabsContent value="fleet-matrix">
            <Card className="rounded-2xl border shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-black">Central Transport Fleet &amp; Financial Matrix</CardTitle>
                <CardDescription className="text-xs">
                  Actual realized transport fee vs verified operating expenditure. Collection rate &amp; cost/km show N/A when denominator is zero.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Institution</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Active / Off-Road</TableHead>
                      <TableHead className="text-right">Students</TableHead>
                      <TableHead className="text-right">Realized Fee</TableHead>
                      <TableHead className="text-right">Operating Cost</TableHead>
                      <TableHead className="text-right">Collection %</TableHead>
                      <TableHead className="text-right">Doc Issues</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTrpRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-6 text-xs text-muted-foreground">
                          No institutions match the current filter.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredTrpRows.map((row) => (
                        <TableRow key={row.branchId}>
                          <TableCell className="font-semibold text-xs">{row.branchName}</TableCell>
                          <TableCell><ReadinessBadge status={row.readinessStatus} /></TableCell>
                          <TableCell className="text-right text-xs font-mono">
                            {row.activeVehicles} / {row.offRoadVehicles}
                          </TableCell>
                          <TableCell className="text-right text-xs font-mono">{row.allocatedStudents}</TableCell>
                          <TableCell className="text-right text-xs font-mono">{inr.format(row.actualFeeReceived)}</TableCell>
                          <TableCell className="text-right text-xs font-mono">{inr.format(row.verifiedOperatingCost)}</TableCell>
                          <TableCell className="text-right text-xs font-mono">
                            {row.collectionRatePercent === null ? 'N/A' : `${row.collectionRatePercent}%`}
                          </TableCell>
                          <TableCell className="text-right text-xs font-mono">{row.missingOrExpiredDocsCount}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="registers">
            <Card className="rounded-2xl border shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-black">All 13 Central Transport Registers</CardTitle>
                <CardDescription className="text-xs">
                  Bilingual (English / ਪੰਜਾਬੀ) register catalog linked to canonical fleet, logbook, fuel, and Fee Hub sources.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {ADMIN_ITG_REGISTER_CATALOG.transport.map((reg) => (
                  <Link
                    key={reg.id}
                    href={`/dashboard/fleet?register=${reg.id}`}
                    className="rounded-xl border p-3 hover:bg-slate-50 transition-colors flex flex-col justify-between gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[10px] font-bold">#{reg.number}</Badge>
                      <Bus className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="text-xs font-bold">{reg.title}</p>
                      <p className="text-[11px] text-slate-600">{reg.punjabiTitle}</p>
                      <p className="text-[11px] text-muted-foreground mt-1">{reg.description}</p>
                    </div>
                  </Link>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {/* 3. CENTRAL GRANT CONTROL CENTRE */}
      {domain === 'grant' && (
        <Card className="rounded-2xl border shadow-xs">
          <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-black">Central Grant Sanction, Receipt &amp; Utilization Matrix</CardTitle>
              <CardDescription className="text-xs">
                Bank-verified receipts separated from pending verification; canonical IDs enforced for certified balances.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">
                Reporting: {grantSummary.reportingCount} / {grantSummary.expectedCount} Institutions
              </Badge>
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/grant">
                  Open Grant Workspace <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Institution</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Grants</TableHead>
                  <TableHead className="text-right">Sanctioned</TableHead>
                  <TableHead className="text-right">Verified Receipts</TableHead>
                  <TableHead className="text-right">Eligible Utilization</TableHead>
                  <TableHead className="text-right">Restricted Unspent</TableHead>
                  <TableHead className="text-right">Utilization %</TableHead>
                  <TableHead className="text-right">Legacy Review</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredGrantRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-6 text-xs text-muted-foreground">
                      No institutions match the current filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredGrantRows.map((row) => (
                    <TableRow key={row.branchId}>
                      <TableCell className="font-semibold text-xs">{row.branchName}</TableCell>
                      <TableCell><ReadinessBadge status={row.readinessStatus} /></TableCell>
                      <TableCell className="text-right text-xs font-mono">{row.grantCount}</TableCell>
                      <TableCell className="text-right text-xs font-mono">{inr.format(row.sanctionedAmount)}</TableCell>
                      <TableCell className="text-right text-xs font-mono">{inr.format(row.verifiedReceivedAmount)}</TableCell>
                      <TableCell className="text-right text-xs font-mono">{inr.format(row.postedEligibleUtilization)}</TableCell>
                      <TableCell className="text-right text-xs font-mono">
                        {inr.format(row.restrictedUnspentBalance)}
                      </TableCell>
                      <TableCell className="text-right text-xs font-mono">
                        {row.utilizationPercent === null ? 'N/A' : `${row.utilizationPercent}%`}
                      </TableCell>
                      <TableCell className="text-right text-xs font-mono">
                        {row.legacyUnresolvedCount > 0 ? `${row.legacyUnresolvedCount} (${inr.format(row.legacyUnresolvedAmount)})` : '0'}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
