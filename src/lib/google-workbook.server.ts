import { getBranchGmailConnections, getValidAccessToken } from '@/lib/gmail/gmail-oauth-service';

const driveFileScope = 'https://www.googleapis.com/auth/drive.file';
const driveReadScope = 'https://www.googleapis.com/auth/drive.readonly';
const driveScope = 'https://www.googleapis.com/auth/drive';
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const SHEETS_MIME = 'application/vnd.google-apps.spreadsheet';
export const GOOGLE_SPREADSHEET_ID = /^[\w-]{10,160}$/;

export async function getInstitutionalWorkbookToken(branchId: string, permission: 'read' | 'write') {
  if (!branchId || ['global', 'all-branches'].includes(branchId)) return null;
  const connections = (await getBranchGmailConnections(branchId)).filter((connection) =>
    connection.branchId === branchId && connection.status === 'Connected' && connection.hasRefreshToken &&
    (connection.scopes || []).some((scope) => scope === driveFileScope || scope === driveScope ||
      (permission === 'read' && scope === driveReadScope)),
  );
  // Multiple eligible mailboxes require an explicit connection selection to
  // avoid accidentally uploading payroll to the wrong Google account.
  if (connections.length !== 1) return null;
  return (await getValidAccessToken(connections[0].id)).accessToken || null;
}

export async function fetchGoogleWorkbook(token: string, spreadsheetId: string) {
  const query = new URLSearchParams({ mimeType: XLSX_MIME });
  return fetch(`https://www.googleapis.com/drive/v3/files/${spreadsheetId}/export?${query}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store', signal: AbortSignal.timeout(25_000),
  });
}
