import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { parseGoogleSheetUrl } from '@/lib/google-sheets-salary';
import { getInstitutionalWorkbookToken, GOOGLE_SPREADSHEET_ID } from '@/lib/google-workbook.server';
import { canManageDocumentTemplates } from '@/lib/server-document-workspace';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(req);
  if (hosted) return hosted;
  const caller = await getAdminRequestContext(req);
  if (!caller) return NextResponse.json({ success: false, error: 'Sign in to Ledger.' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const branchId = body?.branchId;
  if (typeof branchId !== 'string' || !canManageDocumentTemplates(caller, branchId)) {
    return NextResponse.json({ success: false, error: 'Institution access is required.' }, { status: 403 });
  }
  const parsed = typeof body.sheetUrl === 'string' ? parseGoogleSheetUrl(body.sheetUrl) : null;
  const id = parsed?.sheetId || body.sheetId;
  const gid = parsed?.gid ?? body.gid;
  if (typeof id !== 'string' || !GOOGLE_SPREADSHEET_ID.test(id) || (gid != null && !/^\d{1,15}$/.test(String(gid)))) {
    return NextResponse.json({ success: false, error: 'Provide a valid Google spreadsheet link.' }, { status: 400 });
  }

  try {
    const token = await getInstitutionalWorkbookToken(branchId, 'read');
    if (!token) return NextResponse.json({ success: false, error: 'Connect one authorized Google account for this institution, or open a workbook in Ledger.' }, { status: 409 });
    const options = {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store' as const,
      signal: AbortSignal.timeout(20_000),
    };
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${id}`;
    const metadata = await fetch(`${url}?fields=sheets(properties(sheetId,title))`, options);
    if (!metadata.ok) throw new Error('Unable to read Google spreadsheet.');
    const { sheets } = await metadata.json();
    const tab = gid == null ? sheets?.[0] : sheets?.find((item: { properties: { sheetId: number } }) => String(item.properties.sheetId) === String(gid));
    if (typeof tab?.properties?.title !== 'string') {
      return NextResponse.json({ success: false, error: 'The selected sheet tab could not be found.' }, { status: 404 });
    }
    const title = tab.properties.title.replace(/'/g, "''");
    const range = encodeURIComponent(`'${title}'!A1:DX5000`);
    const values = await fetch(`${url}/values/${range}?valueRenderOption=UNFORMATTED_VALUE`, options);
    if (!values.ok) throw new Error('Unable to read Google spreadsheet values.');
    const results = (await values.json()).values as (string | number | boolean)[][] | undefined;
    const [headers, ...entries] = results || [];
    if (!headers) return NextResponse.json({ success: false, error: 'The selected tab is empty.' }, { status: 400 });
    const rows = entries.map((cells) => Object.fromEntries(headers.flatMap((header, index) =>
      header === '' ? [] : [[String(header), cells[index] ?? '']],
    )));
    return NextResponse.json({ success: true, sheetId: id, gid: String(tab.properties.sheetId), totalRows: rows.length, rawRows: rows, rows });
  } catch {
    return NextResponse.json({
      success: false,
      error: 'The institution’s Google connection could not read this sheet. Check its access or continue in Ledger’s Excel Workspace.',
    }, { status: 502 });
  }
}
