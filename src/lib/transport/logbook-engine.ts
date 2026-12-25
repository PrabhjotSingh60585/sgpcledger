/**
 * SGPC Ledger – Transport 3.0: Digital Vehicle Logbook & Monthly Closing Engine
 *
 * Enforces odometer continuity, prevents negative distances and overlapping
 * vehicle/driver journeys, flags unexplained gaps, and locks closed months.
 */

export type JourneyPurpose =
  | 'School route'
  | 'Official duty'
  | 'Emergency'
  | 'Maintenance'
  | 'Excursion'
  | 'Examination duty';

export interface RouteStopSnapshot {
  stopId?: string;
  name: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  sequence: number;
  estimatedArrival?: string;
}

export interface RouteSnapshot {
  routeId: string;
  routeName: string;
  routeVersion: number;
  source: string;
  destination: string;
  stops: RouteStopSnapshot[];
  vehicleId?: string;
  vehicleRegistration?: string;
  driverId?: string;
  driverName?: string;
  driverContact?: string;
  morningDeparture?: string;
  morningArrival?: string;
  afternoonDeparture?: string;
  afternoonArrival?: string;
  plannedDistanceKm?: number;
  estimatedDurationMinutes?: number;
  passengerCount: number;
  capturedAt: string;
}

export interface PlannedVsActualSummary {
  plannedDistanceKm: number | null;
  actualDistanceKm: number;
  varianceKm: number | null;
  deviationPercent: number | null;
  flagged: boolean;
}

export interface VehicleLogbookEntry {
  id: string;
  serialNumber: string; // e.g., LOG-2026-0001
  branchId: string;
  date: string; // YYYY-MM-DD
  vehicleId: string;
  vehicleRegistration: string;
  driverId: string;
  driverName: string;
  attendantId?: string;
  purpose: JourneyPurpose;
  startLocation: string;
  destination: string;
  routeId?: string;
  routeVersion?: number;
  routeSnapshot?: RouteSnapshot;
  plannedDistanceKm?: number;
  distanceVarianceKm?: number;
  deviationPercent?: number;
  deviationFlagged?: boolean;
  delayReason?: string;
  deviationReason?: string;
  departureTime: string; // HH:mm
  arrivalTime: string; // HH:mm
  openingOdometer: number;
  closingOdometer: number;
  distanceKm: number;
  fuelFilledLitres?: number;
  fuelCost?: number;
  linkedFuelEntryId?: string;
  linkedMaintenanceEntryId?: string;
  passengerCount?: number;
  authorisingOfficer?: string;
  driverAcknowledged: boolean;
  inchargeVerified: boolean;
  principalCertified: boolean;
  remarks?: string;
  odometerAdjusted?: boolean;
  adjustmentReason?: string;
  createdAt: string;
  createdBy: string;
}

/**
 * Builds an immutable snapshot of a route, assigned vehicle, driver, ordered stops,
 * and active student count so later route edits never alter historical logbook entries.
 */
