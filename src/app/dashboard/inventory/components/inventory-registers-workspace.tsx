'use client';

import * as React from 'react';
import { useMemo, useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { useDesktopCommandHandlers } from '@/lib/desktop-command-engine';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  BookOpen,
  Calculator,
  Download,
  Printer,
  QrCode,
  Search,
  ClipboardCheck,
  Plus,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import {
  INVENTORY_18_REGISTERS,
  type InventoryRegisterId,
} from '@/lib/inventory/inventory-register-service';
import {
  groupStockByUnit,
  calculatePeriodDepreciationSchedule,
  calculateReorderPoint,
  evaluateBlindStockCount,
  validateStockMovement,
  autoBuildReorderSuggestions,
  classifyWarrantyStatus,
  summarizeAssetDepreciation,
  type StockMovementEntry,
  type StockMovementType,
} from '@/lib/inventory/inventory-v3-engine';
import { useToast } from '@/hooks/use-toast';

interface VerificationSessionRecord {
  id: string;
  date: string;
  branchId: string;
  itemsCounted: number;
  matched: number;
  shortages: number;
  excesses: number;
  certifiedBy: string;
}

const MOVEMENT_REGISTERS: InventoryRegisterId[] = [
  'material_issue',
  'material_return',
  'stock_transfer',
  'stock_adjustment',
  'outward_challan',
  'inward_challan',
  'repair_maintenance',
];

const ASSET_REGISTERS: InventoryRegisterId[] = [
  'fixed_asset',
  'dead_stock',
  'departmental_asset',
  'room_wise',
  'depreciation',
  'warranty_amc',
  'condemnation_disposal',
];

function csvCell(val: unknown): string {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function InventoryRegistersWorkspace() {
  const {
    fixedAssets = [],
    stockItems = [],
    storeItems = [],
    purchaseOrders = [],
    bills = [],
    currentBranchId,
  } = useData();
  const db = useFirestore();
  const { toast } = useToast();

  const branchId = currentBranchId || 'DEFAULT';
  const canUseFirestore = Boolean(db && branchId && branchId !== 'DEFAULT' && branchId !== 'ALL');
  const localStorageKey = `sgpc_inventory_registers_${branchId}`;

  const searchParams = useSearchParams();
  const [activeRegister, setActiveRegister] = useState<InventoryRegisterId>('stock');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTool, setSelectedTool] = useState<'registers' | 'depreciation' | 'reorder' | 'verification'>('registers');

  useEffect(() => {
    const regParam = searchParams?.get('register') as InventoryRegisterId | null;
    if (regParam && INVENTORY_18_REGISTERS.some((r) => r.id === regParam)) {
      setActiveRegister(regParam);
      setSelectedTool('registers');
    }
    const toolParam = searchParams?.get('tool');
    if (toolParam && ['registers', 'depreciation', 'reorder', 'verification'].includes(toolParam)) {
      setSelectedTool(toolParam as any);
    }
  }, [searchParams]);

  useDesktopCommandHandlers(
    {
      op6: () => setSelectedTool('registers'),
      op7: () => setSelectedTool('depreciation'),
      op9: () => setSelectedTool('verification'),
    },
    []
  );

  // Persisted stock movements & verification sessions
  const [movements, setMovements] = useState<StockMovementEntry[]>([]);
  const [verifications, setVerifications] = useState<VerificationSessionRecord[]>([]);

  // Quick-add movement form
  const [movDate, setMovDate] = useState(new Date().toISOString().slice(0, 10));
  const [movItemId, setMovItemId] = useState('');
  const [movItemName, setMovItemName] = useState('');
  const [movUnit, setMovUnit] = useState('Pcs');
  const [movQty, setMovQty] = useState(1);
  const [movParty, setMovParty] = useState('');
  const [movRef, setMovRef] = useState('');
  const [movCost, setMovCost] = useState(0);

  // Depreciation calculator state
  const [depMethod, setDepMethod] = useState<'straight_line' | 'wdv'>('straight_line');
  const [depCost, setDepCost] = useState(100000);
  const [depResidual, setDepResidual] = useState(10000);
  const [depYears, setDepYears] = useState(5);
  const [depStartYear, setDepStartYear] = useState(2026);

  // Reorder calculator state
  const [avgDaily, setAvgDaily] = useState(5);
  const [leadDays, setLeadDays] = useState(7);
  const [safetyStock, setSafetyStock] = useState(15);
  const [currentStock, setCurrentStock] = useState(30);

  // Blind count state
  const [blindCounts, setBlindCounts] = useState<Record<string, number>>({});

  // Sync movements & verification sessions from Firestore (or localStorage fallback)
  useEffect(() => {
    if (!canUseFirestore || !db) {
      try {
        const raw = localStorage.getItem(localStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed.movements)) setMovements(parsed.movements);
          if (Array.isArray(parsed.verifications)) setVerifications(parsed.verifications);
        }
      } catch {
        // Ignore corrupt local cache
      }
      return;
    }

    const unsubs: Array<() => void> = [];
    unsubs.push(
      onSnapshot(
        collection(db, 'branch_inventory_store', branchId, 'movements'),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as StockMovementEntry);
          list.sort((a, b) => b.date.localeCompare(a.date));
          setMovements(list);
        },
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        collection(db, 'branch_inventory_store', branchId, 'verifications'),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as VerificationSessionRecord);
          list.sort((a, b) => b.date.localeCompare(a.date));
          setVerifications(list);
        },
        () => {}
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [canUseFirestore, db, branchId, localStorageKey]);

  useEffect(() => {
    if (canUseFirestore) return;
    try {
      localStorage.setItem(localStorageKey, JSON.stringify({ movements, verifications }));
    } catch {
      // Ignore quota errors
    }
  }, [canUseFirestore, localStorageKey, movements, verifications]);

  const persistSubDoc = useCallback(
    async (subcol: string, id: string, payload: Record<string, any>) => {
      if (!canUseFirestore || !db) return;
      try {
        await setDoc(doc(db, 'branch_inventory_store', branchId, subcol, id), payload, {
          merge: true,
        });
      } catch {
        // Local state already updated
      }
    },
    [canUseFirestore, db, branchId]
  );

  const allStock = useMemo(() => [...stockItems, ...storeItems], [stockItems, storeItems]);
  const stockByUnit = useMemo(() => groupStockByUnit(allStock as any[]), [allStock]);

  const reorderSuggestions = useMemo(
    () => autoBuildReorderSuggestions({ items: allStock as any[] }),
    [allStock]
  );
  const lowStockCount = useMemo(
    () => reorderSuggestions.filter((r) => r.severity !== 'Healthy').length,
    [reorderSuggestions]
  );

  const expiringWarrantyCount = useMemo(
    () =>
      fixedAssets.filter((a: any) => {
        const st = classifyWarrantyStatus(a.warrantyExpiry || a.amcExpiry);
        return st === 'Expired' || st === 'Expiring Soon';
      }).length,
    [fixedAssets]
  );

  const portfolioDep = useMemo(
    () =>
      summarizeAssetDepreciation({
        assets: fixedAssets as any[],
        method: depMethod,
        startFinancialYearStart: depStartYear,
      }),
    [fixedAssets, depMethod, depStartYear]
  );

  const depResult = useMemo(
    () =>
      calculatePeriodDepreciationSchedule({
        method: depMethod,
        acquisitionCost: depCost,
        residualValue: depResidual,
        usefulLifeYears: depYears,
        startFinancialYearStart: depStartYear,
      }),
    [depMethod, depCost, depResidual, depYears, depStartYear]
  );

  const reorderResult = useMemo(
    () =>
      calculateReorderPoint({
        averageDailyConsumption: avgDaily,
        leadTimeDays: leadDays,
        safetyStock,
        currentAvailableStock: currentStock,
      }),
    [avgDaily, leadDays, safetyStock, currentStock]
  );

  const q = searchQuery.trim().toLowerCase();

  const filteredAssets = useMemo(
    () =>
      fixedAssets.filter((a: any) => {
        if (
          activeRegister === 'condemnation_disposal' &&
          q === '' &&
          !['Condemned', 'Disposed', 'Unserviceable', 'Scrapped'].includes(a.status)
        ) {
          return true; // Show all assets when none are formally condemned yet
        }
        return (
          !q ||
          String(a.name || a.assetName || '').toLowerCase().includes(q) ||
          String(a.assetTag || a.id || '').toLowerCase().includes(q) ||
          String(a.location || a.room || a.department || '').toLowerCase().includes(q)
        );
      }),
    [fixedAssets, activeRegister, q]
  );

  const filteredStock = useMemo(
    () =>
      allStock.filter(
        (s: any) =>
          !q ||
          String(s.name || s.itemName || '').toLowerCase().includes(q) ||
          String(s.category || '').toLowerCase().includes(q)
      ),
    [allStock, q]
  );

  const filteredPurchases = useMemo(
    () =>
      [...purchaseOrders, ...bills].filter(
        (d: any) =>
          !q ||
          String(d.billNumber || d.id || '').toLowerCase().includes(q) ||
          String(d.purpose || d.vendorName || d.description || '').toLowerCase().includes(q)
      ),
    [purchaseOrders, bills, q]
  );

  const filteredMovements = useMemo(
    () =>
      movements
        .filter((m) => m.type === (activeRegister as StockMovementType))
        .filter(
          (m) =>
            !q ||
            m.itemName.toLowerCase().includes(q) ||
            m.departmentOrParty.toLowerCase().includes(q) ||
            m.serialNumber.toLowerCase().includes(q)
        ),
    [movements, activeRegister, q]
  );

  const handleSelectMovementItem = (id: string) => {
    setMovItemId(id);
    const found = (allStock as any[]).find((s) => s.id === id) || (fixedAssets as any[]).find((a) => a.id === id);
    if (found) {
      setMovItemName(found.name || found.itemName || found.assetName || id);
      setMovUnit(found.unit || 'Pcs');
    }
  };

  const handleAddMovement = async () => {
    const movType = activeRegister as StockMovementType;
    const itemName = movItemName.trim() || 'Inventory Item';
    const matchedStock = (allStock as any[]).find((s) => s.id === movItemId);
    const availableStock = matchedStock ? Number(matchedStock.quantity || 0) : 999999;

    const validation = validateStockMovement({
      type: movType,
      quantity: Number(movQty),
      availableStock,
      itemName,
    });

    if (!validation.valid) {
      toast({
        variant: 'destructive',
        title: 'Movement Validation Failed',
        description: validation.error,
      });
      return;
    }

    const prefix = movType.slice(0, 3).toUpperCase();
    const rec: StockMovementEntry = {
      id: `MOV-${Date.now()}`,
      serialNumber: `${prefix}-${movDate.slice(0, 4)}-${String(movements.length + 1).padStart(4, '0')}`,
      branchId,
      type: movType,
      date: movDate,
      itemId: movItemId || 'MANUAL',
      itemName,
      unit: movUnit || 'Pcs',
      quantity: Number(movQty),
      departmentOrParty: movParty.trim() || 'General Store',
      referenceNo: movRef.trim() || undefined,
      cost: Number(movCost || 0) > 0 ? Number(movCost) : undefined,
      status: 'Recorded',
      createdAt: new Date().toISOString(),
      createdBy: 'Store In-charge',
    };

    setMovements((prev) => [rec, ...prev]);
    await persistSubDoc('movements', rec.id, rec);
    setMovParty('');
    setMovRef('');
    setMovCost(0);
    toast({
      title: 'Register Entry Recorded',
      description: `${rec.serialNumber} · ${rec.quantity} ${rec.unit} ${rec.itemName}`,
    });
  };

  const handleSubmitVerification = async () => {
    const lines = (allStock as any[])
      .slice(0, 50)
      .filter((s) => blindCounts[s.id] !== undefined)
      .map((s) => ({
        itemId: s.id,
        itemName: s.name || s.itemName || s.id,
        expectedQty: Number(s.quantity || 0),
        countedQty: Number(blindCounts[s.id]),
      }));

    if (lines.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No Counts Entered',
        description: 'Enter at least one physical count before saving.',
      });
      return;
    }

    const evaluated = evaluateBlindStockCount(lines);
    const rec: VerificationSessionRecord = {
      id: `PV-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      branchId,
      itemsCounted: evaluated.length,
      matched: evaluated.filter((e) => e.status === 'Matched').length,
      shortages: evaluated.filter((e) => e.status === 'Shortage').length,
      excesses: evaluated.filter((e) => e.status === 'Excess').length,
      certifiedBy: 'Verification Officer',
    };

    setVerifications((prev) => [rec, ...prev]);
    await persistSubDoc('verifications', rec.id, rec);
    toast({
      title: 'Physical Verification Saved',
      description: `${rec.matched} matched · ${rec.shortages} shortage(s) · ${rec.excesses} excess(es).`,
    });
  };

  const activeMeta = INVENTORY_18_REGISTERS.find((r) => r.id === activeRegister);

  const handleExportCsv = () => {
    let lines: string[] = [];
    if (MOVEMENT_REGISTERS.includes(activeRegister)) {
      lines = [
        'Serial,Date,Type,Item,Qty,Unit,Department/Party,Reference,Cost,Status',
        ...filteredMovements.map((m) =>
          [
            csvCell(m.serialNumber),
            csvCell(m.date),
            csvCell(m.type),
            csvCell(m.itemName),
            m.quantity,
            csvCell(m.unit),
            csvCell(m.departmentOrParty),
            csvCell(m.referenceNo || ''),
            m.cost || 0,
            csvCell(m.status),
          ].join(',')
        ),
      ];
    } else if (activeRegister === 'purchase_receipt') {
      lines = [
        'Ref,Date,Purpose/Vendor,Amount,Status',
        ...filteredPurchases.map((d: any) =>
          [
            csvCell(d.billNumber || d.id),
            csvCell(d.date || d.billDate || ''),
            csvCell(d.purpose || d.vendorName || d.description || ''),
            Number(d.totalAmount || d.amount || d.purchaseDetails?.totalBillAmount || 0),
            csvCell(d.status || 'Recorded'),
          ].join(',')
        ),
      ];
    } else if (activeRegister === 'depreciation') {
      lines = [
        'AssetID,Name,PurchaseCost,FirstYearDepreciation,NetBookValueAfterYear',
        ...filteredAssets.map((a: any) => {
          const cost = Number(a.purchaseCost || a.cost || 0);
          const dep = calculatePeriodDepreciationSchedule({
            method: depMethod,
            acquisitionCost: cost,
            residualValue: Math.round(cost * 0.1),
            usefulLifeYears: Number(a.usefulLifeYears || 5),
            startFinancialYearStart: depStartYear,
          });
          const yr1 = dep.schedule[0];
          return [
            csvCell(a.assetTag || a.id),
            csvCell(a.name || a.assetName || ''),
            cost,
            yr1?.depreciationAmount ?? 0,
            yr1?.closingValue ?? cost,
          ].join(',');
        }),
      ];
    } else if (activeRegister === 'warranty_amc') {
      lines = [
        'AssetID,Name,ExpiryDate,Status',
        ...filteredAssets.map((a: any) => {
          const exp = a.warrantyExpiry || a.amcExpiry || '';
          return [
            csvCell(a.assetTag || a.id),
            csvCell(a.name || a.assetName || ''),
            csvCell(exp || 'Not Recorded'),
            csvCell(classifyWarrantyStatus(exp)),
          ].join(',');
        }),
      ];
    } else if (activeRegister === 'physical_verification') {
      lines = [
        'SessionID,Date,ItemsCounted,Matched,Shortages,Excesses,CertifiedBy',
        ...verifications.map((v) =>
          [
            csvCell(v.id),
            csvCell(v.date),
            v.itemsCounted,
            v.matched,
            v.shortages,
            v.excesses,
            csvCell(v.certifiedBy),
          ].join(',')
        ),
      ];
    } else if (ASSET_REGISTERS.includes(activeRegister)) {
      lines = [
        'AssetID,Name,Category,Department/Location,PurchaseCost,Status',
        ...filteredAssets.map((a: any) =>
          [
            csvCell(a.assetTag || a.id),
            csvCell(a.name || a.assetName || ''),
            csvCell(a.category || ''),
            csvCell(a.location || a.room || a.department || ''),
            Number(a.purchaseCost || a.cost || 0),
            csvCell(a.status || 'Active'),
          ].join(',')
        ),
      ];
    } else {
      lines = [
        'ItemID,Name,Category,Quantity,Unit,ReorderLevel',
        ...filteredStock.map((s: any) =>
          [
            csvCell(s.id),
            csvCell(s.name || s.itemName || ''),
            csvCell(s.category || 'General'),
            Number(s.quantity || 0),
            csvCell(s.unit || 'Pcs'),
            Number(s.reorderLevel ?? s.minStockLevel ?? 0),
          ].join(',')
        ),
      ];
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sgpc-inventory-${activeRegister}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Live Inventory KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="rounded-lg border bg-white p-2.5 text-xs">
          <div className="text-slate-500">Stock Items</div>
          <div className="text-lg font-bold">{allStock.length}</div>
        </div>
        <div className="rounded-lg border bg-white p-2.5 text-xs">
          <div className="text-slate-500">Fixed Assets</div>
          <div className="text-lg font-bold">{fixedAssets.length}</div>
        </div>
        <div className="rounded-lg border bg-amber-50 border-amber-200 p-2.5 text-xs">
          <div className="text-amber-700 flex items-center gap-1">
            <AlertTriangle className="h-3 w-3" /> Reorder Alerts
          </div>
          <div className="text-lg font-bold text-amber-800">{lowStockCount}</div>
        </div>
        <div className="rounded-lg border bg-white p-2.5 text-xs">
          <div className="text-slate-500">Movements Logged</div>
          <div className="text-lg font-bold text-indigo-700">{movements.length}</div>
        </div>
        <div className="rounded-lg border bg-rose-50 border-rose-200 p-2.5 text-xs">
          <div className="text-rose-700">Warranty / AMC Due</div>
          <div className="text-lg font-bold text-rose-800">{expiringWarrantyCount}</div>
        </div>
      </div>

      {/* Mixed-Unit Stock Totals + Tool Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-slate-50 p-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-800">Stock by Measurement Unit:</span>
          {stockByUnit.length === 0 ? (
            <Badge variant="outline">No stock items</Badge>
          ) : (
            stockByUnit.map((u) => (
              <Badge key={u.unit} variant="secondary">
                {u.totalQuantity.toLocaleString('en-IN')} {u.unit} ({u.itemCount} items)
              </Badge>
            ))
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant={selectedTool === 'registers' ? 'default' : 'outline'}
            className="h-7 text-xs"
            onClick={() => setSelectedTool('registers')}
          >
            <BookOpen className="h-3.5 w-3.5 mr-1" /> 18 Digital Registers
          </Button>
          <Button
            size="sm"
            variant={selectedTool === 'depreciation' ? 'default' : 'outline'}
            className="h-7 text-xs"
            onClick={() => setSelectedTool('depreciation')}
          >
            <Calculator className="h-3.5 w-3.5 mr-1" /> Depreciation 3.0
          </Button>
          <Button
            size="sm"
            variant={selectedTool === 'reorder' ? 'default' : 'outline'}
            className="h-7 text-xs"
            onClick={() => setSelectedTool('reorder')}
          >
            <Calculator className="h-3.5 w-3.5 mr-1" /> Reorder Alerts ({lowStockCount})
          </Button>
          <Button
            size="sm"
            variant={selectedTool === 'verification' ? 'default' : 'outline'}
            className="h-7 text-xs"
            onClick={() => setSelectedTool('verification')}
          >
            <ClipboardCheck className="h-3.5 w-3.5 mr-1" /> Blind Count Audit
          </Button>
        </div>
      </div>

      {selectedTool === 'registers' && (
        <>
          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">All 18 Institutional Inventory Registers</CardTitle>
                  <CardDescription>
                    Shared authoritative Stock, Fixed Asset, Purchase, Challan &amp; Verification views
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" className="h-8 text-xs" onClick={handleExportCsv}>
                    <Download className="h-3.5 w-3.5 mr-1" /> Export CSV
                  </Button>
                  <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => window.print()}>
                    <Printer className="h-3.5 w-3.5 mr-1" /> Print
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-1.5">
              {INVENTORY_18_REGISTERS.map((reg) => (
                <Button
                  key={reg.id}
                  size="sm"
                  variant={activeRegister === reg.id ? 'default' : 'outline'}
                  className="h-7 text-xs"
                  onClick={() => setActiveRegister(reg.id)}
                >
                  {reg.number}. {reg.title}
                </Button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    {activeMeta?.number}. {activeMeta?.title} ·{' '}
                    <span className="text-slate-500">{activeMeta?.punjabiTitle}</span>
                  </CardTitle>
                  <CardDescription>{activeMeta?.description}</CardDescription>
                </div>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search register..."
                    className="h-8 w-52 pl-8 text-xs"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Movement Registers (Issue, Return, Transfer, Adjustment, Challans, Repairs) */}
              {MOVEMENT_REGISTERS.includes(activeRegister) ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 p-3 rounded-lg border bg-slate-50">
                    <div>
                      <Label className="text-[11px]">Date</Label>
                      <Input type="date" value={movDate} onChange={(e) => setMovDate(e.target.value)} className="h-8 text-xs" />
                    </div>
                    <div>
                      <Label className="text-[11px]">Pick Item/Asset</Label>
                      <select
                        value={movItemId}
                        onChange={(e) => handleSelectMovementItem(e.target.value)}
                        className="h-8 w-full rounded-md border px-2 text-xs bg-white"
                      >
                        <option value="">Manual entry...</option>
                        {(activeRegister === 'repair_maintenance' ? fixedAssets : allStock)
                          .slice(0, 80)
                          .map((it: any) => (
                            <option key={it.id} value={it.id}>
                              {it.name || it.itemName || it.assetName || it.id}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-[11px]">Item Name</Label>
                      <Input value={movItemName} onChange={(e) => setMovItemName(e.target.value)} placeholder="Item name" className="h-8 text-xs" />
                    </div>
                    <div>
                      <Label className="text-[11px]">Qty / Unit</Label>
                      <div className="flex gap-1">
                        <Input type="number" value={movQty} onChange={(e) => setMovQty(Number(e.target.value))} className="h-8 text-xs" />
                        <Input value={movUnit} onChange={(e) => setMovUnit(e.target.value)} className="h-8 w-14 text-xs" />
                      </div>
                    </div>
                    <div>
                      <Label className="text-[11px]">Dept / Party</Label>
                      <Input value={movParty} onChange={(e) => setMovParty(e.target.value)} placeholder="Department / Vendor" className="h-8 text-xs" />
                    </div>
                    <div>
                      <Label className="text-[11px]">
                        {activeRegister === 'repair_maintenance' ? 'Cost (₹)' : 'Ref / Challan No.'}
                      </Label>
                      {activeRegister === 'repair_maintenance' ? (
                        <Input type="number" value={movCost} onChange={(e) => setMovCost(Number(e.target.value))} className="h-8 text-xs" />
                      ) : (
                        <Input value={movRef} onChange={(e) => setMovRef(e.target.value)} placeholder="Optional ref" className="h-8 text-xs" />
                      )}
                    </div>
                    <div className="flex items-end">
                      <Button size="sm" className="h-8 w-full text-xs" onClick={handleAddMovement}>
                        <Plus className="h-3.5 w-3.5 mr-1" /> Record
                      </Button>
                    </div>
                  </div>
                  <div className="rounded-md border overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-slate-50">
                          <TableHead>Serial</TableHead>
                          <TableHead>Date</TableHead>
                          <TableHead>Item / Asset</TableHead>
                          <TableHead className="text-right">Qty</TableHead>
                          <TableHead>Dept / Party</TableHead>
                          <TableHead>Ref / Cost</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredMovements.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={7} className="text-center py-6 text-xs text-slate-500">
                              No entries recorded in {activeMeta?.title} yet. Use the form above to record one.
                            </TableCell>
                          </TableRow>
                        ) : (
                          filteredMovements.map((m) => (
                            <TableRow key={m.id}>
                              <TableCell className="font-mono text-xs">{m.serialNumber}</TableCell>
                              <TableCell className="text-xs">{m.date}</TableCell>
                              <TableCell className="text-xs font-medium">{m.itemName}</TableCell>
                              <TableCell className="text-right font-mono text-xs">
                                {m.quantity} {m.unit}
                              </TableCell>
                              <TableCell className="text-xs">{m.departmentOrParty}</TableCell>
                              <TableCell className="text-xs font-mono">
                                {m.cost ? `₹${m.cost.toLocaleString('en-IN')}` : m.referenceNo || '—'}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className="text-[10px]">
                                  {m.status}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </>
              ) : activeRegister === 'purchase_receipt' ? (
                <div className="rounded-md border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50">
                        <TableHead>PO / Bill Ref</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Purpose / Vendor</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredPurchases.slice(0, 60).map((d: any) => (
                        <TableRow key={d.id}>
                          <TableCell className="font-mono text-xs">{d.billNumber || d.id}</TableCell>
                          <TableCell className="text-xs">{d.date || d.billDate || '—'}</TableCell>
                          <TableCell className="text-xs">{d.purpose || d.vendorName || d.description || '—'}</TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            ₹{Number(d.totalAmount || d.amount || d.purchaseDetails?.totalBillAmount || 0).toLocaleString('en-IN')}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px]">
                              {d.status || 'Recorded'}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : activeRegister === 'depreciation' ? (
                <div className="rounded-md border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50">
                        <TableHead>Asset ID</TableHead>
                        <TableHead>Asset Name</TableHead>
                        <TableHead className="text-right">Acquisition Cost</TableHead>
                        <TableHead className="text-right">Annual Dep. (FY {depStartYear})</TableHead>
                        <TableHead className="text-right">Est. Closing NBV</TableHead>
                        <TableHead>Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredAssets.slice(0, 100).map((a: any) => {
                        const cost = Number(a.purchaseCost || a.cost || 0);
                        const life = Number(a.usefulLifeYears || 5);
                        const res = Math.round(cost * 0.1);
                        const yr1 = calculatePeriodDepreciationSchedule({
                          method: depMethod,
                          acquisitionCost: cost,
                          residualValue: res,
                          usefulLifeYears: life,
                          startFinancialYearStart: depStartYear,
                        }).schedule[0];
                        return (
                          <TableRow key={a.id}>
                            <TableCell className="font-mono text-xs">{a.assetTag || a.id}</TableCell>
                            <TableCell className="font-medium text-xs">{a.name || a.assetName}</TableCell>
                            <TableCell className="text-right font-mono text-xs">₹{cost.toLocaleString('en-IN')}</TableCell>
                            <TableCell className="text-right font-mono text-xs text-rose-700">
                              ₹{(yr1?.depreciationAmount ?? 0).toLocaleString('en-IN')}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs font-semibold">
                              ₹{(yr1?.closingValue ?? cost).toLocaleString('en-IN')}
                            </TableCell>
                            <TableCell>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-6 text-[10px]"
                                onClick={() => {
                                  setDepCost(cost);
                                  setDepResidual(res);
                                  setDepYears(life);
                                  setSelectedTool('depreciation');
                                }}
                              >
                                Schedule
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ) : activeRegister === 'warranty_amc' ? (
                <div className="rounded-md border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50">
                        <TableHead>Asset ID</TableHead>
                        <TableHead>Asset Name</TableHead>
                        <TableHead>Warranty / AMC Expiry</TableHead>
                        <TableHead>Vendor / Provider</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredAssets.slice(0, 100).map((a: any) => {
                        const exp = a.warrantyExpiry || a.amcExpiry;
                        const st = classifyWarrantyStatus(exp);
                        return (
                          <TableRow key={a.id}>
                            <TableCell className="font-mono text-xs">{a.assetTag || a.id}</TableCell>
                            <TableCell className="font-medium text-xs">{a.name || a.assetName}</TableCell>
                            <TableCell className="text-xs">{exp || 'Not Recorded'}</TableCell>
                            <TableCell className="text-xs">{a.vendorName || a.amcVendor || '—'}</TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  st === 'Expired'
                                    ? 'destructive'
                                    : st === 'Expiring Soon'
                                      ? 'secondary'
                                      : 'outline'
                                }
                                className="text-[10px]"
                              >
                                {st}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ) : activeRegister === 'physical_verification' ? (
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <Button size="sm" className="h-8 text-xs" onClick={() => setSelectedTool('verification')}>
                      <ClipboardCheck className="h-3.5 w-3.5 mr-1" /> Start Blind Count Session
                    </Button>
                  </div>
                  <div className="rounded-md border overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-slate-50">
                          <TableHead>Session ID</TableHead>
                          <TableHead>Date</TableHead>
                          <TableHead className="text-right">Counted</TableHead>
                          <TableHead className="text-right">Matched</TableHead>
                          <TableHead className="text-right">Shortages</TableHead>
                          <TableHead className="text-right">Excesses</TableHead>
                          <TableHead>Officer</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {verifications.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={7} className="text-center py-6 text-xs text-slate-500">
                              No physical verification sessions saved yet. Click &quot;Start Blind Count Session&quot; above.
                            </TableCell>
                          </TableRow>
                        ) : (
                          verifications.map((v) => (
                            <TableRow key={v.id}>
                              <TableCell className="font-mono text-xs">{v.id}</TableCell>
                              <TableCell className="text-xs">{v.date}</TableCell>
                              <TableCell className="text-right font-mono text-xs">{v.itemsCounted}</TableCell>
                              <TableCell className="text-right font-mono text-xs text-emerald-700">{v.matched}</TableCell>
                              <TableCell className="text-right font-mono text-xs text-rose-700">{v.shortages}</TableCell>
                              <TableCell className="text-right font-mono text-xs text-amber-700">{v.excesses}</TableCell>
                              <TableCell className="text-xs">{v.certifiedBy}</TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              ) : ASSET_REGISTERS.includes(activeRegister) ? (
                <div className="rounded-md border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50">
                        <TableHead>Asset ID / QR</TableHead>
                        <TableHead>Asset Name</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Department / Room</TableHead>
                        <TableHead className="text-right">Purchase Cost</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredAssets.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-6 text-xs text-slate-500">
                            No fixed assets matching filter.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredAssets.slice(0, 100).map((a: any) => (
                          <TableRow key={a.id}>
                            <TableCell className="font-mono text-xs flex items-center gap-1">
                              <QrCode className="h-3.5 w-3.5 text-slate-400" />
                              {a.assetTag || a.id}
                            </TableCell>
                            <TableCell className="font-medium text-xs">{a.name || a.assetName}</TableCell>
                            <TableCell className="text-xs">{a.category || '—'}</TableCell>
                            <TableCell className="text-xs">{a.location || a.room || a.department || 'Unassigned'}</TableCell>
                            <TableCell className="text-right font-mono text-xs">
                              ₹{Number(a.purchaseCost || a.cost || 0).toLocaleString('en-IN')}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="text-[10px]">
                                {a.status || 'Active'}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="rounded-md border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50">
                        <TableHead>Item ID</TableHead>
                        <TableHead>Item Name</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead className="text-right">Available Qty</TableHead>
                        <TableHead>Unit</TableHead>
                        <TableHead>Stock Health</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredStock.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-6 text-xs text-slate-500">
                            No stock items matching filter.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredStock.slice(0, 100).map((s: any) => {
                          const qty = Number(s.quantity || 0);
                          const min = Number(s.reorderLevel ?? s.minStockLevel ?? 5);
                          const health = qty <= 0 ? 'Out of Stock' : qty <= min ? 'Low Stock' : 'OK';
                          return (
                            <TableRow key={s.id}>
                              <TableCell className="font-mono text-xs">{s.id}</TableCell>
                              <TableCell className="font-medium text-xs">{s.name || s.itemName}</TableCell>
                              <TableCell className="text-xs">{s.category || 'General'}</TableCell>
                              <TableCell className="text-right font-mono text-xs font-semibold">
                                {qty.toLocaleString('en-IN')}
                              </TableCell>
                              <TableCell className="text-xs">{s.unit || 'Pcs'}</TableCell>
                              <TableCell>
                                <Badge
                                  variant={health === 'OK' ? 'outline' : health === 'Low Stock' ? 'secondary' : 'destructive'}
                                  className="text-[10px]"
                                >
                                  {health}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {selectedTool === 'depreciation' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Period-Based Depreciation Calculator 3.0</CardTitle>
            <CardDescription>
              Uses approved financial years rather than system date; distinguishes acquisition cost, accumulated depreciation &amp; net book value
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-lg border bg-slate-50 p-2.5">
                <div className="text-slate-500">Portfolio Acquisition Cost ({portfolioDep.assetCount} assets)</div>
                <div className="text-lg font-bold">₹{portfolioDep.totalAcquisitionCost.toLocaleString('en-IN')}</div>
              </div>
              <div className="rounded-lg border bg-slate-50 p-2.5">
                <div className="text-slate-500">FY {depStartYear} Total Depreciation</div>
                <div className="text-lg font-bold text-rose-700">₹{portfolioDep.totalFirstYearDepreciation.toLocaleString('en-IN')}</div>
              </div>
              <div className="rounded-lg border bg-slate-50 p-2.5">
                <div className="text-slate-500">Est. Closing Portfolio NBV</div>
                <div className="text-lg font-bold text-emerald-700">₹{portfolioDep.totalNetBookValueAfterYear.toLocaleString('en-IN')}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <Label className="text-xs">Method</Label>
                <select
                  value={depMethod}
                  onChange={(e) => setDepMethod(e.target.value as any)}
                  className="h-8 w-full rounded-md border px-2 text-xs bg-white"
                >
                  <option value="straight_line">Straight Line</option>
                  <option value="wdv">Written Down Value</option>
                </select>
              </div>
              <div>
                <Label className="text-xs">Acquisition Cost (₹)</Label>
                <Input type="number" value={depCost} onChange={(e) => setDepCost(Number(e.target.value))} className="h-8 text-xs" />
              </div>
              <div>
                <Label className="text-xs">Residual Value (₹)</Label>
                <Input type="number" value={depResidual} onChange={(e) => setDepResidual(Number(e.target.value))} className="h-8 text-xs" />
              </div>
              <div>
                <Label className="text-xs">Useful Life (Years)</Label>
                <Input type="number" value={depYears} onChange={(e) => setDepYears(Number(e.target.value))} className="h-8 text-xs" />
              </div>
              <div>
                <Label className="text-xs">Start FY Year</Label>
                <Input type="number" value={depStartYear} onChange={(e) => setDepStartYear(Number(e.target.value))} className="h-8 text-xs" />
              </div>
            </div>
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead>Year</TableHead>
                    <TableHead>Financial Year</TableHead>
                    <TableHead className="text-right">Opening ₹</TableHead>
                    <TableHead className="text-right">Depreciation ₹</TableHead>
                    <TableHead className="text-right">Closing Book Value ₹</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {depResult.schedule.map((row) => (
                    <TableRow key={row.yearNumber}>
                      <TableCell className="text-xs">{row.yearNumber}</TableCell>
                      <TableCell className="text-xs font-medium">FY {row.financialYear}</TableCell>
                      <TableCell className="text-right font-mono text-xs">₹{row.openingValue.toLocaleString('en-IN')}</TableCell>
                      <TableCell className="text-right font-mono text-xs">₹{row.depreciationAmount.toLocaleString('en-IN')}</TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold">₹{row.closingValue.toLocaleString('en-IN')}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {selectedTool === 'reorder' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Stock Demand &amp; Auto-Detected Reorder Alerts</CardTitle>
            <CardDescription>
              Automatically flags items at or below reorder threshold and lets you simulate lead times
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <Label className="text-xs">Avg Daily Consumption</Label>
                <Input type="number" value={avgDaily} onChange={(e) => setAvgDaily(Number(e.target.value))} className="h-8 text-xs" />
              </div>
              <div>
                <Label className="text-xs">Supplier Lead Time (Days)</Label>
                <Input type="number" value={leadDays} onChange={(e) => setLeadDays(Number(e.target.value))} className="h-8 text-xs" />
              </div>
              <div>
                <Label className="text-xs">Safety Stock</Label>
                <Input type="number" value={safetyStock} onChange={(e) => setSafetyStock(Number(e.target.value))} className="h-8 text-xs" />
              </div>
              <div>
                <Label className="text-xs">Current Available Stock</Label>
                <Input type="number" value={currentStock} onChange={(e) => setCurrentStock(Number(e.target.value))} className="h-8 text-xs" />
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span>
                Reorder Point: <strong>{reorderResult.reorderPoint} units</strong>
              </span>
              <Badge variant={reorderResult.reorderRequired ? 'destructive' : 'default'}>
                {reorderResult.reorderRequired ? `Reorder Required (Shortfall: ${reorderResult.shortfall})` : 'Stock Sufficient'}
              </Badge>
            </div>
            {reorderSuggestions.length > 0 && (
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50">
                      <TableHead>Item</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Available</TableHead>
                      <TableHead className="text-right">Reorder Point</TableHead>
                      <TableHead className="text-right">Shortfall</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Simulate</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reorderSuggestions.slice(0, 30).map((item) => (
                      <TableRow key={item.itemId}>
                        <TableCell className="text-xs font-medium">{item.itemName}</TableCell>
                        <TableCell className="text-xs">{item.category}</TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          {item.currentStock} {item.unit}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">{item.reorderPoint}</TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold">{item.shortfall}</TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              item.severity === 'Out of Stock'
                                ? 'destructive'
                                : item.severity === 'Reorder Required'
                                  ? 'secondary'
                                  : 'outline'
                            }
                            className="text-[10px]"
                          >
                            {item.severity}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 text-[10px]"
                            onClick={() => setCurrentStock(item.currentStock)}
                          >
                            Load
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {selectedTool === 'verification' && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Blind-Count Physical Verification Session</CardTitle>
                <CardDescription>
                  Verification officer enters actual counted quantities without seeing expected balances first; discrepancies raise exceptions instead of silently overwriting stock
                </CardDescription>
              </div>
              <Button size="sm" className="h-8 text-xs" onClick={handleSubmitVerification}>
                <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Save Verification Session
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead>Item</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead>Physical Count Entered</TableHead>
                    <TableHead>Verification Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {allStock.slice(0, 25).map((s: any) => {
                    const entered = blindCounts[s.id];
                    const expected = Number(s.quantity || 0);
                    const status =
                      entered === undefined
                        ? 'Pending Count'
                        : entered === expected
                          ? 'Matched'
                          : entered < expected
                            ? 'Shortage Exception'
                            : 'Excess Exception';
                    return (
                      <TableRow key={s.id}>
                        <TableCell className="text-xs font-medium">{s.name || s.itemName}</TableCell>
                        <TableCell className="text-xs">{s.unit || 'Pcs'}</TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            value={entered ?? ''}
                            onChange={(e) =>
                              setBlindCounts((prev) => ({
                                ...prev,
                                [s.id]: Number(e.target.value),
                              }))
                            }
                            placeholder="Enter count"
                            className="h-7 w-28 text-xs"
                          />
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              status === 'Matched'
                                ? 'default'
                                : status === 'Pending Count'
                                  ? 'outline'
                                  : 'destructive'
                            }
                            className="text-[10px]"
                          >
                            {status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
