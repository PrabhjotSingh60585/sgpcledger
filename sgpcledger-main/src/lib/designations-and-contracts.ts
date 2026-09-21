import type { Role, Employee, ContractTypeRecord } from '@/lib/types';

export const DEFAULT_DESIGNATIONS: string[] = [
  'Principal',
  'Vice Principal',
  'Headmaster / Headmistress',
  'PGT - Punjabi',
  'PGT - English',
  'PGT - Mathematics',
  'PGT - Physics',
  'PGT - Chemistry',
  'PGT - Biology',
  'PGT - Computer Science',
  'PGT - Economics',
  'PGT - Commerce',
  'PGT - History',
  'PGT - Political Science',
  'PGT - Geography',
  'PGT - Sociology',
  'TGT - Science',
  'TGT - Mathematics',
  'TGT - English',
  'TGT - Social Studies',
  'TGT - Punjabi',
  'TGT - Hindi',
  'PRT - Primary Teacher',
  'Nursery Teacher / NTT',
  'General Teacher',
  'DPE / Physical Education Teacher',
  'Art & Craft Teacher',
  'Music Teacher / Vocalist',
  'Tabla Instructor',
  'Librarian',
  'Assistant Librarian',
  'Lab Assistant / Attendant',
  'Computer Lab Incharge',
  'Accountant / Cashier',
  'Clerk / Office Assistant',
  'Junior Assistant',
  'Superintendent',
  'Storekeeper',
  'Bus / Van Driver',
  'Conductor / Bus Attendant',
  'Security Guard / Chowkidar',
  'Peon / Office Attendant',
  'Sweeper / Sanitation Staff',
  'Gardener / Mali',
  'Electrician / Plumber',
  'Nanny / Ayah / Caregiver',
];

export const DEFAULT_CONTRACT_TYPES: string[] = [
  'Regular',
  'Contract',
  '89 Days',
  'Part-Time',
  'Bill Mukta',
  'Tender',
  'Adhoc',
  'Guest Faculty',
  'Temporary',
  'Probation',
];

/**
 * Returns a unified, deduplicated, sorted list of designations from:
 * 1. Default standard SGPC / School designations
 * 2. Saved roles / designations from Firestore / DataContext
 * 3. Any active or archived employee designations
 */
export function getUnifiedDesignations(
  roles: Role[] = [],
  employees: Employee[] = []
): string[] {
  const map = new Map<string, string>();

  // 1. Defaults
  DEFAULT_DESIGNATIONS.forEach((d) => {
    const trimmed = d.trim();
    if (trimmed) map.set(trimmed.toLowerCase(), trimmed);
  });

  // 2. Roles in Firestore
  (roles || []).forEach((r) => {
    if (r && r.name) {
      const trimmed = r.name.trim();
      if (trimmed) map.set(trimmed.toLowerCase(), trimmed);
    }
  });

  // 3. Employee designations
  (employees || []).forEach((e) => {
    if (e && e.designation) {
      const trimmed = e.designation.trim();
      if (trimmed) map.set(trimmed.toLowerCase(), trimmed);
    }
  });

  return Array.from(map.values()).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}

/**
 * Returns a unified, deduplicated list of contract types from:
 * 1. Standard contract types
 * 2. Custom contract types in DataContext
 * 3. Employee contract types
 */
export function getUnifiedContractTypes(
  customTypes: (ContractTypeRecord | string)[] = [],
  employees: Employee[] = []
): string[] {
  const map = new Map<string, string>();

  // 1. Defaults (priority order)
  DEFAULT_CONTRACT_TYPES.forEach((c) => {
    const trimmed = c.trim();
    if (trimmed) map.set(trimmed.toLowerCase(), trimmed);
  });

  // 2. Custom records
  (customTypes || []).forEach((ct) => {
    const name = typeof ct === 'string' ? ct : ct?.name;
    if (name) {
      const trimmed = name.trim();
      if (trimmed) map.set(trimmed.toLowerCase(), trimmed);
    }
  });

  // 3. Employees
  (employees || []).forEach((e) => {
    if (e && e.contractType) {
      const trimmed = e.contractType.trim();
      if (trimmed) map.set(trimmed.toLowerCase(), trimmed);
    }
  });

  // Standard ordered first, followed by custom additions
  const standardList = DEFAULT_CONTRACT_TYPES.filter((c) => map.has(c.toLowerCase()));
  const extraList = Array.from(map.values())
    .filter((c) => !DEFAULT_CONTRACT_TYPES.some((std) => std.toLowerCase() === c.toLowerCase()))
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

  return [...standardList, ...extraList];
}
