import * as XLSX from 'xlsx';
import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  fetchGoogleWorkbook, getInstitutionalWorkbookToken, GOOGLE_SPREADSHEET_ID, SHEETS_MIME, XLSX_MIME,
} from '@/lib/google-workbook.server';
import { canManageDocumentTemplates, writeDocumentAudit } from '@/lib/server-document-workspace';

const maxSize = 5 * 1024 * 1024;
const cloudError = 'Google Sheets is unavailable. Check the institution’s Google connection and continue editing in Excel Workspace.';

async function getDriveMetadata(token: string, id: string) {
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=id,mimeType,version,name`, {
    headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error('Could not verify the selected Google spreadsheet.');
  const file = await response.json();
  if (file.id !== id || file.mimeType !== SHEETS_MIME || !file.version) throw new Error('Select an existing Google spreadsheet.');
  return { ...file, version: String(file.version) } as { id: string; mimeType: string; version: string; name: string };
}

export async function GET(request: Request) {
  const caller = await getAdminRequestContext(request);
  const query = new URL(request.url).searchParams;
  const branchId = query.get('branchId') || '';
  const id = query.get('id') || '';
  if (!caller || !canManageDocumentTemplates(caller, branchId)) return NextResponse.json({ error: 'Institution access is required.' }, { status: 403 });
  if (!GOOGLE_SPREADSHEET_ID.test(id)) return NextResponse.json({ error: 'Provide a valid Google spreadsheet link.' }, { status: 400 });
  try {
    const token = await getInstitutionalWorkbookToken(branchId, 'read');
    if (!token) return NextResponse.json({ error: cloudError }, { status: 409 });
    const file = await getDriveMetadata(token, id);
    const response = await fetchGoogleWorkbook(token, id);
    if (!response.ok) {
      const details = await response.clone().json().catch(() => null);
      const reason = `${details?.error?.message || ''} ${details?.error?.errors?.map((item: { reason?: string }) => item.reason).join(' ') || ''}`;
      if (/export.*(size|limit)|10\s?MB/i.test(reason)) return NextResponse.json({ error: 'Google Drive cannot export this spreadsheet because it exceeds the 10 MB export limit. Continue editing in Excel Workspace.' }, { status: 413 });
      return NextResponse.json({ error: cloudError }, { status: response.status === 403 ? 403 : 502 });
    }
    return new Response(await response.arrayBuffer(), {
      headers: { 'Content-Type': XLSX_MIME, 'Cache-Control': 'no-store', 'X-Google-Drive-Version': file.version, 'X-Google-File-Name': encodeURIComponent(file.name) },
    });
  } catch {
    return NextResponse.json({ error: cloudError }, { status: 502 });
  }
}

export async function HEAD(request: Request) {
  const caller = await getAdminRequestContext(request);
  const query = new URL(request.url).searchParams;
  const branchId = query.get('branchId') || '';
  const id = query.get('id') || '';
  if (!caller || !canManageDocumentTemplates(caller, branchId)) return new Response(null, { status: 403 });
  if (!GOOGLE_SPREADSHEET_ID.test(id)) return new Response(null, { status: 400 });
  try {
    const token = await getInstitutionalWorkbookToken(branchId, 'read');
    if (!token) return new Response(null, { status: 409 });
    const file = await getDriveMetadata(token, id);
    return new Response(null, { headers: { 'X-Google-Drive-Version': file.version, 'X-Google-File-Name': encodeURIComponent(file.name), 'Cache-Control': 'no-store' } });
  } catch {
    return new Response(null, { status: 502 });
  }
}

/** Update values and formulas in the selected native spreadsheet, keeping its ID and formatting. */
export async function PUT(request: Request) {
  const caller = await getAdminRequestContext(request);
  if (!caller) return NextResponse.json({ error: 'Sign in to Ledger.' }, { status: 401 });
  if (Number(request.headers.get('content-length')) > maxSize + 20_000) return NextResponse.json({ error: 'The Google Sheets workspace upload limit is 5 MB.' }, { status: 413 });
  const form = await request.formData().catch(() => null);
  const branchId = form?.get('branchId');
  const spreadsheetId = form?.get('spreadsheetId');
  const expectedVersion = form?.get('expectedVersion');
  const workbookFile = form?.get('workbook');
  if (typeof branchId !== 'string' || !canManageDocumentTemplates(caller, branchId)) return NextResponse.json({ error: 'Institution access is required.' }, { status: 403 });
  if (typeof spreadsheetId !== 'string' || !GOOGLE_SPREADSHEET_ID.test(spreadsheetId)) return NextResponse.json({ error: 'Select an existing Google spreadsheet to update.' }, { status: 400 });
  if (typeof expectedVersion !== 'string' || !/^\d+$/.test(expectedVersion)) return NextResponse.json({ error: 'Reload the existing spreadsheet before saving so concurrent changes can be checked.' }, { status: 409 });
  if (!(workbookFile instanceof File) || workbookFile.size < 4 || workbookFile.size > maxSize) return NextResponse.json({ error: 'Provide an XLSX workbook of up to 5 MB.' }, { status: 400 });
  const content = Buffer.from(await workbookFile.arrayBuffer());
  if (content.readUInt32LE(0) !== 0x04034b50) return NextResponse.json({ error: 'The workbook is not XLSX.' }, { status: 400 });
  let workbook: XLSX.WorkBook;
  try { workbook = XLSX.read(content, { type: 'buffer', cellFormula: true, cellDates: true }); }
  catch { return NextResponse.json({ error: 'The workbook could not be read.' }, { status: 400 }); }
  if (!workbook.SheetNames.length || workbook.SheetNames.length > 100) return NextResponse.json({ error: 'The workbook must contain between 1 and 100 worksheets.' }, { status: 400 });

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: cloudError }, { status: 503 });
  try {
    const token = await getInstitutionalWorkbookToken(branchId, 'write');
    if (!token) return NextResponse.json({ error: 'Connect one authorized Google account for this institution before editing a spreadsheet.' }, { status: 409 });
    const file = await getDriveMetadata(token, spreadsheetId);
    if (file.version !== expectedVersion) return NextResponse.json({ error: 'This spreadsheet changed after it was opened. Reload it, compare the changes, and save again.' }, { status: 409 });
    const spreadsheetResponse = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets(properties(title))`, {
      headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(15_000),
    });
    if (!spreadsheetResponse.ok) return NextResponse.json({ error: cloudError }, { status: spreadsheetResponse.status === 403 ? 403 : 502 });
    const existing = await spreadsheetResponse.json() as { sheets?: { properties?: { title?: string } }[] };
    const titles = new Set((existing.sheets || []).map((sheet) => sheet.properties?.title).filter((title): title is string => Boolean(title)));
    const updates: { range: string; majorDimension: 'ROWS'; values: unknown[][] }[] = [];
    for (const name of workbook.SheetNames) {
      if (!titles.has(name)) return NextResponse.json({ error: `The existing spreadsheet does not contain the worksheet “${name}”. Add worksheets in Google Sheets first, then retry.` }, { status: 409 });
      const sheet = workbook.Sheets[name];
      const range = sheet['!ref'];
      if (!range) { updates.push({ range: `'${name.replace(/'/g, "''")}'!A1`, majorDimension: 'ROWS', values: [['']] }); continue; }
      const decoded = XLSX.utils.decode_range(range);
      if (decoded.e.r >= 100_000 || decoded.e.c >= 18_278 || (decoded.e.r + 1) * (decoded.e.c + 1) > 250_000) return NextResponse.json({ error: `Worksheet “${name}” exceeds the 250,000-cell synchronization limit.` }, { status: 413 });
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '' });
      const values = rows.map((row, r) => row.map((value, c) => {
        const cell = sheet[XLSX.utils.encode_cell({ r, c })];
        return cell?.f ? `=${cell.f}` : value instanceof Date ? value.toISOString() : value ?? '';
      }));
      updates.push({ range: `'${name.replace(/'/g, "''")}'!${range}`, majorDimension: 'ROWS', values });
    }
    // The Sheets API applies a values batch as one request; the existing file ID,
    // formatting, protected ranges, and validation rules are preserved.
    const write = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: updates }), signal: AbortSignal.timeout(30_000),
    });
    if (!write.ok) return NextResponse.json({ error: cloudError }, { status: write.status === 403 ? 403 : 502 });
    // Clear old cells outside the newly written rectangle so shortened reports
    // do not leave stale rows behind. This runs only after the new values land.
    const trailing = workbook.SheetNames.flatMap((name) => {
      const range = workbook.Sheets[name]['!ref'] ? XLSX.utils.decode_range(workbook.Sheets[name]['!ref']!) : { e: { r: 0, c: 0 } };
      const title = `'${name.replace(/'/g, "''")}'`;
      const ranges = [`${title}!A${range.e.r + 2}:ZZZ`];
      if (range.e.c < 18_277) ranges.push(`${title}!${XLSX.utils.encode_col(range.e.c + 1)}1:ZZZ`);
      return ranges;
    });
    if (trailing.length) await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchClear`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ranges: trailing }), signal: AbortSignal.timeout(20_000),
    });
    await writeDocumentAudit(db, caller, branchId, 'sheets_updated', file.name || workbookFile.name, spreadsheetId);
    const updated = await getDriveMetadata(token, spreadsheetId);
    return NextResponse.json({ spreadsheetId, version: updated.version });
  } catch (error) {
    const conflict = error instanceof Error && error.message.includes('changed');
    return NextResponse.json({ error: error instanceof Error ? error.message : cloudError }, { status: conflict ? 409 : 502 });
  }
}
