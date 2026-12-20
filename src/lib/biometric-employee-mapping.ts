import { normalizeName } from '@/lib/attendance-parser';
import type { Employee } from '@/lib/types';

function normalizeBiometricId(value: unknown): string {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (!normalized) return '';
  return /^\d+$/.test(normalized) ? normalized.replace(/^0+(?=\d)/, '') : normalized;
}

function employeeHasIdentifier(employee: Employee, normalizedId: string): boolean {
  return [employee.id, employee.biometricId, employee.employeeId, employee.srNo]
    .some((candidate) => normalizeBiometricId(candidate) === normalizedId);
}

export function hasBiometricEmployeeIdentifier(value: unknown, employees: Employee[]): boolean {
  const normalizedId = normalizeBiometricId(value);
  return Boolean(normalizedId) && employees.some((employee) => employeeHasIdentifier(employee, normalizedId));
}

/**
 * Resolves only unique exact identifiers or unique exact normalized names.
 * Ambiguous matches are left unmapped for manual review.
 */
export function resolveBiometricEmployee(
  biometricId: unknown,
  staffName: unknown,
  employees: Employee[]
): Employee | undefined {
  const normalizedId = normalizeBiometricId(biometricId);
  if (normalizedId) {
    const matches = employees.filter((employee) => employeeHasIdentifier(employee, normalizedId));
    if (matches.length > 0) {
      return matches.length === 1 ? matches[0] : undefined;
    }
  }

  const normalizedStaffName = normalizeName(String(staffName ?? ''));
  if (!normalizedStaffName) return undefined;
  const nameMatches = employees.filter(
    (employee) => normalizeName(employee.name) === normalizedStaffName
  );
  return nameMatches.length === 1 ? nameMatches[0] : undefined;
}
