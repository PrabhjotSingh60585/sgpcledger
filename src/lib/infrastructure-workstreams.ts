/**
 * SGPC Ledger — Infrastructure Management 5.0 / 6.0
 * Complete 49-Workstream Registry & Pure Acceptance/Engineering Engines
 */

export type WorkstreamGroup =
  | 'Spatial & Property'
  | 'Facilities & Campus Life'
  | 'Utilities, Safety & Assets'
  | 'Maintenance & Operations'
  | 'Capital Projects & Engineering'
  | 'Analytics, Governance & Assurance';

export interface InfrastructureWorkstreamDef {
  id: string;
  number: number;
  title: string;
  group: WorkstreamGroup;
  category: string;
  summary: string;
  keyFields: string[];
  acceptanceRule: string;
}

export const INFRASTRUCTURE_49_WORKSTREAMS: InfrastructureWorkstreamDef[] = [
  { id: 'WS-01', number: 1, title: 'Product architecture', group: 'Spatial & Property', category: 'Development Plan', summary: 'Configurable templates for schools, colleges, universities, hostels and offices.', keyFields: ['institutionType', 'campus', 'session', 'facilityTaxonomy'], acceptanceRule: 'Institution-scoped records; zero cross-institution visibility.' },
  { id: 'WS-02', number: 2, title: 'Campus and GIS', group: 'Spatial & Property', category: 'Land & Property', summary: 'Spatially organised campus register, coordinates, parcel boundaries and 3D map.', keyFields: ['campusId', 'coordinates', 'parcelBoundary', 'accessGates'], acceptanceRule: 'Overlapping parcels flagged; restricted security layers hidden.' },
  { id: 'WS-03', number: 3, title: 'Land and legal property', group: 'Spatial & Property', category: 'Land & Property', summary: 'Ownership, Khasra/khata/khewat, registry, mutation, jamabandi, lease and CLU.', keyFields: ['khasra', 'khata', 'khewat', 'leaseExpiry', 'areaUnit'], acceptanceRule: 'Area conversions exact; expired leases flagged.' },
  { id: 'WS-04', number: 4, title: 'Building and structural register', group: 'Spatial & Property', category: 'Buildings', summary: 'Campus > building > floor > room lifecycle, structural certificates and quarantine.', keyFields: ['blockId', 'floors', 'builtUpArea', 'structuralType'], acceptanceRule: 'No room assigned to closed/unsafe building.' },
  { id: 'WS-05', number: 5, title: 'Digital floor plans and BIM', group: 'Spatial & Property', category: 'Documents', summary: 'Navigable PDF/image floor plans, room polygons and IFC reference.', keyFields: ['drawingVersion', 'scale', 'floor', 'ifcReference'], acceptanceRule: 'Retain previous approved drawings; clicking room opens exact record.' },
  { id: 'WS-06', number: 6, title: 'Room and space management', group: 'Spatial & Property', category: 'Buildings', summary: 'Class/department allocation, approved capacity and overlap detection.', keyFields: ['roomCode', 'usableArea', 'approvedCapacity', 'occupancySchedule'], acceptanceRule: 'Concurrent bookings rejected; capacity uses room-specific limits.' },
  { id: 'WS-07', number: 7, title: 'Classrooms and early years', group: 'Facilities & Campus Life', category: 'Classrooms', summary: 'Enrolment vs capacity, furniture, lighting, ventilation and play zones.', keyFields: ['classSection', 'furniture', 'lighting', 'ventilation'], acceptanceRule: 'Student counts match source module; no duplicated furniture records.' },
  { id: 'WS-08', number: 8, title: 'Laboratories and workshops', group: 'Facilities & Campus Life', category: 'Laboratories', summary: 'Discipline checklists, calibration schedule, chemicals register and waste disposal.', keyFields: ['labType', 'calibrationDue', 'chemicalsRef', 'technician'], acceptanceRule: 'Overdue calibration flagged; unsafe lab unavailable for booking.' },
  { id: 'WS-09', number: 9, title: 'Library and learning commons', group: 'Facilities & Campus Life', category: 'Library', summary: 'Reading seats, shelving, computer stations, study rooms and utilisation.', keyFields: ['readingSeats', 'computerStations', 'studyRooms'], acceptanceRule: 'Occupancy denominator excludes closed seats.' },
  { id: 'WS-10', number: 10, title: 'Sports and recreation', group: 'Facilities & Campus Life', category: 'Sports Facilities', summary: 'Grounds, courts, play equipment inspections and event bookings.', keyFields: ['surface', 'sportType', 'lighting', 'inspectionDate'], acceptanceRule: 'Failed safety inspection blocks use until authorised clearance.' },
  { id: 'WS-11', number: 11, title: 'Hostels and residential facilities', group: 'Facilities & Campus Life', category: 'Hostels & Dining', summary: 'Hostel wing, room, bed occupancy, warden and residential sanitation.', keyFields: ['hostel', 'wing', 'room', 'bed', 'warden'], acceptanceRule: 'No double bed allocation; restricted resident details protected.' },
  { id: 'WS-12', number: 12, title: 'Kitchen, canteen and dining', group: 'Facilities & Campus Life', category: 'Hostels & Dining', summary: 'Kitchen zones, hygiene checks, equipment service and food-service licences.', keyFields: ['kitchenZone', 'licenceExpiry', 'hygieneCheck'], acceptanceRule: 'Expired licence alerts; inspection evidence retained.' },
  { id: 'WS-13', number: 13, title: 'Water and sanitation', group: 'Utilities, Safety & Assets', category: 'Sanitation', summary: 'Water source, tanks, RO, functional toilets by category and quality tests.', keyFields: ['waterSource', 'roUnits', 'functionalToilets', 'testReport'], acceptanceRule: 'Nonfunctional units excluded from ratios; unsafe water quarantined.' },
  { id: 'WS-14', number: 14, title: 'Electrical and energy', group: 'Utilities, Safety & Assets', category: 'Electricity & Water', summary: 'Meters, sanctioned load, panels, transformers, generators, UPS and solar.', keyFields: ['meterNo', 'sanctionedLoad', 'prevReading', 'currReading'], acceptanceRule: 'Meter rollover handled; no automatic electrical switching.' },
  { id: 'WS-15', number: 15, title: 'HVAC and indoor environment', group: 'Utilities, Safety & Assets', category: 'Utilities & Energy', summary: 'AC/ventilation service intervals, filter replacement and sensor references.', keyFields: ['systemType', 'filterInterval', 'temperature', 'humidity'], acceptanceRule: 'Sensor gaps marked unknown; alerts do not imply certified air quality.' },
  { id: 'WS-16', number: 16, title: 'IT and connectivity', group: 'Utilities, Safety & Assets', category: 'IT Infrastructure', summary: 'Network zones, ISP, switches, access points, licences and warranties.', keyFields: ['assetId', 'networkZone', 'isp', 'warrantyExpiry'], acceptanceRule: 'No passwords in records/exports; outage creates deduplicated alert.' },
  { id: 'WS-17', number: 17, title: 'Fire and emergency safety', group: 'Utilities, Safety & Assets', category: 'Safety & Security', summary: 'Extinguishers, alarms, exits, evacuation plans, drills and certificates.', keyFields: ['extinguisherCount', 'drillDate', 'fireCertificate'], acceptanceRule: 'Critical hazard overrides score; no automatic clearance.' },
  { id: 'WS-18', number: 18, title: 'Security and access', group: 'Utilities, Safety & Assets', category: 'Safety & Security', summary: 'Gates, CCTV assets, access controllers, guard posts and visitor systems.', keyFields: ['gate', 'cctvAsset', 'accessController', 'guardPost'], acceptanceRule: 'No facial recognition by default; camera feeds restricted.' },
  { id: 'WS-19', number: 19, title: 'Accessibility and inclusion', group: 'Utilities, Safety & Assets', category: 'Compliance', summary: 'Ramps, lifts, accessible toilets, signage, routes and barrier assessments.', keyFields: ['ramp', 'lift', 'accessibleToilet', 'barrierStatus'], acceptanceRule: 'Barrier reports create actionable tasks; qualified review required.' },
  { id: 'WS-20', number: 20, title: 'Transport infrastructure', group: 'Utilities, Safety & Assets', category: 'Buildings', summary: 'Parking bays, bus shelters, workshops, wash areas and charging points.', keyFields: ['parkingBays', 'busShelter', 'workshop', 'chargingPoint'], acceptanceRule: 'Vehicle data stays in Transport module; unsafe bays blocked.' },
  { id: 'WS-21', number: 21, title: 'Asset lifecycle and tagging', group: 'Maintenance & Operations', category: 'IT Infrastructure', summary: 'Inventory asset links, QR tags, location moves and service history.', keyFields: ['inventoryAssetId', 'qrTag', 'warranty', 'commissioning'], acceptanceRule: 'Duplicate QR tag rejected; asset movement retains audit history.' },
  { id: 'WS-22', number: 22, title: 'Condition assessment', group: 'Maintenance & Operations', category: 'Inspections', summary: 'Standardised component defect surveys, severity, remaining life and confidence.', keyFields: ['component', 'defect', 'severity', 'remainingLife'], acceptanceRule: 'Missing evidence cannot produce verified status; critical defect overrides.' },
  { id: 'WS-23', number: 23, title: 'Maintenance service desk', group: 'Maintenance & Operations', category: 'Maintenance', summary: 'Ticket triage, inspection, estimate, assignment, verification and closure.', keyFields: ['ticketId', 'severity', 'assignee', 'sla'], acceptanceRule: 'Duplicate reports linked; closure requires evidence & verifier.' },
  { id: 'WS-24', number: 24, title: 'Preventive and predictive maintenance', group: 'Maintenance & Operations', category: 'Work Orders & AMC', summary: 'Idempotent recurring work orders, meter thresholds and history forecasts.', keyFields: ['assetClass', 'intervalDays', 'lastService', 'nextDue'], acceptanceRule: 'No duplicate recurring jobs; missing telemetry never marked healthy.' },
  { id: 'WS-25', number: 25, title: 'Work orders and field operations', group: 'Maintenance & Operations', category: 'Work Orders & AMC', summary: 'Work order tasks, labour, materials, permits and separate completion verification.', keyFields: ['workOrderId', 'tasks', 'materials', 'permit'], acceptanceRule: 'Offline replay does not duplicate work; rejected completion reopens.' },
  { id: 'WS-26', number: 26, title: 'AMC, warranties and vendors', group: 'Maintenance & Operations', category: 'Work Orders & AMC', summary: 'Service contracts, warranty check before paid repair and renewal reminders.', keyFields: ['contractId', 'vendorId', 'sla', 'expiryDate'], acceptanceRule: 'Expired contracts flagged; no duplicate vendor master.' },
  { id: 'WS-27', number: 27, title: 'Construction portfolio', group: 'Capital Projects & Engineering', category: 'Construction', summary: 'Capital projects from concept to handover, stage gates and baseline cost.', keyFields: ['projectId', 'sponsor', 'funding', 'baselineCost'], acceptanceRule: 'Scope changes require approval; closed project blocks unapproved costs.' },
  { id: 'WS-28', number: 28, title: 'Estimates and BOQ', group: 'Capital Projects & Engineering', category: 'BOQ & Tenders', summary: 'Engineering cost estimates, rate libraries, dated quotations and revision compare.', keyFields: ['itemCode', 'unit', 'quantity', 'rate', 'tax'], acceptanceRule: 'Decimal arithmetic verified; estimates are not posted expenses.' },
  { id: 'WS-29', number: 29, title: 'Tender and contractor management', group: 'Capital Projects & Engineering', category: 'BOQ & Tenders', summary: 'Tenders, comparative statements, sealed bids, contracts and security deposits.', keyFields: ['tenderRef', 'bidder', 'contractId', 'securityDeposit'], acceptanceRule: 'Unauthorised users cannot see restricted bids; linked to Purchase Centre.' },
  { id: 'WS-30', number: 30, title: 'Measurement book and running bills', group: 'Capital Projects & Engineering', category: 'Measurement Book', summary: 'Measured vs contracted quantities, authorised variations and running bills.', keyFields: ['mbEntry', 'boqItem', 'contractedQty', 'measuredQty'], acceptanceRule: 'Over-measurement blocked without approved variation; no duplicate bill.' },
  { id: 'WS-31', number: 31, title: 'Project scheduling and change control', group: 'Capital Projects & Engineering', category: 'Construction', summary: 'Tasks, dependencies, baseline vs actual dates, schedule variance and change requests.', keyFields: ['taskId', 'dependency', 'baselineDate', 'actualDate'], acceptanceRule: 'Dependency cycles rejected; revised baseline preserves original.' },
  { id: 'WS-32', number: 32, title: 'Handover and capitalisation', group: 'Capital Projects & Engineering', category: 'Construction', summary: 'Completion certificate, snag list, as-built plan and capitalisation to Accounts.', keyFields: ['completionCert', 'snagList', 'asBuiltPlan', 'assetRef'], acceptanceRule: 'No capitalisation solely from project approval; idempotent asset creation.' },
  { id: 'WS-33', number: 33, title: 'Budget, grants and financial integration', group: 'Capital Projects & Engineering', category: 'Development Plan', summary: 'Budget head allocation, restricted grants, commitments and Tally reconciliation.', keyFields: ['budgetHead', 'grantId', 'fy', 'voucherRef'], acceptanceRule: 'No double posting; restricted grants cannot fund unrelated work.' },
  { id: 'WS-34', number: 34, title: 'Utilities and sustainability analytics', group: 'Analytics, Governance & Assurance', category: 'Utilities & Energy', summary: 'Electricity kWh, water volume, solar generation and area-normalised trends.', keyFields: ['kwh', 'waterLiters', 'solarKwh', 'floorArea'], acceptanceRule: 'Missing periods excluded/labelled; units consistent.' },
  { id: 'WS-35', number: 35, title: 'Compliance rules engine', group: 'Analytics, Governance & Assurance', category: 'Compliance Rules', summary: 'Versioned statutory & internal rules by board/state/type with legal review.', keyFields: ['authority', 'ruleVersion', 'effectiveDate', 'renewalDate'], acceptanceRule: 'Historical assessments retain rule version; unknown shown as pending.' },
  { id: 'WS-36', number: 36, title: 'Inspections and audit', group: 'Analytics, Governance & Assurance', category: 'Inspections', summary: 'Repeatable checklist templates, photo findings, independent verification and CAPA.', keyFields: ['templateVersion', 'finding', 'inspector', 'correctiveAction'], acceptanceRule: 'Failed critical item escalates; signed inspection immutable.' },
  { id: 'WS-37', number: 37, title: 'Annual survey and benchmarking', group: 'Analytics, Governance & Assurance', category: 'Benchmarking & Survey', summary: 'Prefilled annual infrastructure snapshot, change highlights and peer comparison.', keyFields: ['surveyYear', 'snapshotId', 'verifier', 'submissionStatus'], acceptanceRule: 'Missing data displayed; no ranking across incompatible institution types.' },
  { id: 'WS-38', number: 38, title: 'Demand forecasting and gap analysis', group: 'Analytics, Governance & Assurance', category: 'Capital Planning', summary: 'Low/base/high enrolment scenarios, usable capacity gaps and lead times.', keyFields: ['currentCapacity', 'projectedEnrolment', 'leadTime', 'costEstimate'], acceptanceRule: 'Forecast assumptions editable; capacity not inferred from gross floor area.' },
  { id: 'WS-39', number: 39, title: 'Multi-year capital planning', group: 'Analytics, Governance & Assurance', category: 'Capital Planning', summary: '1/3/5-year prioritised proposals, risk weighting and constrained funding scenarios.', keyFields: ['proposalId', 'priorityScore', 'risk', 'targetYear'], acceptanceRule: 'Critical safety cannot be deferred solely by score; no auto-sanction.' },
  { id: 'WS-40', number: 40, title: 'Central governance and permissions', group: 'Analytics, Governance & Assurance', category: 'Compliance Rules', summary: 'Institution create, Principal verify, Auditor review, Secretary sanction, AD academics.', keyFields: ['role', 'institutionScope', 'approvalStage', 'delegationExpiry'], acceptanceRule: 'Server-side permission tests for every role; cross-branch denied by default.' },
  { id: 'WS-41', number: 41, title: 'Documents, evidence and OCR', group: 'Analytics, Governance & Assurance', category: 'Documents', summary: 'Versioned hashed documents, human-reviewed OCR suggestions and redacted exports.', keyFields: ['documentId', 'hash', 'uploader', 'retention'], acceptanceRule: 'Unauthorised file access denied; OCR never auto-approves.' },
  { id: 'WS-42', number: 42, title: 'Notifications and escalation', group: 'Analytics, Governance & Assurance', category: 'Maintenance', summary: 'Deduplicated reminders, overdue critical escalation and quiet hours.', keyFields: ['eventType', 'severity', 'dueDate', 'deliveryStatus'], acceptanceRule: 'Retries do not spam; notifications redact out-of-scope details.' },
  { id: 'WS-43', number: 43, title: 'Desktop and web experience', group: 'Analytics, Governance & Assurance', category: 'Development Plan', summary: 'Keyboard-first ribbon/shortcuts, searchable commands, native dialogs and offline drafts.', keyFields: ['routeId', 'commandId', 'shortcut', 'viewState'], acceptanceRule: 'Every registered command resolves; focus restored; no route removed.' },
  { id: 'WS-44', number: 44, title: 'Data model and API contracts', group: 'Analytics, Governance & Assurance', category: 'Compliance Rules', summary: 'Firestore scoped collections, optimistic concurrency, outbox and paginated APIs.', keyFields: ['institutionId', 'entityId', 'version', 'sourceRef'], acceptanceRule: 'Concurrent edits detected; retry keys prevent duplicate writes.' },
  { id: 'WS-45', number: 45, title: 'Security, privacy and resilience', group: 'Analytics, Governance & Assurance', category: 'Safety & Security', summary: 'Firebase Auth + 2FA, secure Electron IPC, secret isolation and backup drills.', keyFields: ['accessScope', 'auditEvent', 'retentionClass', 'backupRef'], acceptanceRule: 'Deny unknown roles; tenant isolation; logs redact credentials.' },
  { id: 'WS-46', number: 46, title: 'Hardware and IoT integration', group: 'Analytics, Governance & Assurance', category: 'Utilities & Energy', summary: 'Reuse 5.2 integration centre for supported meters, sensors and QR scanners.', keyFields: ['deviceId', 'protocol', 'reading', 'health'], acceptanceRule: 'Simulate disconnect/replay; read-only telemetry by default.' },
  { id: 'WS-47', number: 47, title: 'Reports and exports', group: 'Analytics, Governance & Assurance', category: 'Documents', summary: 'Report Centre integration, PDF/Excel exports, drill-through and QR verification.', keyFields: ['reportId', 'filters', 'period', 'templateVersion'], acceptanceRule: 'Totals reconcile to sources; exports enforce screen permissions.' },
  { id: 'WS-48', number: 48, title: 'Testing and release engineering', group: 'Analytics, Governance & Assurance', category: 'Inspections', summary: 'Unit, emulator, API, Electron, device and MSI tests with staged rollout/rollback.', keyFields: ['testId', 'requirement', 'result', 'build'], acceptanceRule: 'No open critical defects; restore and migration tested.' },
  { id: 'WS-49', number: 49, title: 'Implementation and acceptance', group: 'Analytics, Governance & Assurance', category: 'Development Plan', summary: 'Milestone delivery, feature flags for unverified adapters and signed acceptance.', keyFields: ['workstream', 'owner', 'dependency', 'releaseGate'], acceptanceRule: 'All enabled workflows pass; existing SGPC Ledger regression suite passes.' },
];

