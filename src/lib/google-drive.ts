/**
 * Google Drive storage helpers.
 *
 * The app already connects a Google account (Gmail OAuth) for receipts, dispatch
 * and holiday-calendar sync, and that consent requests `drive.file` +
 * `drive.readonly`. These helpers reuse the same `gmailAccessToken`, so files are
 * stored in the institution's own Drive rather than a third-party bucket.
 */

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  iconLink?: string;
}

export interface DriveQuota {
  limit?: string;
  usage?: string;
  usageInDrive?: string;
}

export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
export const APP_DRIVE_FOLDER = 'SGPC Ledger';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

const authHeaders = (accessToken: string) => ({ Authorization: `Bearer ${accessToken}` });

const escapeQueryValue = (value: string) => value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

async function readDriveError(response: Response, fallback: string): Promise<Error> {
  let message = fallback;
  try {
    const body = await response.json();
    message = body?.error?.message || message;
  } catch {
    /* non-JSON error body */
  }
  if (response.status === 401) {
    return new Error('Google session expired. Reconnect your Gmail account to continue.');
  }
  if (response.status === 403) {
    return new Error(`${message} — Drive permission is missing. Reconnect the Gmail account and allow Drive access.`);
  }
  return new Error(message);
}

async function driveJson<T>(response: Response, fallback: string): Promise<T> {
  if (!response.ok) throw await readDriveError(response, fallback);
  return response.json() as Promise<T>;
}

export async function getDriveQuota(accessToken: string): Promise<DriveQuota> {
  const response = await fetch(`${DRIVE_API}/about?fields=storageQuota`, {
    headers: authHeaders(accessToken),
  });
  const data = await driveJson<{ storageQuota?: DriveQuota }>(response, 'Could not read Drive storage quota.');
  return data.storageQuota || {};
}

export async function findDriveFolder(
  accessToken: string,
  name: string = APP_DRIVE_FOLDER,
  parentId?: string
): Promise<DriveFile | null> {
  const clauses = [
    `name = '${escapeQueryValue(name)}'`,
    `mimeType = '${DRIVE_FOLDER_MIME}'`,
    'trashed = false',
  ];
  if (parentId) clauses.push(`'${parentId}' in parents`);

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    fields: 'files(id,name,mimeType,webViewLink)',
    pageSize: '5',
    spaces: 'drive',
  });
  const response = await fetch(`${DRIVE_API}/files?${params.toString()}`, {
    headers: authHeaders(accessToken),
  });
  const data = await driveJson<{ files?: DriveFile[] }>(response, 'Could not search Drive folders.');
  return data.files?.[0] || null;
}

/** Return the institution folder, creating it on first use. */
export async function ensureDriveFolder(
  accessToken: string,
  name: string = APP_DRIVE_FOLDER,
  parentId?: string
): Promise<DriveFile> {
  const existing = await findDriveFolder(accessToken, name, parentId);
  if (existing) return existing;

  const metadata: Record<string, unknown> = { name, mimeType: DRIVE_FOLDER_MIME };
  if (parentId) metadata.parents = [parentId];

  const response = await fetch(`${DRIVE_API}/files?fields=id,name,mimeType,webViewLink`, {
    method: 'POST',
    headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
    body: JSON.stringify(metadata),
  });
  return driveJson<DriveFile>(response, 'Could not create the Drive folder.');
}

export async function listDriveFiles(
  accessToken: string,
  folderId?: string,
  search?: string
): Promise<DriveFile[]> {
  const clauses = ['trashed = false', `mimeType != '${DRIVE_FOLDER_MIME}'`];
  if (folderId) clauses.push(`'${folderId}' in parents`);
  if (search?.trim()) clauses.push(`name contains '${escapeQueryValue(search.trim())}'`);

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '100',
  });
  const response = await fetch(`${DRIVE_API}/files?${params.toString()}`, {
    headers: authHeaders(accessToken),
  });
  const data = await driveJson<{ files?: DriveFile[] }>(response, 'Could not list Drive files.');
  return data.files || [];
}

/** Upload a file (PDF, spreadsheet, JSON backup, attachment…) into the app folder. */
export async function uploadFileToDrive(
  accessToken: string,
  options: { file: Blob; fileName: string; folderId?: string; mimeType?: string; description?: string }
): Promise<DriveFile> {
  const { file, fileName, folderId, description } = options;
  const mimeType = options.mimeType || file.type || 'application/octet-stream';

  const metadata: Record<string, unknown> = { name: fileName };
  if (folderId) metadata.parents = [folderId];
  if (description) metadata.description = description;

  const boundary = `sgpc_ledger_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const body = new Blob(
    [
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
      `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
      file,
      `\r\n--${boundary}--`,
    ],
    { type: `multipart/related; boundary=${boundary}` }
  );

  const params = new URLSearchParams({
    uploadType: 'multipart',
    fields: 'id,name,mimeType,size,modifiedTime,webViewLink,iconLink',
  });
  const response = await fetch(`${DRIVE_UPLOAD}/files?${params.toString()}`, {
    method: 'POST',
    headers: authHeaders(accessToken),
    body,
  });
  return driveJson<DriveFile>(response, `Could not upload ${fileName} to Google Drive.`);
}

export async function uploadJsonToDrive(
  accessToken: string,
  fileName: string,
  payload: unknown,
  folderId?: string
): Promise<DriveFile> {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  return uploadFileToDrive(accessToken, { file: blob, fileName, folderId, mimeType: 'application/json' });
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  const response = await fetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: authHeaders(accessToken),
  });
  if (!response.ok && response.status !== 404) {
    throw await readDriveError(response, 'Could not delete the Drive file.');
  }
}

export function formatDriveSize(bytes?: string | number): string {
  const value = Number(bytes || 0);
  if (!Number.isFinite(value) || value <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  return `${(value / Math.pow(1024, exponent)).toFixed(exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}

/** Readable name for a Drive activity entry, used in toasts and lists. */
export function describeDriveFile(file: DriveFile, email?: string | null): string {
  const owner = email ? ` (${email})` : '';
  return `${file.name}${owner}`;
}
