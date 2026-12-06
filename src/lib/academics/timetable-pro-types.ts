import type { DayOfWeek, SubjectCategory, TimetablePeriod, TeacherAvailability, TeacherSubjectMapping } from '@/lib/types';

export type AcademicStage =
  | 'Pre-Primary'
  | 'Primary'
  | 'Middle'
  | 'Secondary'
  | 'Senior Secondary'
  | 'All';

export type BellSlotKind = 'teaching' | 'assembly' | 'recess' | 'zero_period' | 'prep';

export interface BellPeriodSlot {
  periodNumber: number;
  label: string;
  labelPa?: string;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  startMin: number;
  endMin: number;
  kind: BellSlotKind;
  isTeachable: boolean;
}

export interface BellSchedulePlan {
  id: string;
  branchId: string;
  name: string;
  stage: AcademicStage;
  isDefault?: boolean;
  effectiveFrom?: string; // YYYY-MM-DD
  slots: BellPeriodSlot[];
  updatedAt?: string;
  updatedBy?: string;
}

export type CalendarDayType = 'WORKING' | 'HOLIDAY' | 'WEEKLY_OFF' | 'HALF_DAY' | 'EXAM_DAY' | 'EVENT_DAY';

export interface SchoolCalendarOverride {
  date: string; // YYYY-MM-DD
  dayType: CalendarDayType;
  label?: string;
  bellPlanId?: string;
  cutoffTime?: string; // HH:mm override
}

export interface SchoolCalendarConfig {
  id: string;
  branchId: string;
  timeZone: string; // default 'Asia/Kolkata'
  workingDays: DayOfWeek[];
  weeklyOffDays: string[]; // e.g. ['Sunday'] or ['Saturday', 'Sunday']
  reportingCutoffTime: string; // HH:mm e.g. '08:45'
  autoPublishApprovedLeaveCoverage?: boolean;
  overrides: SchoolCalendarOverride[];
  updatedAt?: string;
}

export type TimetableVersionStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface TimetableVersion {
  id: string;
  branchId: string;
  name: string;
  academicYear?: string;
  stage?: AcademicStage;
  status: TimetableVersionStatus;
  effectiveFrom: string; // YYYY-MM-DD
  effectiveTo?: string;   // YYYY-MM-DD
  publishedAt?: string;
  publishedBy?: string;
  createdAt: string;
}

export type AvailabilityWindowState =
  | 'FREE'
  | 'RELIEF_AVAILABLE'
  | 'RELIEF_RESERVED'
  | 'PROTECTED'
  | 'BLOCKED';

export interface ApprovedSubstitutePair {
  subject: string;
  className?: string;
  stage?: AcademicStage;
  approvalStatus: 'APPROVED' | 'PENDING' | 'REJECTED';
  approvedBy?: string;
  approvedAt?: string;
}

export interface ExtendedTeacherSubjectMapping extends TeacherSubjectMapping {
  stage?: AcademicStage;
  approvedSubstitutePairs?: ApprovedSubstitutePair[];
  approvalStatus?: 'APPROVED' | 'PENDING' | 'REJECTED';
  maxConsecutivePeriods?: number;
  minPrepPeriodsPerDay?: number;
}

export interface ExtendedTeacherAvailability extends TeacherAvailability {
  /** Period state per day & periodNumber */
  periodStates?: Partial<Record<DayOfWeek, Record<number, AvailabilityWindowState>>>;
  maxConsecutivePeriods?: number;
  minPrepPeriodsPerDay?: number;
  stagePreferences?: AcademicStage[];
}

export type SubstitutionOverlayStatus =
  | 'DETECTED'
  | 'PROPOSED'
  | 'RESERVED'
  | 'AWAITING_APPROVAL'
  | 'PUBLISHED'
  | 'ACKNOWLEDGED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'SUPERSEDED'
  | 'UNRESOLVED'
  | 'NEEDS_VERIFICATION';

export type SubstitutionTriggerSource =
  | 'LEAVE_SUBMITTED'
  | 'LEAVE_APPROVED'
  | 'ATTENDANCE_ABSENT'
  | 'MANUAL_COORDINATOR';

