import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { getValidAccessToken } from '@/lib/gmail/gmail-oauth-service';
import { google } from 'googleapis';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { uploadFileToDrive, ensureDriveFolder, APP_DRIVE_FOLDER } from '@/lib/google-drive';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const authContext = await getAdminRequestContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }
    const body = await request.json();
    const { connectionId, messageId, attachmentId, filename, mimeType, category, notes } = body;

    if (!connectionId || !messageId || !attachmentId || !filename) {
      return NextResponse.json(
        { success: false, error: 'connectionId, messageId, attachmentId and filename are required.' },
        { status: 400 }
      );
    }

    // 1. Verify institutional ownership of connectionId, then get access token for Gmail & Drive
    const adminDb = getAdminDb();
    const callerBranch = String(authContext.profile?.branchId || authContext.profile?.branchCode || '').trim().toLowerCase();
    const isCentralRole = ['superadmin', 'developer', 'admin', 'auditor', 'secretary_education', 'assistant_director'].includes(
      String(authContext.profile?.role || '').toLowerCase()
    );
    if (adminDb && callerBranch && !isCentralRole) {
      const connSnap = await adminDb.collection('gmail_connections').doc(String(connectionId)).get();
      const connBranch = String(connSnap.data()?.branchId || '').trim().toLowerCase();
      if (connBranch && connBranch !== callerBranch) {
        return NextResponse.json({ success: false, error: 'Cross-institution Gmail Drive access denied.' }, { status: 403 });
      }
    }
    const tokenRes = await getValidAccessToken(connectionId);
    if (!tokenRes.accessToken) {
      return NextResponse.json(
        { success: false, error: tokenRes.error || 'No valid access token available.' },
        { status: 401 }
      );
    }

    const accessToken = tokenRes.accessToken;

    // 2. Fetch the raw attachment binary from Gmail API
    const auth = new google.auth.OAuth2();
    auth.setCredentials({ access_token: accessToken });
    const gmail = google.gmail({ version: 'v1', auth });

    const attachRes = await gmail.users.messages.attachments.get({
      userId: 'me',
      messageId,
      id: attachmentId,
    });

    const base64Data = attachRes.data.data;
    if (!base64Data) {
      return NextResponse.json(
        { success: false, error: 'Empty attachment data returned by Gmail.' },
        { status: 404 }
      );
    }

    // Convert base64url to Buffer
    const buffer = Buffer.from(base64Data.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    const blob = new Blob([buffer], { type: mimeType || 'application/octet-stream' });

    // 3. Ensure Drive folder for communication archives exists
    const targetFolder = await ensureDriveFolder(accessToken, APP_DRIVE_FOLDER);

    // If a custom category is provided, store under that subfolder
    let folderId = targetFolder.id;
    if (category && category !== 'General') {
      const subFolder = await ensureDriveFolder(accessToken, `Communication - ${category}`, targetFolder.id);
      folderId = subFolder.id;
    }

    // 4. Upload file to Google Drive
    const driveFile = await uploadFileToDrive(accessToken, {
      file: blob,
      fileName: filename,
      folderId,
      mimeType: mimeType || 'application/octet-stream',
      description: notes ? `Category: ${category || 'General'} | Note: ${notes}` : `Category: ${category || 'General'}`,
    });

    return NextResponse.json({
      success: true,
      file: driveFile,
      message: `Attachment "${filename}" successfully saved to Google Drive.`,
    });
  } catch (err: any) {
    console.error('[API /api/gmail/attachment/save-drive POST] Error:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to save attachment to Google Drive.' },
      { status: 500 }
    );
  }
}
