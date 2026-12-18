import * as XLSX from 'xlsx';
import { format, parseISO, isValid } from 'date-fns';
import type { BiometricRecord, Employee, Shift, AttendanceTimeLimits } from './types';

export interface AttendanceParseOptions {
  month: number;
  year: number;
  holidays?: string[];
  employees: Employee[];
  shifts?: Shift[];
  halfDayThresholdHours?: number; // default: 4 hours (240 mins)
  singlePunchPolicy?: 'half_day' | 'present' | 'absent'; // default: 'half_day'
  considerSundaysAsOff?: boolean; // default: true
  includeHolidays?: boolean; // default: true
  timeLimits?: AttendanceTimeLimits;
  includeAllMachineLogDates?: boolean;
}

export interface EmployeeAttendanceSummary {
  employee: Employee;
  isMatched: boolean;
  totalDays: number;
  presentDays: number;
  halfDays: number;
  onDutyDays: number;
  sundaysOff: number;
  holidaysOff: number;
  casualLeaves: number;
  medicalLeaves: number;
  clQuota: number;
  clExcess: number;
  clRequiresBranchVerification: boolean;
  onDutyRequiresDocument: boolean;
  rejoiningHalfDays: number;
  unexcusedAbsents: number;
  totalAbsenceUnits: number; // absents + 0.5 * halfDays
  allowedLeaves: number;
  lwp: number; // Net Leave Without Pay
  payableDays: number;
  breakDays: number;
  proratedBasic: number;
  dailyStatus: Record<number, {
    date: string;
    day: number;
    status: 'P' | 'HD' | 'OD' | 'CL' | 'ML' | 'LWP' | 'WO' | 'H' | 'A';
    inTime?: string;
    outTime?: string;
    durationMinutes?: number;
    remarks?: string;
  }>;
}

export interface AttendanceParseResult {
  records: BiometricRecord[];
  summaries: EmployeeAttendanceSummary[];
  unmatchedRecords: BiometricRecord[];
  totalPunches: number;
  fileType: 'machine_log' | 'spreadsheet' | 'pdf' | 'csv' | 'unknown';
  stats: {
    totalStaff: number;
    matchedStaff: number;
    unmatchedStaff: number;
    totalPresentDays: number;
    totalHalfDays: number;
    totalOnDutyDays: number;
    totalHolidaysAndOff: number;
    totalLwpDays: number;
    totalPayableDays: number;
  };
}

