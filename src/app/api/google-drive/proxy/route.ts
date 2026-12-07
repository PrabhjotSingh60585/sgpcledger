import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { getBranchGmailConnections, getValidAccessToken } from '@/lib/gmail/gmail-oauth-service';
import {
  APP_DRIVE_FOLDER,
  deleteDriveFile,
  ensureDriveFolder,
  getDriveQuota,
  listDriveFiles,
  uploadFileToDrive,
} from '@/lib/google-drive';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Server-side Google Drive & Sheets proxy.
 * Keeps OAuth bearer tokens strictly on the server, enforcing Firebase auth and branch scope.
 * Never falls back to global GMAIL_ACCESS_TOKEN.
 */
async function resolveScopedGoogleAuth(request: NextRequest): Promise<{
  ok: true;
  accessToken: string;
  email: string;
  source: string;
  branchId: string;
  userId: string;
} | { ok: false; status: number; error: string }> {
  const authContext = await getAdminRequestContext(request);
  if (!authContext) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }
  const userId = authContext.uid;
  const branchId = authContext.profile?.branchId || authContext.profile?.branchCode || '';
  if (!branchId) {
    return { ok: false, status: 400, error: 'Institutional branch scope is required.' };
  }

  const connections = await getBranchGmailConnections(branchId);
  for (const conn of connections) {
    if (conn.branchId !== branchId) continue;
    const tokenRes = await getValidAccessToken(conn.id);
    if (tokenRes.accessToken) {
      return {
        ok: true,
        accessToken: tokenRes.accessToken,
        email: conn.email,
        source: 'branch_connection',
        branchId,
        userId,
      };
    }
  }

  const adminDb = getAdminDb();
  if (adminDb && userId) {
    const userDoc = await adminDb.collection('users').doc(userId).get();
    if (userDoc.exists) {
      const data = userDoc.data();
      if (data?.gmailAccessToken) {
        return {
          ok: true,
          accessToken: String(data.gmailAccessToken),
          email: data.gmailEmail || authContext.authEmail || 'Connected Google Account',
          source: 'user_profile',
          branchId,
          userId,
        };
      }
    }
  }

  return { ok: false, status: 404, error: 'No active branch or user Google connection found.' };
}

export async function GET(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const scoped = await resolveScopedGoogleAuth(request);
    if (!scoped.ok) {
      return NextResponse.json({ success: false, connected: false, error: scoped.error }, { status: scoped.status });
    }

    const search = request.nextUrl.searchParams.get('search') || '';
    const folder = await ensureDriveFolder(scoped.accessToken, APP_DRIVE_FOLDER);
    const [files, quota] = await Promise.all([
      listDriveFiles(scoped.accessToken, folder.id, search),
      getDriveQuota(scoped.accessToken).catch(() => null),
    ]);

    return NextResponse.json({
      success: true,
      connected: true,
      email: scoped.email,
      source: scoped.source,
      folder,
      files,
      quota,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Google Drive list failed.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const scoped = await resolveScopedGoogleAuth(request);
    if (!scoped.ok) {
      return NextResponse.json({ success: false, error: scoped.error }, { status: scoped.status });
    }

    const contentType = request.headers.get('content-type') || '';
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const uploadedFiles: any[] = [];
      const folder = await ensureDriveFolder(scoped.accessToken, APP_DRIVE_FOLDER);
      for (const [, entry] of formData.entries()) {
        if (entry && typeof entry === 'object' && 'arrayBuffer' in entry) {
          const blob = entry as File;
          const res = await uploadFileToDrive(scoped.accessToken, {
            file: blob,
            fileName: blob.name || `upload-${Date.now()}`,
            folderId: folder.id,
          });
          uploadedFiles.push(res);
        }
      }
      return NextResponse.json({ success: true, folder, uploaded: uploadedFiles });
    }

    const body = await request.json();
    const action = String(body?.action || '');

    if (action === 'save-pdf-base64') {
      const fileName = String(body?.fileName || `SGPC-Document-${Date.now()}.pdf`).slice(0, 180);
      const fileBase64 = String(body?.fileBase64 || '');
      if (!fileBase64) {
        return NextResponse.json({ success: false, error: 'PDF payload required.' }, { status: 400 });
      }
      const folder = await ensureDriveFolder(scoped.accessToken, APP_DRIVE_FOLDER);
      const buffer = Buffer.from(fileBase64, 'base64');
      const blob = new Blob([buffer], { type: 'application/pdf' });
      const created = await uploadFileToDrive(scoped.accessToken, {
        file: blob,
        fileName,
        folderId: folder.id,
        mimeType: 'application/pdf',
      });
      return NextResponse.json({ success: true, fileId: created.id, webViewLink: created.webViewLink });
    }

    if (action === 'export-sheets') {
      const title = String(body?.title || `SGPC Export ${new Date().toISOString().slice(0, 10)}`);
      const headers: string[] = Array.isArray(body?.headers) ? body.headers.map(String) : [];
      const rows: string[][] = Array.isArray(body?.rows) ? body.rows : [];
      const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${scoped.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          properties: { title },
          sheets: [{ properties: { title: 'Approved Salary' } }],
        }),
      });
      if (!createRes.ok) {
        const errText = await createRes.text();
        return NextResponse.json({ success: false, error: `Google Sheets error: ${errText}` }, { status: createRes.status });
      }
      const sheetData = await createRes.json();
      const spreadsheetId = sheetData.spreadsheetId;
      const values = headers.length > 0 ? [headers, ...rows] : rows;
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/Approved%20Salary!A1:append?valueInputOption=USER_ENTERED`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${scoped.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values }),
        }
      );
      return NextResponse.json({
        success: true,
        spreadsheetId,
        spreadsheetUrl: sheetData.spreadsheetUrl,
      });
    }

    return NextResponse.json({ success: false, error: 'Unsupported proxy action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Google Drive proxy error.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const scoped = await resolveScopedGoogleAuth(request);
    if (!scoped.ok) {
      return NextResponse.json({ success: false, error: scoped.error }, { status: scoped.status });
    }
    const fileId = request.nextUrl.searchParams.get('fileId') || '';
    if (!fileId) {
      return NextResponse.json({ success: false, error: 'fileId is required.' }, { status: 400 });
    }
    await deleteDriveFile(scoped.accessToken, fileId);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Could not delete Drive file.' },
      { status: 500 }
    );
  }
}
