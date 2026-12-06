import type { Employee } from '@/lib/types';
import type {
  AcademicStage,
  ApprovedSubstitutePair,
  ExtendedTeacherSubjectMapping,
} from './timetable-pro-types';

export interface PrimaryTeacherImportRow {
  rowIndex: number;
  employeeCode?: string;
  teacherName: string;
  stage?: AcademicStage;
  primarySubjects: string[];
  secondarySubjects: string[];
  classes: string[];
  approvedSubstituteSubjects: string[];
  maxDailyPeriods: number;
  maxWeeklyPeriods: number;
  maxConsecutivePeriods: number;
  minPrepPeriodsPerDay: number;
}

export interface ImportStagingMatch {
  row: PrimaryTeacherImportRow;
  matchType: 'EXACT_ID' | 'EXACT_NAME' | 'FUZZY_NAME' | 'UNMATCHED';
  matchedEmployeeId?: string;
  matchedEmployeeName?: string;
  validationErrors: string[];
  mappingCandidate?: ExtendedTeacherSubjectMapping;
}

export interface ImportReconciliationReport {
  totalRows: number;
  exactMatches: number;
  fuzzyMatches: number;
  unmatchedCount: number;
  errorCount: number;
  items: ImportStagingMatch[];
}

function splitList(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[;,|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parses Google Form / CSV teacher onboarding export into structured rows.
 * Supports flexible header names (Teacher Name, Employee ID/Code, Stage, Primary Subjects, etc.).
 */
export function parseTeacherOnboardingCsv(csvText: string): PrimaryTeacherImportRow[] {
  const lines = String(csvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const findIdx = (...candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const idxName = findIdx('teachername', 'staffname', 'fullname', 'name');
  const idxCode = findIdx('employeecode', 'empcode', 'employeeid', 'empid', 'staffid');
  const idxStage = findIdx('stage', 'wing', 'sectionlevel');
  const idxPrimary = findIdx('primarysubject', 'mainsubject', 'subjects');
  const idxSecondary = findIdx('secondarysubject', 'othersubject');
  const idxClasses = findIdx('class', 'grade');
  const idxSubPairs = findIdx('substitute', 'reliefsubject', 'approvedpair');
  const idxMaxDay = findIdx('maxdaily', 'dailycap', 'periodsperday');
  const idxMaxWeek = findIdx('maxweekly', 'weeklycap', 'periodsperweek');
  const idxMaxConsec = findIdx('consecutive');
  const idxMinPrep = findIdx('prep', 'freeperiod');

  const rows: PrimaryTeacherImportRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const teacherName = idxName >= 0 ? cols[idxName] || '' : cols[0] || '';
    const employeeCode = idxCode >= 0 ? cols[idxCode] || '' : undefined;
    if (!teacherName && !employeeCode) continue;

    rows.push({
      rowIndex: i + 1,
      employeeCode: employeeCode || undefined,
      teacherName,
      stage: (idxStage >= 0 && cols[idxStage] ? cols[idxStage] : 'Primary') as AcademicStage,
      primarySubjects: splitList(idxPrimary >= 0 ? cols[idxPrimary] : ''),
      secondarySubjects: splitList(idxSecondary >= 0 ? cols[idxSecondary] : ''),
      classes: splitList(idxClasses >= 0 ? cols[idxClasses] : ''),
      approvedSubstituteSubjects: splitList(idxSubPairs >= 0 ? cols[idxSubPairs] : ''),
      maxDailyPeriods: Math.max(1, Number(idxMaxDay >= 0 ? cols[idxMaxDay] : 6) || 6),
      maxWeeklyPeriods: Math.max(1, Number(idxMaxWeek >= 0 ? cols[idxMaxWeek] : 30) || 30),
      maxConsecutivePeriods: Math.max(1, Number(idxMaxConsec >= 0 ? cols[idxMaxConsec] : 3) || 3),
      minPrepPeriodsPerDay: Math.max(0, Number(idxMinPrep >= 0 ? cols[idxMinPrep] : 1) || 1),
    });
  }
  return rows;
}

function normalizeToken(val?: string): string {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Reconciles staged onboarding rows against real branch employees before commit.
 * Unmatched rows are never silently dropped or auto-created.
 */
export function reconcileTeacherOnboardingImport({
  rows,
  employees,
  branchId,
  approverUid,
}: {
  rows: PrimaryTeacherImportRow[];
  employees: Employee[];
  branchId: string;
  approverUid?: string;
}): ImportReconciliationReport {
  const branchEmployees = (employees || []).filter(
    (e) => !e.branchId || String(e.branchId).trim() === branchId
  );

  const items: ImportStagingMatch[] = rows.map((row) => {
    const validationErrors: string[] = [];
    if (!row.teacherName.trim()) validationErrors.push('Missing teacher name');
    if (row.primarySubjects.length === 0 && row.secondarySubjects.length === 0) {
      validationErrors.push('At least one primary or secondary subject is required');
    }

    let matched: Employee | undefined;
    let matchType: ImportStagingMatch['matchType'] = 'UNMATCHED';

    if (row.employeeCode) {
      const codeNorm = normalizeToken(row.employeeCode);
      matched = branchEmployees.find(
        (e) =>
          normalizeToken(e.id) === codeNorm ||
          normalizeToken((e as any).employeeCode) === codeNorm ||
          normalizeToken((e as any).biometricId) === codeNorm
      );
      if (matched) matchType = 'EXACT_ID';
    }

    if (!matched && row.teacherName) {
      const nameLower = row.teacherName.trim().toLowerCase();
      matched = branchEmployees.find(
        (e) => (e.name || `${e.firstName || ''} ${e.lastName || ''}`).trim().toLowerCase() === nameLower
      );
      if (matched) matchType = 'EXACT_NAME';
    }

    if (!matched && row.teacherName) {
      const token = normalizeToken(row.teacherName);
      matched = branchEmployees.find((e) => {
        const empToken = normalizeToken(e.name || `${e.firstName || ''} ${e.lastName || ''}`);
        return Boolean(token && empToken && (empToken.includes(token) || token.includes(empToken)));
      });
      if (matched) matchType = 'FUZZY_NAME';
    }

    if (!matched) {
      validationErrors.push(`No matching employee found in branch ${branchId}`);
    }

    const approvedSubstitutePairs: ApprovedSubstitutePair[] = row.approvedSubstituteSubjects.map((sub) => ({
      subject: sub,
      stage: row.stage,
      approvalStatus: 'APPROVED',
      approvedBy: approverUid || 'onboarding_import',
      approvedAt: new Date().toISOString(),
    }));

    const mappingCandidate: ExtendedTeacherSubjectMapping | undefined =
      matched && validationErrors.length === 0
        ? {
            id: `map_${branchId}_${matched.id}`,
            teacherId: matched.id,
            teacherName: matched.name || `${matched.firstName || ''} ${matched.lastName || ''}`.trim(),
            employeeId: matched.id,
            department: matched.department,
            branchId,
            stage: row.stage,
            primarySubjects: row.primarySubjects,
            secondarySubjects: row.secondarySubjects,
            classes: row.classes,
            maxPeriodsPerDay: row.maxDailyPeriods,
            maxPeriodsPerWeek: row.maxWeeklyPeriods,
            maxConsecutivePeriods: row.maxConsecutivePeriods,
            minPrepPeriodsPerDay: row.minPrepPeriodsPerDay,
            approvedSubstitutePairs,
            approvalStatus: 'APPROVED',
            updatedAt: new Date().toISOString(),
          }
        : undefined;

    return {
      row,
      matchType,
      matchedEmployeeId: matched?.id,
      matchedEmployeeName: matched?.name || (matched ? `${matched.firstName || ''} ${matched.lastName || ''}`.trim() : undefined),
      validationErrors,
      mappingCandidate,
    };
  });

  return {
    totalRows: items.length,
    exactMatches: items.filter((i) => i.matchType === 'EXACT_ID' || i.matchType === 'EXACT_NAME').length,
    fuzzyMatches: items.filter((i) => i.matchType === 'FUZZY_NAME').length,
    unmatchedCount: items.filter((i) => i.matchType === 'UNMATCHED').length,
    errorCount: items.filter((i) => i.validationErrors.length > 0).length,
    items,
  };
}