export function filterBiometricRecordsByPeriod(
  records: BiometricRecord[],
  month: number,
  year: number,
): BiometricRecord[] {
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}-`;
  return records.filter((record) => record.date.startsWith(monthPrefix));
}

export function getBiometricRecordPeriods(
  records: BiometricRecord[],
): { month: number; year: number }[] {
  const periods = new Map<string, { month: number; year: number }>();
  records.forEach(({ date }) => {
    const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(date);
    if (!match) return;
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) return;
    periods.set(`${year}-${match[2]}`, { month, year });
  });
  return Array.from(periods.values()).sort((a, b) => a.year - b.year || a.month - b.month);
}

export function remapBiometricRecordYear(
  records: BiometricRecord[],
  month: number,
  sourceYear: number,
  targetYear: number,
): BiometricRecord[] {
  const sourcePrefix = `${sourceYear}-${String(month).padStart(2, '0')}-`;
  const targetPrefix = `${targetYear}-${String(month).padStart(2, '0')}-`;
  return records.map((record) => record.date.startsWith(sourcePrefix)
    ? { ...record, date: `${targetPrefix}${record.date.slice(sourcePrefix.length)}` }
    : record);
}

/**
 * Normalizes strings by removing honorifics and non-alphanumeric characters.
 * Handles common Punjabi/Indian and English honorifics (S., Sardar, Bhai, Giani, Bibi, Dr., etc.)
 */
export function normalizeName(name: string): string {
  if (!name) return '';
  let cleaned = name.trim().toLowerCase();
  
  // Repeatedly strip leading honorifics (e.g., "Bhai Giani Gurpreet Singh" or "S. Gurpreet")
  const honorificRegex = /^(s\b|sardar\b|sardarni\b|bhai\b|giani\b|gyani\b|g\b|bibi\b|sant\b|mr\b|mrs\b|ms\b|miss\b|master\b|prof\b|dr\b|pt\b|pandit\b)\.?\s*/i;
  let prev = '';
  while (cleaned !== prev && honorificRegex.test(cleaned)) {
    prev = cleaned;
    cleaned = cleaned.replace(honorificRegex, '').trim();
  }
  
  return cleaned
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

/**
 * Calculates the Levenshtein distance between two strings for typo tolerance.
 */
export function getLevenshteinDistance(a: string, b: string): number {
  const matrix = Array(b.length + 1).fill(null).map(() => Array(a.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) matrix[0][i] = i;
  for (let j = 0; j <= b.length; j++) matrix[j][0] = j;
  for (let j = 1; j <= b.length; j++) {
    for (let i = 1; i <= a.length; i++) {
      const indicator = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[j][i] = Math.min(
        matrix[j][i - 1] + 1,
        matrix[j - 1][i] + 1,
        matrix[j - 1][i - 1] + indicator
      );
    }
  }
  return matrix[b.length][a.length];
}

/**
 * Determines if a biometric record name matches an employee name
 * Uses exact match, substring match (for partial names), and typo tolerance.
 */
export function isNameMatch(recordName: string, empName: string): boolean {
  if (!recordName || !empName) return false;
  const r = normalizeName(recordName);
  const e = normalizeName(empName);
  if (!r || !e) return false;
  if (r === e) return true;
  
  // Substring match (e.g. "Gurpreet" matches "Gurpreet Singh")
  if (r.length >= 4 && e.includes(r)) return true;
  if (e.length >= 4 && r.includes(e)) return true;

  // Typo tolerance (e.g. "Amirt" matches "Amrit")
  if (Math.abs(r.length - e.length) <= 2) {
    const distance = getLevenshteinDistance(r, e);
    // Allow 1 typo for short names, 2 typos for long names
    if (distance <= (Math.min(r.length, e.length) > 5 ? 2 : 1)) return true;
  }
  return false;
}

/**
 * Robustly matches an incoming biometric/Excel record to an Employee record:
 * 1. Exact string match against employee.id, employee.biometricId, or employee.employeeId
 * 2. Numeric / leading-zero equivalence (e.g., "001" == "1", or machine ID matching srNo)
 * 3. Exact and fuzzy name match with honorifics removed
 */
export function matchEmployee(
  rawId: string | number | undefined,
  name: string | undefined,
  employees: Employee[]
): Employee | undefined {
  if (!employees || employees.length === 0) return undefined;

  const cleanId = String(rawId || '').trim();
  const idNum = parseInt(cleanId, 10);
  const isIdNumeric = !isNaN(idNum) && cleanId !== '';

  // 1. Direct string match on ID, Biometric ID, or employeeId
  if (cleanId) {
    const idLower = cleanId.toLowerCase();
    for (const emp of employees) {
      if (emp.id && emp.id.toLowerCase() === idLower) return emp;
      if (emp.biometricId && String(emp.biometricId).trim().toLowerCase() === idLower) return emp;
      if (emp.employeeId && String(emp.employeeId).trim().toLowerCase() === idLower) return emp;
    }
  }

  // 2. Numeric / leading-zero equivalence or SrNo match
  if (isIdNumeric) {
    for (const emp of employees) {
      if (emp.biometricId) {
        const bioNum = parseInt(String(emp.biometricId).trim(), 10);
        if (!isNaN(bioNum) && bioNum === idNum) return emp;
      }
      if (emp.employeeId) {
        const empNum = parseInt(String(emp.employeeId).trim(), 10);
        if (!isNaN(empNum) && empNum === idNum) return emp;
      }
      if (emp.srNo !== undefined && emp.srNo === idNum) return emp;
    }
  }

  // 3. Name matching (exact normalized, substring, or typo-tolerant)
  if (name && name.trim()) {
    const cleanRecordName = normalizeName(name);
    if (cleanRecordName) {
      // First pass: exact normalized name
      for (const emp of employees) {
        if (normalizeName(emp.name) === cleanRecordName) return emp;
      }
      // Second pass: fuzzy / substring match
      for (const emp of employees) {
        if (isNameMatch(name, emp.name)) return emp;
      }
    }
  }

  return undefined;
}

/**
 * Parses a time string into minutes from midnight.
 */
export function timeStringToMinutes(timeStr?: string): number | null {
  if (!timeStr || timeStr === '00:00' || timeStr === '') return null;
  try {
    const match = timeStr.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
    if (match) {
      let hours = parseInt(match[1], 10);
      const minutes = parseInt(match[2], 10);
      const modifier = match[4]?.toUpperCase();

      if (modifier === 'PM' && hours < 12) hours += 12;
      if (modifier === 'AM' && hours === 12) hours = 0;

      return hours * 60 + minutes;
    }
  } catch (e) {}
  return null;
}

/**
 * Formats minutes into "HH:mm".
 */
export function minutesToTimeString(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

/**
 * Attempts to parse date strings in various formats (YYYY-MM-DD, DD-MM-YYYY, YYYY/MM/DD, DD/MM/YYYY, etc.)
 */
export function parseDateString(rawDate: string): string | null {
  if (!rawDate) return null;
  const clean = rawDate.trim();

  // 1. Check ISO format YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = clean.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // 2. Check DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = clean.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const y = dmyMatch[3];
    return `${y}-${m}-${d}`;
  }

  // 3. Try standard Date parsing
  try {
    const parsed = new Date(clean.replace(/-/g, '/'));
    if (isValid(parsed) && !isNaN(parsed.getTime())) {
      return format(parsed, 'yyyy-MM-dd');
    }
  } catch (e) {}

  return null;
}

/**
 * Extracts raw punch transactions from machine text log lines (.dat, .txt, .log, .tsv, .csv).
 */
export function parseRawMachineLines(text: string, targetMonth: number, targetYear: number, includeAllDates = false): {
  employeeId: string;
  staffName?: string;
  dateTimeStr: string;
  date: string;
  time: string;
  punchType?: string;
}[] {
  const lines = text.split(/\r?\n/);
  const punches: {
    employeeId: string;
    staffName?: string;
    dateTimeStr: string;
    date: string;
    time: string;
    punchType?: string;
  }[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;

    // Split by tab, comma, semicolon, or 2+ spaces
    const parts = line.split(/[\t,;]+|\s{2,}/).map(p => p.trim()).filter(Boolean);
    if (parts.length < 2) {
      // Try splitting by single space if 2+ spaces didn't match
      const spaceParts = line.split(/\s+/).map(p => p.trim()).filter(Boolean);
      if (spaceParts.length >= 2) {
        processParts(spaceParts);
      }
      continue;
    }

    processParts(parts);
  }

  function processParts(tokens: string[]) {
    // Typical pattern: Token 0 is UserID/BiometricID
    const empId = tokens[0].replace(/['"]/g, '').trim();
    if (!empId || isNaN(Number(empId)) && !empId.match(/^[a-zA-Z0-9_-]+$/)) return;

    // Look for date in remaining tokens
    let foundDate: string | null = null;
    let dateTokenIndex = -1;
    let foundTime = '00:00:00';
    const punchType = '';

    for (let i = 1; i < tokens.length; i++) {
      const token = tokens[i].replace(/['"]/g, '').trim();

      // Check if token has both Date and Time: "2026-09-01 08:45:12"
      const dateTimeMatch = token.match(/^(\d{2,4}[-/.]\d{1,2}[-/.]\d{2,4})\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?)/i);
      if (dateTimeMatch) {
        foundDate = parseDateString(dateTimeMatch[1]);
        foundTime = dateTimeMatch[2];
        dateTokenIndex = i;
        break;
      }

      // Check if token is just date
      const maybeDate = parseDateString(token);
      if (maybeDate) {
        foundDate = maybeDate;
        dateTokenIndex = i;
        // Next token might be time
        if (i + 1 < tokens.length) {
          const nextToken = tokens[i + 1];
          if (nextToken.match(/^\d{1,2}:\d{2}/)) {
            foundTime = nextToken;
          }
        }
        break;
      }
    }

    if (foundDate) {
      const parts = foundDate.split('-');
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);

      if (includeAllDates || (y === targetYear && m === targetMonth)) {
        const staffName = dateTokenIndex > 1
          ? tokens.slice(1, dateTokenIndex).join(' ').replace(/['"]/g, '').trim()
          : undefined;
        punches.push({
          employeeId: empId,
          ...(staffName ? { staffName } : {}),
          dateTimeStr: `${foundDate} ${foundTime}`,
          date: foundDate,
          time: foundTime,
          punchType
        });
      }
    }
  }

  return punches;
}

/**
 * Aggregates raw punch logs into daily BiometricRecords (earliest inTime, latest outTime, duration).
 */
export function aggregatePunchesIntoRecords(
  punches: { employeeId: string; staffName?: string; date: string; time: string }[],
  employees: Employee[],
  options: AttendanceParseOptions
): BiometricRecord[] {
  const grouped: Record<string, { employeeId: string; staffName?: string; date: string; times: string[] }> = {};

  for (const p of punches) {
    const key = `${p.employeeId}_${p.date}`;
    if (!grouped[key]) {
      grouped[key] = { employeeId: p.employeeId, staffName: p.staffName, date: p.date, times: [] };
    }
    if (!grouped[key].staffName && p.staffName) grouped[key].staffName = p.staffName;
    grouped[key].times.push(p.time);
  }

  const records: BiometricRecord[] = [];
  const timeLimits = options.timeLimits;
  const isTimeLimitEnforced = Boolean(timeLimits?.enforceTimeLimits);
  const configuredMinHalfDayMins = isTimeLimitEnforced && timeLimits?.minHalfDayHours !== undefined
    ? Number(timeLimits.minHalfDayHours) * 60
    : (options.halfDayThresholdHours || 4) * 60;
  const configuredMinFullDayMins = isTimeLimitEnforced && timeLimits?.minFullDayHours !== undefined
    ? Number(timeLimits.minFullDayHours) * 60
    : (options.halfDayThresholdHours ? options.halfDayThresholdHours * 2 * 60 : 7 * 60);
  const singlePunchPolicy = options.singlePunchPolicy || 'half_day';

  for (const item of Object.values(grouped)) {
    // Sort times
    const minutesList = item.times
      .map(t => ({ raw: t, mins: timeStringToMinutes(t) }))
      .filter((t): t is { raw: string; mins: number } => t.mins !== null)
      .sort((a, b) => a.mins - b.mins);

    const emp = matchEmployee(item.employeeId, item.staffName, employees);
    const empName = emp?.name || item.staffName || `Staff ID ${item.employeeId}`;

    // When no explicit branch time policy is active, derive duration cutoffs
    // from the employee's assigned shift. Half of the shift earns a half day;
    // 75% earns a full day. Explicit time-limit settings remain authoritative.
    let minHalfDayMins = configuredMinHalfDayMins;
    let minFullDayMins = configuredMinFullDayMins;
    const assignedShift = !isTimeLimitEnforced && emp?.shiftId
      ? options.shifts?.find((shift) => shift.id === emp.shiftId)
      : undefined;
    const shiftRange = assignedShift?.timing.match(/(.+?)\s*[-–—]\s*(.+)/);
    if (shiftRange) {
      const shiftStart = timeStringToMinutes(shiftRange[1]);
      const shiftEnd = timeStringToMinutes(shiftRange[2]);
      if (shiftStart !== null && shiftEnd !== null) {
        let scheduledMins = shiftEnd - shiftStart;
        if (scheduledMins <= 0) scheduledMins += 1440;
        if (scheduledMins > 0) {
          minHalfDayMins = Math.ceil(scheduledMins / 2);
          minFullDayMins = Math.ceil(scheduledMins * 0.75);
        }
      }
    }

    if (minutesList.length === 0) continue;

    const firstPunch = minutesList[0];
    const lastPunch = minutesList[minutesList.length - 1];
    const inTime = firstPunch.raw;
    const outTime = lastPunch.raw;

    let duration = lastPunch.mins - firstPunch.mins;
    if (duration < 0) duration += 1440; // Over midnight

    let status = 'P';
    let isHalfDay = false;
    const remarkList: string[] = [];

    if (minutesList.length === 1 || duration === 0) {
      if (singlePunchPolicy === 'half_day') {
        status = 'HD';
        isHalfDay = true;
        remarkList.push('Single punch (Marked Half Day)');
      } else if (singlePunchPolicy === 'absent') {
        status = 'A';
        remarkList.push('Single punch (Marked Absent per policy)');
      } else {
        status = 'P';
        remarkList.push('Single punch (Full Day approved)');
      }
    } else {
      // Work duration threshold checks
      if (duration < minHalfDayMins) {
        status = isTimeLimitEnforced ? 'A' : 'HD';
        isHalfDay = !isTimeLimitEnforced;
        remarkList.push(`Worked ${minutesToTimeString(duration)} (< min ${minHalfDayMins / 60}h for half day${isTimeLimitEnforced ? ' - Marked Absent' : ''})`);
      } else if (duration < minFullDayMins) {
        status = 'HD';
        isHalfDay = true;
        remarkList.push(`Worked ${minutesToTimeString(duration)} (< min ${minFullDayMins / 60}h for full day)`);
      } else {
        status = 'P';
        remarkList.push(`Worked ${minutesToTimeString(duration)}`);
      }

      // Time limit window checks (In-time, Late Arrival, Out-Time, Early Departure)
      if (isTimeLimitEnforced && timeLimits) {
        if (timeLimits.halfDayInTimeCutoff) {
          const cutoffMins = timeStringToMinutes(timeLimits.halfDayInTimeCutoff);
          if (cutoffMins !== null && firstPunch.mins > cutoffMins) {
            status = 'HD';
            isHalfDay = true;
            remarkList.push(`Late arrival after ${timeLimits.halfDayInTimeCutoff} (${inTime})`);
          }
        }
        if (timeLimits.maxInTime) {
          const maxInMins = timeStringToMinutes(timeLimits.maxInTime);
          if (maxInMins !== null && firstPunch.mins > maxInMins) {
            remarkList.push(`Late In (${inTime} > ${timeLimits.maxInTime})`);
          }
        }
        if (timeLimits.minOutTime) {
          const minOutMins = timeStringToMinutes(timeLimits.minOutTime);
          if (minOutMins !== null && lastPunch.mins < minOutMins) {
            remarkList.push(`Early Departure (${outTime} < ${timeLimits.minOutTime})`);
          }
        }
      }
    }

    const remarks = remarkList.join(' • ');

    records.push({
      employeeId: emp?.id || item.employeeId,
      name: empName,
      date: item.date,
      sourceBiometricId: item.employeeId,
      inTime,
      outTime,
      workHours: minutesToTimeString(duration),
      status,
      isHalfDay,
      isOnDuty: false,
      durationMinutes: duration,
      remarks
    });
  }

  return records;
}

/**
 * Parses text extracted from PDF attendance sheets into BiometricRecords.
 */
export function parsePdfTextToRecords(
  pdfText: string,
  employees: Employee[],
  options: AttendanceParseOptions
): BiometricRecord[] {
  const records: BiometricRecord[] = [];
  const lines = pdfText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const totalDays = new Date(options.year, options.month, 0).getDate();

  // Pattern A: Grid sheet where line has "Emp ID: ... Name: ..." followed by attendance codes
  // Pattern B: Table row "101 Gurdas Singh P P HD P P WO ..."
  for (const line of lines) {
    const tokens = line.split(/\s+/);
    if (tokens.length < 5) continue;

    // Check if token 0 or 1 is an employee ID
    let matchedEmp: Employee | undefined = undefined;
    let startIndex = 0;

    for (let i = 0; i < Math.min(3, tokens.length); i++) {
      const candidateId = tokens[i].replace(/[^0-9a-zA-Z]/g, '');
      matchedEmp = employees.find(
        e => e.id === candidateId || (e.biometricId && String(e.biometricId).trim() === candidateId)
      );
      if (matchedEmp) {
        startIndex = i + 1;
        break;
      }
    }

    // Try name matching if ID not matched
    if (!matchedEmp) {
      for (const emp of employees) {
        const norm = normalizeName(emp.name);
        if (norm && normalizeName(line).includes(norm)) {
          matchedEmp = emp;
          break;
        }
      }
    }

    if (!matchedEmp) continue;

    // Find attendance codes in the line (P, HD, OD, CL, ML, A, WO, H, etc.)
    const codeTokens = tokens.slice(startIndex).filter(t => 
      t.match(/^(P|HD|OD|DL|CL|ML|SL|LWP|A|WO|H|OFF|0\.5|1|0)$/i)
    );

    if (codeTokens.length > 0) {
      codeTokens.forEach((code, idx) => {
        const day = idx + 1;
        if (day > totalDays) return;

        const dateStr = `${options.year}-${options.month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
        const upperCode = code.toUpperCase();

        let status = 'P';
        let isHalfDay = false;
        let isOnDuty = false;

        if (upperCode === 'HD' || upperCode === '0.5') {
          status = 'HD';
          isHalfDay = true;
        } else if (upperCode === 'OD' || upperCode === 'DL') {
          status = 'OD';
          isOnDuty = true;
        } else if (upperCode === 'CL') {
          status = 'CL';
        } else if (upperCode === 'ML' || upperCode === 'SL') {
          status = 'ML';
        } else if (upperCode === 'WO' || upperCode === 'OFF') {
          status = 'WO';
        } else if (upperCode === 'H') {
          status = 'H';
        } else if (upperCode === 'A' || upperCode === 'LWP' || upperCode === '0') {
          status = 'A';
        } else {
          status = 'P';
        }

        records.push({
          employeeId: matchedEmp!.id,
          name: matchedEmp!.name,
          date: dateStr,
          status,
          isHalfDay,
          isOnDuty,
          workHours: isHalfDay ? '04:00' : (status === 'P' || status === 'OD' ? '07:00' : '00:00'),
          remarks: `Extracted from PDF: ${upperCode}`
        });
      });
    }
  }

  return records;
}

