import { NextRequest, NextResponse } from 'next/server';
import { parseGoogleSheetUrl, buildGoogleSheetCsvUrl } from '@/lib/google-sheets-salary';
import * as XLSX from 'xlsx';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { sheetUrl, sheetId: directSheetId, gid: directGid } = body;

    let targetSheetId = directSheetId;
    let targetGid = directGid || '0';

    if (sheetUrl) {
      const parsed = parseGoogleSheetUrl(sheetUrl);
      if (!parsed.sheetId) {
        return NextResponse.json(
          {
            success: false,
            error: 'Invalid Google Sheet URL. Please provide a valid Google Spreadsheet link.',
          },
          { status: 400 }
        );
      }
      targetSheetId = parsed.sheetId;
      if (parsed.gid) {
        targetGid = parsed.gid;
      }
    }

    if (!targetSheetId) {
      return NextResponse.json(
        {
          success: false,
          error: 'Missing Google Sheet ID or URL.',
        },
        { status: 400 }
      );
    }

    // Attempt 1: Fetch as CSV export from Google
    const csvUrl = buildGoogleSheetCsvUrl(targetSheetId, targetGid);
    console.log('[GoogleSheetSync] Fetching Google Sheet CSV from:', csvUrl);

    const response = await fetch(csvUrl, {
      method: 'GET',
      headers: {
        'User-Agent': 'SGPC-LedgerLink-ERP/2.0',
        'Accept': 'text/csv, text/plain, */*',
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      // Check if it was redirected to a Google login page (meaning private sheet)
      if (response.status === 401 || response.status === 403 || response.url.includes('ServiceLogin')) {
        return NextResponse.json(
          {
            success: false,
            error:
              'The Google Sheet is private or requires authentication. Please open the Google Sheet, click Share in the top right, and set General Access to "Anyone with the link can view".',
          },
          { status: 403 }
        );
      }

      return NextResponse.json(
        {
          success: false,
          error: `Google Sheets server returned HTTP ${response.status}: ${response.statusText}`,
        },
        { status: response.status }
      );
    }

    const csvText = await response.text();

    // Check if the response is HTML (e.g. login redirect page)
    if (csvText.trim().startsWith('<!DOCTYPE html') || csvText.includes('<html')) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Access restricted: The Google Sheet redirected to a sign-in page. Please share the Google Sheet as "Anyone with the link can view" to allow automatic synchronization.',
        },
        { status: 403 }
      );
    }

    // Parse CSV into structured rows using XLSX
    const workbook = XLSX.read(csvText, { type: 'string', cellDates: true });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      return NextResponse.json(
        { success: false, error: 'The retrieved Google Sheet contains no data tabs.' },
        { status: 400 }
      );
    }

    const worksheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

    return NextResponse.json({
      success: true,
      sheetId: targetSheetId,
      gid: targetGid,
      totalRows: rawRows.length,
      rawRows,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[GoogleSheetSync Error]:', err);
    return NextResponse.json(
      {
        success: false,
        error: err.message || 'An error occurred while fetching the Google Sheet.',
      },
      { status: 500 }
    );
  }
}
