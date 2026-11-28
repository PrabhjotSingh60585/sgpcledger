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
  departureTime: string; // HH:mm
  arrivalTime: string; // HH:mm
  openingOdometer: number;
  closingOdometer: number;
  distanceKm: number;
  fuelFilledLitres?: number;
  fuelCost?: number;
  linkedFuelEntryId?: string;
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