export type LandAreaUnit = 'sqft' | 'sqm' | 'marla' | 'kanal' | 'acre' | 'hectare';

const AREA_TO_SQFT: Record<LandAreaUnit, number> = {
  sqft: 1,
  sqm: 10.7639104167,
  marla: 272.25,
  kanal: 5445,
  acre: 43560,
  hectare: 107639.104167,
};

/** WS-03: Exact land area unit conversion (e.g. Kanal / Marla / Acre / SqFt / SqM). */
export function convertLandArea(value: number, fromUnit: LandAreaUnit, toUnit: LandAreaUnit): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  const sqft = value * AREA_TO_SQFT[fromUnit];
  return Math.round((sqft / AREA_TO_SQFT[toUnit]) * 10000) / 10000;
}

/** WS-03: Flag expired leases or due dates. */
export function isLeaseExpired(dueDate?: string, referenceDate = new Date()): boolean {
  if (!dueDate) return false;
  const parsed = new Date(`${dueDate}T23:59:59`);
  return Number.isFinite(parsed.getTime()) && parsed.getTime() < referenceDate.getTime();
}

/** WS-04 / WS-06: Prevent assigning rooms in unsafe/closed buildings or exceeding approved capacity. */
export function canAssignRoom(
  buildingCondition: string | undefined,
  buildingStatus: string | undefined,
  requestedOccupancy: number,
  approvedCapacity: number | null | undefined
): { allowed: boolean; reason?: string } {
  if (buildingCondition === 'Unsafe' || buildingStatus === 'Closed') {
    return { allowed: false, reason: 'Room cannot be assigned to an unsafe or closed building.' };
  }
  if (approvedCapacity != null && requestedOccupancy > approvedCapacity) {
    return { allowed: false, reason: `Requested occupancy (${requestedOccupancy}) exceeds approved capacity (${approvedCapacity}).` };
  }
  return { allowed: true };
}

