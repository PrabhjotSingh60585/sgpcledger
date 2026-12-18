'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { resolvePortalId } from '@/lib/portal-registry';
import { resolveBranchKeys } from '@/lib/branch-alias-resolver';
import { isActiveTransportStudent, sumActualTransportFeeReceipts } from '@/lib/transport/transport-financial-engine';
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
      {status === 'Verified' ? 'Source available' : status}
    </Badge>
  );
}

export interface AdminItgControlCentresProps {
  initialDomain?: 'inventory' | 'transport' | 'grant';
  fixedDomain?: boolean;
}

type AssetDomain = 'inventory' | 'transport';

function RegisterRecords({ domain, register, rows }: {
  domain: AssetDomain;
  register: string;
  rows: { branchId: string; branchName: string }[];
}) {
  const data = useData();
  const { isDateInSelectedFinancialYear: inYear } = useFinancialYear();
  const definition = ADMIN_ITG_REGISTER_CATALOG[domain].find(item => item.id === register);
  if (!definition) return <p role="alert">Choose a valid register below.</p>;

  // Join only to institutions already included in the filtered matrix.
  const names = new Map<string, string>();
  for (const row of rows) {
    const keys = resolveBranchKeys(row.branchId, { branches: data.branches });
    for (const key of keys) names.set(key, row.branchName);
  }
  const records: { branchId: string; id: string; description: string; period: string }[] = [];
  function add(source: { id: string; branchId: string }, description: string, date?: string) {
    if (!names.has(source.branchId) || (date !== undefined && !inYear(date))) return;
    records.push({ id: source.id, branchId: source.branchId, description, period: date || 'Current' });
  }
  let available = true;
  switch (definition.id) {
    case 'stock':
      for (const item of [...data.stockItems, ...data.storeItems]) add(item, `${item.name} · ${item.quantity} ${item.unit}`);
      break;
    case 'purchase_receipt':
    case 'material_issue':
      for (const item of [...data.stockLedgerEntries, ...data.storeLedgerEntries]) {
        if (register === 'purchase_receipt' ? item.type === 'in' && ['purchase_order', 'bill', 'expense'].includes(item.sourceType || '') : item.type === 'out') {
          add(item, `${item.itemId} · ${item.quantity} · ${item.sourceRef || item.sourceId || 'No source reference'}`, item.date);
        }
      }
      break;
    case 'fixed_asset':
    case 'room_wise':
    case 'depreciation':
    case 'warranty_amc':
    case 'condemnation_disposal':
      for (const asset of data.fixedAssets) {
        const label = `${asset.assetTag} · ${asset.name}`;
        if (register === 'warranty_amc') {
          if (asset.warrantyExpiryDate) add(asset, label + ' · warranty expires ' + asset.warrantyExpiryDate);
        } else if (register === 'condemnation_disposal') {
          if (asset.disposalDate) add(asset, label + ' · ' + asset.status, asset.disposalDate);
        } else if (register === 'depreciation') {
          add(asset, `${label} · ${asset.depreciationMethod} · ${asset.usefulLifeYears} years`);
        } else add(asset, `${label} · ${asset.location} · ${asset.status}`);
      }
      break;
    case 'repair_maintenance':
    case 'outward_challan':
    case 'inward_challan':
      for (const asset of data.fixedAssets) for (const log of asset.maintenanceRecords || []) {
        if (register === 'outward_challan' && log.repairStatus !== 'Outward for Repair') continue;
        if (register === 'inward_challan' && log.repairStatus !== 'Inward Completed') continue;
        add({ id: log.id, branchId: asset.branchId }, `${asset.assetTag} · ${log.type} · ${log.repairStatus || log.invoiceNumber || 'No reference'}`, log.date);
      }
      break;
    case 'daily_trip':
      for (const route of data.transportRoutes) add(route, `Route assignment · ${route.routeName} · ${route.vehicleRegistration || 'Unassigned'}`);
      break;
    case 'private_van':
    case 'vehicle_document':
    case 'driver_duty':
      for (const vehicle of data.vehicles) {
        if (register === 'private_van' && vehicle.ownershipType !== 'Private Van') continue;
        const detail = register === 'driver_duty' ? (vehicle.driverName || 'Unassigned')
          : `Insurance expiry ${vehicle.insuranceExpiry || 'unknown'} · fitness expiry ${vehicle.fitnessExpiry || 'unknown'}`;
        add(vehicle, `${vehicle.registrationNumber} · ${vehicle.status} · ${detail}`);
      }
      break;
    case 'fuel':
      for (const log of data.fuelLogs) add(log, `${log.vehicleId} · ${log.quantityLiters} L · ${inr.format(log.totalCost)}`, log.date);
      break;
    case 'tyre':
    case 'maintenance':
      for (const log of data.vehicleMaintenances) {
        if (register === 'tyre' && log.serviceType !== 'Tire Replacement') continue;
        add(log, `${log.vehicleId} · ${log.serviceType} · ${log.status} · ${inr.format(log.cost)}`, log.serviceDate);
      }
      break;
    case 'student_transport':
      for (const student of data.students.filter(isActiveTransportStudent)) add(student, 'Transport enrolment');
      break;
    case 'transport_fee':
      for (const receipt of data.studentReceipts) {
        const amount = sumActualTransportFeeReceipts([receipt]);
        if (amount > 0) add(receipt, `${receipt.receiptNo} · ${inr.format(amount)}`, receipt.receiptDate || receipt.receivedOn || receipt.transactionDate);
      }
      break;
    default:
      available = false;
  }
  return (
    <section aria-live="polite" className="rounded-xl border p-4 space-y-2">
      <h3 className="font-semibold">{definition.title} · {definition.punjabiTitle}</h3>
      <p className="text-xs text-muted-foreground">Read-only source records. Current assignments and master records are snapshots. Transactions use the selected financial year. Coverage may be partial.</p>
      {!available ? <p>No shared source is available for this register.</p>
        : data.isLoading ? <p>Loading records…</p>
        : !records.length ? <p>No matching records available for this scope.</p>
        : <div className="max-h-80 overflow-auto">
          <Table>
            <TableHeader><TableRow>{['Institution', 'Period', 'Source ID', 'Details'].map(label => <TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{records.map((record, index) => (
              <TableRow key={record.branchId + '/' + record.id + '/' + index}>
                <TableCell>{names.get(record.branchId)}</TableCell><TableCell>{record.period}</TableCell>
                <TableCell>{record.id}</TableCell><TableCell>{record.description}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </div>}
    </section>
  );
}

export function AssetPortal({ domain, children }: { domain: AssetDomain; children: React.ReactNode }) {
  const { currentUserRole, currentUserProfile, isProfileLoading } = useData();
  const portal = resolvePortalId(currentUserRole, currentUserProfile?.role);
  if (isProfileLoading || !portal) return <p role="status">Checking access…</p>;
  return portal === 'auditor' ? <AdminItgControlCentres fixedDomain initialDomain={domain} /> : children;
}

export function AdminItgControlCentres({ initialDomain = 'inventory', fixedDomain = false }: AdminItgControlCentresProps) {
  const data = useData();
  const { selectedFinancialYear, isDateInSelectedFinancialYear: inYear } = useFinancialYear();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [domain, setDomain] = React.useState<'inventory' | 'transport' | 'grant'>(initialDomain);
  const globalBranchId = String(data.currentBranchId || '').trim();
  const normalizedGlobalBranch = globalBranchId && globalBranchId !== 'central' && globalBranchId !== 'ALL' ? globalBranchId : 'ALL';
  const [localBranch, setLocalBranch] = React.useState<string>('ALL');
  const selectedBranchId = !fixedDomain && normalizedGlobalBranch === 'ALL' ? localBranch : normalizedGlobalBranch;
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [localIssues, setLocalIssues] = React.useState(false);
  const issueOnly = fixedDomain ? params.get('issues') === '1' : localIssues;
  function toggleIssues() {
    if (!fixedDomain) return setLocalIssues(value => !value);
    const next = new URLSearchParams(params.toString());
    if (issueOnly) next.delete('issues');
    else next.set('issues', '1');
    router.push(pathname + '?' + next.toString(), { scroll: false });
  }

  React.useEffect(() => {
    setDomain(initialDomain);
  }, [initialDomain]);

  React.useEffect(() => {
    setLocalBranch('ALL');
  }, [normalizedGlobalBranch, data.currentUser?.uid]);

  const matrix = domain === 'transport' ? 'fleet-matrix' : 'matrix';
  const register = params.get('register');
  const activeTab = params.get('tab') === 'registers' || register ? 'registers' : matrix;
  function destination(tab: string, registerId?: string) {
    const next = new URLSearchParams(params.toString());
    next.set('tab', tab);
    if (registerId) next.set('register', registerId);
    else next.delete('register');
    return pathname + '?' + next.toString();
  }
  const navigation = fixedDomain ? {
    value: activeTab,
    onValueChange: (tab: string) => router.push(destination(tab), { scroll: false }),
  } : {};

  const branches = React.useMemo(() => data.branches || [], [data.branches]);
  const rawData = data as unknown as Record<string, unknown>;

  const invSummary = React.useMemo(
    () =>
      buildAdminInventoryGovernanceSummary({
        branches,
        storeItems: [...data.storeItems, ...data.stockItems.map(item => ({ ...item, storeId: '' }))],
        fixedAssets: data.fixedAssets.map(asset => ({ ...asset, acquisitionCost: asset.purchaseCost })),
        purchaseOrders: data.purchaseOrders.filter(po => inYear(po.createdAt)),
        selectedBranchId,
      }),
    [branches, data.storeItems, data.stockItems, data.fixedAssets, data.purchaseOrders, selectedBranchId, inYear]
  );

  const trpSummary = React.useMemo(
    () =>
      buildAdminTransportGovernanceSummary({
        branches,
        vehicles: data.vehicles.map(vehicle => ({ ...vehicle, status: vehicle.status === 'Active' ? 'active' : 'off-road' })),
        routes: data.transportRoutes,
        fuelEntries: data.fuelLogs.filter(log => inYear(log.date)).map(log => ({ ...log, amount: log.totalCost })),
        students: (data.students || []) as unknown as Array<Record<string, unknown>>,
        receipts: data.studentReceipts.filter(receipt => inYear(receipt.receiptDate || receipt.receivedOn || receipt.transactionDate)),
        expenses: data.expenses.filter(expense => inYear(expense.date) && /fleet|transport|vehicle|bus|van\b/i.test(expense.category || '')),
        selectedBranchId,
      }),
    [branches, data.vehicles, data.transportRoutes, data.fuelLogs, data.students, data.studentReceipts, data.expenses, selectedBranchId, inYear]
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
          {!fixedDomain && <div className="flex flex-wrap items-center gap-2">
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
          </div>}

          <div className="flex flex-wrap items-center gap-2">
            {!fixedDomain && normalizedGlobalBranch === 'ALL' && <Select value={selectedBranchId} onValueChange={setLocalBranch}>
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
            </Select>}

            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                aria-label="Search institution"
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search institution..."
                className="pl-8 h-9 w-[180px] text-xs"
              />
            </div>

            <Button
              type="button"
              size="sm"
              variant={issueOnly ? 'destructive' : 'outline'}
              aria-pressed={issueOnly}
              onClick={toggleIssues}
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
            <strong>All authorized institutions</strong> · Read-only aggregate. Use the institution filter to inspect one branch. Missing records are marked <em>Unknown/Incomplete</em>.
          </span>
        </div>
      )}

      {/* 1. CENTRAL INVENTORY CONTROL CENTRE */}
      {domain === 'inventory' && (
        <Tabs defaultValue="matrix" {...navigation} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TabsList className="flex-wrap h-auto">
              <TabsTrigger value="matrix">Institution Stock Matrix</TabsTrigger>
              <TabsTrigger value="registers">18 Inventory Registers</TabsTrigger>
            </TabsList>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">
                Reporting: {invSummary.reportingCount} / {invSummary.expectedCount} Institutions
              </Badge>
              {!fixedDomain && <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/inventory">
                  Open Inventory Control Centre <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </Link>
              </Button>}
            </div>
          </div>

          <TabsContent value="matrix">
            <Card className="rounded-2xl border shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-black">Central Inventory &amp; Fixed Asset Matrix</CardTitle>
                <CardDescription className="text-xs">
                  Current store and stock items are grouped by unit. Acquisition costs use the fixed asset register.
                  Pending receipts use purchase order status for the selected year. A dash means no matching evidence.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Institution</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Stock by Unit</TableHead>
                      <TableHead className="text-right">Asset acquisition cost</TableHead>
                      <TableHead className="text-right">Pending GRNs</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredInvRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-6 text-xs text-muted-foreground">
                          {data.isLoading ? 'Loading records…' : 'No institutions match the current filter.'}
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
                          <TableCell className="text-right text-xs font-mono">{row.fixedAssetAcquisitionCost ? inr.format(row.fixedAssetAcquisitionCost) : '—'}</TableCell>
                          <TableCell className="text-right text-xs font-mono">{row.unverifiedReceiptsCount || '—'}</TableCell>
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
                  Choose a register to inspect available inventory records.
                </CardDescription>
              </CardHeader>
              {fixedDomain && register && <RegisterRecords domain="inventory" register={register} rows={filteredInvRows} />}
              <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {ADMIN_ITG_REGISTER_CATALOG.inventory.map((reg) => (
                  <Link
                    key={reg.id}
                    href={fixedDomain ? destination('registers', reg.id) : `/dashboard/inventory?tab=registers&register=${reg.id}`}
                    aria-current={register === reg.id ? 'page' : undefined}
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
        <Tabs defaultValue="fleet-matrix" {...navigation} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TabsList className="flex-wrap h-auto">
              <TabsTrigger value="fleet-matrix">Fleet &amp; Financial Matrix</TabsTrigger>
              <TabsTrigger value="registers">13 Transport Registers</TabsTrigger>
            </TabsList>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">
                Reporting: {trpSummary.reportingCount} / {trpSummary.expectedCount} Institutions
              </Badge>
              {!fixedDomain && <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/fleet">
                  Open Fleet Workspace <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </Link>
              </Button>}
            </div>
          </div>

          <TabsContent value="fleet-matrix">
            <Card className="rounded-2xl border shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-black">Central Transport Fleet &amp; Financial Matrix</CardTitle>
                <CardDescription className="text-xs">
                  Current vehicle, route and enrolment records. Transport fee allocations and fuel logs use the selected year.
                  A dash means no matching evidence. Totals may be partial.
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
                      <TableHead className="text-right">Fuel (L)</TableHead>
                      <TableHead className="text-right">Active routes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTrpRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-6 text-xs text-muted-foreground">
                          {data.isLoading ? 'Loading records…' : 'No institutions match the current filter.'}
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredTrpRows.map((row) => (
                        <TableRow key={row.branchId}>
                          <TableCell className="font-semibold text-xs">{row.branchName}</TableCell>
                          <TableCell><ReadinessBadge status={row.readinessStatus} /></TableCell>
                          <TableCell className="text-right text-xs font-mono">
                            {row.activeVehicles + row.offRoadVehicles ? `${row.activeVehicles} / ${row.offRoadVehicles}` : '—'}
                          </TableCell>
                          <TableCell className="text-right text-xs font-mono">{row.allocatedStudents || '—'}</TableCell>
                          <TableCell className="text-right text-xs font-mono">{row.actualFeeReceived ? inr.format(row.actualFeeReceived) : '—'}</TableCell>
                          <TableCell className="text-right text-xs font-mono">{row.fuelLiters || '—'}</TableCell>
                          <TableCell className="text-right text-xs font-mono">{row.activeRoutes || '—'}</TableCell>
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
                  Choose a register to inspect available transport records.
                </CardDescription>
              </CardHeader>
              {fixedDomain && register && <RegisterRecords domain="transport" register={register} rows={filteredTrpRows} />}
              <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {ADMIN_ITG_REGISTER_CATALOG.transport.map((reg) => (
                  <Link
                    key={reg.id}
                    href={fixedDomain ? destination('registers', reg.id) : `/dashboard/fleet?tab=registers&register=${reg.id}`}
                    aria-current={register === reg.id ? 'page' : undefined}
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
