'use client';

import * as React from 'react';
import { useMemo, useState } from 'react';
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
  Plus,
  CheckCircle2,
  Lock,
  Printer,
  Download,
  AlertTriangle,
} from 'lucide-react';
import {
  validateLogbookEntry,
  buildMonthlyLogbookClosing,
  type JourneyPurpose,
  type VehicleLogbookEntry,
} from '@/lib/transport/logbook-engine';
import {
  TRANSPORT_13_REGISTERS,
  type TransportRegisterId,
} from '@/lib/transport/transport-register-service';
import { useToast } from '@/hooks/use-toast';

interface VehicleLogbookWorkspaceProps {
  branchId: string;
  vehicles: any[];
  fuelLogs: any[];
  maintenanceLogs: any[];
  students: any[];
  routes: any[];
}

export function VehicleLogbookWorkspace({
  branchId,
  vehicles,
  fuelLogs,
  maintenanceLogs,
  students,
  routes,
}: VehicleLogbookWorkspaceProps) {
  const { toast } = useToast();
  const [activeRegister, setActiveRegister] = useState<TransportRegisterId>('vehicle_logbook');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(vehicles[0]?.id || 'ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>(
    new Date().toISOString().slice(0, 7)
  );
  const [entries, setEntries] = useState<VehicleLogbookEntry[]>([]);
  const [closedMonths, setClosedMonths] = useState<
    Array<{ vehicleId: string; month: string; locked: boolean }>
  >([]);

  // New journey entry form state
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [purpose, setPurpose] = useState<JourneyPurpose>('School route');
  const [driverName, setDriverName] = useState('');
  const [startLocation, setStartLocation] = useState('School Campus');
  const [destination, setDestination] = useState('');
  const [departureTime, setDepartureTime] = useState('07:30');
  const [arrivalTime, setArrivalTime] = useState('09:00');
  const [openingOdometer, setOpeningOdometer] = useState<number>(0);
  const [closingOdometer, setClosingOdometer] = useState<number>(0);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0],
    [vehicles, selectedVehicleId]
  );

  const vehicleEntries = useMemo(() => {
    return entries
      .filter((e) =>
        selectedVehicleId === 'ALL' ? true : e.vehicleId === selectedVehicleId
      )
      .filter((e) => e.date.startsWith(selectedMonth));
  }, [entries, selectedVehicleId, selectedMonth]);

  const closingStatement = useMemo(() => {
    const vId = selectedVehicle?.id || 'DEFAULT';
    const vReg = selectedVehicle?.registrationNumber || selectedVehicle?.vehicleNumber || 'Fleet';
    const monthFuel = fuelLogs.filter(
      (f) => (!selectedVehicle || f.vehicleId === vId) && String(f.date || '').startsWith(selectedMonth)
    );
    const monthMaint = maintenanceLogs.filter(
      (m) => (!selectedVehicle || m.vehicleId === vId) && String(m.date || '').startsWith(selectedMonth)
    );
    return buildMonthlyLogbookClosing({
      branchId,
      vehicleId: vId,
      vehicleRegistration: vReg,
      month: selectedMonth,
      entries,
      fuelExpenditure: monthFuel.reduce((s, f) => s + Number(f.totalCost || f.amount || 0), 0),
      fuelPurchasedLitres: monthFuel.reduce((s, f) => s + Number(f.litres || f.quantity || 0), 0),
      maintenanceExpenditure: monthMaint.reduce((s, m) => s + Number(m.cost || 0), 0),
    });
  }, [branchId, selectedVehicle, selectedMonth, entries, fuelLogs, maintenanceLogs]);

  const isMonthLocked = closedMonths.some(
    (c) => c.vehicleId === (selectedVehicle?.id || 'DEFAULT') && c.month === selectedMonth && c.locked
  );

  const handleAddEntry = () => {
    const vId = selectedVehicle?.id || 'DEFAULT';
    const vReg = selectedVehicle?.registrationNumber || selectedVehicle?.vehicleNumber || 'PB-11-XX';

    const validation = validateLogbookEntry({
      entry: {
        branchId,
        date,
        vehicleId: vId,
        vehicleRegistration: vReg,
        driverId: driverName.trim().toLowerCase().replace(/\s+/g, '_') || 'driver',
        driverName: driverName.trim() || 'Assigned Driver',
        purpose,
        startLocation,
        destination: destination.trim() || 'Route Destination',
        departureTime,
        arrivalTime,
        openingOdometer: Number(openingOdometer),
        closingOdometer: Number(closingOdometer),
        driverAcknowledged: true,
        inchargeVerified: false,
        principalCertified: false,
        createdBy: 'Transport In-charge',
      },
      existingEntries: entries,
      closedMonths,
    });

    if (!validation.valid) {
      toast({
        variant: 'destructive',
        title: 'Logbook Validation Failed',
        description: validation.error,
      });
      return;
    }

    const newEntry: VehicleLogbookEntry = {
      id: `LOG-${Date.now()}`,
      serialNumber: `LOG-${selectedMonth.slice(0, 4)}-${String(entries.length + 1).padStart(4, '0')}`,
      branchId,
      date,
      vehicleId: vId,
      vehicleRegistration: vReg,
      driverId: driverName.trim().toLowerCase().replace(/\s+/g, '_') || 'driver',
      driverName: driverName.trim() || 'Assigned Driver',
      purpose,
      startLocation,
      destination: destination.trim() || 'Route Destination',
      departureTime,
      arrivalTime,
      openingOdometer: Number(openingOdometer),
      closingOdometer: Number(closingOdometer),
      distanceKm: validation.distanceKm,
      driverAcknowledged: true,
      inchargeVerified: false,
      principalCertified: false,
      createdAt: new Date().toISOString(),
      createdBy: 'Transport In-charge',
    };

    setEntries((prev) => [newEntry, ...prev]);
    setOpeningOdometer(Number(closingOdometer));
    if (validation.warnings.length > 0) {
      toast({
        title: 'Entry Added with Warning',
        description: validation.warnings[0],
      });
    } else {
      toast({
        title: 'Logbook Entry Recorded',
        description: `${newEntry.serialNumber} · ${validation.distanceKm} km`,
      });
    }
  };

  const handleCloseMonth = () => {
    const vId = selectedVehicle?.id || 'DEFAULT';
    setClosedMonths((prev) => [...prev, { vehicleId: vId, month: selectedMonth, locked: true }]);
    toast({
      title: 'Monthly Logbook Closed & Locked',
      description: `${closingStatement.vehicleRegistration} (${selectedMonth}) certified and locked.`,
    });
  };

  const handleExportRegisterCsv = () => {
    const headers = ['Serial,Date,Vehicle,Purpose,Driver,OpeningKm,ClosingKm,DistanceKm'];
    const rows = vehicleEntries.map(
      (e) =>
        `${e.serialNumber},${e.date},${e.vehicleRegistration},${e.purpose},${e.driverName},${e.openingOdometer},${e.closingOdometer},${e.distanceKm}`
    );
    const blob = new Blob([[...headers, ...rows].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sgpc-transport-${activeRegister}-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* 13-Register Switcher */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-indigo-600" />
                Daily Operations &amp; 13-Register Transport Centre
              </CardTitle>
              <CardDescription>
                Digital Vehicle Logbook (ਵਾਹਨ ਲਾਗ ਬੁੱਕ) &amp; all 13 integrated registers
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={handleExportRegisterCsv}>
                <Download className="h-3.5 w-3.5 mr-1" /> Export CSV
              </Button>
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5 mr-1" /> Print Register
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-1.5">
          {TRANSPORT_13_REGISTERS.map((reg) => (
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

      {/* Active Register View */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">
                {TRANSPORT_13_REGISTERS.find((r) => r.id === activeRegister)?.title} ·{' '}
                <span className="text-slate-500">
                  {TRANSPORT_13_REGISTERS.find((r) => r.id === activeRegister)?.punjabiTitle}
                </span>
              </CardTitle>
              <CardDescription>
                {TRANSPORT_13_REGISTERS.find((r) => r.id === activeRegister)?.description}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="h-8 rounded-md border px-2 text-xs bg-white"
              >
                <option value="ALL">All Vehicles</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNumber || v.vehicleNumber || v.name || v.id}
                  </option>
                ))}
              </select>
              <Input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-8 w-36 text-xs"
              />
              {isMonthLocked ? (
                <Badge className="bg-emerald-600 text-white">
                  <Lock className="h-3 w-3 mr-1" /> Month Locked
                </Badge>
              ) : (
                <Button size="sm" variant="outline" className="h-8 text-xs" onClick={handleCloseMonth}>
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Close Month
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Monthly Closing KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="rounded-lg border bg-slate-50 p-2.5 text-xs">
              <div className="text-slate-500">Opening Odometer</div>
              <div className="text-lg font-bold">{closingStatement.openingOdometer.toLocaleString('en-IN')} km</div>
            </div>
            <div className="rounded-lg border bg-slate-50 p-2.5 text-xs">
              <div className="text-slate-500">Closing Odometer</div>
              <div className="text-lg font-bold">{closingStatement.closingOdometer.toLocaleString('en-IN')} km</div>
            </div>
            <div className="rounded-lg border bg-slate-50 p-2.5 text-xs">
              <div className="text-slate-500">Total Distance</div>
              <div className="text-lg font-bold text-indigo-700">
                {closingStatement.totalDistanceKm.toLocaleString('en-IN')} km
              </div>
            </div>
            <div className="rounded-lg border bg-slate-50 p-2.5 text-xs">
              <div className="text-slate-500">Avg Fuel Efficiency</div>
              <div className="text-lg font-bold">{closingStatement.averageEfficiencyKmPerL} km/L</div>
            </div>
            <div className="rounded-lg border bg-amber-50 border-amber-200 p-2.5 text-xs">
              <div className="text-amber-700 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> Unexplained Gap
              </div>
              <div className="text-lg font-bold text-amber-800">{closingStatement.unexplainedGapKm} km</div>
            </div>
          </div>

          {/* Journey Entry Form (when on Logbook / Daily Trip / Movement) */}
          {(activeRegister === 'vehicle_logbook' ||
            activeRegister === 'daily_trip' ||
            activeRegister === 'vehicle_movement') && (
            <div className="rounded-lg border p-3 bg-slate-50/70 space-y-3">
              <div className="text-xs font-semibold text-slate-800">
                Add Journey Entry (Auto-populates Logbook, Daily Trip, Driver Duty &amp; Movement Registers)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                <div>
                  <Label className="text-[11px]">Date</Label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-8 text-xs" />
                </div>
                <div>
                  <Label className="text-[11px]">Purpose</Label>
                  <select
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value as JourneyPurpose)}
                    className="h-8 w-full rounded-md border px-2 text-xs bg-white"
                  >
                    <option>School route</option>
                    <option>Official duty</option>
                    <option>Emergency</option>
                    <option>Maintenance</option>
                    <option>Excursion</option>
                    <option>Examination duty</option>
                  </select>
                </div>
                <div>
                  <Label className="text-[11px]">Driver</Label>
                  <Input value={driverName} onChange={(e) => setDriverName(e.target.value)} placeholder="Driver name" className="h-8 text-xs" />
                </div>
                <div>
                  <Label className="text-[11px]">Destination</Label>
                  <Input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Destination" className="h-8 text-xs" />
                </div>
                <div>
                  <Label className="text-[11px]">Dep / Arr</Label>
                  <div className="flex gap-1">
                    <Input type="time" value={departureTime} onChange={(e) => setDepartureTime(e.target.value)} className="h-8 text-xs px-1" />
                    <Input type="time" value={arrivalTime} onChange={(e) => setArrivalTime(e.target.value)} className="h-8 text-xs px-1" />
                  </div>
                </div>
                <div>
                  <Label className="text-[11px]">Opening km</Label>
                  <Input type="number" value={openingOdometer} onChange={(e) => setOpeningOdometer(Number(e.target.value))} className="h-8 text-xs" />
                </div>
                <div>
                  <Label className="text-[11px]">Closing km</Label>
                  <Input type="number" value={closingOdometer} onChange={(e) => setClosingOdometer(Number(e.target.value))} className="h-8 text-xs" />
                </div>
                <div className="flex items-end">
                  <Button size="sm" className="h-8 w-full text-xs" disabled={isMonthLocked} onClick={handleAddEntry}>
                    <Plus className="h-3.5 w-3.5 mr-1" /> Add ({Math.max(0, closingOdometer - openingOdometer)} km)
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Shared Register Data Table */}
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50">
                  <TableHead>Serial</TableHead>
                  <TableHead>Date / Purpose</TableHead>
                  <TableHead>Vehicle / Driver</TableHead>
                  <TableHead className="text-right">Opening km</TableHead>
                  <TableHead className="text-right">Closing km</TableHead>
                  <TableHead className="text-right">Distance</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vehicleEntries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-xs text-slate-500">
                      {activeRegister === 'student_transport'
                        ? `${students.filter((s) => s.transportRouteId).length} student transport allocations active across ${routes.length} routes.`
                        : activeRegister === 'fuel'
                          ? `${fuelLogs.length} fuel register entries recorded.`
                          : activeRegister === 'maintenance'
                            ? `${maintenanceLogs.length} maintenance register entries recorded.`
                            : 'No logbook entries recorded for this period yet.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  vehicleEntries.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="font-mono text-xs">{e.serialNumber}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{e.date}</div>
                        <div className="text-slate-500">{e.purpose} · {e.destination}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div>{e.vehicleRegistration}</div>
                        <div className="text-slate-500">{e.driverName}</div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">{e.openingOdometer.toLocaleString('en-IN')}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{e.closingOdometer.toLocaleString('en-IN')}</TableCell>
                      <TableCell className="text-right font-mono font-semibold text-xs">{e.distanceKm} km</TableCell>
                      <TableCell>
                        <Badge variant={e.principalCertified ? 'default' : 'secondary'} className="text-[10px]">
                          {e.principalCertified ? 'Certified' : 'Recorded'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
