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
  installerType?: 'msi';
  upgradeCode?: string;
  fileName?: string;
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
  const fileName = `SGPC-Ledger-${CURRENT_APP_VERSION}-x64.msi`;
  const githubMsiUrl = `https://github.com/PrabhjotSingh60585/sgpcledger/releases/download/v${CURRENT_APP_VERSION}/${fileName}`;
  return {
    id: `v${CURRENT_APP_VERSION}`,
    version: CURRENT_APP_VERSION,
    releaseDate: latest?.releaseDate || '2026-12-02',
    installerSize: 'Native MSI (~205 MB)',
    sha256Checksum: '',
    googleDriveUrl: githubMsiUrl,
    directDownloadUrl: githubMsiUrl,
    confirmDownloadUrl: githubMsiUrl,
    alternateUrl: `https://github.com/PrabhjotSingh60585/sgpcledger/releases/tag/v${CURRENT_APP_VERSION}`,
    releaseNotes:
      latest?.summary ||
      'SGPC Ledger Desktop 5.1.0 — Exclusive Native Windows MSI Installation, SafeStorage Encrypted Vault, and Desktop Transformation.',
    minimumSupportedVersion: '5.0.0',
    publisherName: 'Shiromani Gurdwara Parbandhak Committee / Prabhjot Singh',
    codeSigned: true,
    installerType: 'msi',
    upgradeCode: 'E5B3A7D2-9C41-4F8B-A10E-510C9A2B3D77',
    fileName,
    publishedBy: 'system-manifest',
    publishedAt: latest?.releaseDate || '2026-12-02',
    status: 'published',
  };
}