export function buildRouteSnapshot(params: {
  route: any;
  vehicle?: any;
  students?: any[];
}): RouteSnapshot | null {
  const { route, vehicle, students = [] } = params;
  if (!route || !route.id) return null;

  const rawStops = Array.isArray(route.stops) ? route.stops : [];
  const stops: RouteStopSnapshot[] = rawStops
    .map((st: any, idx: number) => {
      if (typeof st === 'string') {
        const name = st.trim();
        return name ? { name, sequence: idx + 1 } : null;
      }
      if (st && typeof st === 'object') {
        const name = String(st.name || st.stopName || st.title || '').trim();
        if (!name) return null;
        return {
          stopId: st.stopId || st.id || undefined,
          name,
          address: st.address ? String(st.address).trim() : undefined,
          latitude: Number.isFinite(Number(st.latitude ?? st.lat)) ? Number(st.latitude ?? st.lat) : undefined,
          longitude: Number.isFinite(Number(st.longitude ?? st.lng)) ? Number(st.longitude ?? st.lng) : undefined,
          sequence: Number.isFinite(Number(st.sequence)) ? Number(st.sequence) : idx + 1,
          estimatedArrival: st.estimatedArrival || st.time || undefined,
        };
      }
      return null;
    })
    .filter((s: RouteStopSnapshot | null): s is RouteStopSnapshot => Boolean(s))
    .sort((a: RouteStopSnapshot, b: RouteStopSnapshot) => a.sequence - b.sequence);

  const passengerCount = students.filter(
    (s: any) => s && s.transportEnrolled !== false && s.transportRouteId === route.id
  ).length;

  const plannedRaw = Number(route.distanceKm ?? route.estimatedKm ?? route.plannedDistanceKm);
  const plannedDistanceKm = Number.isFinite(plannedRaw) && plannedRaw > 0 ? plannedRaw : undefined;
  const durRaw = Number(route.estimatedDurationMinutes ?? route.durationMinutes);

  return {
    routeId: String(route.id),
    routeName: String(route.routeName || route.name || route.id),
    routeVersion: Number.isFinite(Number(route.routeVersion)) ? Number(route.routeVersion) : 1,
    source: String(route.source || route.startLocation || stops[0]?.name || 'School Campus'),
    destination: String(
      route.destination || route.endLocation || stops[stops.length - 1]?.name || route.routeName || route.name || 'Route Destination'
    ),
    stops,
    vehicleId: vehicle?.id || route.vehicleId || undefined,
    vehicleRegistration:
      vehicle?.registrationNumber || vehicle?.vehicleNumber || vehicle?.name || undefined,
    driverId: route.driverId || vehicle?.driverId || undefined,
    driverName: route.driverName || vehicle?.driverName || undefined,
    driverContact: route.driverPhone || route.driverContact || vehicle?.driverPhone || undefined,
    morningDeparture: route.morningDeparture || undefined,
    morningArrival: route.morningArrival || undefined,
    afternoonDeparture: route.afternoonDeparture || undefined,
    afternoonArrival: route.afternoonArrival || undefined,
    plannedDistanceKm,
    estimatedDurationMinutes: Number.isFinite(durRaw) && durRaw > 0 ? durRaw : undefined,
    passengerCount,
    capturedAt: new Date().toISOString(),
  };
}

/**
 * Generates a real Google Maps multi-stop Directions URL from a route snapshot.
 * Uses lat,lng when geocoded, otherwise stop names/addresses.
 */
export function buildGoogleMapsRouteUrl(snapshot: RouteSnapshot | null | undefined): string | null {
  if (!snapshot) return null;
  const fmtStop = (s: RouteStopSnapshot) =>
    s.latitude !== undefined && s.longitude !== undefined
      ? `${s.latitude},${s.longitude}`
      : s.address
        ? `${s.name}, ${s.address}`
        : s.name;

  const origin = snapshot.stops[0] ? fmtStop(snapshot.stops[0]) : snapshot.source;
  const destination =
    snapshot.stops.length > 1
      ? fmtStop(snapshot.stops[snapshot.stops.length - 1])
      : snapshot.destination;

  if (!origin || !destination) return null;
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('travelmode', 'driving');
  url.searchParams.set('origin', origin);
  url.searchParams.set('destination', destination);
  if (snapshot.stops.length > 2) {
    const waypoints = snapshot.stops.slice(1, -1).map(fmtStop).slice(0, 20);
    if (waypoints.length > 0) url.searchParams.set('waypoints', waypoints.join('|'));
  }
  return url.toString();
}

/**
 * Compares planned road distance with actual odometer distance and flags deviations.
 */
export function computePlannedVsActual(
  plannedDistanceKm: number | null | undefined,
  actualDistanceKm: number,
  thresholdPercent = 15
): PlannedVsActualSummary {
  const safeActual = Number.isFinite(actualDistanceKm) ? Math.max(0, actualDistanceKm) : 0;
  const safePlanned =
    plannedDistanceKm !== null && plannedDistanceKm !== undefined && Number.isFinite(plannedDistanceKm) && plannedDistanceKm > 0
      ? Number(plannedDistanceKm)
      : null;

  if (safePlanned === null) {
    return {
      plannedDistanceKm: null,
      actualDistanceKm: safeActual,
      varianceKm: null,
      deviationPercent: null,
      flagged: false,
    };
  }
  const varianceKm = Number((safeActual - safePlanned).toFixed(2));
  const deviationPercent = Number(((varianceKm / safePlanned) * 100).toFixed(1));
  return {
    plannedDistanceKm: safePlanned,
    actualDistanceKm: safeActual,
    varianceKm,
    deviationPercent,
    flagged: Math.abs(deviationPercent) > thresholdPercent,
  };
}

