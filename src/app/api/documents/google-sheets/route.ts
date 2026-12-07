import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  fetchGoogleWorkbook, getInstitutionalWorkbookToken, GOOGLE_SPREADSHEET_ID, SHEETS_MIME, XLSX_MIME,
} from '@/lib/google-workbook.server';
import { canManageDocumentTemplates, writeDocumentAudit } from '@/lib/server-document-workspace';

const maxSize = 5 * 1024 * 1024;
const cloudError = 'Google Sheets is unavailable. Check the institution’s Google connection and continue editing in Excel Workspace.';

export async function GET(request: Request) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  const caller = await getAdminRequestContext(request);
  const query = new URL(request.url).searchParams;
  const branchId = query.get('branchId') || '';
  const id = query.get('id') || '';
  if (!caller || !canManageDocumentTemplates(caller, branchId)) return NextResponse.json({ error: 'Institution access is required.' }, { status: 403 });
  if (!GOOGLE_SPREADSHEET_ID.test(id)) return NextResponse.json({ error: 'Provide a valid Google spreadsheet link.' }, { status: 400 });
  try {
    const token = await getInstitutionalWorkbookToken(branchId, 'read');
    if (!token) return NextResponse.json({ error: cloudError }, { status: 409 });
    const response = await fetchGoogleWorkbook(token, id);
    if (!response.ok) return NextResponse.json({ error: cloudError }, { status: response.status === 403 ? 403 : 502 });
    const workbook = await response.arrayBuffer();
    return new Response(workbook, { headers: { 'Content-Type': XLSX_MIME, 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: cloudError }, { status: 502 });
  }
}

export async function POST(request: Request) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  const caller = await getAdminRequestContext(request);
  if (!caller) return NextResponse.json({ error: 'Sign in to Ledger.' }, { status: 401 });
  if (Number(request.headers.get('content-length')) > maxSize + 16_384) {
    return NextResponse.json({ error: 'The Google Sheets workspace upload limit is 5 MB.' }, { status: 413 });
  }
  const form = await request.formData().catch(() => null);
  const branchId = form?.get('branchId');
  const workbook = form?.get('workbook');
  if (typeof branchId !== 'string' || !canManageDocumentTemplates(caller, branchId)) {
    return NextResponse.json({ error: 'Institution access is required.' }, { status: 403 });
  }
  if (!(workbook instanceof File) || workbook.size < 4 || workbook.size > maxSize) {
    return NextResponse.json({ error: 'Provide an XLSX workbook of up to 5 MB.' }, { status: 400 });
  }
  const content = Buffer.from(await workbook.arrayBuffer());
  if (content.readUInt32LE(0) !== 0x04034b50) return NextResponse.json({ error: 'The workbook is not XLSX.' }, { status: 400 });
  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: cloudError }, { status: 503 });
  const title = workbook.name.replace(/\.xlsx$/i, '').slice(0, 120) || 'Ledger Workbook';
  try {
    const token = await getInstitutionalWorkbookToken(branchId, 'write');
    if (!token) return NextResponse.json({ error: 'Connect one Google Drive account for this institution before uploading a workbook.' }, { status: 409 });
    await writeDocumentAudit(db, caller, branchId, 'sheets_export_requested', title);
    const boundary = randomUUID();
    const metadata = { name: title, mimeType: SHEETS_MIME };
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${XLSX_MIME}\r\n\r\n`),
      content, Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,mimeType', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
      body, signal: AbortSignal.timeout(30_000),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !GOOGLE_SPREADSHEET_ID.test(result?.id || '') || result?.mimeType !== SHEETS_MIME) {
      return NextResponse.json({ error: cloudError }, { status: response.status === 403 ? 403 : 502 });
    }
    return NextResponse.json({ spreadsheetId: result.id });
  } catch {
    return NextResponse.json({ error: cloudError }, { status: 502 });
  }
}
