'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { InfrastructureCategory, InfrastructureRecord } from '@/lib/infrastructure-store';
import {
  computeMeterConsumption,
  convertLandArea,
  INFRASTRUCTURE_49_WORKSTREAMS,
  type InfrastructureWorkstreamDef,
  type LandAreaUnit,
  type WorkstreamGroup,
  validateMeasurementEntry,
} from '@/lib/infrastructure-workstreams';
import { Calculator, CheckCircle2, Layers, Plus, Search, ShieldAlert } from 'lucide-react';

interface Workstreams49PanelProps {
  records: InfrastructureRecord[];
  canEdit: boolean;
  onOpenCreateForWorkstream: (ws: InfrastructureWorkstreamDef) => void;
  onJumpToCategory: (category: InfrastructureCategory) => void;
}

const GROUPS: Array<'All' | WorkstreamGroup> = [
  'All',
  'Spatial & Property',
  'Facilities & Campus Life',
  'Utilities, Safety & Assets',
  'Maintenance & Operations',
  'Capital Projects & Engineering',
  'Analytics, Governance & Assurance',
];

export function Workstreams49Panel({
  records,
  canEdit,
  onOpenCreateForWorkstream,
  onJumpToCategory,
}: Workstreams49PanelProps) {
  const [groupFilter, setGroupFilter] = React.useState<'All' | WorkstreamGroup>('All');
  const [query, setQuery] = React.useState('');

  // WS-03 Land Area Converter state
  const [areaVal, setAreaVal] = React.useState('4');
  const [fromUnit, setFromUnit] = React.useState<LandAreaUnit>('kanal');
  const [toUnit, setToUnit] = React.useState<LandAreaUnit>('sqft');
  const convertedArea = React.useMemo(
    () => convertLandArea(Number(areaVal) || 0, fromUnit, toUnit),
    [areaVal, fromUnit, toUnit]
  );

  // WS-30 Measurement Book Over-Measurement Guard state
  const [contractedQty, setContractedQty] = React.useState('100');
  const [measuredQty, setMeasuredQty] = React.useState('80');
  const [newEntryQty, setNewEntryQty] = React.useState('25');
  const mbCheck = React.useMemo(
    () => validateMeasurementEntry(Number(contractedQty) || 0, Number(measuredQty) || 0, Number(newEntryQty) || 0, false),
    [contractedQty, measuredQty, newEntryQty]
  );

  // WS-14 Meter Rollover Calculator state
  const [prevReading, setPrevReading] = React.useState('99850');
  const [currReading, setCurrReading] = React.useState('120');
  const meterCheck = React.useMemo(
    () => computeMeterConsumption(Number(prevReading), Number(currReading), 100_000),
    [prevReading, currReading]
  );

  const visible = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return INFRASTRUCTURE_49_WORKSTREAMS.filter((ws) => {
      if (groupFilter !== 'All' && ws.group !== groupFilter) return false;
      if (!q) return true;
      return `${ws.id} ${ws.title} ${ws.category} ${ws.summary} ${ws.acceptanceRule}`.toLowerCase().includes(q);
    });
  }, [groupFilter, query]);

  const countForWorkstream = (ws: InfrastructureWorkstreamDef) =>
    records.filter((r) => r.workstreamId === ws.id || (!r.workstreamId && r.category === ws.category)).length;

  return (
    <div className="space-y-4">
      {/* Engineering & Acceptance Verification Calculators */}
      <div className="grid gap-3 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Calculator className="h-4 w-4 text-primary" />
              WS-03 Land Area Converter
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <Input type="number" min="0" value={areaVal} onChange={(e) => setAreaVal(e.target.value)} aria-label="Land area value" className="h-8 text-xs" />
              <Select value={fromUnit} onValueChange={(v) => setFromUnit(v as LandAreaUnit)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(['kanal', 'marla', 'acre', 'hectare', 'sqft', 'sqm'] as const).map((u) => (
                    <SelectItem key={u} value={u}>{u}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={toUnit} onValueChange={(v) => setToUnit(v as LandAreaUnit)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(['sqft', 'sqm', 'marla', 'kanal', 'acre', 'hectare'] as const).map((u) => (
                    <SelectItem key={u} value={u}>{u}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="font-semibold tabular-nums text-foreground">
              Result: {convertedArea.toLocaleString('en-IN')} {toUnit}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldAlert className="h-4 w-4 text-amber-600" />
              WS-30 Measurement Book Guard
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label className="text-[10px]">BOQ Qty</Label>
                <Input type="number" value={contractedQty} onChange={(e) => setContractedQty(e.target.value)} className="h-7 text-xs" />
              </div>
              <div>
                <Label className="text-[10px]">Measured</Label>
                <Input type="number" value={measuredQty} onChange={(e) => setMeasuredQty(e.target.value)} className="h-7 text-xs" />
              </div>
              <div>
                <Label className="text-[10px]">New MB</Label>
                <Input type="number" value={newEntryQty} onChange={(e) => setNewEntryQty(e.target.value)} className="h-7 text-xs" />
              </div>
            </div>
            <p className={`font-semibold ${mbCheck.allowed ? 'text-emerald-700' : 'text-red-700'}`}>
              {mbCheck.allowed ? `Allowed (Cumulative: ${mbCheck.projectedTotal})` : mbCheck.reason}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              WS-14 Meter Rollover Check
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-[10px]">Prev Reading</Label>
                <Input type="number" value={prevReading} onChange={(e) => setPrevReading(e.target.value)} className="h-7 text-xs" />
              </div>
              <div>
                <Label className="text-[10px]">Curr Reading</Label>
                <Input type="number" value={currReading} onChange={(e) => setCurrReading(e.target.value)} className="h-7 text-xs" />
              </div>
            </div>
            <p className="font-semibold tabular-nums text-foreground">
              Consumption: {meterCheck.consumption ?? '—'} kWh {meterCheck.rolledOver ? '(Rollover handled)' : ''}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 49 Workstream Directory */}
      <Card>
        <CardHeader className="border-b pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Layers className="h-4 w-4 text-primary" />
                All 49 Infrastructure Workstreams
              </CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                Complete master matrix covering Spatial/GIS, Facilities, Utilities, Maintenance, Capital Projects/BOQ/MB, Governance, and Assurance.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search WS-01..WS-49..." className="h-8 pl-8 text-xs" />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {GROUPS.map((g) => (
              <Button key={g} type="button" size="sm" variant={groupFilter === g ? 'default' : 'outline'} onClick={() => setGroupFilter(g)} className="h-7 px-2.5 text-xs">
                {g}
              </Button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="p-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((ws) => {
              const count = countForWorkstream(ws);
              return (
                <div key={ws.id} className="flex flex-col justify-between rounded-xl border bg-card p-3.5 shadow-2xs">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="font-mono text-[10px] font-bold">{ws.id}</Badge>
                      <Badge variant="secondary" className="text-[10px] tabular-nums">{count} records</Badge>
                    </div>
                    <h3 className="mt-2 font-semibold text-sm text-foreground">{ws.title}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{ws.summary}</p>
                    <p className="mt-2 text-[11px] text-foreground/80">
                      <strong>Guard:</strong> {ws.acceptanceRule}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5">
                    <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => onJumpToCategory(ws.category as InfrastructureCategory)}>
                      Open {ws.category}
                    </Button>
                    {canEdit && (
                      <Button type="button" size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" onClick={() => onOpenCreateForWorkstream(ws)}>
                        <Plus className="h-3 w-3" />
                        Add
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