export interface MonthlyLogbookClosing {
  id: string;
  branchId: string;
  vehicleId: string;
  vehicleRegistration: string;
  month: string; // YYYY-MM
  openingOdometer: number;
  closingOdometer: number;
  totalDistanceKm: number;
  schoolRouteDistanceKm: number;
  officialDutyDistanceKm: number;
  maintenanceDistanceKm: number;
  unexplainedGapKm: number;
  fuelPurchasedLitres: number;
  fuelExpenditure: number;
  maintenanceExpenditure: number;
  averageEfficiencyKmPerL: number;
  locked: boolean;
  inchargeVerifiedBy?: string;
  principalCertifiedBy?: string;
  closedAt?: string;
}

export interface LogbookValidationResult {
  valid: boolean;
  error?: string;
  warnings: string[];
  distanceKm: number;
  unexplainedGapKm: number;
}

/**
 * Validates a new logbook entry against existing journeys and closed months.
 */
export function validateLogbookEntry(params: {
  entry: Omit<VehicleLogbookEntry, 'id' | 'serialNumber' | 'distanceKm' | 'createdAt'>;
  existingEntries: VehicleLogbookEntry[];
  closedMonths: Array<{ vehicleId: string; month: string; locked: boolean }>;
}): LogbookValidationResult {
  const { entry, existingEntries, closedMonths } = params;
  const warnings: string[] = [];
  const month = entry.date.slice(0, 7);

  if (
    closedMonths.some(
      (c) => c.vehicleId === entry.vehicleId && c.month === month && c.locked
    )
  ) {
    return {
      valid: false,
      error: `Logbook period ${month} is locked for ${entry.vehicleRegistration}. Submit an authorised amendment request.`,
      warnings,
      distanceKm: 0,
      unexplainedGapKm: 0,
    };
  }

  const distanceKm = Number(entry.closingOdometer) - Number(entry.openingOdometer);
  if (distanceKm < 0) {
    return {
      valid: false,
      error: 'Closing odometer cannot be less than opening odometer (negative distance prevented).',
      warnings,
      distanceKm: 0,
      unexplainedGapKm: 0,
    };
  }

  if (entry.arrivalTime <= entry.departureTime) {
    return {
      valid: false,
      error: 'Arrival time must be after departure time.',
      warnings,
      distanceKm,
      unexplainedGapKm: 0,
    };
  }

  // Overlap checks on same date
  const sameDate = existingEntries.filter((e) => e.date === entry.date);
  for (const prev of sameDate) {
    const overlaps =
      entry.departureTime < prev.arrivalTime && entry.arrivalTime > prev.departureTime;
    if (overlaps && prev.vehicleId === entry.vehicleId) {
      return {
        valid: false,
        error: `Overlapping journey detected for vehicle ${entry.vehicleRegistration} (${prev.departureTime}–${prev.arrivalTime}).`,
        warnings,
        distanceKm,
        unexplainedGapKm: 0,
      };
    }
    if (overlaps && prev.driverId === entry.driverId) {
      return {
        valid: false,
        error: `Overlapping driver assignment detected for ${entry.driverName} (${prev.departureTime}–${prev.arrivalTime}).`,
        warnings,
        distanceKm,
        unexplainedGapKm: 0,
      };
    }
  }

  // Odometer continuity check against last reading for this vehicle
  const vehicleEntries = existingEntries
    .filter((e) => e.vehicleId === entry.vehicleId)
    .sort((a, b) => a.closingOdometer - b.closingOdometer);
  const lastEntry = vehicleEntries[vehicleEntries.length - 1];
  let unexplainedGapKm = 0;

  if (lastEntry) {
    unexplainedGapKm = Number(entry.openingOdometer) - Number(lastEntry.closingOdometer);
    if (unexplainedGapKm > 0 && !entry.odometerAdjusted) {
      warnings.push(
        `Unexplained odometer gap of ${unexplainedGapKm} km from last verified reading (${lastEntry.closingOdometer} km).`
      );
    } else if (unexplainedGapKm < 0 && !entry.odometerAdjusted) {
      return {
        valid: false,
        error: `Opening odometer (${entry.openingOdometer} km) is below previous closing odometer (${lastEntry.closingOdometer} km). Provide an authorised adjustment.`,
        warnings,
        distanceKm,
        unexplainedGapKm,
      };
    }
  }

  return {
    valid: true,
    warnings,
    distanceKm,
    unexplainedGapKm: Math.max(0, unexplainedGapKm),
  };
}