/** WS-13: Exclude nonfunctional units from functional sanitation ratios. */
export function computeFunctionalToiletRatio(functionalUnits: number, studentCount: number): number | null {
  if (functionalUnits <= 0 || studentCount <= 0) return null;
  return Math.round((studentCount / functionalUnits) * 100) / 100;
}

/** WS-14: Compute meter consumption safely across rollover and missing readings. */
export function computeMeterConsumption(
  previousReading: number | null | undefined,
  currentReading: number | null | undefined,
  meterRolloverMax = 100_000
): { consumption: number | null; rolledOver: boolean } {
  if (previousReading == null || currentReading == null || !Number.isFinite(previousReading) || !Number.isFinite(currentReading)) {
    return { consumption: null, rolledOver: false };
  }
  if (currentReading >= previousReading) {
    return { consumption: Math.round((currentReading - previousReading) * 100) / 100, rolledOver: false };
  }
  if (meterRolloverMax > previousReading) {
    return {
      consumption: Math.round((meterRolloverMax - previousReading + currentReading) * 100) / 100,
      rolledOver: true,
    };
  }
  return { consumption: null, rolledOver: false };
}

/** WS-21: Reject duplicate asset QR tags within an institution register. */
export function hasDuplicateAssetTag(
  existingTags: Array<{ id: string; tag?: string }>,
  candidateTag: string,
  excludeId?: string
): boolean {
  const normalized = candidateTag.trim().toLowerCase();
  if (!normalized) return false;
  return existingTags.some((item) => item.id !== excludeId && (item.tag || '').trim().toLowerCase() === normalized);
}