/**
 * Extracts text stream tokens from a PDF ArrayBuffer without external dependencies.
 */
export function extractTextFromPdfBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const len = Math.min(bytes.length, 5000000); // 5MB safety cap
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }

  // Extract text inside parentheses in PDF text blocks (Tj, TJ operators)
  const textChunks: string[] = [];
  
  // Look for text operators: (Text) Tj or [(T) -20 (ext)] TJ
  const tjRegex = /\(([^)]+)\)\s*Tj/g;
  let match;
  while ((match = tjRegex.exec(binary)) !== null) {
    textChunks.push(match[1]);
  }

  const tjArrayRegex = /\[([^\]]+)\]\s*TJ/g;
  while ((match = tjArrayRegex.exec(binary)) !== null) {
    const inner = match[1];
    const subMatch = inner.match(/\(([^)]+)\)/g);
    if (subMatch) {
      textChunks.push(subMatch.map(s => s.slice(1, -1)).join(''));
    }
  }

  if (textChunks.length > 0) {
    return textChunks.join(' ');
  }

  // Fallback: extract plain ASCII words of length >= 2
  const plainWords = binary.match(/[A-Za-z0-9_\-\.\:\/]{2,}/g) || [];
  return plainWords.join(' ');
}

type PdfTextRow = { tokens: string[]; text: string };