/**
 * Generates a Monthly Vehicle Closing Statement from verified logbook entries.
 */
export function buildMonthlyLogbookClosing(params: {
  branchId: string;
  vehicleId: string;
  vehicleRegistration: string;
  month: string;
  entries: VehicleLogbookEntry[];
  fuelExpenditure: number;
  fuelPurchasedLitres: number;
  maintenanceExpenditure: number;
}): MonthlyLogbookClosing {
  const monthEntries = params.entries
    .filter((e) => e.vehicleId === params.vehicleId && e.date.startsWith(params.month))
    .sort((a, b) => a.openingOdometer - b.openingOdometer);

  const openingOdometer = monthEntries[0]?.openingOdometer ?? 0;
  const closingOdometer = monthEntries[monthEntries.length - 1]?.closingOdometer ?? openingOdometer;
  const totalDistanceKm = monthEntries.reduce((s, e) => s + e.distanceKm, 0);
  const schoolRouteDistanceKm = monthEntries
    .filter((e) => e.purpose === 'School route')
    .reduce((s, e) => s + e.distanceKm, 0);
  const officialDutyDistanceKm = monthEntries
    .filter((e) => e.purpose === 'Official duty')
    .reduce((s, e) => s + e.distanceKm, 0);
  const maintenanceDistanceKm = monthEntries
    .filter((e) => e.purpose === 'Maintenance')
    .reduce((s, e) => s + e.distanceKm, 0);

  const odometerSpan = Math.max(0, closingOdometer - openingOdometer);
  const unexplainedGapKm = Math.max(0, odometerSpan - totalDistanceKm);
  const averageEfficiencyKmPerL =
    params.fuelPurchasedLitres > 0
      ? Number((totalDistanceKm / params.fuelPurchasedLitres).toFixed(2))
      : 0;

  return {
    id: `CLOSE-${params.vehicleId}-${params.month}`,
    branchId: params.branchId,
    vehicleId: params.vehicleId,
    vehicleRegistration: params.vehicleRegistration,
    month: params.month,
    openingOdometer,
    closingOdometer,
    totalDistanceKm,
    schoolRouteDistanceKm,
    officialDutyDistanceKm,
    maintenanceDistanceKm,
    unexplainedGapKm,
    fuelPurchasedLitres: params.fuelPurchasedLitres,
    fuelExpenditure: params.fuelExpenditure,
    maintenanceExpenditure: params.maintenanceExpenditure,
    averageEfficiencyKmPerL,
    locked: false,
  };
}

export interface AutoTripVehicleLike {
  id: string;
  registrationNumber?: string;
  vehicleNumber?: string;
  driverName?: string;
  currentOdometer?: number;
  odometer?: number;
  status?: string;
}

export interface AutoTripRouteLike {
  id: string;
  routeName?: string;
  name?: string;
  vehicleId?: string;
  driverName?: string;
  stops?: Array<string | { name?: string; stopName?: string }>;
  distanceKm?: number;
  estimatedKm?: number;
  morningDeparture?: string;
  morningArrival?: string;
  afternoonDeparture?: string;
  afternoonArrival?: string;
  status?: string;
}

export interface AutoTripFuelLike {
  id?: string;
  vehicleId?: string;
  date?: string;
  odometer?: number;
  quantityLiters?: number;
  litres?: number;
  quantity?: number;
  totalCost?: number;
  amount?: number;
  vendorName?: string;
  station?: string;
}

export interface AutoTripStudentLike {
  transportEnrolled?: boolean;
  transportRouteId?: string;
  transportFare?: number;
}

/**
 * Resolves the next expected opening odometer for a vehicle using its latest
 * logbook entry, falling back to the vehicle's current odometer or latest fuel log.
 */
