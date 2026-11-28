/**
 * SGPC Ledger – Transport 3.0: Route Capacity & Effective-Date Allocation Engine
 *
 * Prevents orphan student allocations, enforces active-route & concurrent
 * seating capacity, and preserves historical transport dues on discontinuation.
 */

export type TransportDirection = 'morning_only' | 'afternoon_only' | 'both_sides';

export interface EffectiveTransportAllocation {
  id: string;
  branchId: string;
  studentId: string;
  studentName: string;
  routeId: string;
  vehicleId: string;
  direction: TransportDirection;
  pickupStop: string;
  dropOffStop: string;
  monthlyFare: number;
  concessionAmount: number;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD when discontinued
  status: 'Active' | 'Suspended' | 'Discontinued' | 'Waitlisted';
  accruedHistoricalDues: number; // Preserved even after discontinuation
}

export interface RouteCapacityCheck {
  allowed: boolean;
  morningOccupied: number;
  afternoonOccupied: number;
  vehicleCapacity: number;
  reason?: string;
}

/**
 * Checks concurrent directional seating capacity for a route/vehicle.
 */
export function validateRouteAllocationCapacity(params: {
  routeActive: boolean;
  vehicleActive: boolean;
  vehicleCapacity: number;
  existingAllocations: EffectiveTransportAllocation[];
  routeId: string;
  requestedDirection: TransportDirection;
  requestedCount?: number;
}): RouteCapacityCheck {
  const reqCount = params.requestedCount ?? 1;
  if (!params.routeActive) {
    return {
      allowed: false,
      morningOccupied: 0,
      afternoonOccupied: 0,
      vehicleCapacity: params.vehicleCapacity,
      reason: 'Selected route is not active.',
    };
  }
  if (!params.vehicleActive) {
    return {
      allowed: false,
      morningOccupied: 0,
      afternoonOccupied: 0,
      vehicleCapacity: params.vehicleCapacity,
      reason: 'Assigned vehicle is unavailable or under maintenance.',
    };
  }

  const activeForRoute = params.existingAllocations.filter(
    (a) => a.routeId === params.routeId && a.status === 'Active'
  );
  const morningOccupied = activeForRoute.filter(
    (a) => a.direction === 'morning_only' || a.direction === 'both_sides'
  ).length;
  const afternoonOccupied = activeForRoute.filter(
    (a) => a.direction === 'afternoon_only' || a.direction === 'both_sides'
  ).length;

  const needsMorning =
    params.requestedDirection === 'morning_only' ||
    params.requestedDirection === 'both_sides';
  const needsAfternoon =
    params.requestedDirection === 'afternoon_only' ||
    params.requestedDirection === 'both_sides';

  if (needsMorning && morningOccupied + reqCount > params.vehicleCapacity) {
    return {
      allowed: false,
      morningOccupied,
      afternoonOccupied,
      vehicleCapacity: params.vehicleCapacity,
      reason: `Morning capacity exceeded (${morningOccupied + reqCount}/${params.vehicleCapacity}).`,
    };
  }
  if (needsAfternoon && afternoonOccupied + reqCount > params.vehicleCapacity) {
    return {
      allowed: false,
      morningOccupied,
      afternoonOccupied,
      vehicleCapacity: params.vehicleCapacity,
      reason: `Afternoon capacity exceeded (${afternoonOccupied + reqCount}/${params.vehicleCapacity}).`,
    };
  }

  return {
    allowed: true,
    morningOccupied,
    afternoonOccupied,
    vehicleCapacity: params.vehicleCapacity,
  };
}

/**
 * Discontinues a student's transport allocation effective on `endDate`
 * while strictly preserving all previously accrued historical dues.
 */
export function discontinueTransportAllocation(
  allocation: EffectiveTransportAllocation,
  endDate: string
): EffectiveTransportAllocation {
  return {
    ...allocation,
    endDate,
    status: 'Discontinued',
    // Historical dues remain intact and payable in Fee Hub
    accruedHistoricalDues: allocation.accruedHistoricalDues,
  };
}

/**
 * Blocks unsafe route deletion when active student allocations still exist.
 */
export function canArchiveOrDeleteRoute(
  routeId: string,
  allocations: EffectiveTransportAllocation[]
): { allowed: boolean; activeStudentsCount: number; reason?: string } {
  const activeCount = allocations.filter(
    (a) => a.routeId === routeId && a.status === 'Active'
  ).length;
  if (activeCount > 0) {
    return {
      allowed: false,
      activeStudentsCount: activeCount,
      reason: `Cannot close route: ${activeCount} active student allocation(s) must be reassigned or discontinued first.`,
    };
  }
  return { allowed: true, activeStudentsCount: 0 };
}