/** Extracts positioned text rows from a PDF in the browser using PDF.js. */
async function extractPdfTextRows(buffer: ArrayBuffer): Promise<PdfTextRow[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const workerUrl = typeof window === 'undefined'
    ? new URL('../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url)
    : new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url);
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl.toString();

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
  });
  const document = await loadingTask.promise;
  const rows: PdfTextRow[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const positioned = content.items
        .filter((item: any) => typeof item.str === 'string' && item.str.trim() && Array.isArray(item.transform))
        .map((item: any) => ({
          x: Number(item.transform[4]),
          y: Number(item.transform[5]),
          text: String(item.str).trim(),
        }))
        .sort((a: any, b: any) => b.y - a.y || a.x - b.x);

      const lineGroups: Array<{ y: number; items: Array<{ x: number; text: string }> }> = [];
      for (const item of positioned) {
        let group = lineGroups[lineGroups.length - 1];
        if (!group || Math.abs(group.y - item.y) > 2.5) {
          group = { y: item.y, items: [] };
          lineGroups.push(group);
        }
        group.items.push({ x: item.x, text: item.text });
      }

      for (const group of lineGroups) {
        const tokens = group.items.sort((a, b) => a.x - b.x).map((item) => item.text);
        rows.push({ tokens, text: tokens.join(' ') });
      }
    }
  } finally {
    await loadingTask.destroy();
  }
  return rows;
}

