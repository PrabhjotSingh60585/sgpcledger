import type { Branch, Employee } from './types';

/**
 * Extracts a normalized, clean branch prefix from branch information.
 * e.g., BAS for Basantgarh, NAB for Nabha, PAT for Patiala.
 * Falls back to sanitizing branchId or branchName.
 */
export function extractBranchPrefix(branchId?: string, branch?: Branch | null, fallback = 'STF'): string {
  if (branch?.dispatchPrefix && branch.dispatchPrefix.trim()) {
    const clean = branch.dispatchPrefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean) return clean.slice(0, 6);
  }

  // Check branchId if formatted like "BAS" or "KPS-NABHA" or "PAT"
  const candidate = (branch?.branchId || branchId || branch?.name || branch?.branchName || '').trim().toUpperCase();
  if (!candidate) return fallback;

  // If candidate contains hyphens or underscores (e.g. "SGPC-BAS" or "KPS-NAB")
  const parts = candidate.split(/[-_/\s]+/).filter(Boolean);
  if (parts.length > 1) {
    // Check if the last part is a standard 3-4 letter code (like NABHA -> NAB, or BAS)
    const last = parts[parts.length - 1].replace(/[^A-Z0-9]/g, '');
    if (last.length >= 3 && last.length <= 5) return last;
  }

  const alphaOnly = candidate.replace(/[^A-Z]/g, '');
  if (alphaOnly.length >= 3) {
    return alphaOnly.slice(0, 4);
  }

  return (candidate.replace(/[^A-Z0-9]/g, '').slice(0, 4) || fallback);
}

/**
 * Formats a branch prefix and index into a readable sequential signup code.
 * Index starts at 1:
 * BAS + 1 => BAS01
 * BAS + 9 => BAS09
 * BAS + 10 => BAS10
 * BAS + 100 => BAS100
 */
export function formatStaffSignupCode(prefix: string, sequenceNumber: number): string {
  const cleanPrefix = (prefix || 'STF').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const paddedSeq = sequenceNumber < 100 ? String(sequenceNumber).padStart(2, '0') : String(sequenceNumber);
  return `${cleanPrefix}${paddedSeq}`;
}

/**
 * Parses a signup code back into its prefix and sequence number.
 * e.g. "BAS01" -> { prefix: "BAS", number: 1 }
 * e.g. "NAB102" -> { prefix: "NAB", number: 102 }
 */
export function parseStaffSignupCode(code: string): { prefix: string; sequenceNumber: number } | null {
  if (!code) return null;
  const clean = code.trim().toUpperCase();
  const match = clean.match(/^([A-Z0-9]+?)(\d+)$/);
  if (!match) return null;
  return {
    prefix: match[1],
    sequenceNumber: parseInt(match[2], 10),
  };
}

/**
 * Calculates the next available unique signup code for a given branch
 * considering existing codes assigned in memory / database.
 */
export function getNextSignupCodeForBranch(
  branchPrefix: string,
  existingEmployees: Employee[],
  additionalUsedCodes?: Set<string>
): string {
  const normPrefix = branchPrefix.trim().toUpperCase();
  const usedNumbers = new Set<number>();

  for (const emp of existingEmployees) {
    const code = (emp.signupCode || '').trim().toUpperCase();
    if (code) {
      const parsed = parseStaffSignupCode(code);
      if (parsed && parsed.prefix === normPrefix) {
        usedNumbers.add(parsed.sequenceNumber);
      }
    }
  }

  if (additionalUsedCodes) {
    for (const code of additionalUsedCodes) {
      const parsed = parseStaffSignupCode(code.trim().toUpperCase());
      if (parsed && parsed.prefix === normPrefix) {
        usedNumbers.add(parsed.sequenceNumber);
      }
    }
  }

  let nextSeq = 1;
  while (usedNumbers.has(nextSeq)) {
    nextSeq++;
  }

  return formatStaffSignupCode(normPrefix, nextSeq);
}

/**
 * Ensures all employees have a valid, unique branch-prefixed signup code.
 * Preserves existing codes. If any code is missing or duplicate, assigns next available.
 */
export function ensureEmployeeSignupCodes(
  employees: Employee[],
  branches?: Branch[]
): { updatedEmployees: Employee[]; changedCount: number } {
  const branchMap = new Map<string, Branch>();
  if (branches) {
    for (const b of branches) {
      if (b.id) branchMap.set(b.id, b);
      if (b.branchId) branchMap.set(b.branchId, b);
    }
  }

  const usedCodesAll = new Set<string>();
  const branchPrefixMaxSeq = new Map<string, Set<number>>();

  // First pass: collect existing valid unique signup codes
  for (const emp of employees) {
    if (emp.signupCode && emp.signupCode.trim()) {
      const code = emp.signupCode.trim().toUpperCase();
      const parsed = parseStaffSignupCode(code);
      if (parsed && !usedCodesAll.has(code)) {
        usedCodesAll.add(code);
        if (!branchPrefixMaxSeq.has(parsed.prefix)) {
          branchPrefixMaxSeq.set(parsed.prefix, new Set());
        }
        branchPrefixMaxSeq.get(parsed.prefix)!.add(parsed.sequenceNumber);
      }
    }
  }

  let changedCount = 0;
  const updatedEmployees = employees.map((emp) => {
    const currentCode = (emp.signupCode || '').trim().toUpperCase();
    const branch = emp.branchId ? branchMap.get(emp.branchId) : null;
    const branchPrefix = extractBranchPrefix(emp.branchId, branch);

    // If code already assigned and not duplicated, keep it
    if (currentCode && usedCodesAll.has(currentCode)) {
      return emp;
    }

    // Otherwise generate sequential code
    if (!branchPrefixMaxSeq.has(branchPrefix)) {
      branchPrefixMaxSeq.set(branchPrefix, new Set());
    }
    const usedSeq = branchPrefixMaxSeq.get(branchPrefix)!;

    let seq = 1;
    while (usedSeq.has(seq) || usedCodesAll.has(formatStaffSignupCode(branchPrefix, seq))) {
      seq++;
    }

    const newCode = formatStaffSignupCode(branchPrefix, seq);
    usedSeq.add(seq);
    usedCodesAll.add(newCode);
    changedCount++;

    return {
      ...emp,
      employeeId: emp.employeeId && !emp.employeeId.includes('-') ? emp.employeeId : newCode,
      signupCode: newCode,
      signupStatus: emp.userId ? ('Registered' as const) : ('Not Registered' as const),
    };
  });

  return { updatedEmployees, changedCount };
}
