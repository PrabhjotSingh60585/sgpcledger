/**
 * SGPC Ledger 2.0 — Institutional Intelligence & Health Scoring Engine
 *
 * Pure, deterministic analytics engine powering the 3 signature pillars of SGPC Ledger 2.0:
 *  1. Institutional Health Score (0–100) across Financial, Fee, Workforce & Governance
 *  2. Predictive Fee Collection Forecast (honestly returns `insufficient_data` when history < 2 months)
 *  3. Autonomous Workflow Chain Readiness (Biometric → Attendance → Timetable → Salary → Accounting)
 *
 * Zero fabricated numbers — every metric derives strictly from real inputs.
 */

export interface HealthScoreInputs {
  isPostedJournalBalanced: boolean;
  duplicateSourceKeysCount: number;
  hasLocalDivergence: boolean;
  totalFeeDemand: number;
  totalFeeCollected: number;
  totalStaff: number;
  staffWithBiometricId: number;
  pendingApprovalsCount: number;
  totalStudents: number;
  activeStudents: number;
}

export interface HealthPillarScore {
  key: 'financial' | 'fees' | 'workforce' | 'governance';
  label: string;
  score: number; // 0–100
  status: 'strong' | 'watch' | 'attention';
  summary: string;
}

export interface InstitutionalHealthReport {
  overallScore: number; // 0–100 weighted average
  grade: 'A' | 'B' | 'C' | 'D';
  pillars: HealthPillarScore[];
  recommendations: string[];
}

function classifyScore(score: number): 'strong' | 'watch' | 'attention' {
  if (score >= 80) return 'strong';
  if (score >= 55) return 'watch';
  return 'attention';
}

export function computeInstitutionalHealthScore(
  input: HealthScoreInputs
): InstitutionalHealthReport {
  const recommendations: string[] = [];

  // 1. Financial Integrity (weight 35%)
  let financial = 100;
  if (!input.isPostedJournalBalanced) {
    financial -= 50;
    recommendations.push('Resolve unbalanced posted server journals in Financial Accounting Centre.');
  }
  if (input.duplicateSourceKeysCount > 0) {
    financial -= Math.min(35, input.duplicateSourceKeysCount * 15);
    recommendations.push(`Review ${input.duplicateSourceKeysCount} duplicate source posting key(s).`);
  }
  if (input.hasLocalDivergence) {
    financial -= 15;
    recommendations.push('Migrate remaining local browser vouchers/day-book rows to the server journal.');
  }
  financial = Math.max(0, financial);

  // 2. Fee Collection Efficiency (weight 25%)
  let fees = 100;
  if (input.totalFeeDemand > 0) {
    fees = Math.min(100, Math.round((Math.max(0, input.totalFeeCollected) / input.totalFeeDemand) * 100));
    if (fees < 70) {
      recommendations.push(`Fee recovery is ${fees}%. Follow up on outstanding defaulter ageing buckets.`);
    }
  } else {
    fees = 50;
    recommendations.push('No fee demand configured yet; configure class fee structures to enable forecasting.');
  }

  // 3. Workforce & Biometric Readiness (weight 20%)
  let workforce = 100;
  if (input.totalStaff > 0) {
    workforce = Math.min(100, Math.round((Math.max(0, input.staffWithBiometricId) / input.totalStaff) * 100));
    if (workforce < 90) {
      recommendations.push(
        `Map biometric IDs for ${Math.max(0, input.totalStaff - input.staffWithBiometricId)} remaining staff member(s).`
      );
    }
  } else {
    workforce = 50;
  }

  // 4. Governance & Student Retention (weight 20%)
  const retentionScore =
    input.totalStudents > 0
      ? Math.min(100, Math.round((Math.max(0, input.activeStudents) / input.totalStudents) * 100))
      : 70;
  const approvalPenalty = Math.min(40, Math.max(0, input.pendingApprovalsCount) * 4);
  const governance = Math.max(0, Math.min(100, retentionScore - approvalPenalty));
  if (input.pendingApprovalsCount >= 5) {
    recommendations.push(`Clear ${input.pendingApprovalsCount} pending approval(s) in the Central Approval Inbox.`);
  }

  const overallScore = Math.round(financial * 0.35 + fees * 0.25 + workforce * 0.2 + governance * 0.2);
  const grade: 'A' | 'B' | 'C' | 'D' =
    overallScore >= 85 ? 'A' : overallScore >= 70 ? 'B' : overallScore >= 50 ? 'C' : 'D';

  const pillars: HealthPillarScore[] = [
    {
      key: 'financial',
      label: 'Financial Integrity',
      score: financial,
      status: classifyScore(financial),
      summary: input.isPostedJournalBalanced
        ? `${input.duplicateSourceKeysCount} duplicate(s) · ${input.hasLocalDivergence ? 'local sync pending' : 'server authoritative'}`
        : 'Unbalanced posted journals detected',
    },
    {
      key: 'fees',
      label: 'Fee Recovery',
      score: fees,
      status: classifyScore(fees),
      summary:
        input.totalFeeDemand > 0
          ? `₹${Math.round(input.totalFeeCollected).toLocaleString('en-IN')} / ₹${Math.round(input.totalFeeDemand).toLocaleString('en-IN')}`
          : 'Fee demand not configured',
    },
    {
      key: 'workforce',
      label: 'Workforce & Biometric',
      score: workforce,
      status: classifyScore(workforce),
      summary: `${input.staffWithBiometricId} / ${input.totalStaff} staff mapped`,
    },
    {
      key: 'governance',
      label: 'Governance & Retention',
      score: governance,
      status: classifyScore(governance),
      summary: `${input.pendingApprovalsCount} pending approval(s)`,
    },
  ];

  return { overallScore, grade, pillars, recommendations };
}

