'use client';

import * as React from 'react';
import { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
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
} from 'lucide-react';
import {
  INVENTORY_18_REGISTERS,
  type InventoryRegisterId,
} from '@/lib/inventory/inventory-register-service';
import {
  groupStockByUnit,
  calculatePeriodDepreciationSchedule,
  calculateReorderPoint,
} from '@/lib/inventory/inventory-v3-engine';

export function InventoryRegistersWorkspace() {
  const {
    fixedAssets = [],
    stockItems = [],
    storeItems = [],
    purchaseOrders = [],
    bills = [],
  } = useData();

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

  useDesktopCommandHandlers({
    op6: () => setSelectedTool('registers'),
    op7: () => setSelectedTool('depreciation'),
    op9: () => setSelectedTool('verification'),
  }, []);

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

  const allStock = useMemo(() => [...stockItems, ...storeItems], [stockItems, storeItems]);
  const stockByUnit = useMemo(() => groupStockByUnit(allStock as any[]), [allStock]);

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
      fixedAssets.filter(
        (a: any) =>
          !q ||
          String(a.name || a.assetName || '').toLowerCase().includes(q) ||
          String(a.assetTag || a.id || '').toLowerCase().includes(q) ||
          String(a.location || a.room || a.department || '').toLowerCase().includes(q)
      ),
    [fixedAssets, q]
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

  const activeMeta = INVENTORY_18_REGISTERS.find((r) => r.id === activeRegister);

  const handleExportCsv = () => {
    const isAssetReg =
      activeRegister === 'fixed_asset' ||
      activeRegister === 'dead_stock' ||
      activeRegister === 'departmental_asset' ||
      activeRegister === 'room_wise' ||
      activeRegister === 'depreciation' ||
      activeRegister === 'warranty_amc' ||
      activeRegister === 'condemnation_disposal';

    const lines = isAssetReg
      ? [
          'AssetID,Name,Category,Department/Location,PurchaseCost,Status',
          ...filteredAssets.map(
            (a: any) =>
              `"${a.assetTag || a.id}","${a.name || a.assetName || ''}","${a.category || ''}","${a.location || a.department || ''}",${Number(a.purchaseCost || a.cost || 0)},"${a.status || 'Active'}"`
          ),
        ]
      : [
          'ItemID,Name,Category,Quantity,Unit',
          ...filteredStock.map(
            (s: any) =>
              `"${s.id}","${s.name || s.itemName || ''}","${s.category || ''}",${Number(s.quantity || 0)},"${s.unit || 'Pcs'}"`
          ),
        ];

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
            <Calculator className="h-3.5 w-3.5 mr-1" /> Reorder Calculator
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
            <CardContent>
              {activeRegister === 'purchase_receipt' ? (
                <div className="rounded-md border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50">
                        <TableHead>PO / Bill Ref</TableHead>
                        <TableHead>Purpose / Vendor</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {[...purchaseOrders, ...bills].slice(0, 60).map((doc: any) => (
                        <TableRow key={doc.id}>
                          <TableCell className="font-mono text-xs">{doc.billNumber || doc.id}</TableCell>
                          <TableCell className="text-xs">{doc.purpose || doc.vendorName || doc.description || '—'}</TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            ₹{Number(doc.totalAmount || doc.amount || doc.purchaseDetails?.totalBillAmount || 0).toLocaleString('en-IN')}
                          </TableCell>
                          <TableCell><Badge variant="outline" className="text-[10px]">{doc.status || 'Recorded'}</Badge></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : activeRegister === 'fixed_asset' ||
                activeRegister === 'dead_stock' ||
                activeRegister === 'departmental_asset' ||
                activeRegister === 'room_wise' ||
                activeRegister === 'depreciation' ||
                activeRegister === 'warranty_amc' ||
                activeRegister === 'condemnation_disposal' ? (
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
                            <TableCell><Badge variant="outline" className="text-[10px]">{a.status || 'Active'}</Badge></TableCell>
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
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredStock.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-6 text-xs text-slate-500">
                            No stock items matching filter.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredStock.slice(0, 100).map((s: any) => (
                          <TableRow key={s.id}>
                            <TableCell className="font-mono text-xs">{s.id}</TableCell>
                            <TableCell className="font-medium text-xs">{s.name || s.itemName}</TableCell>
                            <TableCell className="text-xs">{s.category || 'General'}</TableCell>
                            <TableCell className="text-right font-mono text-xs font-semibold">
                              {Number(s.quantity || 0).toLocaleString('en-IN')}
                            </TableCell>
                            <TableCell className="text-xs">{s.unit || 'Pcs'}</TableCell>
                          </TableRow>
                        ))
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
            <CardTitle className="text-base">Stock Demand &amp; Reorder Point Calculator</CardTitle>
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
              <span>Reorder Point: <strong>{reorderResult.reorderPoint} units</strong></span>
              <Badge variant={reorderResult.reorderRequired ? 'destructive' : 'default'}>
                {reorderResult.reorderRequired ? `Reorder Required (Shortfall: ${reorderResult.shortfall})` : 'Stock Sufficient'}
              </Badge>
            </div>
          </CardContent>
        </Card>
      )}

      {selectedTool === 'verification' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Blind-Count Physical Verification Session</CardTitle>
            <CardDescription>
              Verification officer enters actual counted quantities without seeing expected balances first; discrepancies raise exceptions instead of silently overwriting stock
            </CardDescription>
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
