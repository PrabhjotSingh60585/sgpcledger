/**
 * SGPC Ledger Desktop 4.1 — Distribution, Google Drive Normalizer & Integrity Helpers
 */

import { CURRENT_APP_VERSION, RELEASE_MANIFEST } from './desktop-release-manifest';

export interface DesktopReleaseRecord {
  id: string;
  version: string;
  releaseDate: string;
  installerSize: string;
  sha256Checksum: string;
  googleDriveUrl: string;
  directDownloadUrl: string;
  confirmDownloadUrl: string;
  alternateUrl: string;
  releaseNotes: string;
  minimumSupportedVersion: string;
  publisherName: string;
  codeSigned: boolean;
  publishedBy: string;
  publishedAt: string;
  status: 'published' | 'archived';
}

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  const url = String(rawUrl || '').trim();
  if (!url) return null;

  const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (fileMatch) return fileMatch[1];

  const idParam = url.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (idParam) return idParam[1];

  return null;
}

export function normalizeGoogleDriveLinks(rawUrl: string): {
  valid: boolean;
  fileId: string | null;
  googleDriveUrl: string;
  directDownloadUrl: string;
  confirmDownloadUrl: string;
  alternateUrl: string;
} {
  const trimmed = String(rawUrl || '').trim();
  const fileId = extractGoogleDriveFileId(trimmed);
  if (fileId) {
    return {
      valid: true,
      fileId,
      googleDriveUrl: trimmed,
      directDownloadUrl: `https://drive.google.com/uc?export=download&id=${fileId}`,
      confirmDownloadUrl: `https://drive.usercontent.google.com/download?id=${fileId}&export=download&confirm=t`,
      alternateUrl: `https://drive.google.com/file/d/${fileId}/view?usp=sharing`,
    };
  }
  const isHttps = /^https:\/\//i.test(trimmed);
  return {
    valid: isHttps,
    fileId: null,
    googleDriveUrl: trimmed,
    directDownloadUrl: trimmed,
    confirmDownloadUrl: trimmed,
    alternateUrl: trimmed,
  };
}

export function compareSemVer(a: string, b: string): number {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function getDefaultDesktopRelease(): DesktopReleaseRecord {
  const latest = RELEASE_MANIFEST[0];
  return {
    id: `v${CURRENT_APP_VERSION}`,
    version: CURRENT_APP_VERSION,
    releaseDate: latest?.releaseDate || '2026-12-01',
    installerSize: 'Pending Developer Upload',
    sha256Checksum: '',
    googleDriveUrl: '',
    directDownloadUrl: '',
    confirmDownloadUrl: '',
    alternateUrl: '',
    releaseNotes:
      latest?.summary ||
      'SGPC Ledger Desktop 4.1.0 — Action Toolbar, Split-Screen Workspaces, SGPC KeyGuide 4.1, and Examination Centre 5.0.',
    minimumSupportedVersion: '4.0.0',
    publisherName: 'Shiromani Gurdwara Parbandhak Committee / Prabhjot Singh',
    codeSigned: false,
    publishedBy: 'system-manifest',
    publishedAt: latest?.releaseDate || '2026-12-01',
    status: 'published',
  };
}
