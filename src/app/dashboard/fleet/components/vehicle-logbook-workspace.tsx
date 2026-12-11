'use client';

import * as React from 'react';
import { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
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
  Plus,
  CheckCircle2,
  Lock,
  Printer,
  Download,
  AlertTriangle,
  Search,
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

interface TyreRecord {
  id: string;
  serialNumber: string;
  manufacturer: string;
  vehicleReg: string;
  position: string;
  installOdometer: number;
  installDate: string;
  status: 'In Use' | 'Rotated' | 'Retreaded' | 'Disposed';
}

interface InspectionRecord {
  id: string;
  date: string;
  vehicleReg: string;
  inspector: string;
  checklistSummary: string;
  status: 'Passed' | 'Attention Required' | 'Restricted';
}

interface IncidentRecord {
  id: string;
  date: string;
  vehicleReg: string;
  driverName: string;
  category: 'Breakdown' | 'Minor Accident' | 'Major Accident';
  location: string;
  description: string;
  status: 'Open' | 'Resolved';
}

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
  const searchParams = useSearchParams();
  const [activeRegister, setActiveRegister] = useState<TransportRegisterId>('vehicle_logbook');

  useEffect(() => {
    const regParam = searchParams?.get('register') as TransportRegisterId | null;
    if (regParam && TRANSPORT_13_REGISTERS.some((r) => r.id === regParam)) {
      setActiveRegister(regParam);
    }
  }, [searchParams]);

  useDesktopCommandHandlers({
    op6: () => setActiveRegister('vehicle_logbook'),
  }, []);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>(new Date().toISOString().slice(0, 7));
  const [searchQuery, setSearchQuery] = useState('');

  const [entries, setEntries] = useState<VehicleLogbookEntry[]>([]);
  const [closedMonths, setClosedMonths] = useState<
    Array<{ vehicleId: string; month: string; locked: boolean }>
  >([]);

  // Supplementary operational registers (Tyres, Inspections, Accidents/Breakdowns)
  const [tyreRecords, setTyreRecords] = useState<TyreRecord[]>([]);
  const [inspectionRecords, setInspectionRecords] = useState<InspectionRecord[]>([]);
  const [incidentRecords, setIncidentRecords] = useState<IncidentRecord[]>([]);

  // Journey form
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [purpose, setPurpose] = useState<JourneyPurpose>('School route');
  const [driverName, setDriverName] = useState('');
  const [startLocation, setStartLocation] = useState('School Campus');
  const [destination, setDestination] = useState('');
  const [departureTime, setDepartureTime] = useState('07:30');
  const [arrivalTime, setArrivalTime] = useState('09:00');
  const [openingOdometer, setOpeningOdometer] = useState<number>(0);
  const [closingOdometer, setClosingOdometer] = useState<number>(0);

  // Tyre quick-add state
  const [tyreSerial, setTyreSerial] = useState('');
  const [tyreMake, setTyreMake] = useState('');
  const [tyrePos, setTyrePos] = useState('Front Left');
  const [tyreOdo, setTyreOdo] = useState<number>(0);

  // Inspection quick-add state
  const [inspectorName, setInspectorName] = useState('');
  const [inspNotes, setInspNotes] = useState('Brakes, Lights, Tyres, First-Aid, Fire Extinguisher OK');
  const [inspStatus, setInspStatus] = useState<InspectionRecord['status']>('Passed');

  // Incident quick-add state
  const [incCategory, setIncCategory] = useState<IncidentRecord['category']>('Breakdown');
  const [incLocation, setIncLocation] = useState('');
  const [incDesc, setIncDesc] = useState('');

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0],
    [vehicles, selectedVehicleId]
  );

  const selectedVehicleReg = useMemo(
    () => selectedVehicle?.registrationNumber || selectedVehicle?.vehicleNumber || 'All Vehicles',
    [selectedVehicle]
  );

  const vehicleMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const v of vehicles) map.set(v.id, v);
    return map;
  }, [vehicles]);

  const routeMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const r of routes) map.set(r.id, r);
    return map;
  }, [routes]);

  const q = searchQuery.trim().toLowerCase();

  const vehicleEntries = useMemo(() => {
    return entries
      .filter((e) => (selectedVehicleId === 'ALL' ? true : e.vehicleId === selectedVehicleId))
      .filter((e) => e.date.startsWith(selectedMonth))
      .filter(
        (e) =>
          !q ||
          e.vehicleRegistration.toLowerCase().includes(q) ||
          e.driverName.toLowerCase().includes(q) ||
          e.destination.toLowerCase().includes(q) ||
          e.serialNumber.toLowerCase().includes(q)
      );
  }, [entries, selectedVehicleId, selectedMonth, q]);

  const transportStudents = useMemo(() => {
    return students
      .filter((s) => s.transportEnrolled || s.transportRouteId || Number(s.transportFare || 0) > 0)
      .filter((s) => {
        if (selectedVehicleId === 'ALL') return true;
        const r = routeMap.get(s.transportRouteId);
        return r?.vehicleId === selectedVehicleId;
      })
      .filter(
        (s) =>
          !q ||
          String(s.name || '').toLowerCase().includes(q) ||
          String(s.admissionNumber || '').toLowerCase().includes(q) ||
          String(s.className || s.class || '').toLowerCase().includes(q)
      );
  }, [students, selectedVehicleId, routeMap, q]);

  const filteredFuelLogs = useMemo(() => {
    return fuelLogs
      .filter((f) => (selectedVehicleId === 'ALL' ? true : f.vehicleId === selectedVehicleId))
      .filter((f) => !selectedMonth || !f.date || String(f.date).startsWith(selectedMonth))
      .filter(
        (f) =>
          !q ||
          String(f.vehicleNumber || f.vehicleRegistration || '').toLowerCase().includes(q) ||
          String(f.vendorName || f.station || '').toLowerCase().includes(q)
      );
  }, [fuelLogs, selectedVehicleId, selectedMonth, q]);

  const filteredMaintenanceLogs = useMemo(() => {
    return maintenanceLogs
      .filter((m) => (selectedVehicleId === 'ALL' ? true : m.vehicleId === selectedVehicleId))
      .filter(
        (m) =>
          !q ||
          String(m.description || m.issue || '').toLowerCase().includes(q) ||
          String(m.vendorName || '').toLowerCase().includes(q)
      );
  }, [maintenanceLogs, selectedVehicleId, q]);

  const privateVanVehicles = useMemo(() => {
    return vehicles.filter(
      (v) =>
        v.ownership === 'Private' ||
        v.ownership === 'Private Van' ||
        v.isPrivateVan === true
    );
  }, [vehicles]);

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
      fuelPurchasedLitres: monthFuel.reduce((s, f) => s + Number(f.quantityLiters ?? f.litres ?? f.quantity ?? 0), 0),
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
        driverName: driverName.trim() || selectedVehicle?.driverName || 'Assigned Driver',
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
      driverName: driverName.trim() || selectedVehicle?.driverName || 'Assigned Driver',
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
    toast({
      title: validation.warnings.length ? 'Entry Added with Warning' : 'Logbook Entry Recorded',
      description: validation.warnings[0] || `${newEntry.serialNumber} · ${validation.distanceKm} km`,
    });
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
    let lines: string[] = [];
    if (activeRegister === 'student_transport' || activeRegister === 'transport_fee') {
      lines = [
        'AdmissionNo,StudentName,Class,Route,MonthlyFare,Status',
        ...transportStudents.map(
          (s) =>
            `"${s.admissionNumber || ''}","${s.name || ''}","${s.className || s.class || ''}","${routeMap.get(s.transportRouteId)?.routeName || s.transportRouteId || ''}",${Number(s.transportFare || 0)},"${s.transportEnrolled === false ? 'Discontinued' : 'Active'}"`
        ),
      ];
    } else if (activeRegister === 'fuel') {
      lines = [
        'Date,Vehicle,Litres,TotalCost,Odometer,Vendor',
        ...filteredFuelLogs.map(
          (f) =>
            `${f.date || ''},"${vehicleMap.get(f.vehicleId)?.registrationNumber || f.vehicleNumber || ''}",${f.quantityLiters ?? f.litres ?? f.quantity ?? 0},${f.totalCost || f.amount || 0},${f.odometer || 0},"${f.vendorName || f.station || ''}"`
        ),
      ];
    } else {
      lines = [
        'Serial,Date,Vehicle,Purpose,Driver,OpeningKm,ClosingKm,DistanceKm',
        ...vehicleEntries.map(
          (e) =>
            `${e.serialNumber},${e.date},${e.vehicleRegistration},${e.purpose},${e.driverName},${e.openingOdometer},${e.closingOdometer},${e.distanceKm}`
        ),
      ];
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sgpc-transport-${activeRegister}-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeRegMeta = TRANSPORT_13_REGISTERS.find((r) => r.id === activeRegister);

  const registerCounts: Record<TransportRegisterId, number> = {
    vehicle_logbook: vehicleEntries.length,
    daily_trip: routes.length + vehicleEntries.length,
    student_transport: transportStudents.length,
    driver_duty: vehicles.length,
    fuel: filteredFuelLogs.length,
    maintenance: filteredMaintenanceLogs.length,
    tyre: tyreRecords.length,
    private_van: privateVanVehicles.length,
    vehicle_inspection: inspectionRecords.length,
    accident_breakdown: incidentRecords.length,
    vehicle_document: vehicles.length,
    transport_fee: transportStudents.length,
    vehicle_movement: vehicleEntries.length,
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
                Shared live data across Vehicles, Routes, Students, Fuel, Maintenance &amp; Logbook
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
              {reg.number}. {reg.title} ({registerCounts[reg.id]})
            </Button>
          ))}
        </CardContent>
      </Card>

      {/* Active Register Header + Filters */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">
                {activeRegMeta?.number}. {activeRegMeta?.title} ·{' '}
                <span className="text-slate-500">{activeRegMeta?.punjabiTitle}</span>
              </CardTitle>
              <CardDescription>{activeRegMeta?.description}</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-2 text-slate-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search register..."
                  className="h-8 w-44 pl-8 text-xs"
                />
              </div>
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

          {/* 1, 2, 13: Logbook / Daily Trip / Vehicle Movement */}
          {(activeRegister === 'vehicle_logbook' ||
            activeRegister === 'daily_trip' ||
            activeRegister === 'vehicle_movement') && (
            <>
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

              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50">
                      <TableHead>Serial</TableHead>
                      <TableHead>Date / Time</TableHead>
                      <TableHead>Vehicle / Driver</TableHead>
                      <TableHead>Purpose &amp; Route</TableHead>
                      <TableHead className="text-right">Opening km</TableHead>
                      <TableHead className="text-right">Closing km</TableHead>
                      <TableHead className="text-right">Distance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {vehicleEntries.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-6 text-xs text-slate-500">
                          No journeys recorded for {selectedMonth}. Add a journey above.
                        </TableCell>
                      </TableRow>
                    ) : (
                      vehicleEntries.map((e) => (
                        <TableRow key={e.id}>
                          <TableCell className="font-mono text-xs">{e.serialNumber}</TableCell>
                          <TableCell className="text-xs">
                            <div>{e.date}</div>
                            <div className="text-slate-500">{e.departureTime}–{e.arrivalTime}</div>
                          </TableCell>
                          <TableCell className="text-xs">
                            <div className="font-medium">{e.vehicleRegistration}</div>
                            <div className="text-slate-500">{e.driverName}</div>
                          </TableCell>
                          <TableCell className="text-xs">
                            {e.purpose} · {e.startLocation} → {e.destination}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">{e.openingOdometer.toLocaleString('en-IN')}</TableCell>
                          <TableCell className="text-right font-mono text-xs">{e.closingOdometer.toLocaleString('en-IN')}</TableCell>
                          <TableCell className="text-right font-mono font-semibold text-xs">{e.distanceKm} km</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </>
          )}

          {/* 3 & 12: Student Transport Register & Transport Fee Register */}
          {(activeRegister === 'student_transport' || activeRegister === 'transport_fee') && (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead>Admission No.</TableHead>
                    <TableHead>Student Name</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead>Assigned Route</TableHead>
                    <TableHead className="text-right">Monthly Fee</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transportStudents.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-6 text-xs text-slate-500">
                        No student transport allocations found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    transportStudents.slice(0, 100).map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="font-mono text-xs">{s.admissionNumber || s.id}</TableCell>
                        <TableCell className="font-medium text-xs">{s.name}</TableCell>
                        <TableCell className="text-xs">{s.className || s.class || '—'}</TableCell>
                        <TableCell className="text-xs">
                          {routeMap.get(s.transportRouteId)?.routeName || s.transportRouteId || '—'}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          ₹{Number(s.transportFare || 0).toLocaleString('en-IN')}
                        </TableCell>
                        <TableCell>
                          <Badge variant={s.transportEnrolled === false ? 'secondary' : 'default'} className="text-[10px]">
                            {s.transportEnrolled === false ? 'Discontinued' : 'Active'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {/* 4: Driver Duty Register */}
          {activeRegister === 'driver_duty' && (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead>Vehicle</TableHead>
                    <TableHead>Driver Name</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Licence / Ownership</TableHead>
                    <TableHead>Trips Logged</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vehicles.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell className="font-medium text-xs">{v.registrationNumber || v.vehicleNumber}</TableCell>
                      <TableCell className="text-xs">{v.driverName || 'Unassigned'}</TableCell>
                      <TableCell className="text-xs">{v.driverPhone || '—'}</TableCell>
                      <TableCell className="text-xs">{v.driverLicense || v.ownership || 'Institutional'}</TableCell>
                      <TableCell className="text-xs">
                        {entries.filter((e) => e.vehicleId === v.id).length}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {/* 5: Fuel Register */}
          {activeRegister === 'fuel' && (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead>Date</TableHead>
                    <TableHead>Vehicle</TableHead>
                    <TableHead>Vendor / Station</TableHead>
                    <TableHead className="text-right">Quantity</TableHead>
                    <TableHead className="text-right">Odometer</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredFuelLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-6 text-xs text-slate-500">
                        No fuel logs for {selectedMonth}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredFuelLogs.map((f, idx) => (
                      <TableRow key={f.id || idx}>
                        <TableCell className="text-xs">{f.date}</TableCell>
                        <TableCell className="text-xs font-medium">
                          {vehicleMap.get(f.vehicleId)?.registrationNumber || f.vehicleNumber || f.vehicleId}
                        </TableCell>
                        <TableCell className="text-xs">{f.vendorName || f.station || '—'}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{f.quantityLiters ?? f.litres ?? f.quantity ?? 0} L</TableCell>
                        <TableCell className="text-right font-mono text-xs">{f.odometer || 0} km</TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold">
                          ₹{Number(f.totalCost || f.amount || 0).toLocaleString('en-IN')}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {/* 6: Maintenance Register */}
          {activeRegister === 'maintenance' && (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead>Date</TableHead>
                    <TableHead>Vehicle</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Vendor</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMaintenanceLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-6 text-xs text-slate-500">
                        No maintenance records found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredMaintenanceLogs.map((m, idx) => (
                      <TableRow key={m.id || idx}>
                        <TableCell className="text-xs">{m.date}</TableCell>
                        <TableCell className="text-xs font-medium">
                          {vehicleMap.get(m.vehicleId)?.registrationNumber || m.vehicleNumber || m.vehicleId}
                        </TableCell>
                        <TableCell className="text-xs">{m.description || m.issue || 'Service'}</TableCell>
                        <TableCell className="text-xs">{m.vendorName || '—'}</TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          ₹{Number(m.cost || 0).toLocaleString('en-IN')}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">{m.status || 'Recorded'}</Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {/* 7: Tyre Register */}
          {activeRegister === 'tyre' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3 rounded-lg border bg-slate-50">
                <Input value={tyreSerial} onChange={(e) => setTyreSerial(e.target.value)} placeholder="Tyre Serial No." className="h-8 text-xs" />
                <Input value={tyreMake} onChange={(e) => setTyreMake(e.target.value)} placeholder="Manufacturer" className="h-8 text-xs" />
                <Input value={tyrePos} onChange={(e) => setTyrePos(e.target.value)} placeholder="Position (e.g. Front Left)" className="h-8 text-xs" />
                <Input type="number" value={tyreOdo} onChange={(e) => setTyreOdo(Number(e.target.value))} placeholder="Install Odo" className="h-8 text-xs" />
                <Button
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => {
                    if (!tyreSerial.trim()) return;
                    setTyreRecords((prev) => [
                      {
                        id: `TYR-${Date.now()}`,
                        serialNumber: tyreSerial.trim(),
                        manufacturer: tyreMake.trim() || 'MRF',
                        vehicleReg: selectedVehicleReg,
                        position: tyrePos,
                        installOdometer: tyreOdo,
                        installDate: date,
                        status: 'In Use',
                      },
                      ...prev,
                    ]);
                    setTyreSerial('');
                  }}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Tyre
                </Button>
              </div>
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50">
                      <TableHead>Serial No.</TableHead>
                      <TableHead>Manufacturer</TableHead>
                      <TableHead>Vehicle / Position</TableHead>
                      <TableHead className="text-right">Install Odometer</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tyreRecords.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-6 text-xs text-slate-500">
                          No tyre records added yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      tyreRecords.map((t) => (
                        <TableRow key={t.id}>
                          <TableCell className="font-mono text-xs">{t.serialNumber}</TableCell>
                          <TableCell className="text-xs">{t.manufacturer}</TableCell>
                          <TableCell className="text-xs">{t.vehicleReg} · {t.position}</TableCell>
                          <TableCell className="text-right font-mono text-xs">{t.installOdometer.toLocaleString('en-IN')} km</TableCell>
                          <TableCell><Badge variant="outline" className="text-[10px]">{t.status}</Badge></TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* 8: Private Van Register */}
          {activeRegister === 'private_van' && (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead>Registration</TableHead>
                    <TableHead>Contractor / Driver</TableHead>
                    <TableHead>Capacity</TableHead>
                    <TableHead className="text-right">Monthly Contract</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {privateVanVehicles.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-6 text-xs text-slate-500">
                        No private/contracted vans registered.
                      </TableCell>
                    </TableRow>
                  ) : (
                    privateVanVehicles.map((v) => (
                      <TableRow key={v.id}>
                        <TableCell className="font-medium text-xs">{v.registrationNumber || v.vehicleNumber}</TableCell>
                        <TableCell className="text-xs">{v.contractorName || v.driverName || '—'}</TableCell>
                        <TableCell className="text-xs">{v.capacity || 0} seats</TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          ₹{Number(v.monthlyContractAmount || v.contractAmount || 0).toLocaleString('en-IN')}
                        </TableCell>
                        <TableCell><Badge variant="outline" className="text-[10px]">{v.status || 'Active'}</Badge></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {/* 9: Vehicle Inspection Register */}
          {activeRegister === 'vehicle_inspection' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3 rounded-lg border bg-slate-50">
                <Input value={inspectorName} onChange={(e) => setInspectorName(e.target.value)} placeholder="Inspecting Officer" className="h-8 text-xs" />
                <Input value={inspNotes} onChange={(e) => setInspNotes(e.target.value)} placeholder="Checklist findings" className="h-8 text-xs" />
                <select
                  value={inspStatus}
                  onChange={(e) => setInspStatus(e.target.value as InspectionRecord['status'])}
                  className="h-8 rounded-md border px-2 text-xs bg-white"
                >
                  <option>Passed</option>
                  <option>Attention Required</option>
                  <option>Restricted</option>
                </select>
                <Button
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => {
                    setInspectionRecords((prev) => [
                      {
                        id: `INSP-${Date.now()}`,
                        date,
                        vehicleReg: selectedVehicleReg,
                        inspector: inspectorName.trim() || 'Transport In-charge',
                        checklistSummary: inspNotes,
                        status: inspStatus,
                      },
                      ...prev,
                    ]);
                  }}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Record Inspection
                </Button>
              </div>
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50">
                      <TableHead>Date</TableHead>
                      <TableHead>Vehicle</TableHead>
                      <TableHead>Inspector</TableHead>
                      <TableHead>Checklist Findings</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inspectionRecords.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-6 text-xs text-slate-500">
                          No safety inspections recorded yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      inspectionRecords.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell className="text-xs">{r.date}</TableCell>
                          <TableCell className="text-xs font-medium">{r.vehicleReg}</TableCell>
                          <TableCell className="text-xs">{r.inspector}</TableCell>
                          <TableCell className="text-xs">{r.checklistSummary}</TableCell>
                          <TableCell>
                            <Badge variant={r.status === 'Passed' ? 'default' : 'destructive'} className="text-[10px]">
                              {r.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* 10: Accident & Breakdown Register */}
          {activeRegister === 'accident_breakdown' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3 rounded-lg border bg-slate-50">
                <select
                  value={incCategory}
                  onChange={(e) => setIncCategory(e.target.value as IncidentRecord['category'])}
                  className="h-8 rounded-md border px-2 text-xs bg-white"
                >
                  <option>Breakdown</option>
                  <option>Minor Accident</option>
                  <option>Major Accident</option>
                </select>
                <Input value={incLocation} onChange={(e) => setIncLocation(e.target.value)} placeholder="Location" className="h-8 text-xs" />
                <Input value={incDesc} onChange={(e) => setIncDesc(e.target.value)} placeholder="Incident description & action" className="h-8 text-xs" />
                <Button
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => {
                    if (!incDesc.trim()) return;
                    setIncidentRecords((prev) => [
                      {
                        id: `INC-${Date.now()}`,
                        date,
                        vehicleReg: selectedVehicleReg,
                        driverName: selectedVehicle?.driverName || 'Assigned Driver',
                        category: incCategory,
                        location: incLocation || 'Route',
                        description: incDesc,
                        status: 'Open',
                      },
                      ...prev,
                    ]);
                    setIncDesc('');
                  }}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Log Incident
                </Button>
              </div>
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50">
                      <TableHead>Date</TableHead>
                      <TableHead>Vehicle / Driver</TableHead>
                      <TableHead>Category &amp; Location</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {incidentRecords.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-6 text-xs text-slate-500">
                          No incidents or breakdowns reported.
                        </TableCell>
                      </TableRow>
                    ) : (
                      incidentRecords.map((inc) => (
                        <TableRow key={inc.id}>
                          <TableCell className="text-xs">{inc.date}</TableCell>
                          <TableCell className="text-xs font-medium">{inc.vehicleReg} · {inc.driverName}</TableCell>
                          <TableCell className="text-xs">{inc.category} ({inc.location})</TableCell>
                          <TableCell className="text-xs">{inc.description}</TableCell>
                          <TableCell><Badge variant="outline" className="text-[10px]">{inc.status}</Badge></TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* 11: Vehicle Document Register */}
          {activeRegister === 'vehicle_document' && (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead>Vehicle</TableHead>
                    <TableHead>Insurance Expiry</TableHead>
                    <TableHead>Fitness Expiry</TableHead>
                    <TableHead>Permit / PUC</TableHead>
                    <TableHead>Compliance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vehicles.map((v) => {
                    const today = new Date().toISOString().slice(0, 10);
                    const insExpired = v.insuranceExpiry && v.insuranceExpiry < today;
                    const fitExpired = v.fitnessExpiry && v.fitnessExpiry < today;
                    return (
                      <TableRow key={v.id}>
                        <TableCell className="font-medium text-xs">{v.registrationNumber || v.vehicleNumber}</TableCell>
                        <TableCell className="text-xs">{v.insuranceExpiry || 'Not recorded'}</TableCell>
                        <TableCell className="text-xs">{v.fitnessExpiry || 'Not recorded'}</TableCell>
                        <TableCell className="text-xs">{v.permitExpiry || v.pollutionExpiry || '—'}</TableCell>
                        <TableCell>
                          <Badge variant={insExpired || fitExpired ? 'destructive' : 'default'} className="text-[10px]">
                            {insExpired || fitExpired ? 'Renewal Due' : 'Valid'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