export interface FeeForecastResult {
  status: 'forecast_ready' | 'insufficient_data';
  monthsObserved: number;
  averageMonthlyCollection: number;
  projectedRemainingCollection: number;
  projectedAnnualTotal: number;
  note: string;
}

/** Projects remaining FY fee collection from real monthly totals (requires >= 2 months). */
export function forecastFeeCollection(
  monthlyTotals: number[],
  remainingMonthsInFy: number
): FeeForecastResult {
  const valid = (monthlyTotals || []).filter((n) => Number.isFinite(n) && n >= 0);
  const rem = Math.max(0, Math.min(12, Math.trunc(remainingMonthsInFy)));

  if (valid.length < 2) {
    return {
      status: 'insufficient_data',
      monthsObserved: valid.length,
      averageMonthlyCollection: 0,
      projectedRemainingCollection: 0,
      projectedAnnualTotal: valid.reduce((s, n) => s + n, 0),
      note: 'At least 2 months of verified fee collections are required to project remaining FY receipts.',
    };
  }

  const totalObserved = valid.reduce((s, n) => s + n, 0);
  const avg = totalObserved / valid.length;
  const projectedRem = Math.round(avg * rem);
  return {
    status: 'forecast_ready',
    monthsObserved: valid.length,
    averageMonthlyCollection: Math.round(avg),
    projectedRemainingCollection: projectedRem,
    projectedAnnualTotal: Math.round(totalObserved + projectedRem),
    note: `Projected across ${rem} remaining month(s) using the average of ${valid.length} verified month(s).`,
  };
}

export interface AutonomousWorkflowStage {
  stage: 'biometric' | 'attendance' | 'timetable' | 'salary' | 'accounting';
  ready: boolean;
  detail: string;
}

export function evaluateAutonomousWorkflowReadiness(params: {
  hasRegisteredDevice: boolean;
  hasSyncedLogs: boolean;
  hasTimetablePeriods: boolean;
  hasVerifiedPayrollPolicy: boolean;
  isPostedJournalBalanced: boolean;
}): { readyCount: number; totalCount: number; stages: AutonomousWorkflowStage[] } {
  const stages: AutonomousWorkflowStage[] = [
    {
      stage: 'biometric',
      ready: params.hasRegisteredDevice && params.hasSyncedLogs,
      detail: params.hasRegisteredDevice
        ? params.hasSyncedLogs
          ? 'Real device connected and syncing logs'
          : 'Device registered; awaiting first live log batch'
        : 'Register or discover a real biometric device',
    },
    {
      stage: 'attendance',
      ready: params.hasSyncedLogs,
      detail: params.hasSyncedLogs
        ? 'Daily attendance calculator receiving real punches'
        : 'Awaiting biometric punches or offline file upload',
    },
    {
      stage: 'timetable',
      ready: params.hasTimetablePeriods && params.hasSyncedLogs,
      detail: params.hasTimetablePeriods
        ? 'Clash-free substitution allocator ready'
        : 'Configure timetable periods in Timetable Studio',
    },
    {
      stage: 'salary',
      ready: params.hasVerifiedPayrollPolicy && params.hasSyncedLogs,
      detail: params.hasVerifiedPayrollPolicy
        ? 'Attendance-linked salary checks active'
        : 'Verify shift rules and authorized salary bank account',
    },
    {
      stage: 'accounting',
      ready: params.isPostedJournalBalanced,
      detail: params.isPostedJournalBalanced
        ? 'Posted double-entry journals balanced'
        : 'Resolve unbalanced posted journals or divergence',
    },
  ];

  return {
    readyCount: stages.filter((s) => s.ready).length,
    totalCount: stages.length,
    stages,
  };
}
