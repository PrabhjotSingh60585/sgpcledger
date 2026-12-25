'use client';

import * as React from 'react';
import { useMemo, useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { useDesktopCommandHandlers } from '@/lib/desktop-command-engine';
import { useFirestore } from '@/firebase/provider';
import { collection, doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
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
  Sparkles,
  Fuel,
  ShieldCheck,
  Play,
} from 'lucide-react';
import {
  validateLogbookEntry,
  buildMonthlyLogbookClosing,
  getNextOpeningOdometer,
  autoBuildScheduledRouteTrips,
  autoBuildMonthlyRouteTrips,
  autoBuildFuelSyncTrips,
  autoBuildMaintenanceSyncTrips,
  buildRouteSnapshot,
  buildGoogleMapsRouteUrl,
  computePlannedVsActual,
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
  vehicleId?: string;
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

interface ClosedMonthRecord {
  id?: string;
  vehicleId: string;
  month: string;
  locked: boolean;
  closedAt?: string;
}

interface VehicleLogbookWorkspaceProps {
  branchId: string;
  vehicles: any[];
  fuelLogs: any[];
  maintenanceLogs: any[];
  students: any[];
  routes: any[];
  feeReceipts?: any[];
}

function csvCell(val: unknown): string {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function VehicleLogbookWorkspace({
  branchId,
  vehicles,
  fuelLogs,
  maintenanceLogs,
  students,
  routes,
  feeReceipts = [],
}: VehicleLogbookWorkspaceProps) {
  const db = useFirestore();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const [activeRegister, setActiveRegister] = useState<TransportRegisterId>('vehicle_logbook');

  useEffect(() => {
    const regParam = searchParams?.get('register') as TransportRegisterId | null;
    if (regParam && TRANSPORT_13_REGISTERS.some((r) => r.id === regParam)) {
      setActiveRegister(regParam);
    }
  }, [searchParams]);

  useDesktopCommandHandlers(
    {
      op6: () => setActiveRegister('vehicle_logbook'),
    },
    []
  );

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>(new Date().toISOString().slice(0, 7));
  const [searchQuery, setSearchQuery] = useState('');

  const [entries, setEntries] = useState<VehicleLogbookEntry[]>([]);
  const [closedMonths, setClosedMonths] = useState<ClosedMonthRecord[]>([]);

  // Supplementary operational registers (Tyres, Inspections, Accidents/Breakdowns)
  const [tyreRecords, setTyreRecords] = useState<TyreRecord[]>([]);
  const [inspectionRecords, setInspectionRecords] = useState<InspectionRecord[]>([]);
  const [incidentRecords, setIncidentRecords] = useState<IncidentRecord[]>([]);

  // Journey form
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [formVehicleId, setFormVehicleId] = useState<string>('');
  const [formRouteId, setFormRouteId] = useState<string>('');
  const [purpose, setPurpose] = useState<JourneyPurpose>('School route');
  const [driverName, setDriverName] = useState('');
  const [startLocation, setStartLocation] = useState('School Campus');
  const [destination, setDestination] = useState('');
  const [departureTime, setDepartureTime] = useState('07:30');
  const [arrivalTime, setArrivalTime] = useState('09:00');
  const [openingOdometer, setOpeningOdometer] = useState<number>(0);
  const [closingOdometer, setClosingOdometer] = useState<number>(0);
  const [authorisingOfficer, setAuthorisingOfficer] = useState('');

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

  const canUseFirestore = Boolean(db && branchId && branchId !== 'DEFAULT' && branchId !== 'ALL');
  const localStorageKey = `sgpc_transport_registers_${branchId || 'DEFAULT'}`;

  // Load & sync from Firestore (or localStorage fallback)
  useEffect(() => {
    if (!canUseFirestore || !db) {
      try {
        const raw = localStorage.getItem(localStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed.entries)) setEntries(parsed.entries);
          if (Array.isArray(parsed.closedMonths)) setClosedMonths(parsed.closedMonths);
          if (Array.isArray(parsed.tyreRecords)) setTyreRecords(parsed.tyreRecords);
          if (Array.isArray(parsed.inspectionRecords)) setInspectionRecords(parsed.inspectionRecords);
          if (Array.isArray(parsed.incidentRecords)) setIncidentRecords(parsed.incidentRecords);
        }
      } catch {
        // Ignore corrupt local cache
      }
      return;
    }

    const unsubs: Array<() => void> = [];
    const safeSub = <T,>(
      subcol: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      sortFn?: (a: T, b: T) => number
    ) => {
      const colRef = collection(db, 'branch_transport_store', branchId, subcol);
      unsubs.push(
        onSnapshot(
          colRef,
          (snap) => {
            const list = snap.docs.map((d) => d.data() as T);
            if (sortFn) list.sort(sortFn);
            setter(list);
          },
          () => {
            // Silently ignore if offline or rules not yet deployed
          }
        )
      );
    };

    safeSub<VehicleLogbookEntry>('logbook_entries', setEntries, (a, b) =>
      `${b.date}-${b.departureTime}`.localeCompare(`${a.date}-${a.departureTime}`)
    );
    safeSub<ClosedMonthRecord>('closed_months', setClosedMonths);
    safeSub<TyreRecord>('tyre_records', setTyreRecords, (a, b) =>
      b.installDate.localeCompare(a.installDate)
    );
    safeSub<InspectionRecord>('inspection_records', setInspectionRecords, (a, b) =>
      b.date.localeCompare(a.date)
    );
    safeSub<IncidentRecord>('incident_records', setIncidentRecords, (a, b) =>
      b.date.localeCompare(a.date)
    );

    return () => unsubs.forEach((u) => u());
  }, [canUseFirestore, db, branchId, localStorageKey]);

  // Persist local fallback whenever state changes
  useEffect(() => {
    if (canUseFirestore) return;
    try {
      localStorage.setItem(
        localStorageKey,
        JSON.stringify({
          entries,
          closedMonths,
          tyreRecords,
          inspectionRecords,
          incidentRecords,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [canUseFirestore, localStorageKey, entries, closedMonths, tyreRecords, inspectionRecords, incidentRecords]);

  const persistSubDoc = useCallback(
    async (subcol: string, id: string, payload: Record<string, any>) => {
      if (!canUseFirestore || !db) return;
      try {
        await setDoc(doc(db, 'branch_transport_store', branchId, subcol, id), payload, {
          merge: true,
        });
      } catch {
        // Local state already updated
      }
    },
    [canUseFirestore, db, branchId]
  );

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

  // Keep form vehicle synced with top filter or default first vehicle
  useEffect(() => {
    if (selectedVehicleId !== 'ALL') {
      setFormVehicleId(selectedVehicleId);
    } else if (!formVehicleId && vehicles.length > 0) {
      setFormVehicleId(vehicles[0].id);
    }
  }, [selectedVehicleId, vehicles, formVehicleId]);

  const activeFormVehicle = useMemo(
    () => vehicleMap.get(formVehicleId) || selectedVehicle,
    [vehicleMap, formVehicleId, selectedVehicle]
  );

  // Smart auto-fill when formVehicleId changes
  useEffect(() => {
    if (!activeFormVehicle) return;
    const nextOdo = getNextOpeningOdometer({
      vehicleId: activeFormVehicle.id,
      entries,
      vehicle: activeFormVehicle,
      fuelLogs,
    });
    const matchedRoute = routes.find((r) => r.vehicleId === activeFormVehicle.id);
    const estKm = Number(matchedRoute?.distanceKm ?? matchedRoute?.estimatedKm ?? 18);

    setDriverName(activeFormVehicle.driverName || '');
    setOpeningOdometer(nextOdo);
    setClosingOdometer(nextOdo + estKm);
    if (matchedRoute) {
      setFormRouteId(matchedRoute.id);
      setDestination(matchedRoute.routeName || matchedRoute.name || '');
    } else {
      setFormRouteId('');
    }
  }, [activeFormVehicle, entries, fuelLogs, routes]);

  const activeFormRouteSnapshot = useMemo(() => {
    if (!formRouteId) return null;
    const route = routeMap.get(formRouteId);
    if (!route) return null;
    const v = vehicleMap.get(route.vehicleId || formVehicleId) || activeFormVehicle;
    return buildRouteSnapshot({ route, vehicle: v, students });
  }, [formRouteId, formVehicleId, routeMap, vehicleMap, activeFormVehicle, students]);

  const activeRouteMapsUrl = useMemo(
    () => buildGoogleMapsRouteUrl(activeFormRouteSnapshot),
    [activeFormRouteSnapshot]
  );

  const liveDistanceComparison = useMemo(
    () =>
      computePlannedVsActual(
        activeFormRouteSnapshot?.plannedDistanceKm,
        Math.max(0, Number(closingOdometer) - Number(openingOdometer))
      ),
    [activeFormRouteSnapshot?.plannedDistanceKm, closingOdometer, openingOdometer]
  );

  const handleSelectFormRoute = (rId: string) => {
    setFormRouteId(rId);
    const route = routeMap.get(rId);
    if (!route) return;
    const assignedVehicle = route.vehicleId ? vehicleMap.get(route.vehicleId) : activeFormVehicle;
    const snap = buildRouteSnapshot({ route, vehicle: assignedVehicle, students });
    if (route.vehicleId && vehicleMap.has(route.vehicleId)) {
      setFormVehicleId(route.vehicleId);
    }
    const nextOdo = assignedVehicle
      ? getNextOpeningOdometer({
          vehicleId: assignedVehicle.id,
          entries,
          vehicle: assignedVehicle,
          fuelLogs,
        })
      : Number(openingOdometer);
    const estKm = Number(snap?.plannedDistanceKm ?? route.distanceKm ?? route.estimatedKm ?? 18);

    setDriverName(snap?.driverName || assignedVehicle?.driverName || driverName);
    setStartLocation(snap?.source || 'School Campus');
    setDestination(snap?.destination || route.routeName || route.name || '');
    if (snap?.morningDeparture) setDepartureTime(snap.morningDeparture);
    if (snap?.morningArrival) setArrivalTime(snap.morningArrival);
    setOpeningOdometer(nextOdo);
    setClosingOdometer(nextOdo + estKm);
  };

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
          e.serialNumber.toLowerCase().includes(q) ||
          e.purpose.toLowerCase().includes(q)
      );
  }, [entries, selectedVehicleId, selectedMonth, q]);

  const transportStudents = useMemo(() => {
    return students
      .filter((s) =>
        s.transportEnrolled === false
          ? false
          : Boolean(s.transportEnrolled || s.transportRouteId || Number(s.transportFare || 0) > 0)
      )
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
          String(s.className || s.class || '').toLowerCase().includes(q) ||
          String(routeMap.get(s.transportRouteId)?.routeName || '').toLowerCase().includes(q)
      );
  }, [students, selectedVehicleId, routeMap, q]);

  const filteredFuelLogs = useMemo(() => {
    return fuelLogs
      .filter((f) => (selectedVehicleId === 'ALL' ? true : f.vehicleId === selectedVehicleId))
      .filter((f) => !selectedMonth || !f.date || String(f.date).startsWith(selectedMonth))
      .filter(
        (f) =>
          !q ||
          String(vehicleMap.get(f.vehicleId)?.registrationNumber || f.vehicleNumber || '').toLowerCase().includes(q) ||
          String(f.fuelStation || f.vendorName || f.station || '').toLowerCase().includes(q)
      );
  }, [fuelLogs, selectedVehicleId, selectedMonth, q, vehicleMap]);

  const filteredMaintenanceLogs = useMemo(() => {
    return maintenanceLogs
      .filter((m) => (selectedVehicleId === 'ALL' ? true : m.vehicleId === selectedVehicleId))
      .filter((m) => {
        const mDate = String(m.serviceDate || m.date || '');
        return !selectedMonth || !mDate || mDate.startsWith(selectedMonth);
      })
      .filter(
        (m) =>
          !q ||
          String(m.details || m.description || m.issue || m.serviceType || '').toLowerCase().includes(q) ||
          String(m.garageName || m.vendorName || '').toLowerCase().includes(q)
      );
  }, [maintenanceLogs, selectedVehicleId, selectedMonth, q]);

  const privateVanVehicles = useMemo(() => {
    return vehicles
      .filter(
        (v) =>
          v.ownership === 'Private' ||
          v.ownership === 'Private Van' ||
          v.isPrivateVan === true
      )
      .filter(
        (v) =>
          !q ||
          String(v.registrationNumber || v.vehicleNumber || '').toLowerCase().includes(q) ||
          String(v.contractorName || v.driverName || '').toLowerCase().includes(q)
      );
  }, [vehicles, q]);

  // Scheduled Daily Trips (Morning + Afternoon per active route) for selected `date`
  const dailyTripSchedule = useMemo(() => {
    const rows: Array<{
      key: string;
      route: any;
      vehicle: any;
      shift: 'Morning' | 'Afternoon';
      dep: string;
      arr: string;
      passengers: number;
      loggedEntry?: VehicleLogbookEntry;
    }> = [];

    for (const r of routes) {
      if (r.status === 'Inactive' || r.status === 'Archived') continue;
      if (selectedVehicleId !== 'ALL' && r.vehicleId !== selectedVehicleId) continue;
      const v = vehicleMap.get(r.vehicleId);
      const rName = r.routeName || r.name || r.id;
      const passengers = students.filter(
        (s) => s.transportEnrolled !== false && s.transportRouteId === r.id
      ).length;

      for (const shift of ['Morning', 'Afternoon'] as const) {
        const dep = shift === 'Morning' ? r.morningDeparture || '07:15' : r.afternoonDeparture || '14:15';
        const arr = shift === 'Morning' ? r.morningArrival || '08:30' : r.afternoonArrival || '15:30';
        const loggedEntry = entries.find(
          (e) =>
            e.date === date &&
            e.vehicleId === r.vehicleId &&
            (e.routeId === r.id || e.destination.includes(rName)) &&
            e.departureTime === dep
        );
        if (
          q &&
          !rName.toLowerCase().includes(q) &&
          !String(v?.registrationNumber || v?.vehicleNumber || '').toLowerCase().includes(q)
        ) {
          continue;
        }
        rows.push({ key: `${r.id}-${shift}`, route: r, vehicle: v, shift, dep, arr, passengers, loggedEntry });
      }
    }
    return rows;
  }, [routes, selectedVehicleId, vehicleMap, students, entries, date, q]);

  const closingStatement = useMemo(() => {
    const vId = selectedVehicle?.id || 'DEFAULT';
    const vReg = selectedVehicle?.registrationNumber || selectedVehicle?.vehicleNumber || 'Fleet';
    const monthFuel = fuelLogs.filter(
      (f) => (!selectedVehicle || f.vehicleId === vId) && String(f.date || '').startsWith(selectedMonth)
    );
    const monthMaint = maintenanceLogs.filter(
      (m) =>
        (!selectedVehicle || m.vehicleId === vId) &&
        String(m.serviceDate || m.date || '').startsWith(selectedMonth)
    );
    return buildMonthlyLogbookClosing({
      branchId,
      vehicleId: vId,
      vehicleRegistration: vReg,
      month: selectedMonth,
      entries,
      fuelExpenditure: monthFuel.reduce((s, f) => s + Number(f.totalCost || f.amount || 0), 0),
      fuelPurchasedLitres: monthFuel.reduce(
        (s, f) => s + Number(f.quantityLiters ?? f.litres ?? f.quantity ?? 0),
        0
      ),
      maintenanceExpenditure: monthMaint.reduce((s, m) => s + Number(m.cost || 0), 0),
    });
  }, [branchId, selectedVehicle, selectedMonth, entries, fuelLogs, maintenanceLogs]);

  const isMonthLocked = closedMonths.some(
    (c) => c.vehicleId === (selectedVehicle?.id || 'DEFAULT') && c.month === selectedMonth && c.locked
  );

  const handleAddEntry = async () => {
    const targetVehicle = activeFormVehicle;
    const vId = targetVehicle?.id || 'DEFAULT';
    const vReg = targetVehicle?.registrationNumber || targetVehicle?.vehicleNumber || 'PB-11-XX';

    const validation = validateLogbookEntry({
      entry: {
        branchId,
        date,
        vehicleId: vId,
        vehicleRegistration: vReg,
        driverId: driverName.trim().toLowerCase().replace(/\s+/g, '_') || 'driver',
        driverName: driverName.trim() || targetVehicle?.driverName || 'Assigned Driver',
        purpose,
        startLocation,
        destination: destination.trim() || 'Route Destination',
        routeId: formRouteId || undefined,
        departureTime,
        arrivalTime,
        openingOdometer: Number(openingOdometer),
        closingOdometer: Number(closingOdometer),
        authorisingOfficer: authorisingOfficer.trim() || undefined,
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

    const comparison = computePlannedVsActual(
      activeFormRouteSnapshot?.plannedDistanceKm,
      validation.distanceKm
    );

    const newEntry: VehicleLogbookEntry = {
      id: `LOG-${Date.now()}`,
      serialNumber: `LOG-${date.slice(0, 4)}-${String(entries.length + 1).padStart(4, '0')}`,
      branchId,
      date,
      vehicleId: vId,
      vehicleRegistration: vReg,
      driverId: driverName.trim().toLowerCase().replace(/\s+/g, '_') || 'driver',
      driverName: driverName.trim() || targetVehicle?.driverName || 'Assigned Driver',
      purpose,
      startLocation,
      destination: destination.trim() || 'Route Destination',
      routeId: formRouteId || undefined,
      routeVersion: activeFormRouteSnapshot?.routeVersion,
      routeSnapshot: activeFormRouteSnapshot || undefined,
      plannedDistanceKm: comparison.plannedDistanceKm ?? undefined,
      distanceVarianceKm: comparison.varianceKm ?? undefined,
      deviationPercent: comparison.deviationPercent ?? undefined,
      deviationFlagged: comparison.flagged,
      passengerCount: activeFormRouteSnapshot?.passengerCount,
      departureTime,
      arrivalTime,
      openingOdometer: Number(openingOdometer),
      closingOdometer: Number(closingOdometer),
      distanceKm: validation.distanceKm,
      authorisingOfficer: authorisingOfficer.trim() || undefined,
      driverAcknowledged: true,
      inchargeVerified: false,
      principalCertified: false,
      createdAt: new Date().toISOString(),
      createdBy: 'Transport In-charge',
    };

    setEntries((prev) => [newEntry, ...prev]);
    await persistSubDoc('logbook_entries', newEntry.id, newEntry);
    const nextClose = Number(closingOdometer);
    setOpeningOdometer(nextClose);
    setClosingOdometer(nextClose + 18);
    toast({
      title: validation.warnings.length ? 'Entry Added with Warning' : 'Logbook Entry Recorded',
      description: validation.warnings[0] || `${newEntry.serialNumber} · ${validation.distanceKm} km`,
    });
  };

  const handleAutoGenerateTrips = async (onlyRouteId?: string, onlyShift?: 'Morning' | 'Afternoon') => {
    const targetRoutes = routes.filter((r) => {
      if (onlyRouteId && r.id !== onlyRouteId) return false;
      if (selectedVehicleId !== 'ALL' && r.vehicleId !== selectedVehicleId) return false;
      return true;
    });

    const { generated, skipped } = autoBuildScheduledRouteTrips({
      branchId,
      date,
      vehicles,
      routes: targetRoutes,
      existingEntries: entries,
      closedMonths,
      students,
      includeMorning: !onlyShift || onlyShift === 'Morning',
      includeAfternoon: !onlyShift || onlyShift === 'Afternoon',
    });

    if (generated.length === 0) {
      toast({
        title: 'No New Trips Generated',
        description: skipped.length
          ? `${skipped.length} scheduled trip(s) skipped (${skipped[0].reason}).`
          : 'No active routes with assigned vehicles found.',
      });
      return;
    }

    setEntries((prev) => [...generated, ...prev]);
    for (const item of generated) {
      await persistSubDoc('logbook_entries', item.id, item);
    }

    toast({
      title: `Auto-Generated ${generated.length} Logbook Trip(s)`,
      description: skipped.length
        ? `Recorded ${generated.length} trip(s) for ${date}; skipped ${skipped.length}.`
        : `All ${generated.length} scheduled trip(s) recorded with sequential odometers.`,
    });
  };

  const handleAutoSyncFuel = async () => {
    const targetFuel =
      selectedVehicleId === 'ALL'
        ? fuelLogs
        : fuelLogs.filter((f) => f.vehicleId === selectedVehicleId);
    const targetMaint =
      selectedVehicleId === 'ALL'
        ? maintenanceLogs
        : maintenanceLogs.filter((m) => m.vehicleId === selectedVehicleId);

    const fuelRes = autoBuildFuelSyncTrips({
      branchId,
      month: selectedMonth,
      vehicles,
      fuelLogs: targetFuel,
      existingEntries: entries,
      closedMonths,
    });

    const maintRes = autoBuildMaintenanceSyncTrips({
      branchId,
      month: selectedMonth,
      vehicles,
      maintenanceLogs: targetMaint,
      existingEntries: [...entries, ...fuelRes.generated],
      closedMonths,
    });

    const allGenerated = [...fuelRes.generated, ...maintRes.generated];

    if (allGenerated.length === 0) {
      toast({
        title: 'Fuel & Service Registers Already Synced',
        description: `No unlinked fuel or maintenance logs found for ${selectedMonth}.`,
      });
      return;
    }

    setEntries((prev) => [...allGenerated, ...prev]);
    for (const item of allGenerated) {
      await persistSubDoc('logbook_entries', item.id, item);
    }

    toast({
      title: `Synced ${allGenerated.length} Fuel/Service Journey(s)`,
      description: `Added ${fuelRes.generated.length} fuel & ${maintRes.generated.length} maintenance trip(s) for ${selectedMonth}.`,
    });
  };

  const handleAutoGenerateMonthTrips = async () => {
    const targetRoutes =
      selectedVehicleId === 'ALL'
        ? routes
        : routes.filter((r) => r.vehicleId === selectedVehicleId);

    const todayStr = new Date().toISOString().slice(0, 10);
    const upToDate = selectedMonth === todayStr.slice(0, 7) ? todayStr : undefined;

    const { generated, daysProcessed, skippedCount } = autoBuildMonthlyRouteTrips({
      branchId,
      month: selectedMonth,
      upToDate,
      vehicles,
      routes: targetRoutes,
      existingEntries: entries,
      closedMonths,
      students,
    });

    if (generated.length === 0) {
      toast({
        title: 'Month Already Populated',
        description: `Processed ${daysProcessed} working day(s); ${skippedCount} trip(s) already logged or skipped.`,
      });
      return;
    }

    setEntries((prev) => [...generated, ...prev]);
    for (const item of generated) {
      await persistSubDoc('logbook_entries', item.id, item);
    }

    toast({
      title: `Auto-Filled ${generated.length} Monthly Trip(s)`,
      description: `Covered ${daysProcessed} working day(s) in ${selectedMonth} (Sundays excluded).`,
    });
  };

  const handleToggleVerifyEntry = async (
    entry: VehicleLogbookEntry,
    field: 'inchargeVerified' | 'principalCertified'
  ) => {
    const updated = { ...entry, [field]: !entry[field] };
    setEntries((prev) => prev.map((e) => (e.id === entry.id ? updated : e)));
    if (canUseFirestore && db) {
      try {
        await updateDoc(doc(db, 'branch_transport_store', branchId, 'logbook_entries', entry.id), {
          [field]: updated[field],
        });
      } catch {
        // Already updated locally
      }
    }
  };

  const handleCloseMonth = async () => {
    const vId = selectedVehicle?.id || 'DEFAULT';
    const record: ClosedMonthRecord = {
      id: `${vId}_${selectedMonth}`,
      vehicleId: vId,
      month: selectedMonth,
      locked: true,
      closedAt: new Date().toISOString(),
    };
    setClosedMonths((prev) => [...prev.filter((c) => c.id !== record.id), record]);
    await persistSubDoc('closed_months', record.id!, record);
    toast({
      title: 'Monthly Logbook Closed & Locked',
      description: `${closingStatement.vehicleRegistration} (${selectedMonth}) certified and locked.`,
    });
  };

  const handleExportRegisterCsv = () => {
    let lines: string[] = [];
    switch (activeRegister) {
      case 'student_transport':
        lines = [
          'AdmissionNo,StudentName,Class,Route,PickupStop,Vehicle,Direction,Status',
          ...transportStudents.map((s) => {
            const r = routeMap.get(s.transportRouteId);
            const v = r?.vehicleId ? vehicleMap.get(r.vehicleId) : undefined;
            return [
              csvCell(s.admissionNumber || s.id),
              csvCell(s.name),
              csvCell(s.className || s.class || ''),
              csvCell(r?.routeName || s.transportRouteId || ''),
              csvCell(s.transportStop || s.pickupStop || ''),
              csvCell(v?.registrationNumber || v?.vehicleNumber || ''),
              csvCell(s.transportDirection || 'Both Sides'),
              csvCell(s.transportEnrolled === false ? 'Discontinued' : 'Active'),
            ].join(',');
          }),
        ];
        break;
      case 'transport_fee':
        lines = [
          'AdmissionNo,StudentName,Class,Route,MonthlyFee,Concession,NetDemand,Status',
          ...transportStudents.map((s) => {
            const fee = Number(s.transportFare || s.monthlyTransportFee || 0);
            const conc = Number(s.transportConcession || s.transportDiscount || 0);
            return [
              csvCell(s.admissionNumber || s.id),
              csvCell(s.name),
              csvCell(s.className || s.class || ''),
              csvCell(routeMap.get(s.transportRouteId)?.routeName || s.transportRouteId || ''),
              fee,
              conc,
              Math.max(0, fee - conc),
              csvCell(s.transportEnrolled === false ? 'Discontinued' : 'Active'),
            ].join(',');
          }),
        ];
        break;
      case 'daily_trip':
        lines = [
          'Date,Shift,Route,Vehicle,Driver,Departure,Arrival,Passengers,Status,Serial',
          ...dailyTripSchedule.map((row) =>
            [
              csvCell(date),
              csvCell(row.shift),
              csvCell(row.route.routeName || row.route.name || row.route.id),
              csvCell(row.vehicle?.registrationNumber || row.vehicle?.vehicleNumber || ''),
              csvCell(row.route.driverName || row.vehicle?.driverName || ''),
              csvCell(row.dep),
              csvCell(row.arr),
              row.passengers,
              csvCell(row.loggedEntry ? 'Completed' : 'Pending'),
              csvCell(row.loggedEntry?.serialNumber || ''),
            ].join(',')
          ),
        ];
        break;
      case 'driver_duty':
        lines = [
          'Vehicle,DriverName,Phone,LicenseOrOwnership,TripsThisMonth,KmThisMonth',
          ...vehicles.map((v) => {
            const vTrips = vehicleEntries.filter((e) => e.vehicleId === v.id);
            const km = vTrips.reduce((s, e) => s + e.distanceKm, 0);
            return [
              csvCell(v.registrationNumber || v.vehicleNumber),
              csvCell(v.driverName || 'Unassigned'),
              csvCell(v.driverPhone || ''),
              csvCell(v.driverLicense || v.ownership || 'Institutional'),
              vTrips.length,
              km,
            ].join(',');
          }),
        ];
        break;
      case 'fuel':
        lines = [
          'Date,Vehicle,Vendor,Litres,Odometer,Amount',
          ...filteredFuelLogs.map((f) =>
            [
              csvCell(f.date || ''),
              csvCell(vehicleMap.get(f.vehicleId)?.registrationNumber || f.vehicleNumber || ''),
              csvCell(f.fuelStation || f.vendorName || f.station || ''),
              f.quantityLiters ?? f.litres ?? f.quantity ?? 0,
              f.odometer || 0,
              f.totalCost || f.amount || 0,
            ].join(',')
          ),
        ];
        break;
      case 'maintenance':
        lines = [
          'Date,Vehicle,Description,Vendor,Cost,Status',
          ...filteredMaintenanceLogs.map((m) =>
            [
              csvCell(m.serviceDate || m.date || ''),
              csvCell(vehicleMap.get(m.vehicleId)?.registrationNumber || m.vehicleNumber || ''),
              csvCell(m.details || m.description || m.issue || m.serviceType || 'Service'),
              csvCell(m.garageName || m.vendorName || ''),
              Number(m.cost || 0),
              csvCell(m.status || 'Recorded'),
            ].join(',')
          ),
        ];
        break;
      case 'tyre':
        lines = [
          'SerialNo,Manufacturer,Vehicle,Position,InstallOdometer,InstallDate,Status',
          ...tyreRecords.map((t) =>
            [
              csvCell(t.serialNumber),
              csvCell(t.manufacturer),
              csvCell(t.vehicleReg),
              csvCell(t.position),
              t.installOdometer,
              csvCell(t.installDate),
              csvCell(t.status),
            ].join(',')
          ),
        ];
        break;
      case 'private_van':
        lines = [
          'Registration,ContractorOrDriver,Phone,Capacity,MonthlyContract,Status',
          ...privateVanVehicles.map((v) =>
            [
              csvCell(v.registrationNumber || v.vehicleNumber),
              csvCell(v.contractorName || v.driverName || ''),
              csvCell(v.driverPhone || ''),
              v.capacity || 0,
              Number(v.monthlyContractAmount || v.contractAmount || 0),
              csvCell(v.status || 'Active'),
            ].join(',')
          ),
        ];
        break;
      case 'vehicle_inspection':
        lines = [
          'Date,Vehicle,Inspector,ChecklistFindings,Status',
          ...inspectionRecords.map((r) =>
            [
              csvCell(r.date),
              csvCell(r.vehicleReg),
              csvCell(r.inspector),
              csvCell(r.checklistSummary),
              csvCell(r.status),
            ].join(',')
          ),
        ];
        break;
      case 'accident_breakdown':
        lines = [
          'Date,Vehicle,Driver,Category,Location,Description,Status',
          ...incidentRecords.map((inc) =>
            [
              csvCell(inc.date),
              csvCell(inc.vehicleReg),
              csvCell(inc.driverName),
              csvCell(inc.category),
              csvCell(inc.location),
              csvCell(inc.description),
              csvCell(inc.status),
            ].join(',')
          ),
        ];
        break;
      case 'vehicle_document':
        lines = [
          'Vehicle,InsuranceExpiry,FitnessExpiry,PermitOrPUC,Status',
          ...vehicles.map((v) => {
            const today = new Date().toISOString().slice(0, 10);
            const expired =
              (v.insuranceExpiry && v.insuranceExpiry < today) ||
              (v.fitnessExpiry && v.fitnessExpiry < today);
            return [
              csvCell(v.registrationNumber || v.vehicleNumber),
              csvCell(v.insuranceExpiry || 'Not recorded'),
              csvCell(v.fitnessExpiry || 'Not recorded'),
              csvCell(v.permitExpiry || v.pollutionExpiry || ''),
              csvCell(expired ? 'Renewal Due' : 'Valid'),
            ].join(',');
          }),
        ];
        break;
      case 'vehicle_movement':
        lines = [
          'Serial,Date,GateOut,GateIn,Vehicle,Driver,Purpose,From,To,Officer,Passengers,DistanceKm',
          ...vehicleEntries.map((e) =>
            [
              csvCell(e.serialNumber),
              csvCell(e.date),
              csvCell(e.departureTime),
              csvCell(e.arrivalTime),
              csvCell(e.vehicleRegistration),
              csvCell(e.driverName),
              csvCell(e.purpose),
              csvCell(e.startLocation),
              csvCell(e.destination),
              csvCell(e.authorisingOfficer || 'Transport In-charge'),
              e.passengerCount ?? 0,
              e.distanceKm,
            ].join(',')
          ),
        ];
        break;
      case 'vehicle_logbook':
      default:
        lines = [
          'Serial,Date,Departure,Arrival,Vehicle,Purpose,Driver,OpeningKm,ClosingKm,DistanceKm,InchargeVerified,PrincipalCertified',
          ...vehicleEntries.map((e) =>
            [
              csvCell(e.serialNumber),
              csvCell(e.date),
              csvCell(e.departureTime),
              csvCell(e.arrivalTime),
              csvCell(e.vehicleRegistration),
              csvCell(e.purpose),
              csvCell(e.driverName),
              e.openingOdometer,
              e.closingOdometer,
              e.distanceKm,
              e.inchargeVerified ? 'Yes' : 'No',
              e.principalCertified ? 'Yes' : 'No',
            ].join(',')
          ),
        ];
        break;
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
    daily_trip: dailyTripSchedule.length,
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
                Shared live data across Vehicles, Routes, Students, Fuel, Maintenance &amp; Automated Logbook
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="default"
                className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                onClick={() => handleAutoGenerateTrips()}
                disabled={isMonthLocked}
              >
                <Sparkles className="h-3.5 w-3.5 mr-1" /> Auto-Generate Trips ({date})
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                onClick={handleAutoGenerateMonthTrips}
                disabled={isMonthLocked}
              >
                <Sparkles className="h-3.5 w-3.5 mr-1" /> Auto-Fill Month ({selectedMonth})
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={handleAutoSyncFuel}
                disabled={isMonthLocked}
              >
                <Fuel className="h-3.5 w-3.5 mr-1 text-amber-600" /> Sync Fuel &amp; Service
              </Button>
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

          {/* 1: Vehicle Logbook (with Smart Auto-Fill Form) */}
          {activeRegister === 'vehicle_logbook' && (
            <>
              <div className="rounded-lg border p-3 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-800">
                    Add Journey Entry (Smart Auto-Fill · Odometer &amp; Driver synced automatically)
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={formVehicleId}
                      onChange={(e) => setFormVehicleId(e.target.value)}
                      className="h-7 rounded-md border px-2 text-xs bg-white"
                    >
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.registrationNumber || v.vehicleNumber || v.name || v.id}
                        </option>
                      ))}
                    </select>
                    <select
                      value={formRouteId}
                      onChange={(e) => handleSelectFormRoute(e.target.value)}
                      className="h-7 rounded-md border px-2 text-xs bg-white"
                    >
                      <option value="">Quick-Pick Route...</option>
                      {routes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.routeName || r.name || r.id}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {activeFormRouteSnapshot && (
                  <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className="bg-sky-600 text-white text-[10px]">
                          Route v{activeFormRouteSnapshot.routeVersion}: {activeFormRouteSnapshot.routeName}
                        </Badge>
                        <span className="font-semibold text-slate-700">
                          {activeFormRouteSnapshot.source} → {activeFormRouteSnapshot.destination}
                        </span>
                        <Badge variant="outline" className="text-[10px] bg-white">
                          {activeFormRouteSnapshot.passengerCount} Allocated Student(s)
                        </Badge>
                        {activeFormRouteSnapshot.plannedDistanceKm !== undefined && (
                          <Badge variant="outline" className="text-[10px] bg-white">
                            Planned: {activeFormRouteSnapshot.plannedDistanceKm} km
                          </Badge>
                        )}
                        {liveDistanceComparison.varianceKm !== null && (
                          <Badge
                            variant={liveDistanceComparison.flagged ? 'destructive' : 'secondary'}
                            className="text-[10px]"
                          >
                            Actual vs Planned: {liveDistanceComparison.varianceKm > 0 ? '+' : ''}
                            {liveDistanceComparison.varianceKm} km ({liveDistanceComparison.deviationPercent}%)
                          </Badge>
                        )}
                      </div>
                      {activeRouteMapsUrl && (
                        <a
                          href={activeRouteMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-700 transition-colors"
                        >
                          Open Route in Google Maps ↗
                        </a>
                      )}
                    </div>
                    {activeFormRouteSnapshot.stops.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-700">
                        <span className="font-bold text-slate-500">Stops ({activeFormRouteSnapshot.stops.length}):</span>
                        {activeFormRouteSnapshot.stops.map((st, idx) => (
                          <span key={idx} className="rounded bg-white border border-sky-200 px-1.5 py-0.5 font-medium">
                            {idx + 1}. {st.name}
                            {st.estimatedArrival ? ` (${st.estimatedArrival})` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="text-[10px] text-slate-500">
                      Snapshot saved immutably with this journey. Map route shows planned road directions; actual distance is always recorded from vehicle odometer.
                    </p>
                  </div>
                )}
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
                      <TableHead>Verification</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {vehicleEntries.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-6 text-xs text-slate-500">
                          No journeys recorded for {selectedMonth}. Add a journey above or click Auto-Generate Trips.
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
                            <div>{e.purpose} · {e.startLocation} → {e.destination}</div>
                            <div className="flex flex-wrap gap-1 mt-0.5">
                              {e.linkedFuelEntryId && (
                                <Badge variant="outline" className="text-[10px] border-amber-300 text-amber-700">
                                  Fuel {e.fuelFilledLitres || 0} L
                                </Badge>
                              )}
                              {e.linkedMaintenanceEntryId && (
                                <Badge variant="outline" className="text-[10px] border-rose-300 text-rose-700">
                                  Workshop Sync
                                </Badge>
                              )}
                              {Number(e.passengerCount || 0) > 0 && (
                                <Badge variant="outline" className="text-[10px]">
                                  {e.passengerCount} students
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">{e.openingOdometer.toLocaleString('en-IN')}</TableCell>
                          <TableCell className="text-right font-mono text-xs">{e.closingOdometer.toLocaleString('en-IN')}</TableCell>
                          <TableCell className="text-right font-mono font-semibold text-xs">{e.distanceKm} km</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                variant={e.inchargeVerified ? 'default' : 'outline'}
                                className="h-6 px-2 text-[10px]"
                                disabled={isMonthLocked}
                                onClick={() => handleToggleVerifyEntry(e, 'inchargeVerified')}
                              >
                                <CheckCircle2 className="h-3 w-3 mr-1" />
                                {e.inchargeVerified ? 'Verified' : 'Verify'}
                              </Button>
                              <Button
                                size="sm"
                                variant={e.principalCertified ? 'default' : 'outline'}
                                className="h-6 px-2 text-[10px]"
                                disabled={isMonthLocked}
                                onClick={() => handleToggleVerifyEntry(e, 'principalCertified')}
                              >
                                <ShieldCheck className="h-3 w-3 mr-1" />
                                {e.principalCertified ? 'Certified' : 'Certify'}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </>
          )}

          {/* 2: Daily Trip Register (Scheduled Morning & Afternoon Trips) */}
          {activeRegister === 'daily_trip' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-slate-50 p-3">
                <div className="flex items-center gap-2">
                  <Label className="text-xs font-semibold">Schedule Date:</Label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-8 w-40 text-xs" />
                </div>
                <Button
                  size="sm"
                  className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                  disabled={isMonthLocked}
                  onClick={() => handleAutoGenerateTrips()}
                >
                  <Sparkles className="h-3.5 w-3.5 mr-1" /> Auto-Generate All Pending Trips
                </Button>
              </div>
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50">
                      <TableHead>Shift</TableHead>
                      <TableHead>Route</TableHead>
                      <TableHead>Vehicle &amp; Driver</TableHead>
                      <TableHead>Scheduled Time</TableHead>
                      <TableHead className="text-right">Students</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dailyTripSchedule.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-6 text-xs text-slate-500">
                          No active routes configured for daily trip scheduling.
                        </TableCell>
                      </TableRow>
                    ) : (
                      dailyTripSchedule.map((row) => (
                        <TableRow key={row.key}>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px]">
                              {row.shift}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs font-medium">
                            {row.route.routeName || row.route.name || row.route.id}
                          </TableCell>
                          <TableCell className="text-xs">
                            <div>{row.vehicle?.registrationNumber || row.vehicle?.vehicleNumber || 'Unassigned'}</div>
                            <div className="text-slate-500">{row.route.driverName || row.vehicle?.driverName || '—'}</div>
                          </TableCell>
                          <TableCell className="font-mono text-xs">{row.dep}–{row.arr}</TableCell>
                          <TableCell className="text-right font-mono text-xs">{row.passengers}</TableCell>
                          <TableCell>
                            <Badge variant={row.loggedEntry ? 'default' : 'secondary'} className="text-[10px]">
                              {row.loggedEntry ? `Completed (${row.loggedEntry.serialNumber})` : 'Pending'}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {!row.loggedEntry && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                disabled={isMonthLocked || !row.vehicle}
                                onClick={() => handleAutoGenerateTrips(row.route.id, row.shift)}
                              >
                                <Play className="h-3 w-3 mr-1" /> Log Trip
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* 3: Student Transport Register */}
          {activeRegister === 'student_transport' && (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead>Admission No.</TableHead>
                    <TableHead>Student Name</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead>Route &amp; Pickup Stop</TableHead>
                    <TableHead>Vehicle</TableHead>
                    <TableHead>Direction</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transportStudents.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-6 text-xs text-slate-500">
                        No student transport allocations found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    transportStudents.slice(0, 100).map((s) => {
                      const r = routeMap.get(s.transportRouteId);
                      const v = r?.vehicleId ? vehicleMap.get(r.vehicleId) : undefined;
                      return (
                        <TableRow key={s.id}>
                          <TableCell className="font-mono text-xs">{s.admissionNumber || s.id}</TableCell>
                          <TableCell className="font-medium text-xs">{s.name}</TableCell>
                          <TableCell className="text-xs">{s.className || s.class || '—'}</TableCell>
                          <TableCell className="text-xs">
                            <div>{r?.routeName || s.transportRouteId || '—'}</div>
                            {(s.transportStop || s.pickupStop) && (
                              <div className="text-slate-500">{s.transportStop || s.pickupStop}</div>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">{v?.registrationNumber || v?.vehicleNumber || '—'}</TableCell>
                          <TableCell className="text-xs">{s.transportDirection || 'Both Sides'}</TableCell>
                          <TableCell>
                            <Badge variant={s.transportEnrolled === false ? 'secondary' : 'default'} className="text-[10px]">
                              {s.transportEnrolled === false ? 'Discontinued' : 'Active'}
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
                    <TableHead>Assigned Route</TableHead>
                    <TableHead className="text-right">Trips (Month)</TableHead>
                    <TableHead className="text-right">Distance (Month)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vehicles.map((v) => {
                    const vTrips = vehicleEntries.filter((e) => e.vehicleId === v.id);
                    const totalKm = vTrips.reduce((s, e) => s + e.distanceKm, 0);
                    const assignedRoute = routes.find((r) => r.vehicleId === v.id);
                    return (
                      <TableRow key={v.id}>
                        <TableCell className="font-medium text-xs">{v.registrationNumber || v.vehicleNumber}</TableCell>
                        <TableCell className="text-xs">{v.driverName || 'Unassigned'}</TableCell>
                        <TableCell className="text-xs">{v.driverPhone || '—'}</TableCell>
                        <TableCell className="text-xs">{v.driverLicense || v.ownership || 'Institutional'}</TableCell>
                        <TableCell className="text-xs">{assignedRoute?.routeName || '—'}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{vTrips.length}</TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold">{totalKm.toLocaleString('en-IN')} km</TableCell>
                      </TableRow>
                    );
                  })}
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
                    <TableHead>Logbook Link</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredFuelLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-6 text-xs text-slate-500">
                        No fuel logs for {selectedMonth}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredFuelLogs.map((f, idx) => {
                      const fId = f.id || `${f.vehicleId}-${f.date}-${f.odometer || idx}`;
                      const isLinked = entries.some((e) => e.linkedFuelEntryId === fId);
                      return (
                        <TableRow key={fId}>
                          <TableCell className="text-xs">{f.date}</TableCell>
                          <TableCell className="text-xs font-medium">
                            {vehicleMap.get(f.vehicleId)?.registrationNumber || f.vehicleNumber || f.vehicleId}
                          </TableCell>
                          <TableCell className="text-xs">{f.fuelStation || f.vendorName || f.station || '—'}</TableCell>
                          <TableCell className="text-right font-mono text-xs">{f.quantityLiters ?? f.litres ?? f.quantity ?? 0} L</TableCell>
                          <TableCell className="text-right font-mono text-xs">{f.odometer || 0} km</TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold">
                            ₹{Number(f.totalCost || f.amount || 0).toLocaleString('en-IN')}
                          </TableCell>
                          <TableCell>
                            <Badge variant={isLinked ? 'default' : 'outline'} className="text-[10px]">
                              {isLinked ? 'Synced' : 'Unlinked'}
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
                        <TableCell className="text-xs">{m.serviceDate || m.date}</TableCell>
                        <TableCell className="text-xs font-medium">
                          {vehicleMap.get(m.vehicleId)?.registrationNumber || m.vehicleNumber || m.vehicleId}
                        </TableCell>
                        <TableCell className="text-xs">{m.details || m.description || m.issue || m.serviceType || 'Service'}</TableCell>
                        <TableCell className="text-xs">{m.garageName || m.vendorName || '—'}</TableCell>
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
                  onClick={async () => {
                    if (!tyreSerial.trim()) return;
                    const rec: TyreRecord = {
                      id: `TYR-${Date.now()}`,
                      serialNumber: tyreSerial.trim(),
                      manufacturer: tyreMake.trim() || 'MRF',
                      vehicleReg: selectedVehicleReg,
                      vehicleId: selectedVehicle?.id,
                      position: tyrePos,
                      installOdometer: tyreOdo,
                      installDate: date,
                      status: 'In Use',
                    };
                    setTyreRecords((prev) => [rec, ...prev]);
                    await persistSubDoc('tyre_records', rec.id, rec);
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
                    <TableHead>Phone</TableHead>
                    <TableHead>Capacity</TableHead>
                    <TableHead className="text-right">Monthly Contract</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {privateVanVehicles.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-6 text-xs text-slate-500">
                        No private/contracted vans registered.
                      </TableCell>
                    </TableRow>
                  ) : (
                    privateVanVehicles.map((v) => (
                      <TableRow key={v.id}>
                        <TableCell className="font-medium text-xs">{v.registrationNumber || v.vehicleNumber}</TableCell>
                        <TableCell className="text-xs">{v.contractorName || v.driverName || '—'}</TableCell>
                        <TableCell className="text-xs">{v.driverPhone || '—'}</TableCell>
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
                  onClick={async () => {
                    const rec: InspectionRecord = {
                      id: `INSP-${Date.now()}`,
                      date,
                      vehicleReg: selectedVehicleReg,
                      inspector: inspectorName.trim() || 'Transport In-charge',
                      checklistSummary: inspNotes,
                      status: inspStatus,
                    };
                    setInspectionRecords((prev) => [rec, ...prev]);
                    await persistSubDoc('inspection_records', rec.id, rec);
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
                  onClick={async () => {
                    if (!incDesc.trim()) return;
                    const rec: IncidentRecord = {
                      id: `INC-${Date.now()}`,
                      date,
                      vehicleReg: selectedVehicleReg,
                      driverName: selectedVehicle?.driverName || 'Assigned Driver',
                      category: incCategory,
                      location: incLocation || 'Route',
                      description: incDesc,
                      status: 'Open',
                    };
                    setIncidentRecords((prev) => [rec, ...prev]);
                    await persistSubDoc('incident_records', rec.id, rec);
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
                      <TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {incidentRecords.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-6 text-xs text-slate-500">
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
                          <TableCell>
                            <Badge variant={inc.status === 'Resolved' ? 'default' : 'destructive'} className="text-[10px]">
                              {inc.status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 text-[10px]"
                              onClick={async () => {
                                const nextStatus: IncidentRecord['status'] =
                                  inc.status === 'Open' ? 'Resolved' : 'Open';
                                const updated = { ...inc, status: nextStatus };
                                setIncidentRecords((prev) =>
                                  prev.map((row) => (row.id === inc.id ? updated : row))
                                );
                                await persistSubDoc('incident_records', inc.id, updated);
                              }}
                            >
                              {inc.status === 'Open' ? 'Mark Resolved' : 'Reopen'}
                            </Button>
                          </TableCell>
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
                    const soonDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
                    const insExpired = v.insuranceExpiry && v.insuranceExpiry < today;
                    const fitExpired = v.fitnessExpiry && v.fitnessExpiry < today;
                    const expiringSoon =
                      (v.insuranceExpiry && v.insuranceExpiry <= soonDate) ||
                      (v.fitnessExpiry && v.fitnessExpiry <= soonDate);
                    return (
                      <TableRow key={v.id}>
                        <TableCell className="font-medium text-xs">{v.registrationNumber || v.vehicleNumber}</TableCell>
                        <TableCell className="text-xs">{v.insuranceExpiry || 'Not recorded'}</TableCell>
                        <TableCell className="text-xs">{v.fitnessExpiry || 'Not recorded'}</TableCell>
                        <TableCell className="text-xs">{v.permitExpiry || v.pollutionExpiry || '—'}</TableCell>
                        <TableCell>
                          <Badge
                            variant={insExpired || fitExpired ? 'destructive' : expiringSoon ? 'secondary' : 'default'}
                            className="text-[10px]"
                          >
                            {insExpired || fitExpired ? 'Renewal Due' : expiringSoon ? 'Expiring ≤ 30d' : 'Valid'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {/* 12: Transport Fee Register */}
          {activeRegister === 'transport_fee' && (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead>Admission No.</TableHead>
                    <TableHead>Student Name</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead>Route</TableHead>
                    <TableHead className="text-right">Monthly Fee</TableHead>
                    <TableHead className="text-right">Concession</TableHead>
                    <TableHead className="text-right">Net Demand</TableHead>
                    <TableHead className="text-right">Receipts (Logged)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transportStudents.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-6 text-xs text-slate-500">
                        No transport fee records found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    transportStudents.slice(0, 100).map((s) => {
                      const fee = Number(s.transportFare || s.monthlyTransportFee || 0);
                      const conc = Number(s.transportConcession || s.transportDiscount || 0);
                      const net = Math.max(0, fee - conc);
                      const paid = feeReceipts
                        .filter((r) => r.studentId === s.id)
                        .reduce((sum, r) => sum + Number(r.transportFeePaid || r.transportAmount || 0), 0);
                      return (
                        <TableRow key={s.id}>
                          <TableCell className="font-mono text-xs">{s.admissionNumber || s.id}</TableCell>
                          <TableCell className="font-medium text-xs">{s.name}</TableCell>
                          <TableCell className="text-xs">{s.className || s.class || '—'}</TableCell>
                          <TableCell className="text-xs">{routeMap.get(s.transportRouteId)?.routeName || '—'}</TableCell>
                          <TableCell className="text-right font-mono text-xs">₹{fee.toLocaleString('en-IN')}</TableCell>
                          <TableCell className="text-right font-mono text-xs text-amber-700">₹{conc.toLocaleString('en-IN')}</TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold">₹{net.toLocaleString('en-IN')}</TableCell>
                          <TableCell className="text-right font-mono text-xs text-emerald-700">₹{paid.toLocaleString('en-IN')}</TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {/* 13: Vehicle Movement Register (Gate Departure & Return) */}
          {activeRegister === 'vehicle_movement' && (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead>Gate Serial</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Gate-Out / Gate-In</TableHead>
                    <TableHead>Vehicle &amp; Driver</TableHead>
                    <TableHead>Purpose &amp; Destination</TableHead>
                    <TableHead>Authorising Officer</TableHead>
                    <TableHead className="text-right">Km Run</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vehicleEntries.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-6 text-xs text-slate-500">
                        No gate movements recorded for {selectedMonth}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    vehicleEntries.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell className="font-mono text-xs">{e.serialNumber}</TableCell>
                        <TableCell className="text-xs">{e.date}</TableCell>
                        <TableCell className="font-mono text-xs">
                          <Badge variant="outline" className="text-[10px]">
                            OUT {e.departureTime} → IN {e.arrivalTime}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium">{e.vehicleRegistration}</div>
                          <div className="text-slate-500">{e.driverName}</div>
                        </TableCell>
                        <TableCell className="text-xs">
                          {e.purpose} · {e.startLocation} → {e.destination}
                        </TableCell>
                        <TableCell className="text-xs">{e.authorisingOfficer || 'Transport In-charge'}</TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold">{e.distanceKm} km</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
