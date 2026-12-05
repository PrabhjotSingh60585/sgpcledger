import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { CURRENT_APP_VERSION, CURRENT_BUILD_NUMBER } from '@/lib/desktop-release-manifest';
import { compareMsiReleases, SGPC_MSI_UPGRADE_CODE } from '@/lib/ota/msi-manifest';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const clientVersion = req.nextUrl.searchParams.get('version') || '1.0.0';
    const clientBuildNumber = req.nextUrl.searchParams.get('buildNumber') || '';
    const candidates = [
      path.join(process.cwd(), 'public', 'update-manifest.json'),
      path.join(process.cwd(), 'assets', 'update-manifest.json'),
      path.join(process.cwd(), 'public', 'version.json'),
    ];

    let manifest: any = null;
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        manifest = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        break;
      }
    }

    const latestVersion = String(manifest?.version || CURRENT_APP_VERSION);
    const latestBuildNumber = String(manifest?.buildNumber || CURRENT_BUILD_NUMBER);
    const updateAvailable = compareMsiReleases(
      { version: latestVersion, buildNumber: latestBuildNumber },
      { version: clientVersion, buildNumber: clientBuildNumber }
    ) > 0;
    const fileName = String(manifest?.fileName || `SGPC-Ledger-${latestVersion}-x64.msi`);

    return NextResponse.json(
      {
        updateAvailable,
        clientVersion,
        clientBuildNumber,
        latestVersion,
        latestBuildNumber,
        platform: 'win32',
        architecture: 'x64',
        installerType: 'msi',
        channel: manifest?.channel || 'stable',
        mandatory: Boolean(manifest?.mandatory),
        upgradeCode: manifest?.upgradeCode || SGPC_MSI_UPGRADE_CODE,
        fileName,
        downloadUrl:
          manifest?.downloadUrl ||
          `/api/ota/download?file=${encodeURIComponent(fileName)}`,
        releaseName: manifest?.releaseName || `SGPC Ledger Desktop ${latestVersion}`,
        releaseDate: manifest?.releaseDate || new Date().toISOString(),
        releaseNotes: manifest?.releaseNotes || '',
        sha256: manifest?.sha256 || null,
        sha512: manifest?.sha512 || null,
        sizeBytes: manifest?.sizeBytes || null,
        minimumSupportedVersion: manifest?.minimumSupportedVersion || '5.0.0',
        manifestSignature: manifest?.manifestSignature || null,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'MSI OTA check failed' }, { status: 500 });
  }
}
