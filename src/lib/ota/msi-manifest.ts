/**
 * SGPC Ledger Desktop 6.0 — Exclusive Native MSI Manifest & Upgrade Policy Helpers
 */

import crypto from 'crypto';

export const SGPC_MSI_UPGRADE_CODE = 'E5B3A7D2-9C41-4F8B-A10E-510C9A2B3D77';

export type MsiReleaseChannel = 'stable' | 'testing';
export type MsiUpdatePolicy = 'auto' | 'notify-only' | 'manual-admin';

export interface MsiUpdateManifest {
  version: string;
  buildNumber?: string;
  platform: 'win32';
  architecture: 'x64';
  installerType: 'msi';
  channel: MsiReleaseChannel;
  mandatory: boolean;
  upgradeCode: string;
  fileName: string;
  downloadUrl: string;
  sha256: string;
  sha512?: string;
  sizeBytes?: number;
  releaseDate?: string;
  releaseNotes: string;
  minimumSupportedVersion: string;
  publisher?: string;
  signatureAlgorithm?: 'RSA-SHA256';
  manifestSignature?: string;
}

export function canonicalizeMsiManifest(manifest: Partial<MsiUpdateManifest>): string {
  return JSON.stringify({
    version: String(manifest.version || ''),
    platform: String(manifest.platform || 'win32'),
    architecture: String(manifest.architecture || 'x64'),
    installerType: String(manifest.installerType || 'msi'),
    channel: String(manifest.channel || 'stable'),
    mandatory: Boolean(manifest.mandatory),
    upgradeCode: String(manifest.upgradeCode || SGPC_MSI_UPGRADE_CODE).toUpperCase(),
    fileName: String(manifest.fileName || ''),
    downloadUrl: String(manifest.downloadUrl || ''),
    sha256: String(manifest.sha256 || '').toLowerCase(),
    minimumSupportedVersion: String(manifest.minimumSupportedVersion || '5.0.0'),
  });
}

export function signMsiManifest(manifest: Partial<MsiUpdateManifest>, privateKeyPem: string): string {
  const canonical = canonicalizeMsiManifest(manifest);
  return crypto.sign('sha256', Buffer.from(canonical, 'utf8'), privateKeyPem).toString('base64');
}

export function verifyMsiManifestSignature(manifest: Partial<MsiUpdateManifest>, publicKeyPem: string): boolean {
  if (!manifest?.manifestSignature || !publicKeyPem) return false;
  try {
    const canonical = canonicalizeMsiManifest(manifest);
    return crypto.verify(
      'sha256',
      Buffer.from(canonical, 'utf8'),
      publicKeyPem,
      Buffer.from(String(manifest.manifestSignature), 'base64')
    );
  } catch {
    return false;
  }
}

export function compareVersions(a: string, b: string): number {
  const pa = String(a || '0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function compareBuildNumbers(a: string, b: string): number {
  const parse = (value: string) => {
    const match = /^(\d{4})\.(\d{1,2})\.(\d{1,2})-D(\d+)$/i.exec(String(value || ''));
    return match ? match.slice(1).map(Number) : null;
  };
  const left = parse(a);
  const right = parse(b);
  if (!left || !right) return 0;
  for (let i = 0; i < left.length; i++) {
    if (left[i] > right[i]) return 1;
    if (left[i] < right[i]) return -1;
  }
  return 0;
}

export function compareMsiReleases(
  a: { version?: string; buildNumber?: string },
  b: { version?: string; buildNumber?: string }
): number {
  const versionOrder = compareVersions(String(a.version || '0.0.0'), String(b.version || '0.0.0'));
  if (versionOrder !== 0) return versionOrder;
  return compareBuildNumbers(String(a.buildNumber || ''), String(b.buildNumber || ''));
}

export function evaluateMsiUpgradeEligibility(params: {
  installedVersion: string;
  installedBuildNumber?: string;
  manifest: Partial<MsiUpdateManifest>;
  allowedChannel?: MsiReleaseChannel;
  policy?: MsiUpdatePolicy;
}): { eligible: boolean; reason: string } {
  const { installedVersion, installedBuildNumber = '', manifest, allowedChannel = 'stable', policy = 'auto' } = params;
  if (manifest.installerType !== 'msi') {
    return { eligible: false, reason: 'Non-MSI installer package rejected by Exclusive MSI policy.' };
  }
  if (manifest.platform && manifest.platform !== 'win32') {
    return { eligible: false, reason: 'Unsupported OS platform.' };
  }
  if (manifest.architecture && manifest.architecture !== 'x64') {
    return { eligible: false, reason: 'Unsupported CPU architecture.' };
  }
  if (manifest.upgradeCode && manifest.upgradeCode.toUpperCase() !== SGPC_MSI_UPGRADE_CODE) {
    return { eligible: false, reason: 'MSI UpgradeCode mismatch detected — possible duplicate or forged package.' };
  }
  if (allowedChannel === 'stable' && manifest.channel === 'testing') {
    return { eligible: false, reason: 'Testing channel release skipped on Stable channel.' };
  }
  const remoteVer = String(manifest.version || '0.0.0');
  const releaseOrder = compareMsiReleases(
    { version: remoteVer, buildNumber: String(manifest.buildNumber || '') },
    { version: installedVersion, buildNumber: installedBuildNumber }
  );
  if (releaseOrder <= 0) {
    return { eligible: false, reason: 'Downgrade or same-version installation blocked.' };
  }
  if (manifest.minimumSupportedVersion && compareVersions(installedVersion, manifest.minimumSupportedVersion) < 0) {
    return { eligible: false, reason: `Minimum supported version ${manifest.minimumSupportedVersion} required before auto-upgrade.` };
  }
  if (policy === 'manual-admin') {
    return { eligible: true, reason: 'Update available — manual administrator approval required.' };
  }
  return { eligible: true, reason: 'Eligible MSI upgrade.' };
}