export function getNextOpeningOdometer(params: {
  vehicleId: string;
  entries: VehicleLogbookEntry[];
  vehicle?: AutoTripVehicleLike;
  fuelLogs?: AutoTripFuelLike[];
}): number {
  const { vehicleId, entries, vehicle, fuelLogs = [] } = params;
  const vehicleEntries = entries
    .filter((e) => e.vehicleId === vehicleId)
    .sort((a, b) => a.closingOdometer - b.closingOdometer);

  if (vehicleEntries.length > 0) {
    return Number(vehicleEntries[vehicleEntries.length - 1].closingOdometer) || 0;
  }

  const fuelOdo = fuelLogs
    .filter((f) => f.vehicleId === vehicleId && Number(f.odometer || 0) > 0)
    .map((f) => Number(f.odometer || 0))
    .sort((a, b) => a - b);

  const latestFuel = fuelOdo[fuelOdo.length - 1] || 0;
  const vehicleOdo = Number(vehicle?.currentOdometer ?? vehicle?.odometer ?? 0);
  return Math.max(vehicleOdo, latestFuel, 0);
}

/**
 * Automatically generates Morning & Afternoon School Route logbook entries for
 * active routes and vehicles on a given date, enforcing all logbook validations.
 */
export function autoBuildScheduledRouteTrips(params: {
  branchId: string;
  date: string;
  vehicles: AutoTripVehicleLike[];
  routes: AutoTripRouteLike[];
  existingEntries: VehicleLogbookEntry[];
  closedMonths: Array<{ vehicleId: string; month: string; locked: boolean }>;
  students?: AutoTripStudentLike[];
  includeMorning?: boolean;
  includeAfternoon?: boolean;
  defaultRouteKm?: number;
  createdBy?: string;
}): {
  generated: VehicleLogbookEntry[];
  skipped: Array<{ routeName: string; shift: 'Morning' | 'Afternoon'; reason: string }>;
} {
  const {
    branchId,
    date,
    vehicles,
    routes,
    existingEntries,
    closedMonths,
    students = [],
    includeMorning = true,
    includeAfternoon = true,
    defaultRouteKm = 18,
    createdBy = 'Auto-Scheduler',
  } = params;

  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const workingEntries = [...existingEntries];
  const generated: VehicleLogbookEntry[] = [];
  const skipped: Array<{ routeName: string; shift: 'Morning' | 'Afternoon'; reason: string }> = [];
  const year = date.slice(0, 4);

  const shifts: Array<{
    key: 'Morning' | 'Afternoon';
    enabled: boolean;
    defaultDep: string;
    defaultArr: string;
  }> = [
    { key: 'Morning', enabled: includeMorning, defaultDep: '07:15', defaultArr: '08:30' },
    { key: 'Afternoon', enabled: includeAfternoon, defaultDep: '14:15', defaultArr: '15:30' },
  ];

  for (const route of routes) {
    if (route.status === 'Inactive' || route.status === 'Archived') continue;
    const vehicle = route.vehicleId ? vehicleById.get(route.vehicleId) : undefined;
    if (!vehicle) continue;

    const routeName = route.routeName || route.name || `Route ${route.id}`;
    const vReg = vehicle.registrationNumber || vehicle.vehicleNumber || vehicle.id;
    const driverName = route.driverName || vehicle.driverName || 'Assigned Driver';
    const driverId = driverName.trim().toLowerCase().replace(/\s+/g, '_') || 'driver';
    const stops = Array.isArray(route.stops) ? route.stops : [];
    const lastStopRaw = stops[stops.length - 1];
    const lastStop =
      typeof lastStopRaw === 'string'
        ? lastStopRaw
        : lastStopRaw?.stopName || lastStopRaw?.name || routeName;

    const tripKm = Math.max(1, Number(route.distanceKm ?? route.estimatedKm ?? defaultRouteKm));
    const passengerCount = students.filter(
      (s) =>
        s.transportEnrolled !== false &&
        s.transportRouteId === route.id
    ).length;

    for (const shift of shifts) {
      if (!shift.enabled) continue;

      const dep =
        shift.key === 'Morning'
          ? route.morningDeparture || shift.defaultDep
          : route.afternoonDeparture || shift.defaultDep;
      const arr =
        shift.key === 'Morning'
          ? route.morningArrival || shift.defaultArr
          : route.afternoonArrival || shift.defaultArr;

      // Skip if this route & shift is already recorded for this vehicle & date
      const duplicate = workingEntries.some(
        (e) =>
          e.date === date &&
          e.vehicleId === vehicle.id &&
          (e.routeId === route.id || e.destination.includes(routeName)) &&
          e.departureTime === dep
      );
      if (duplicate) {
        skipped.push({ routeName, shift: shift.key, reason: 'Already logged' });
        continue;
      }

      const openingOdometer = getNextOpeningOdometer({
        vehicleId: vehicle.id,
        entries: workingEntries,
        vehicle,
      });
      const closingOdometer = openingOdometer + tripKm;

      const candidate = {
        branchId,
        date,
        vehicleId: vehicle.id,
        vehicleRegistration: vReg,
        driverId,
        driverName,
        purpose: 'School route' as JourneyPurpose,
        startLocation: shift.key === 'Morning' ? lastStop : 'School Campus',
        destination: shift.key === 'Morning' ? `School Campus (${routeName})` : `${lastStop} (${routeName})`,
        routeId: route.id,
        departureTime: dep,
        arrivalTime: arr,
        openingOdometer,
        closingOdometer,
        passengerCount,
        driverAcknowledged: true,
        inchargeVerified: false,
        principalCertified: false,
        remarks: `Auto-generated ${shift.key} trip`,
        createdBy,
      };

      const validation = validateLogbookEntry({
        entry: candidate,
        existingEntries: workingEntries,
        closedMonths,
      });

      if (!validation.valid) {
        skipped.push({
          routeName,
          shift: shift.key,
          reason: validation.error || 'Validation rejected',
        });
        continue;
      }

      const seq = workingEntries.length + 1;
      const created: VehicleLogbookEntry = {
        ...candidate,
        id: `LOG-AUTO-${date}-${vehicle.id}-${shift.key}-${seq}`,
        serialNumber: `LOG-${year}-${String(seq).padStart(4, '0')}`,
        distanceKm: validation.distanceKm,
        createdAt: new Date().toISOString(),
      };

      workingEntries.push(created);
      generated.push(created);
    }
  }

  return { generated, skipped };
}

