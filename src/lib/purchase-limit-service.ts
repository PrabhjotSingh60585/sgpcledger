import type { Student, ReceiptLetter } from '@/lib/types';

export type PurchaseCategoryTier = 'Category A' | 'Category B' | 'Category C' | 'Category D';

export interface PurchaseLimitStatus {
  tier: PurchaseCategoryTier;
  tierPunjabi: string;
  studentCount: number;
  maxDirectLimit: number;
  internalAuditCheckThreshold: number; // Single bills above ₹1,000 must pass internal auditor
  description: string;
}

/**
 * Calculates verified student strength for a branch.
 * To prevent fictitious student inflation, ONLY active students who have an
 * assigned fee structure or verified payment records are counted.
 */
export function getVerifiedStudentCount(students: Student[], branchId?: string): number {
  if (!students || !Array.isArray(students)) return 0;

  return students.filter((s) => {
    // Branch scope check
    if (branchId && branchId !== 'all-branches' && branchId !== 'central' && s.branchId && s.branchId !== branchId) {
      return false;
    }

    // Must be active
    const isActive = (s.status as any) === 'Active' || (s.status as any) === 'active' || !s.status;
    if (!isActive) return false;

    // Must have a verified fee structure applied or fee payment verified
    const anyStudent = s as any;
    const hasFeeStructure = Boolean(s.feeStructureId || anyStudent.classFeeId || anyStudent.appliedFeeStructure);
    const hasEnrollmentHistory = Boolean(s.admissionNo || anyStudent.rollNo);

    return hasFeeStructure && hasEnrollmentHistory;
  }).length;
}

/**
 * SGPC Official Resolution Purchase Delegation Slabs:
 * 1. Category A (> 1500 students): ₹10,000 limit
 * 2. Category B (1001 - 1500 students): ₹7,500 limit
 * 3. Category C (501 - 1000 students): ₹6,000 limit
 * 4. Category D (<= 500 students): ₹4,000 limit
 * General Rule: Bills > ₹1,000 must pass SGPC Internal Auditor (Education).
 */
export function getBranchPurchaseLimit(verifiedStudentCount: number): PurchaseLimitStatus {
  const internalAuditCheckThreshold = 1000;

  if (verifiedStudentCount > 1500) {
    return {
      tier: 'Category A',
      tierPunjabi: 'ਕੈਟਾਗਿਰੀ-ਏ (1501 ਤੋਂ ਉੱਪਰ)',
      studentCount: verifiedStudentCount,
      maxDirectLimit: 10000,
      internalAuditCheckThreshold,
      description: 'Above 1,500 verified enrolled students: Principal can sanction purchases up to ₹10,000/- in presence of senior teachers.',
    };
  }

  if (verifiedStudentCount >= 1001) {
    return {
      tier: 'Category B',
      tierPunjabi: 'ਕੈਟਾਗਿਰੀ-ਬੀ (1001 ਤੋਂ 1500 ਤੀਕ)',
      studentCount: verifiedStudentCount,
      maxDirectLimit: 7500,
      internalAuditCheckThreshold,
      description: '1,001 to 1,500 verified enrolled students: Principal can sanction purchases up to ₹7,500/- in presence of senior teachers.',
    };
  }

  if (verifiedStudentCount >= 501) {
    return {
      tier: 'Category C',
      tierPunjabi: 'ਕੈਟਾਗਿਰੀ-ਸੀ (501 ਤੋਂ 1000 ਤੀਕ)',
      studentCount: verifiedStudentCount,
      maxDirectLimit: 6000,
      internalAuditCheckThreshold,
      description: '501 to 1,000 verified enrolled students: Principal can sanction purchases up to ₹6,000/- in presence of senior teachers.',
    };
  }

  return {
    tier: 'Category D',
    tierPunjabi: 'ਕੈਟਾਗਿਰੀ-ਡੀ (500 ਤੀਕ)',
    studentCount: verifiedStudentCount,
    maxDirectLimit: 4000,
    internalAuditCheckThreshold,
    description: 'Up to 500 verified enrolled students: Principal can sanction purchases up to ₹4,000/- in presence of senior teachers.',
  };
}

/**
 * Checks if a proposed total purchase amount exceeds the branch's direct authorization limit.
 */
export function validatePurchaseAmount(
  totalAmount: number,
  verifiedStudentCount: number
): {
  allowedDirectly: boolean;
  limitStatus: PurchaseLimitStatus;
  excessAmount: number;
  requiresAuditorCheck: boolean;
  message: string;
} {
  const limitStatus = getBranchPurchaseLimit(verifiedStudentCount);
  const excessAmount = Math.max(0, totalAmount - limitStatus.maxDirectLimit);
  const requiresAuditorCheck = totalAmount > limitStatus.internalAuditCheckThreshold;

  if (totalAmount <= limitStatus.maxDirectLimit) {
    return {
      allowedDirectly: true,
      limitStatus,
      excessAmount: 0,
      requiresAuditorCheck,
      message: `Within direct authority limit (₹${limitStatus.maxDirectLimit.toLocaleString('en-IN')}) for ${limitStatus.tier}.`,
    };
  }

  return {
    allowedDirectly: false,
    limitStatus,
    excessAmount,
    requiresAuditorCheck,
    message: `Exceeds branch ceiling of ₹${limitStatus.maxDirectLimit.toLocaleString('en-IN')} by ₹${excessAmount.toLocaleString('en-IN')}. Prior Head Office approval / sanction letter is mandatory.`,
  };
}
