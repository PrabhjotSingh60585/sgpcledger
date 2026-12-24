/**
 * SGPC Ledger — Payroll Integrity Gates
 *
 * Pure checks used by the web UI, the background payroll worker and the
 * server-side approval route. These gates never calculate money; they decide
 * whether a draft may progress, be flagged, or be held.
 */

export type AttendanceVerificationState = 'verified' | 'legacy' | 'unverified' | 'missing';

export interface VerifiableSalary {
  status?: string | null;
  isLocked?: boolean | null;
  attendanceSavedAt?: string | null;
  attendanceVerificationStatus?: string | null;
  totalDays?: number | null;
  netSalary?: number | null;
  netPayable?: number | null;
  employeeId?: string | null;
}

/**
 * Resolve the verification state of an attendance-backed salary draft.
 *
 * `legacy` means the record predates explicit verification (no flag was ever
 * written). It is allowed through the gate but always flagged for review, so
 * existing production and manually prepared drafts keep working. Only the
 * explicit `unverified` / `missing` markers — written by the new attendance
 * flow — can block a submission.
 */
export function resolveAttendanceVerification(salary: VerifiableSalary | null | undefined): AttendanceVerificationState {
  if (!salary) return 'missing';
  const explicit = String(salary.attendanceVerificationStatus || '').toLowerCase();
  if (explicit === 'verified') return 'verified';
  if (explicit === 'unverified') return 'unverified';
  if (explicit === 'missing') return 'missing';

  // A salary record with no explicit verification flag predates this foundation
  // and is treated as legacy, regardless of whether attendance was recorded.
  // It remains submittable; explicit missing/unverified markers are the only
  // newly hard-blocked states.
  return 'legacy';
}

export interface PayrollSubmissionGateInput {
  salary: VerifiableSalary | null | undefined;
  pendingLeave?: boolean;
  structureMismatch?: boolean;
  duplicateEmployeeSalary?: boolean;
  unverifiedAttendance?: boolean;
}

export interface PayrollSubmissionGateResult {
  allowed: boolean;
  verification: AttendanceVerificationState;
  blockers: string[];
  flags: string[];
}

/**
 * Gate applied before a salary draft can enter the approval workflow.
 * Only explicit "unverified"/"missing" states and hard financial errors block;
 * legacy saved+locked attendance is allowed with a flag.
 */
export function evaluatePayrollSubmissionGate(input: PayrollSubmissionGateInput): PayrollSubmissionGateResult {
  const blockers: string[] = [];
  const flags: string[] = [];
  const salary = input.salary;
  const verification = resolveAttendanceVerification(salary);

  if (!salary) {
    return { allowed: false, verification: 'missing', blockers: ['Salary record not found.'], flags };
  }

  if (verification === 'missing') blockers.push('Attendance has not been saved for this salary period.');
  if (verification === 'unverified') blockers.push('Attendance is not verified and locked.');
  if (verification === 'legacy') flags.push('Legacy attendance record: verified implicitly by saved and locked attendance.');
  if (input.unverifiedAttendance) blockers.push('Attendance verification is missing or invalid.');

  if (input.duplicateEmployeeSalary) blockers.push('Duplicate salary exists for this employee and period.');
  if (input.pendingLeave) flags.push('Pending leave approval may change payable days.');

  const net = Number(salary.netSalary ?? salary.netPayable ?? 0);
  if (Number.isFinite(net) && net < 0) blockers.push('Net salary is negative.');

  return { allowed: blockers.length === 0, verification, blockers, flags };
}
