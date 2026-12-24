/**
 * SGPC Ledger — Class Sequence & Ordering Helper
 * ─────────────────────────────────────────────────────────────────────────────
 * Ensures class ordering defined in Class Management (via srNo) is strictly
 * respected across Timetable, Attendance, Fees, Promotions, Certificates,
 * Passes, and Library, instead of falling back to default alphabetical sort.
 */

export interface ClassFeeItem {
  id?: string;
  name?: string;
  className?: string;
  section?: string;
  srNo?: number;
  [key: string]: any;
}

/**
 * Standardizes class name for comparison (e.g. '10th' or 'Class 10')
 */
export function normalizeClassName(name: string): string {
  if (!name) return '';
  return name.trim();
}

/**
 * Extract sorted unique class names from classFees respecting srNo sequence.
 */
export function getOrderedClassList(classFees: ClassFeeItem[] = [], extraClasses: string[] = []): string[] {
  if (!Array.isArray(classFees)) classFees = [];

  // Sort classFees by srNo ascending, fallback to name localeCompare
  const sortedClassFees = [...classFees].sort((a, b) => {
    const srA = a.srNo ?? 9999;
    const srB = b.srNo ?? 9999;
    if (srA !== srB) return srA - srB;
    return (a.name || a.className || '').localeCompare(b.name || b.className || '', undefined, { numeric: true });
  });

  const orderedNames: string[] = [];
  const seen = new Set<string>();

  for (const cf of sortedClassFees) {
    const rawName = cf.name || cf.className;
    if (rawName && !seen.has(rawName)) {
      seen.add(rawName);
      orderedNames.push(rawName);
    }
  }

  // Append any extra classes that were not in classFees
  for (const extra of extraClasses) {
    if (extra && !seen.has(extra)) {
      seen.add(extra);
      orderedNames.push(extra);
    }
  }

  return orderedNames;
}

/**
 * Sort any list of class strings using the master sequence defined in classFees
 */
export function sortClassesBySequence(classes: string[], classFees: ClassFeeItem[] = []): string[] {
  const masterOrder = getOrderedClassList(classFees);
  const orderMap = new Map<string, number>();
  masterOrder.forEach((c, idx) => orderMap.set(c.toLowerCase(), idx));

  return [...classes].sort((a, b) => {
    const idxA = orderMap.has(a.toLowerCase()) ? orderMap.get(a.toLowerCase())! : 9999;
    const idxB = orderMap.has(b.toLowerCase()) ? orderMap.get(b.toLowerCase())! : 9999;
    if (idxA !== idxB) return idxA - idxB;
    return a.localeCompare(b, undefined, { numeric: true });
  });
}

/**
 * Sort an array of objects by their class name field
 */
export function sortItemsByClassSequence<T>(
  items: T[],
  classExtractor: (item: T) => string,
  classFees: ClassFeeItem[] = []
): T[] {
  const masterOrder = getOrderedClassList(classFees);
  const orderMap = new Map<string, number>();
  masterOrder.forEach((c, idx) => orderMap.set(c.toLowerCase(), idx));

  return [...items].sort((itemA, itemB) => {
    const clsA = (classExtractor(itemA) || '').toLowerCase();
    const clsB = (classExtractor(itemB) || '').toLowerCase();
    const idxA = orderMap.has(clsA) ? orderMap.get(clsA)! : 9999;
    const idxB = orderMap.has(clsB) ? orderMap.get(clsB)! : 9999;
    if (idxA !== idxB) return idxA - idxB;
    return clsA.localeCompare(clsB, undefined, { numeric: true });
  });
}