/**
 * Automatically syncs unlinked Fuel Logs in the selected month into the Vehicle Logbook
 * so fuel quantities, costs, and pump visits are reflected without manual re-entry.
 */
export function autoBuildFuelSyncTrips(params: {
  branchId: string;
  month: string;
  vehicles: AutoTripVehicleLike[];
  fuelLogs: AutoTripFuelLike[];
  existingEntries: VehicleLogbookEntry[];
  closedMonths: Array<{ vehicleId: string; month: string; locked: boolean }>;
  createdBy?: string;
}): {
  generated: VehicleLogbookEntry[];
  skippedCount: number;
} {
  const {
    branchId,
    month,
    vehicles,
    fuelLogs,
    existingEntries,
    closedMonths,
    createdBy = 'Fuel Auto-Sync',
  } = params;

  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const workingEntries = [...existingEntries];
  const generated: VehicleLogbookEntry[] = [];
  let skippedCount = 0;

  const monthFuelLogs = fuelLogs
    .filter((f) => f.vehicleId && f.date && String(f.date).startsWith(month))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));

  for (let i = 0; i < monthFuelLogs.length; i++) {
    const fuel = monthFuelLogs[i];
    const fuelId = fuel.id || `${fuel.vehicleId}-${fuel.date}-${fuel.odometer || i}`;
    if (workingEntries.some((e) => e.linkedFuelEntryId === fuelId)) {
      skippedCount++;
      continue;
    }

    const vehicle = fuel.vehicleId ? vehicleById.get(fuel.vehicleId) : undefined;
    if (!vehicle) {
      skippedCount++;
      continue;
    }

    const vReg = vehicle.registrationNumber || vehicle.vehicleNumber || vehicle.id;
    const driverName = vehicle.driverName || 'Assigned Driver';
    const driverId = driverName.trim().toLowerCase().replace(/\s+/g, '_') || 'driver';
    const prevOdo = getNextOpeningOdometer({
      vehicleId: vehicle.id,
      entries: workingEntries,
      vehicle,
    });
    const fuelOdo = Number(fuel.odometer || 0);
    const openingOdometer = prevOdo;
    const closingOdometer = fuelOdo >= openingOdometer ? fuelOdo : openingOdometer + 2;

    // Choose a non-overlapping afternoon slot
    const dep = '16:00';
    const arr = '16:25';
    const litres = Number(fuel.quantityLiters ?? fuel.litres ?? fuel.quantity ?? 0);
    const cost = Number(fuel.totalCost ?? fuel.amount ?? 0);

    const candidate = {
      branchId,
      date: String(fuel.date).slice(0, 10),
      vehicleId: vehicle.id,
      vehicleRegistration: vReg,
      driverId,
      driverName,
      purpose: 'Official duty' as JourneyPurpose,
      startLocation: 'School Campus',
      destination: fuel.vendorName || fuel.station ? `Fuel Station (${fuel.vendorName || fuel.station})` : 'Fuel Station',
      departureTime: dep,
      arrivalTime: arr,
      openingOdometer,
      closingOdometer,
      fuelFilledLitres: litres,
      fuelCost: cost,
      linkedFuelEntryId: fuelId,
      driverAcknowledged: true,
      inchargeVerified: false,
      principalCertified: false,
      remarks: `Auto-synced from Fuel Register (${litres} L · ₹${cost})`,
      createdBy,
    };

    const validation = validateLogbookEntry({
      entry: candidate,
      existingEntries: workingEntries,
      closedMonths,
    });

    if (!validation.valid) {
      skippedCount++;
      continue;
    }

    const seq = workingEntries.length + 1;
    const created: VehicleLogbookEntry = {
      ...candidate,
      id: `LOG-FUEL-${fuelId}`,
      serialNumber: `LOG-${month.slice(0, 4)}-${String(seq).padStart(4, '0')}`,
      distanceKm: validation.distanceKm,
      createdAt: new Date().toISOString(),
    };

    workingEntries.push(created);
    generated.push(created);
  }

  return { generated, skippedCount };
}