/** WS-24: Deterministic idempotency key for recurring preventive maintenance jobs. */
export function buildIdempotentMaintenanceKey(assetId: string, intervalDays: number, cycleDate: string): string {
  return `pm:${assetId.trim()}:${intervalDays}:${cycleDate.trim()}`;
}

/** WS-28 / WS-30: Measurement Book over-measurement guard against BOQ contracted quantity. */
export function validateMeasurementEntry(
  contractedQty: number,
  cumulativeMeasuredQty: number,
  newEntryQty: number,
  hasApprovedVariation = false
): { allowed: boolean; projectedTotal: number; reason?: string } {
  const projectedTotal = Math.round((cumulativeMeasuredQty + newEntryQty) * 1000) / 1000;
  if (newEntryQty < 0) {
    return { allowed: false, projectedTotal, reason: 'Measurement quantity cannot be negative.' };
  }
  if (projectedTotal > contractedQty && !hasApprovedVariation) {
    return {
      allowed: false,
      projectedTotal,
      reason: `Over-measurement blocked (${projectedTotal} > contracted ${contractedQty}) without an approved variation.`,
    };
  }
  return { allowed: true, projectedTotal };
}

/** WS-31: Detect circular dependencies in project schedules. */
export function detectScheduleDependencyCycle(tasks: Array<{ id: string; dependsOn?: string[] }>): boolean {
  const graph = new Map<string, string[]>();
  for (const t of tasks) graph.set(t.id, t.dependsOn || []);
  const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=visited

  function dfs(node: string): boolean {
    const s = state.get(node) || 0;
    if (s === 1) return true;
    if (s === 2) return false;
    state.set(node, 1);
    for (const dep of graph.get(node) || []) {
      if (dfs(dep)) return true;
    }
    state.set(node, 2);
    return false;
  }

  for (const t of tasks) {
    if (dfs(t.id)) return true;
  }
  return false;
}

/** WS-22 / WS-35: Missing evidence cannot be Compliant; critical defect overrides score. */
export function evaluateComplianceStatus(
  hasEvidence: boolean,
  criticalDefect: boolean,
  dueDate?: string
): 'Compliant' | 'Pending Evidence' | 'Non-Compliant' | 'Expired' {
  if (criticalDefect) return 'Non-Compliant';
  if (!hasEvidence) return 'Pending Evidence';
  if (isLeaseExpired(dueDate)) return 'Expired';
  return 'Compliant';
}
