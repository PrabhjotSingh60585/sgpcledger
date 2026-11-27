/**
 * SGPC Ledger — Party / Beneficiary Classification & Staff Name Matching
 * ───────────────────────────────────────────────────────────────────────
 * Ensures beneficiaries/parties whose name or Staff ID matches an Employee in
 * Staff Data are automatically grouped under the Staff (or Staff Advance) tab
 * inside Vendors & Suppliers rather than appearing as external Commercial Vendors.
 */

import type { Employee, Party } from '@/lib/types';

export type PartyBucket = 'vendors' | 'contractors' | 'staff' | 'staff_advance';

const HONORIFIC_REGEX = /\b(mr|mrs|ms|miss|dr|prof|shri|sh|smt|sri|bhai|giani|sant|er|adv)\b\.?/gi;
const ACCOUNT_TOKEN_REGEX = /\b(advance|adv|a\/?c|account|staff|emp|employee)\b/gi;

export function normalizePersonNameForStaffMatch(raw: unknown): string {
  return String(raw || '')
    .replace(HONORIFIC_REGEX, ' ')
    .replace(ACCOUNT_TOKEN_REGEX, ' ')
    .replace(/[()[\]{}._,-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function normalizedTokens(clean: string): string[] {
  return clean
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && t !== 's' && t !== 'k');
}

export function findMatchingStaffForParty(
  party: Party,
  employees: Employee[] = [],
  employeeById?: Map<string, Employee>
): Employee | undefined {
  if (!party || !employees.length) return undefined;

  if (party.linkedEmployeeId) {
    const direct = employeeById?.get(party.linkedEmployeeId) || employees.find((e) => e.id === party.linkedEmployeeId);
    if (direct) return direct;
  }

  if (party.linkedStaffId) {
    const staffIdStr = String(party.linkedStaffId).trim();
    if (staffIdStr) {
      const byCode = employees.find(
        (e) =>
          String(e.biometricId || '').trim() === staffIdStr ||
          (e.srNo !== undefined && e.srNo !== null && String(e.srNo).trim() === staffIdStr) ||
          String(e.employeeId || '').trim() === staffIdStr
      );
      if (byCode) return byCode;
    }
  }

  const cleanParty = normalizePersonNameForStaffMatch(party.name);
  if (!cleanParty || cleanParty.length < 3) return undefined;
  const partyTokens = normalizedTokens(cleanParty);

  // Skip obvious commercial firm suffixes unless exact full-name match
  const isCommercialEntity = /\b(enterprises?|traders?|industries|pvt|ltd|llp|associates?|stationers?|hardware|book\s*depot|printers?|furnitures?|electronics?|motors?|agencies|agency|corporation|corp|co\.?)\b/i.test(
    String(party.name || '')
  );

  // Pass 1: exact normalized name match
  for (const emp of employees) {
    const candidates = [emp.name, emp.fullName, emp.displayName, emp.employeeName].filter(Boolean);
    for (const c of candidates) {
      const cleanEmp = normalizePersonNameForStaffMatch(c);
      if (cleanEmp && cleanEmp === cleanParty) {
        return emp;
      }
    }
  }

  if (isCommercialEntity) return undefined;

  // Pass 2: multi-word full token match (prevents 1-word false matches on "Singh" or "Kaur")
  for (const emp of employees) {
    const candidates = [emp.name, emp.fullName, emp.displayName, emp.employeeName].filter(Boolean);
    for (const c of candidates) {
      const cleanEmp = normalizePersonNameForStaffMatch(c);
      if (!cleanEmp) continue;
      const empTokens = normalizedTokens(cleanEmp);
      if (empTokens.length >= 2 && empTokens.every((t) => partyTokens.includes(t))) {
        return emp;
      }
      if (partyTokens.length >= 2 && partyTokens.every((t) => empTokens.includes(t))) {
        return emp;
      }
    }
  }

  return undefined;
}

export function classifyPartyBucket(
  party: Party,
  employees: Employee[] = [],
  employeeById?: Map<string, Employee>
): PartyBucket {
  if (
    party?.tabCategory === 'vendors' ||
    party?.tabCategory === 'contractors' ||
    party?.tabCategory === 'staff' ||
    party?.tabCategory === 'staff_advance'
  ) {
    return party.tabCategory;
  }

  const name = String(party?.name || '').trim();
  const cat = String(party?.category || '').trim().toLowerCase();

  if (cat === 'staff advance' || /^advance\b/i.test(name) || /\badvance\b.*\ba\/?c\b/i.test(name)) {
    return 'staff_advance';
  }

  if (party?.type === 'Staff' || cat === 'staff' || cat.includes('employee')) {
    return 'staff';
  }

  if (cat === 'contractor') {
    return 'contractors';
  }

  if (cat === 'vendor') {
    return 'vendors';
  }

  // Staff beneficiaries entered under Vendor / Other type must match Staff directory by name/ID
  if (findMatchingStaffForParty(party, employees, employeeById)) {
    return 'staff';
  }

  if (party?.type === 'Contractor' || cat.includes('contractor') || /\bcontractor(s)?\b/i.test(name)) {
    return 'contractors';
  }

  return 'vendors';
}