export interface AutoTripMaintenanceLike {
  id?: string;
  vehicleId?: string;
  date?: string;
  serviceDate?: string;
  serviceType?: string;
  details?: string;
  description?: string;
  issue?: string;
  garageName?: string;
  vendorName?: string;
  odometer?: number;
  cost?: number;
}

/**
 * Automatically generates Morning & Afternoon School Route logbook entries across
 * all working days (Monday–Saturday) in a given month up to `upToDate` (inclusive).
 */
export function autoBuildMonthlyRouteTrips(params: {
  branchId: string;
  month: string; // YYYY-MM
  upToDate?: string; // YYYY-MM-DD
  vehicles: AutoTripVehicleLike[];
  routes: AutoTripRouteLike[];
  existingEntries: VehicleLogbookEntry[];
  closedMonths: Array<{ vehicleId: string; month: string; locked: boolean }>;
  students?: AutoTripStudentLike[];
  excludeSundays?: boolean;
  createdBy?: string;
}): {
  generated: VehicleLogbookEntry[];
  daysProcessed: number;
  skippedCount: number;
} {
  const {
    branchId,
    month,
    upToDate,
    vehicles,
    routes,
    existingEntries,
    closedMonths,
    students = [],
    excludeSundays = true,
    createdBy = 'Monthly Auto-Scheduler',
  } = params;

  const [yStr, mStr] = month.split('-');
  const year = Number(yStr);
  const mon = Number(mStr);
  if (!year || !mon || mon < 1 || mon > 12) {
    return { generated: [], daysProcessed: 0, skippedCount: 0 };
  }

  const daysInMonth = new Date(year, mon, 0).getDate();
  const workingEntries = [...existingEntries];
  const generated: VehicleLogbookEntry[] = [];
  let daysProcessed = 0;
  let skippedCount = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${yStr}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (upToDate && dateStr > upToDate) break;
    const dow = new Date(`${dateStr}T00:00:00`).getDay();
    if (excludeSundays && dow === 0) continue;

    daysProcessed++;
    const res = autoBuildScheduledRouteTrips({
      branchId,
      date: dateStr,
      vehicles,
      routes,
      existingEntries: workingEntries,
      closedMonths,
      students,
      createdBy,
    });
    workingEntries.push(...res.generated);
    generated.push(...res.generated);
    skippedCount += res.skipped.length;
  }

  return { generated, daysProcessed, skippedCount };
}

