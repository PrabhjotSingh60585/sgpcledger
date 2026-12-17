import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { authenticateBiometricRequest, buildBiometricAuthError } from '@/lib/biometric-auth';
import * as XLSX from 'xlsx';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';

// ─── Status normalization ──────────────────────────────────────────────────
function normalizeMnStatus(raw: string): string {
  const r = raw.trim().toUpperCase();
  if (!r || r === '00:00' || r === '') return '';
  if (r.startsWith('P-') || r === 'PR' || r === 'P') return 'P';
  if (r === 'HD' || r === '0.5') return 'HD';
  if (r === 'OD' || r === 'DL') return 'OD';
  if (r === 'A') return 'A';
  if (r === 'WO' || r === 'OFF') return 'WO';
  if (r === 'H') return 'H';
  if (r === 'CL') return 'CL';
  if (r === 'ML' || r === 'SL') return 'ML';
  if (r === 'LWP') return 'LWP';
  return r;
}

function timeStringToMins(t: string): number | null {
  if (!t || t === '00:00' || t === '00:00:00') return null;
  const m = t.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return parseInt(m[1]) * 60 + parseInt(m[2]);
}

function minsToTime(m: number): string {
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${String(h).padStart(2,'0')}:${String(min).padStart(2,'0')}`;
}

// ─── MnPerformance Excel Parser ───────────────────────────────────────────
interface ParsedPunch {
  empCode: string;
  empName: string;
  date: string; // YYYY-MM-DD
  inTime?: string;
  outTime?: string;
  workHours?: string;
  status: string; // normalized
  rawStatus: string;
}

function parseMnPerformanceBuffer(buffer: Buffer, month: number, year: number): ParsedPunch[] {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  const punches: ParsedPunch[] = [];

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    if (!row) continue;

    // Find EmpCode header row
    const empCodeCol = row.findIndex((c: any) =>
      typeof c === 'string' && c.trim().toLowerCase() === 'empcode'
    );
    if (empCodeCol === -1) continue;
    if (String(row[empCodeCol + 1] || '').trim().toLowerCase() !== 'name') continue;

    // Rows relative to this header
    const empInfoRow = data[i + 1];
    const daysRow    = data[i + 2];
    const arriveRow  = data[i + 3];
    const deptRow    = data[i + 4];
    // working hrs row is i+5
    // OT hrs row is i+6

    // Status row: scan from i+3 to i+10 for the row labelled "Status"
    let statusRow: any[] | null = null;
    for (let j = i + 3; j <= Math.min(i + 10, data.length - 1); j++) {
      if (data[j] && data[j].some((c: any) => String(c).trim().toLowerCase() === 'status')) {
        statusRow = data[j];
        break;
      }
    }

    if (!empInfoRow || !daysRow || !arriveRow || !deptRow) continue;

    const empCode = String(empInfoRow[empCodeCol] || '').trim();
    const empName = String(empInfoRow[empCodeCol + 1] || '').trim();
    if (!empCode) continue;

    // Iterate day columns (start after the label columns)
    for (let c = empCodeCol + 1; c < daysRow.length; c++) {
      const dayStr = String(daysRow[c]).trim();
      const dayNum = parseInt(dayStr, 10);
      if (isNaN(dayNum) || dayNum < 1 || dayNum > 31) continue;

      // Build date string
      const daysInMonth = new Date(year, month, 0).getDate();
      if (dayNum > daysInMonth) continue;
      const date = `${year}-${String(month).padStart(2,'0')}-${String(dayNum).padStart(2,'0')}`;

      const inRaw  = String(arriveRow[c] || '').trim();
      const outRaw = String(deptRow[c]   || '').trim();
      const rawStatus = statusRow ? String(statusRow[c] || '').trim() : '';
      const status = normalizeMnStatus(rawStatus);

      // Skip days that are empty or not meaningful
      if (!rawStatus && inRaw === '00:00' && outRaw === '00:00') continue;

      const inTime  = inRaw  && inRaw  !== '00:00' && inRaw  !== '00:00:00' ? inRaw  : undefined;
      const outTime = outRaw && outRaw !== '00:00' && outRaw !== '00:00:00' ? outRaw : undefined;

      let workHours: string | undefined;
      if (inTime && outTime) {
        const inMins  = timeStringToMins(inTime);
        const outMins = timeStringToMins(outTime);
        if (inMins !== null && outMins !== null) {
          let dur = outMins - inMins;
          if (dur < 0) dur += 1440;
          workHours = minsToTime(dur);
        }
      }

      punches.push({ empCode, empName, date, inTime, outTime, workHours, status: status || 'P', rawStatus });
    }
  }

  return punches;
}

// ─── PDF text extraction (client-parsed, sent as text body) ───────────────
// PDF parsing is done on the client. If a PDF is uploaded the frontend
// sends text content as multipart form field "pdfText".
// For Excel: send the file as multipart "file".

// ─── POST handler ─────────────────────────────────────────────────────────
export async function POST(req: Request) {
  try {
    // Shared resolver: accepts ?apiKey=, x-api-key header, or Authorization: Bearer,
    // and validates against the env/disk key as well as Firestore `api_keys`.
    // Previously this route only read a Bearer token and only checked Firestore, so
    // the desktop key advertised in Settings was rejected with 401.
    const auth = await authenticateBiometricRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json(buildBiometricAuthError(auth), {
        status: auth.reason === 'ip_not_allowed' ? 403 : 401,
      });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ error: 'Database service unavailable.' }, { status: 503 });
    }

    const branchId: string = auth.branchId;
    if (!branchId) {
      return NextResponse.json({ error: 'API Key has no associated branch' }, { status: 401 });
    }

    // ── Parse form data ──────────────────────────────────────────────────
    const formData = await req.formData();
    const monthParam = parseInt(String(formData.get('month') || ''), 10);
    const yearParam  = parseInt(String(formData.get('year')  || ''), 10);
    const mode       = String(formData.get('mode') || 'append'); // 'append' | 'replace'

    if (!monthParam || !yearParam || monthParam < 1 || monthParam > 12) {
      return NextResponse.json({ error: 'Invalid month or year parameter' }, { status: 400 });
    }

    let punches: ParsedPunch[] = [];

    // ── Excel file ───────────────────────────────────────────────────────
    const xlFile = formData.get('file') as File | null;
    if (xlFile) {
      const arrayBuf = await xlFile.arrayBuffer();
      const buf = Buffer.from(arrayBuf);
      punches = parseMnPerformanceBuffer(buf, monthParam, yearParam);

      if (punches.length === 0) {
        return NextResponse.json({
          error: 'No attendance records could be extracted from the Excel file. Ensure it is in MnPerformance format.',
        }, { status: 422 });
      }
    }

    // ── Pre-parsed JSON (from PDF or other client-side parsers) ──────────
    const jsonRecords = formData.get('jsonRecords') as string | null;
    if (jsonRecords && !xlFile) {
      try {
        const parsed = JSON.parse(jsonRecords) as ParsedPunch[];
        punches = parsed;
      } catch {
        return NextResponse.json({ error: 'Invalid jsonRecords payload' }, { status: 400 });
      }
    }

    if (punches.length === 0) {
      return NextResponse.json({ error: 'No data provided. Send a file or jsonRecords.' }, { status: 400 });
    }

    // ── If replace mode: delete existing logs for branch+month ───────────
    const monthPrefix = `${yearParam}-${String(monthParam).padStart(2, '0')}`;
    if (mode === 'replace') {
      const existingSnap = await db.collection('attendance_logs')
        .where('branchId', '==', branchId)
        .where('monthKey', '==', monthPrefix)
        .get();
      const deleteBatch = db.batch();
      existingSnap.docs.forEach(d => deleteBatch.delete(d.ref));
      await deleteBatch.commit();
    }

    // ── Write to attendance_logs in batches of 500 ───────────────────────
    const results = { saved: 0, duplicates: 0, errors: [] as string[] };
    const batchSize = 450;

    for (let start = 0; start < punches.length; start += batchSize) {
      const chunk = punches.slice(start, start + batchSize);
      const batch = db.batch();

      for (const punch of chunk) {
        try {
          // Deterministic ID: branchId + empCode + date → dedup across uploads
          const idKey = `${branchId}_${punch.empCode}_${punch.date}`;
          const docId = crypto.createHash('sha256').update(idKey).digest('hex');
          const ref = db.collection('attendance_logs').doc(docId);

          // Check for existing only in append mode
          if (mode === 'append') {
            const existing = await ref.get();
            if (existing.exists) {
              results.duplicates++;
              continue;
            }
          }

          batch.set(ref, {
            id: docId,
            branchId,
            biometricId: punch.empCode,
            employeeName: punch.empName,
            punchTime: punch.date + 'T' + (punch.inTime || '09:00') + ':00',
            punchType: punch.status === 'WO' || punch.status === 'H' ? 'OFF' : 'IN',
            inTime: punch.inTime || null,
            outTime: punch.outTime || null,
            workHours: punch.workHours || null,
            attendanceStatus: punch.status,
            rawStatus: punch.rawStatus,
            syncStatus: 'success',
            source: 'excel_upload',
            monthKey: monthPrefix,
            createdAt: new Date().toISOString(),
          });
          results.saved++;
        } catch (e: unknown) {
          results.errors.push((e instanceof Error ? e.message : String(e)));
        }
      }

      await batch.commit();
    }

    return NextResponse.json({
      message: 'Upload processed',
      month: monthPrefix,
      totalParsed: punches.length,
      ...results,
    }, { status: 200 });

  } catch (error: unknown) {
    console.error('Biometric Upload API error:', error);
    return NextResponse.json({ error: 'Internal Server Error', details: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}
