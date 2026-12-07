'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { InfrastructureRecord } from '@/lib/infrastructure-store';
import { Box, Compass, Layers, MapPin, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';

interface Campus3dMapViewProps {
  records: InfrastructureRecord[];
  selectedRecordId: string;
  onSelectRecord: (id: string) => void;
  onEditRecord?: (record: InfrastructureRecord) => void;
  canEdit?: boolean;
}

type MapLayer = 'all' | 'structures' | 'utilities' | 'safety' | 'maintenance';

function getConditionColors(condition?: string): {
  top: string;
  left: string;
  right: string;
  badge: string;
} {
  switch (condition) {
    case 'Unsafe':
      return {
        top: '#EF4444',
        left: '#B91C1C',
        right: '#991B1B',
        badge: 'border-red-300 bg-red-50 text-red-800',
      };
    case 'Needs maintenance':
      return {
        top: '#F59E0B',
        left: '#D97706',
        right: '#B45309',
        badge: 'border-amber-300 bg-amber-50 text-amber-800',
      };
    case 'Satisfactory':
      return {
        top: '#0EA5E9',
        left: '#0284C7',
        right: '#0369A1',
        badge: 'border-sky-300 bg-sky-50 text-sky-800',
      };
    case 'Good':
      return {
        top: '#10B981',
        left: '#059669',
        right: '#047857',
        badge: 'border-emerald-300 bg-emerald-50 text-emerald-800',
      };
    default:
      return {
        top: '#64748B',
        left: '#475569',
        right: '#334155',
        badge: 'border-slate-300 bg-slate-50 text-slate-700',
      };
  }
}

function matchesLayer(record: InfrastructureRecord, layer: MapLayer): boolean {
  if (layer === 'all') return true;
  if (layer === 'structures') {
    return ['Land & Property', 'Buildings', 'Classrooms', 'Laboratories', 'Library', 'Sports Facilities', 'Construction'].includes(record.category);
  }
  if (layer === 'utilities') {
    return ['Sanitation', 'Electricity & Water', 'IT Infrastructure'].includes(record.category);
  }
  if (layer === 'safety') {
    return ['Safety & Security', 'Compliance', 'Inspections'].includes(record.category);
  }
  return ['Maintenance', 'Development Plan'].includes(record.category);
}

export function Campus3dMapView({
  records,
  selectedRecordId,
  onSelectRecord,
  onEditRecord,
  canEdit,
}: Campus3dMapViewProps) {
  const [pitch, setPitch] = React.useState(56);
  const [yaw, setYaw] = React.useState(-38);
  const [zoom, setZoom] = React.useState(1);
  const [viewMode, setViewMode] = React.useState<'3d' | '2d'>('3d');
  const [layer, setLayer] = React.useState<MapLayer>('all');
  const dragRef = React.useRef<{ active: boolean; x: number; y: number; yaw: number; pitch: number }>({
    active: false,
    x: 0,
    y: 0,
    yaw: -38,
    pitch: 56,
  });

  const filtered = React.useMemo(
    () => records.filter((r) => matchesLayer(r, layer)),
    [records, layer]
  );

  const selectedRecord = filtered.find((r) => r.id === selectedRecordId) || filtered[0] || null;

  const resetCamera = () => {
    setViewMode('3d');
    setPitch(56);
    setYaw(-38);
    setZoom(1);
  };

  const toggle2d3d = () => {
    if (viewMode === '3d') {
      setViewMode('2d');
      setPitch(0);
      setYaw(0);
    } else {
      resetCamera();
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = { active: true, x: e.clientX, y: e.clientY, yaw, pitch };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || viewMode === '2d') return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    setYaw(Math.max(-180, Math.min(180, dragRef.current.yaw + dx * 0.45)));
    setPitch(Math.max(15, Math.min(78, dragRef.current.pitch - dy * 0.35)));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  return (
    <Card className="overflow-hidden border bg-card">
      <CardHeader className="border-b bg-muted/30 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Box className="h-4 w-4 text-primary" />
              3D Campus GIS &amp; Spatial Facility Map (6.0)
            </CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              Drag to orbit 3D view, switch to 2D GIS plan, filter layers, and click any facility block to inspect its live register record.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button type="button" size="sm" variant={viewMode === '3d' ? 'default' : 'outline'} onClick={toggle2d3d} className="h-8 gap-1.5 text-xs">
              <Compass className="h-3.5 w-3.5" />
              {viewMode === '3d' ? '3D Isometric' : '2D GIS Plan'}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))} className="h-8 w-8 p-0" aria-label="Zoom in 3D map">
              <ZoomIn className="h-3.5 w-3.5" />
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setZoom((z) => Math.max(0.65, +(z - 0.15).toFixed(2)))} className="h-8 w-8 p-0" aria-label="Zoom out 3D map">
              <ZoomOut className="h-3.5 w-3.5" />
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={resetCamera} className="h-8 gap-1 text-xs">
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="3D map layers">
          <Layers className="mr-1 h-3.5 w-3.5 text-muted-foreground" />
          {(
            [
              ['all', 'All Facilities'],
              ['structures', 'Buildings & Rooms'],
              ['utilities', 'Utilities & IT'],
              ['safety', 'Safety & Compliance'],
              ['maintenance', 'Maintenance & Plans'],
            ] as const
          ).map(([id, label]) => (
            <Button
              key={id}
              type="button"
              size="sm"
              variant={layer === id ? 'secondary' : 'ghost'}
              onClick={() => setLayer(id)}
              className="h-7 px-2.5 text-xs font-medium"
            >
              {label}
            </Button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <MapPin className="h-9 w-9 text-muted-foreground/40" />
            <p className="mt-3 text-sm font-semibold">No spatial facility records in this layer</p>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">
              Add buildings, classrooms, labs, utilities, or compliance records in the Infrastructure register to populate the 3D campus map.
            </p>
          </div>
        ) : (
          <div className="grid lg:grid-cols-[minmax(0,1fr)_300px]">
            {/* 3D Isometric Viewport */}
            <div
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="relative h-[460px] select-none overflow-hidden bg-gradient-to-b from-[#0A1E36] via-[#102D50] to-[#173B66] cursor-grab active:cursor-grabbing"
              style={{ perspective: '1100px' }}
              aria-label="Interactive 3D campus facility map"
            >
              {/* HUD Legend */}
              <div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-wrap gap-1.5 rounded-lg bg-slate-950/65 px-2.5 py-1.5 text-[10px] text-slate-100 backdrop-blur-sm">
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400" />Good</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-sky-400" />Satisfactory</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" />Needs work</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-500" />Unsafe</span>
              </div>

              <div className="pointer-events-none absolute bottom-3 left-3 z-20 rounded-md bg-slate-950/60 px-2.5 py-1 text-[10px] text-slate-200 tabular-nums">
                Pitch {Math.round(pitch)}° · Yaw {Math.round(yaw)}° · Zoom {Math.round(zoom * 100)}% · {filtered.length} blocks
              </div>

              {/* 3D Ground Plane */}
              <div className="flex h-full w-full items-center justify-center">
                <div
                  className="relative grid grid-cols-3 gap-6 rounded-2xl border border-[#D4A843]/40 bg-slate-900/55 p-8 shadow-2xl transition-transform duration-150 sm:grid-cols-4"
                  style={{
                    transformStyle: 'preserve-3d',
                    transform: `scale(${zoom}) rotateX(${pitch}deg) rotateZ(${yaw}deg)`,
                    backgroundImage:
                      'linear-gradient(to right, rgba(212,168,67,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(212,168,67,0.12) 1px, transparent 1px)',
                    backgroundSize: '36px 36px',
                  }}
                >
                  {filtered.map((record) => {
                    const colors = getConditionColors(record.condition);
                    const isSelected = selectedRecord?.id === record.id;
                    const heightPx = viewMode === '2d' ? 2 : Math.min(84, Math.max(24, 24 + Math.round((Number(record.capacity) || 30) / 10)));

                    return (
                      <button
                        key={record.id}
                        type="button"
                        onClick={() => onSelectRecord(record.id)}
                        className={`group relative h-20 w-24 text-left outline-none transition-transform focus-visible:ring-2 focus-visible:ring-[#D4A843] ${
                          isSelected ? 'z-10' : ''
                        }`}
                        style={{ transformStyle: 'preserve-3d' }}
                        aria-label={`${record.title} (${record.category}, ${record.condition || 'Not assessed'})`}
                        aria-pressed={isSelected}
                      >
                        {/* Base footprint */}
                        <div
                          className={`absolute inset-0 rounded-md border transition-colors ${
                            isSelected ? 'border-[#D4A843] bg-[#D4A843]/25 shadow-lg' : 'border-white/25 bg-slate-800/80'
                          }`}
                        />

                        {/* Extruded 3D roof */}
                        <div
                          className="absolute inset-0 flex flex-col justify-between rounded-md border border-white/30 p-2 text-white shadow-md transition-transform"
                          style={{
                            backgroundColor: colors.top,
                            transform: `translateZ(${heightPx}px)`,
                            boxShadow: isSelected ? '0 0 0 2px #D4A843' : undefined,
                          }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-[9px] font-bold uppercase tracking-wider opacity-90">
                              {record.category.split(' ')[0]}
                            </span>
                            {record.capacity != null && (
                              <span className="rounded bg-black/25 px-1 text-[9px] font-semibold tabular-nums">
                                {record.capacity}
                              </span>
                            )}
                          </div>
                          <div className="line-clamp-2 text-[10px] font-bold leading-tight drop-shadow-xs">
                            {record.title}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Spatial Inspector Side Panel */}
            <aside className="border-t bg-muted/20 p-4 lg:border-l lg:border-t-0" aria-label="Selected 3D facility inspector">
              {selectedRecord ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-primary">Spatial Inspector</p>
                      <h3 className="mt-1 font-bold text-foreground">{selectedRecord.title}</h3>
                      <p className="text-xs text-muted-foreground">{selectedRecord.category}</p>
                    </div>
                    <Badge variant="outline" className={getConditionColors(selectedRecord.condition).badge}>
                      {selectedRecord.condition || 'Not assessed'}
                    </Badge>
                  </div>

                  <dl className="space-y-2.5 text-xs">
                    <div>
                      <dt className="text-muted-foreground">Campus / Building / Floor</dt>
                      <dd className="mt-0.5 font-semibold text-foreground">{selectedRecord.location || 'Not specified'}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Operational Status</dt>
                      <dd className="mt-0.5 font-semibold text-foreground">{selectedRecord.status || 'Active'}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Capacity / Units</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums text-foreground">
                        {selectedRecord.capacity == null ? 'Not recorded' : selectedRecord.capacity}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Next Inspection / Due Date</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums text-foreground">{selectedRecord.dueDate || 'Not scheduled'}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Notes</dt>
                      <dd className="mt-0.5 whitespace-pre-wrap text-foreground/90">{selectedRecord.notes || 'No notes recorded.'}</dd>
                    </div>
                  </dl>

                  {canEdit && onEditRecord && (
                    <Button type="button" size="sm" variant="outline" className="w-full" onClick={() => onEditRecord(selectedRecord)}>
                      Edit Facility Record
                    </Button>
                  )}
                </div>
              ) : null}
            </aside>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