/**
 * Automatically syncs unlinked Maintenance / Workshop records in the selected month
 * into the Vehicle Logbook so workshop runs and odometers stay reconciled.
 */
export function autoBuildMaintenanceSyncTrips(params: {
  branchId: string;
  month: string;
  vehicles: AutoTripVehicleLike[];
  maintenanceLogs: AutoTripMaintenanceLike[];
  existingEntries: VehicleLogbookEntry[];
  closedMonths: Array<{ vehicleId: string; month: string; locked: boolean }>;
  createdBy?: string;
}): {
  generated: VehicleLogbookEntry[];
  skippedCount: number;
} {
  const {
    branchId,
    month,
    vehicles,
    maintenanceLogs,
    existingEntries,
    closedMonths,
    createdBy = 'Maintenance Auto-Sync',
  } = params;

  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const workingEntries = [...existingEntries];
  const generated: VehicleLogbookEntry[] = [];
  let skippedCount = 0;

  const monthLogs = maintenanceLogs
    .map((m, idx) => ({
      ...m,
      resolvedDate: String(m.serviceDate || m.date || '').slice(0, 10),
      resolvedId: m.id || `${m.vehicleId}-${m.serviceDate || m.date}-${idx}`,
    }))
    .filter((m) => m.vehicleId && m.resolvedDate.startsWith(month))
    .sort((a, b) => a.resolvedDate.localeCompare(b.resolvedDate));

  for (const m of monthLogs) {
    if (workingEntries.some((e) => e.linkedMaintenanceEntryId === m.resolvedId)) {
      skippedCount++;
      continue;
    }

    const vehicle = m.vehicleId ? vehicleById.get(m.vehicleId) : undefined;
    if (!vehicle) {
      skippedCount++;
      continue;
    }

    const vReg = vehicle.registrationNumber || vehicle.vehicleNumber || vehicle.id;
    const driverName = vehicle.driverName || 'Assigned Driver';
    const driverId = driverName.trim().toLowerCase().replace(/\s+/g, '_') || 'driver';
    const openingOdometer = getNextOpeningOdometer({
      vehicleId: vehicle.id,
      entries: workingEntries,
      vehicle,
    });
    const maintOdo = Number(m.odometer || 0);
    const closingOdometer = maintOdo > openingOdometer ? maintOdo : openingOdometer + 5;
    const garage = m.garageName || m.vendorName || 'Service Workshop';
    const serviceLabel = m.serviceType || m.details || m.description || m.issue || 'Maintenance';

    const candidate = {
      branchId,
      date: m.resolvedDate,
      vehicleId: vehicle.id,
      vehicleRegistration: vReg,
      driverId,
      driverName,
      purpose: 'Maintenance' as JourneyPurpose,
      startLocation: 'School Campus',
      destination: `${garage} (${serviceLabel})`,
      departureTime: '10:30',
      arrivalTime: '12:30',
      openingOdometer,
      closingOdometer,
      linkedMaintenanceEntryId: m.resolvedId,
      driverAcknowledged: true,
      inchargeVerified: false,
      principalCertified: false,
      remarks: `Auto-synced from Maintenance Register (₹${Number(m.cost || 0)})`,
      createdBy,
    };

    const validation = validateLogbookEntry({
      entry: candidate,
      existingEntries: workingEntries,
      closedMonths,
    });

    if (!validation.valid) {
      skippedCount++;
      continue;
    }

    const seq = workingEntries.length + 1;
    const created: VehicleLogbookEntry = {
      ...candidate,
      id: `LOG-MAINT-${m.resolvedId}`,
      serialNumber: `LOG-${month.slice(0, 4)}-${String(seq).padStart(4, '0')}`,
      distanceKm: validation.distanceKm,
      createdAt: new Date().toISOString(),
    };

    workingEntries.push(created);
    generated.push(created);
  }

  return { generated, skippedCount };
}
