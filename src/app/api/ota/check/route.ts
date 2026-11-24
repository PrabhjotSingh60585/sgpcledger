import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

function isNewerVersion(remote: string, local: string): boolean {
  const parse = (v: string) =>
    String(v || '0')
      .replace(/^v/i, '')
      .split('.')
      .map(n => parseInt(n, 10) || 0);
  const r = parse(remote);
  const l = parse(local);
  const len = Math.max(r.length, l.length);
  for (let i = 0; i < len; i++) {
    const a = r[i] || 0;
    const b = l[i] || 0;
    if (a > b) return true;
    if (a < b) return false;
  }
  return false;
}

export async function GET(req: NextRequest) {
  try {
    const clientVersion = req.nextUrl.searchParams.get('version') || '1.0.0';

    const candidates = [
      path.join(process.cwd(), 'version.json'),
      path.join(process.cwd(), 'public', 'version.json'),
    ];

    let manifest: any = null;
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        manifest = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        break;
      }
    }

    if (!manifest) {
      manifest = {
        version: '2.1.0',
        releaseName: 'SGPC Ledger ERP - Cloud OTA Delta Release',
        releaseDate: new Date().toISOString(),
        features: [
          'Offline-first Cash In Hand Desk & Daily Counter Settlement without server blocking',
          'Deferred Bank Sync: Bank deposits and Contra JVs post upon explicit confirmation',
          'Authentic Tally Transaction Sync for Fixed Assets (real purchase dates & acquisition costs)',
          'Enhanced Token-Aware Fuzzy Matching across Day Book, Chart of Accounts, and Journal Vouchers',
          'Dedicated OTA Server endpoints (/api/ota/version, /api/ota/files-manifest, /api/ota/check)',
          'Standalone lightweight OTA server utility for offline LAN distribution',
          'Dynamic budget PDF formatting and custom table style overrides',
        ],
        type: 'delta_patch',
        filesManifestUrl: '/api/ota/files-manifest',
        patchUrl: '/api/ota/download',
        manifestUrl: '/api/ota/version',
      };
    }

    const latestVersion = String(manifest.version || '1.0.7');
    const updateAvailable = isNewerVersion(latestVersion, clientVersion);

    return NextResponse.json(
      {
        updateAvailable,
        clientVersion,
        latestVersion,
        releaseName: manifest.releaseName || 'SGPC Ledger ERP Release',
        releaseDate: manifest.releaseDate || new Date().toISOString(),
        features: manifest.features || [],
        patchUrl: manifest.patchUrl || '/api/ota/download',
        filesManifestUrl: manifest.filesManifestUrl || '/api/ota/files-manifest',
        sha512: manifest.sha512 || null,
        sizeBytes: manifest.sizeBytes || null,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'OTA check failed' }, { status: 500 });
  }
}