export interface SubstitutionOverlayRecord {
  id: string;
  occurrenceId: string;
  periodId: string;
  branchId: string;
  date: string; // YYYY-MM-DD
  day: DayOfWeek;
  periodNumber: number;
  startTime: string;
  endTime: string;
  startMin: number;
  endMin: number;
  className: string;
  section?: string;
  stage?: AcademicStage;
  subject: string;
  coveredSubject?: string; // If authorized alternative subject is taught
  roomNumber?: string;
  originalTeacherId: string;
  originalTeacherName: string;
  substituteTeacherId?: string;
  substituteTeacherName?: string;
  status: SubstitutionOverlayStatus;
  triggerSource: SubstitutionTriggerSource;
  leaveRequestId?: string;
  reason: string;
  unresolvedReason?: string;
  exclusionSummary?: Array<{ teacherId: string; teacherName: string; code: string; reason: string }>;
  revision: number;
  idempotencyKey?: string;
  lockKey?: string;
  /** Completion is evidence only; never mutates payroll or grants OD automatically */
  deliveryVerified?: boolean;
  deliveryVerifiedAt?: string;
  deliveryVerifiedBy?: string;
  hrPayrollReviewed?: boolean;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TimetableOccurrence {
  occurrenceId: string;
  periodId: string;
  branchId: string;
  date: string;
  day: DayOfWeek;
  periodNumber: number;
  startTime: string;
  endTime: string;
  startMin: number;
  endMin: number;
  classId: string;
  className: string;
  section?: string;
  stage?: AcademicStage;
  subject: string;
  subjectCategory?: SubjectCategory;
  teacherId?: string;
  teacherName?: string;
  roomNumber?: string;
  overlay?: SubstitutionOverlayRecord;
}

export type AttendanceHealthState = 'HEALTHY' | 'PENDING_CUTOFF' | 'STALE' | 'INCOMPLETE';

export interface AttendanceFeedHealth {
  state: AttendanceHealthState;
  date: string;
  asOfIso?: string;
  cutoffTime: string;
  isPastCutoff: boolean;
  expectedStaffCount: number;
  observedStaffCount: number;
  coverageRatio: number;
  reason: string;
}

export interface TimedAbsenceInterval {
  startMin: number;
  endMin: number;
  reason: string;
}

export interface StaffTimedAttendanceState {
  employeeId: string;
  date: string;
  effectiveStatus: 'P' | 'A' | 'CL' | 'EL' | 'SL' | 'OD' | 'HD' | 'H' | 'WO' | 'PENDING' | 'UNKNOWN';
  isDefinitelyAbsentFullDay: boolean;
  isPresent: boolean;
  isPendingCutoff: boolean;
  isUnknownHealth: boolean;
  unavailableIntervals: TimedAbsenceInterval[];
  reason: string;
}

export type AcademicOutboxEventType =
  | 'LEAVE_SUBMITTED'
  | 'LEAVE_APPROVED'
  | 'LEAVE_CHANGED'
  | 'LEAVE_REJECTED'
  | 'LEAVE_CANCELLED'
  | 'ATTENDANCE_SYNCED'
  | 'TIMETABLE_PUBLISHED';

export type AcademicOutboxStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface AcademicOutboxEvent {
  id: string;
  branchId: string;
  eventType: AcademicOutboxEventType;
  entityId: string; // leaveId, syncBatchId, versionId
  targetDates: string[];
  payload: Record<string, any>;
  status: AcademicOutboxStatus;
  attempts: number;
  leaseOwner?: string;
  leaseExpiresAt?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherEligibilityResult {
  eligible: boolean;
  tier: 'PRIMARY' | 'SECONDARY' | 'APPROVED_SUB_PAIR' | 'NONE';
  code:
    | 'ELIGIBLE_PRIMARY'
    | 'ELIGIBLE_SECONDARY'
    | 'ELIGIBLE_APPROVED_PAIR'
    | 'MISSING_MAPPING'
    | 'UNAPPROVED_MAPPING'
    | 'SUBJECT_NOT_MAPPED'
    | 'CLASS_NOT_MAPPED';
  reason: string;
}

export interface StrictConflictResult {
  hasConflict: boolean;
  type?:
    | 'cross_branch_slot'
    | 'invalid_time_range'
    | 'missing_teacher'
    | 'class_overlap'
    | 'teacher_overlap'
    | 'room_overlap'
    | 'subject_unmapped'
    | 'class_unmapped';
  message?: string;
  conflictingPeriod?: TimetablePeriod;
}