function normalizedPdfLabel(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function parseMnPerformancePdf(
  rows: PdfTextRow[],
  employees: Employee[],
  options: AttendanceParseOptions,
): BiometricRecord[] {
  const allText = rows.map((row) => row.text).join(' ');
  const fromDate = allText.match(/Report\s*Date\s*From\s*:?\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})/i);
  const reportMonth = fromDate ? Number(fromDate[2]) : options.month;
  const reportYear = fromDate ? Number(fromDate[3]) : options.year;
  const headerIndexes = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => {
      const labels = row.tokens.map(normalizedPdfLabel);
      return labels.includes('empcode') && labels.includes('name') && labels.includes('designation');
    })
    .map(({ index }) => index);
  const records: BiometricRecord[] = [];

  for (let headerIndex = 0; headerIndex < headerIndexes.length; headerIndex++) {
    const start = headerIndexes[headerIndex];
    const end = headerIndexes[headerIndex + 1] ?? rows.length;
    const employeeRow = rows[start + 1]?.tokens || [];
    const biometricId = String(employeeRow[0] || '').trim();
    const reportName = String(employeeRow[1] || '').trim();
    if (!/^\d+[a-z0-9_-]*$/i.test(biometricId) || !reportName) continue;

    const employee = matchEmployee(biometricId, reportName, employees);
    const daysRow = rows.slice(start + 2, end).find((row) => {
      const days = row.tokens.map((token) => Number(token));
      return days.length >= 2 && days.every((day, index) =>
        Number.isInteger(day) && day >= 1 && day <= 31 && (index === 0 || day === days[index - 1] + 1)
      );
    });
    if (!daysRow) continue;
    const days = daysRow.tokens.map((token) => Number(token));
    const employeeRows = rows.slice(start + 2, end);
    const valuesFor = (labels: string[]) => {
      const line = employeeRows.find((row) => row.tokens.some((token) => labels.includes(normalizedPdfLabel(token))));
      if (!line) return [];
      const labelIndex = line.tokens.findIndex((token) => labels.includes(normalizedPdfLabel(token)));
      return line.tokens.slice(labelIndex + 1);
    };

    const arrivalTimes = valuesFor(['arrivedtime', 'arrivaltime']);
    const departureTimes = valuesFor(['depttime', 'departuretime']);
    const workHours = valuesFor(['workinghrs', 'workinghours']);
    const statuses = valuesFor(['status']);
    for (let dayIndex = 0; dayIndex < days.length; dayIndex++) {
      const day = days[dayIndex];
      const rawStatus = String(statuses[dayIndex] || '').trim().toUpperCase();
      const normalizeTime = (value: string | undefined) => {
        const time = String(value || '').trim();
        return /^([01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time) && time !== '00:00' && time !== '00:00:00'
          ? time
          : undefined;
      };
      const inTime = normalizeTime(arrivalTimes[dayIndex]);
      const outTime = normalizeTime(departureTimes[dayIndex]);
      const statusCode = rawStatus || (inTime || outTime ? 'P' : '');
      if (!statusCode) continue;

      let status = 'P';
      if (statusCode === 'A') status = 'A';
      else if (statusCode === 'WO' || statusCode === 'OFF') status = 'WO';
      else if (statusCode === 'HD' || statusCode === 'HL' || statusCode === 'H/L') status = 'HD';
      else if (statusCode === 'OD' || statusCode === 'DL') status = 'OD';
      else if (statusCode === 'CL') status = 'CL';
      else if (statusCode === 'ML' || statusCode === 'SL' || statusCode === 'EL') status = 'ML';
      else if (statusCode === 'LWP') status = 'LWP';
      else if (statusCode === 'H') status = 'H';
      else if (statusCode.startsWith('P')) status = 'P';

      const rawWorkHours = String(workHours[dayIndex] || '').trim();
      const duration = rawWorkHours.match(/^(\d{1,3}):([0-5]\d)(?::[0-5]\d)?$/);
      const durationMinutes = duration ? Number(duration[1]) * 60 + Number(duration[2]) : undefined;
      const date = `${reportYear}-${String(reportMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      records.push({
        employeeId: employee?.id || biometricId,
        name: employee?.name || reportName,
        date,
        sourceBiometricId: biometricId,
        inTime,
        outTime,
        workHours: /^\d{1,3}:[0-5]\d(?::[0-5]\d)?$/.test(rawWorkHours) ? rawWorkHours : undefined,
        durationMinutes,
        status,
        isHalfDay: status === 'HD',
        isOnDuty: status === 'OD',
        remarks: `MnPerformance PDF: ${rawStatus || status}`,
      });
    }
  }
  return records;
}

/**
 * Evaluates full institutional attendance rules (Half-Day, On-Duty, Sundays, Predefined Holidays, CL, ML, LWP)
 * and generates monthly summaries for every employee in the branch.
 */
export function evaluateAttendanceRules(
  records: BiometricRecord[],
  options: AttendanceParseOptions
): {
  summaries: EmployeeAttendanceSummary[];
  unmatchedRecords: BiometricRecord[];
  stats: {
    totalStaff: number;
    matchedStaff: number;
    unmatchedStaff: number;
    totalPresentDays: number;
    totalHalfDays: number;
    totalOnDutyDays: number;
    totalHolidaysAndOff: number;
    totalLwpDays: number;
    totalPayableDays: number;
  };
} {
  const { month, year, holidays = [], employees } = options;
  const totalDays = new Date(year, month, 0).getDate();
  const holidaysList = holidays || [];

  // Group records by employee (ID or Biometric ID)
  const recordsByEmpId: Record<string, Record<string, BiometricRecord>> = {};
  const unmatchedRecords: BiometricRecord[] = [];

  for (const r of records) {
    const rawId = String(r.employeeId).trim();
    // Find matching employee using multi-tier ID and name matching
    const matchedEmp = matchEmployee(rawId, r.name, employees);

    if (matchedEmp) {
      const eid = matchedEmp.id;
      if (!recordsByEmpId[eid]) recordsByEmpId[eid] = {};
      recordsByEmpId[eid][r.date] = r;
    } else {
      unmatchedRecords.push(r);
    }
  }

  const summaries: EmployeeAttendanceSummary[] = [];

  let totalPresent = 0;
  let totalHalf = 0;
  let totalOnDuty = 0;
  let totalHolidaysAndOff = 0;
  let totalLwp = 0;
  let totalPayable = 0;

  let daysToEvaluate = totalDays;
  const now = new Date();
  if (year === now.getFullYear() && month === (now.getMonth() + 1)) {
    // If evaluating the current month, only evaluate up to today to prevent marking future days as Absent/LWP
    daysToEvaluate = Math.min(totalDays, now.getDate());
  }

  for (const emp of employees) {
    const empRecords = recordsByEmpId[emp.id] || {};

    let presentDays = 0;
    let halfDays = 0;
    let onDutyDays = 0;
    let sundaysOff = 0;
    let holidaysOff = 0;
    let casualLeaves = 0;
    let medicalLeaves = 0;
    let unexcusedAbsents = 0;

    const dailyStatus: Record<number, any> = {};

    for (let day = 1; day <= daysToEvaluate; day++) {
      const dateStr = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
      const isSunday = new Date(dateStr.replace(/-/g, '/')).getDay() === 0;
      const isHoliday = holidaysList.includes(dateStr);
      const rec = empRecords[dateStr];

      if (rec) {
        if (rec.status === 'OD' || rec.isOnDuty) {
          onDutyDays++;
          dailyStatus[day] = { date: dateStr, day, status: 'OD', inTime: rec.inTime, outTime: rec.outTime, remarks: 'On Duty' };
        } else if (rec.status === 'HD' || rec.isHalfDay) {
          halfDays++;
          dailyStatus[day] = { date: dateStr, day, status: 'HD', inTime: rec.inTime, outTime: rec.outTime, remarks: rec.remarks || 'Half Day' };
        } else if (rec.status === 'CL') {
          casualLeaves++;
          dailyStatus[day] = { date: dateStr, day, status: 'CL', remarks: 'Casual Leave' };
        } else if (rec.status === 'ML') {
          medicalLeaves++;
          dailyStatus[day] = { date: dateStr, day, status: 'ML', remarks: 'Medical Leave' };
        } else if (rec.status === 'WO') {
          sundaysOff++;
          dailyStatus[day] = { date: dateStr, day, status: 'WO', remarks: 'Sunday Off' };
        } else if (rec.status === 'H') {
          holidaysOff++;
          dailyStatus[day] = { date: dateStr, day, status: 'H', remarks: 'Holiday' };
        } else if (rec.status === 'A') {
          unexcusedAbsents++;
          dailyStatus[day] = { date: dateStr, day, status: 'A', remarks: 'Absent' };
        } else {
          // Standard Present
          presentDays++;
          dailyStatus[day] = { date: dateStr, day, status: 'P', inTime: rec.inTime, outTime: rec.outTime, remarks: 'Present' };
        }
      } else {
        // No punch recorded for this day
        if (isSunday && options.considerSundaysAsOff !== false) {
          sundaysOff++;
          dailyStatus[day] = { date: dateStr, day, status: 'WO', remarks: 'Sunday Off (Paid)' };
        } else if (isHoliday && options.includeHolidays !== false) {
          holidaysOff++;
          dailyStatus[day] = { date: dateStr, day, status: 'H', remarks: 'Institutional Holiday (Paid)' };
        } else {
          unexcusedAbsents++;
          dailyStatus[day] = { date: dateStr, day, status: 'A', remarks: 'Absent (No Punch)' };
        }
      }
    }

    // Leave & Absence Calculation
    // CL quota: use allowedCL (per-month casual leave quota) or allowedLeavesPerMonth fallback
    const clQuota = emp.allowedCL ?? emp.allowedLeavesPerMonth ?? 0;
    const medicalQuota = emp.allowedML ?? 0;

    // 89-day rejoining rule: if an employee was absent for 89+ consecutive days
    // and returns, the rejoining day is auto-marked as Half Day (HD)
    let rejoiningHalfDays = 0;
    const sortedDates = Object.keys(empRecords).sort();
    let consecutiveAbsence = 0;
    let lastPresentDate: string | null = null;
    for (let day = 1; day <= daysToEvaluate; day++) {
      const dateStr = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
      const rec = empRecords[dateStr];
      if (rec && rec.status !== 'A' && rec.status !== 'LWP') {
        // Employee was present/on leave/OD on this day
        if (consecutiveAbsence >= 89 && lastPresentDate) {
          // Rejoining after 89+ days absence → auto HD
          if (rec.status === 'P') {
            dailyStatus[day] = { date: dateStr, day, status: 'HD', inTime: rec.inTime, outTime: rec.outTime, remarks: 'Auto Half Day (89-day rejoining rule)' };
            halfDays++;
            presentDays = Math.max(0, presentDays - 1);
            rejoiningHalfDays++;
          }
        }
        consecutiveAbsence = 0;
        lastPresentDate = dateStr;
      } else if (!rec || rec.status === 'A' || rec.status === 'LWP') {
        consecutiveAbsence++;
      }
    }

    // CL enforcement: cap CL at quota, convert excess to LWP
    // Biometric-timing CL requires branch verification before being counted
    const clRequiresBranchVerification = casualLeaves > 0;
    const clExcess = Math.max(0, casualLeaves - clQuota);
    // Auto LWP: when CL quota is exceeded, excess CL days become LWP
    const autoLwpFromClExcess = clExcess;

    // On-duty requires document upload (order book, etc.) for confirmation
    const onDutyRequiresDocument = onDutyDays > 0;

    const totalAbsenceUnits = unexcusedAbsents + (0.5 * halfDays);
    const allowedLeaves = clQuota + medicalQuota;
    const lwp = Math.max(0, totalAbsenceUnits - allowedLeaves) + autoLwpFromClExcess;
    const breakDays = 0; // standard breakDays if applicable

    const payableDays = Math.max(0, totalDays - lwp - breakDays);

    // Prorated Basic Salary Calculation
    const base = Number(emp.amount) || 0;
    let proratedBasic = base;
    if (emp.calculationSource === 'Daily Wage') {
      proratedBasic = Math.round(base * payableDays);
    } else if (payableDays < totalDays && totalDays > 0) {
      proratedBasic = Math.round((base / totalDays) * payableDays);
    }

    totalPresent += presentDays;
    totalHalf += halfDays;
    totalOnDuty += onDutyDays;
    totalHolidaysAndOff += (sundaysOff + holidaysOff);
    totalLwp += lwp;
    totalPayable += payableDays;

    summaries.push({
      employee: emp,
      isMatched: Object.keys(empRecords).length > 0,
      totalDays,
      presentDays,
      halfDays,
      onDutyDays,
      sundaysOff,
      holidaysOff,
      casualLeaves,
      medicalLeaves,
      unexcusedAbsents,
      totalAbsenceUnits,
      allowedLeaves,
      lwp,
      payableDays,
      breakDays,
      proratedBasic,
      dailyStatus,
      clQuota,
      clExcess,
      clRequiresBranchVerification,
      onDutyRequiresDocument,
      rejoiningHalfDays
    });
  }

  const matchedCount = summaries.filter(s => s.isMatched).length;

  return {
    summaries,
    unmatchedRecords,
    stats: {
      totalStaff: employees.length,
      matchedStaff: matchedCount,
      unmatchedStaff: employees.length - matchedCount,
      totalPresentDays: totalPresent,
      totalHalfDays: totalHalf,
      totalOnDutyDays: totalOnDuty,
      totalHolidaysAndOff: totalHolidaysAndOff,
      totalLwpDays: totalLwp,
      totalPayableDays: totalPayable
    }
  };
}

/**
 * Master parser function for any attendance file (.dat, .txt, .log, .csv, .xlsx, .xls, .pdf).
 */
export async function parseUniversalAttendanceFile(
  file: File,
  options: AttendanceParseOptions
): Promise<AttendanceParseResult> {
  const fileName = file.name.toLowerCase();
  let records: BiometricRecord[] = [];
  let fileType: AttendanceParseResult['fileType'] = 'unknown';

  if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls') || fileName.endsWith('.csv')) {
    fileType = fileName.endsWith('.csv') ? 'csv' : 'spreadsheet';
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rawData: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });
    const rawData2D: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

    // Detect if this is an MnPerformance Report (Complex Multi-Row Grid)
    let isMnPerformance = false;
    for (const row of rawData2D) {
      if (!row) continue;
      const empCodeStr = row.find(c => typeof c === 'string' && c.trim().toLowerCase() === 'empcode');
      if (empCodeStr) {
        isMnPerformance = true;
        break;
      }
    }

    if (isMnPerformance) {
      // Process complex MnPerformance format
      for (let i = 0; i < rawData2D.length; i++) {
        const row = rawData2D[i];
        if (!row) continue;
        
        const empCodeCol = row.findIndex(c => String(c).trim().toLowerCase() === 'empcode');
        if (empCodeCol !== -1 && String(row[empCodeCol + 1]).trim().toLowerCase() === 'name') {
           const empInfoRow = rawData2D[i+1];
           const daysRow = rawData2D[i+2];
           const arriveRow = rawData2D[i+3];
           const deptRow = rawData2D[i+4];
           
           let statusRow: any[] | null = null;
           for (let j = i+3; j <= i+10; j++) {
              if (rawData2D[j] && rawData2D[j].some(c => String(c).trim().toLowerCase() === 'status')) {
                 statusRow = rawData2D[j];
                 break;
              }
           }

           if (!empInfoRow || !daysRow || !arriveRow || !deptRow) continue;

           const empId = String(empInfoRow[empCodeCol]).trim();
           const empName = String(empInfoRow[empCodeCol + 1]).trim();
           
           if (!empId) continue;

           for (let c = empCodeCol + 1; c < daysRow.length; c++) {
              const dayStr = String(daysRow[c]).trim();
              const dayNum = parseInt(dayStr, 10);
              if (isNaN(dayNum) || dayNum < 1 || dayNum > 31) continue;

              const inT = String(arriveRow[c]).trim();
              const outT = String(deptRow[c]).trim();
              const rawStatus = statusRow ? String(statusRow[c]).trim().toUpperCase() : '';

              const dateStr = `${options.year}-${options.month.toString().padStart(2, '0')}-${dayNum.toString().padStart(2, '0')}`;

              const isHD = rawStatus === 'HD' || rawStatus === '0.5' || rawStatus.includes('HD');
              const isOD = rawStatus === 'OD' || rawStatus === 'DL';
              
              let finalStatus = 'P';
              if (isHD) finalStatus = 'HD';
              else if (isOD) finalStatus = 'OD';
              else if (rawStatus === 'A') finalStatus = 'A';
              else if (rawStatus === 'WO' || rawStatus === 'OFF') finalStatus = 'WO';
              else if (rawStatus === 'H') finalStatus = 'H';
              else if (rawStatus === 'CL') finalStatus = 'CL';
              else if (rawStatus === 'ML' || rawStatus === 'SL') finalStatus = 'ML';

              if (rawStatus && finalStatus === 'P' && (rawStatus.startsWith('P') || rawStatus === 'PR')) {
                 finalStatus = 'P';
              }

              const inTime = inT && inT !== '00:00' ? inT : undefined;
              const outTime = outT && outT !== '00:00' ? outT : undefined;

              let durationMinutes = 0;
              let workHours = '00:00';
              if (inTime && outTime) {
                 const inMins = timeStringToMinutes(inTime);
                 const outMins = timeStringToMinutes(outTime);
                 if (inMins !== null && outMins !== null) {
                    durationMinutes = outMins - inMins;
                    if (durationMinutes < 0) durationMinutes += 1440;
                    workHours = minutesToTimeString(durationMinutes);
                 }
              } else if (finalStatus === 'P') {
                 workHours = '07:00';
                 durationMinutes = 7 * 60;
              } else if (finalStatus === 'HD') {
                 workHours = '04:00';
                 durationMinutes = 4 * 60;
              }

              records.push({
                 employeeId: empId,
                 name: empName,
                 date: dateStr,
                 inTime,
                 outTime,
                 status: finalStatus,
                 isHalfDay: isHD,
                 isOnDuty: isOD,
                 workHours,
                 durationMinutes,
                 remarks: `Excel: ${rawStatus || 'Parsed'}`
              });
           }
        }
      }
    } else {
      // Normalize row keys to lowercase without spaces to support more export formats
      const normalizedData = rawData.map(row => {
        const normRow: any = {};
        for (const [k, v] of Object.entries(row)) {
          const normKey = String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
          normRow[normKey] = v;
          normRow[k] = v; // Keep original just in case
        }
        return normRow;
      });

      // Check if this is a transaction sheet or matrix sheet
      const hasDaysColumns = normalizedData.some(row => 
        Object.keys(row).some(k => k.match(/^(day\d+|\d{1,2})$/i))
      );

      if (hasDaysColumns) {
        // Calendar matrix sheet (EmpID, Name, 1..31)
        const totalDays = new Date(options.year, options.month, 0).getDate();
        for (const row of normalizedData) {
          let empId = String(row.userid || row.id || row.biometricid || row.empid || row.employeeid || row.employeecode || row.empcode || row.srno || row.sr || row.no || row.code || '').trim();
          const empName = String(row.name || row.staffname || row.employeename || row.nameoftheemployee || row.fullname || '').trim();
          if (!empId && !empName) continue;

          // Attempt early resolution to ensure known employee identity is preserved
          const matched = matchEmployee(empId, empName, options.employees);
          if (matched) {
            empId = matched.id;
          }

          for (let d = 1; d <= totalDays; d++) {
            const dayKey = Object.keys(row).find(k => k === String(d) || k === `day${d}`);
            if (dayKey && row[dayKey] !== '') {
              const rawCode = String(row[dayKey]).trim().toUpperCase();
              const dateStr = `${options.year}-${options.month.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
              const isHD = rawCode === 'HD' || rawCode === '0.5';
              const isOD = rawCode === 'OD' || rawCode === 'DL';

              records.push({
                employeeId: empId,
                name: matched?.name || empName,
                date: dateStr,
                status: rawCode,
                isHalfDay: isHD,
                isOnDuty: isOD,
                workHours: isHD ? '04:00' : '07:00',
                remarks: `Sheet Code: ${rawCode}`
              });
            }
          }
        }
      } else {
        // Row by row transaction sheet
        const punches: { employeeId: string; date: string; time: string }[] = [];
        for (const row of normalizedData) {
          let empId = String(row.userid || row.id || row.biometricid || row.empid || row.employeeid || row.employeecode || row.empcode || row.srno || row.sr || row.no || row.code || '').trim();
          const empName = String(row.name || row.staffname || row.employeename || row.nameoftheemployee || row.fullname || '').trim();
          const rawDate = row.date || row.datetime || row.logdate || row.punchdate || row.attendancedate;
          const dStr = rawDate ? parseDateString(String(rawDate)) : null;

          if ((empId || empName) && dStr) {
            const matched = matchEmployee(empId, empName, options.employees);
            if (matched) empId = matched.id;
            const inT = String(row.intime || row.checkin || row.time || row.punchtime || row.timein || '09:00');
            const outT = String(row.outtime || row.checkout || row.timeout || '');

            punches.push({ employeeId: empId, date: dStr, time: inT });
            if (outT && outT !== inT) {
              punches.push({ employeeId: empId, date: dStr, time: outT });
            }
          }
        }
        records = aggregatePunchesIntoRecords(punches, options.employees, options);
      }
    }
  } else if (fileName.endsWith('.pdf')) {
    fileType = 'pdf';
    const buffer = await file.arrayBuffer();
    const pdfRows = await extractPdfTextRows(buffer);
    records = parseMnPerformancePdf(pdfRows, options.employees, options);
    if (records.length === 0) {
      const pdfText = extractTextFromPdfBuffer(buffer);
      records = parsePdfTextToRecords(pdfText, options.employees, options);
    }

  } else {
    // Machine logs (.dat, .txt, .log, .tsv)
    fileType = 'machine_log';
    const text = await file.text();
    const punches = parseRawMachineLines(text, options.month, options.year, options.includeAllMachineLogDates);
    records = aggregatePunchesIntoRecords(punches, options.employees, options);
  }

  const { summaries, unmatchedRecords, stats } = evaluateAttendanceRules(records, options);

  return {
    records,
    summaries,
    unmatchedRecords,
    totalPunches: records.length,
    fileType,
    stats
  };
}
