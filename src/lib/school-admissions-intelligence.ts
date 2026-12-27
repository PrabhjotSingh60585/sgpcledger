/**
 * SGPC Ledger — School Admission Intelligence & Seat Capacity Engine (Stage 1)
 *
 * Security & privacy invariants:
 * - Never exposes student names, phone numbers, or individual records publicly.
 * - Never invents seat capacities when a class is not configured in Firestore.
 */

export type SeatDisplayMode = 'exact_count' | 'status_only';

export type AdmissionAvailabilityStatus =
  | 'opening_soon'
  | 'open'
  | 'few_left'
  | 'waiting_list'
  | 'closed';

export interface ClassSeatConfig {
  classCode: string;
  className: string;
  sanctionedSeats: number;
  reservedSeats: number;
  admittedCount: number;
  waitingListEnabled: boolean;
  displayMode: SeatDisplayMode;
  manualOverrideStatus?: AdmissionAvailabilityStatus | null;
  openingDate?: string | null;
  closingDate?: string | null;
}

export interface ComputedClassAvailability {
  classCode: string;
  className: string;
  status: AdmissionAvailabilityStatus;
  publicLabel: string;
  seatsRemaining?: number;
}

export const ENQUIRY_CRM_STAGES = [
  'new_enquiry',
  'contact_pending',
  'contacted',
  'visit_scheduled',
  'application_received',
  'documents_pending',
  'admission_confirmed',
  'closed',
] as const;

export type EnquiryCrmStage = (typeof ENQUIRY_CRM_STAGES)[number];

export const ENQUIRY_CRM_STAGE_LABELS: Record<EnquiryCrmStage, string> = {
  new_enquiry: 'New Enquiry',
  contact_pending: 'Contact Pending',
  contacted: 'Contacted',
  visit_scheduled: 'School Visit Scheduled',
  application_received: 'Application Received',
  documents_pending: 'Documents Pending',
  admission_confirmed: 'Admission Confirmed',
  closed: 'Not Interested / Closed',
};

export function normalizeNonNegativeInt(raw: unknown, fallback = 0): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.floor(n);
}

export function computeClassAvailability(
  cfg: ClassSeatConfig,
  nowIso = new Date().toISOString().slice(0, 10)
): ComputedClassAvailability {
  const base = {
    classCode: cfg.classCode,
    className: cfg.className,
  };

  if (cfg.manualOverrideStatus) {
    const labelMap: Record<AdmissionAvailabilityStatus, string> = {
      opening_soon: 'Admissions Opening Soon',
      open: 'Apply for Admission',
      few_left: 'Limited Seats Remaining',
      waiting_list: 'Enquiry / Waiting List Open',
      closed: 'Admissions Closed for This Class',
    };
    return { ...base, status: cfg.manualOverrideStatus, publicLabel: labelMap[cfg.manualOverrideStatus] };
  }

  if (cfg.openingDate && nowIso < cfg.openingDate) {
    return { ...base, status: 'opening_soon', publicLabel: 'Admissions Opening Soon' };
  }

  if (cfg.closingDate && nowIso > cfg.closingDate) {
    return { ...base, status: 'closed', publicLabel: 'Admissions Closed for This Class' };
  }

  const effectiveCapacity = Math.max(0, cfg.sanctionedSeats - cfg.reservedSeats);
  const seatsRemaining = Math.max(0, effectiveCapacity - cfg.admittedCount);

  if (cfg.sanctionedSeats <= 0) {
    return { ...base, status: 'opening_soon', publicLabel: 'Admissions Opening Soon' };
  }

  if (seatsRemaining <= 0) {
    if (cfg.waitingListEnabled) {
      return { ...base, status: 'waiting_list', publicLabel: 'Enquiry / Waiting List Open' };
    }
    return { ...base, status: 'closed', publicLabel: 'Admissions Closed for This Class' };
  }

  if (seatsRemaining <= 5) {
    return {
      ...base,
      status: 'few_left',
      publicLabel:
        cfg.displayMode === 'exact_count'
          ? `Only ${seatsRemaining} Seat${seatsRemaining === 1 ? '' : 's'} Remaining`
          : 'Limited Seats Remaining',
      ...(cfg.displayMode === 'exact_count' ? { seatsRemaining } : {}),
    };
  }

  return {
    ...base,
    status: 'open',
    publicLabel: 'Apply for Admission',
    ...(cfg.displayMode === 'exact_count' ? { seatsRemaining } : {}),
  };
}
