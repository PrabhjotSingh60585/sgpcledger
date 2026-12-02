import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { CURRENT_APP_VERSION, CURRENT_BUILD_NUMBER, RELEASE_MANIFEST } from '@/lib/desktop-release-manifest';
import { SGPC_MSI_UPGRADE_CODE } from '@/lib/ota/msi-manifest';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const candidates = [
      path.join(process.cwd(), 'public', 'update-manifest.json'),
      path.join(process.cwd(), 'assets', 'update-manifest.json'),
      path.join(process.cwd(), 'public', 'version.json'),
    ];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        return NextResponse.json(
          {
            ...parsed,
            installerType: 'msi',
            architecture: parsed.architecture || 'x64',
            platform: parsed.platform || 'win32',
            upgradeCode: parsed.upgradeCode || SGPC_MSI_UPGRADE_CODE,
          },
          {
            headers: {
              'Cache-Control': 'no-store, no-cache, must-revalidate',
              'Access-Control-Allow-Origin': '*',
            },
          }
        );
      }
    }

    const fileName = `SGPC-Ledger-${CURRENT_APP_VERSION}-x64.msi`;
    return NextResponse.json(
      {
        version: CURRENT_APP_VERSION,
        buildNumber: CURRENT_BUILD_NUMBER,
        platform: 'win32',
        architecture: 'x64',
        installerType: 'msi',
        channel: 'stable',
        mandatory: false,
        upgradeCode: SGPC_MSI_UPGRADE_CODE,
        fileName,
        downloadUrl: `https://github.com/PrabhjotSingh60585/sgpcledger/releases/download/v${CURRENT_APP_VERSION}/${fileName}`,
        releaseDate: RELEASE_MANIFEST[0]?.releaseDate || new Date().toISOString().slice(0, 10),
        releaseNotes: RELEASE_MANIFEST[0]?.summary || '',
        minimumSupportedVersion: '5.0.0',
        manifestUrl: 'https://www.sgpcledger.org/update-manifest.json',
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to read MSI manifest' }, { status: 500 });
  }
}
