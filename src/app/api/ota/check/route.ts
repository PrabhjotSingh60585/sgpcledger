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
        version: '2.7.0',
        releaseName: 'SGPC Ledger ERP v2.7 - Unified Campus Services, Fee Reports & Admin Sync',
        releaseDate: new Date().toISOString(),
        features: [
          'Direct ~80 MB SGPC Ledger Update.exe cloud self-updater delivery (replaces ZIP OTA download)',
          '9 Fee Reconciliation Reports with Monthly Fee Balance & Cancelled Receipt Proof',
          'Campus & Student Services integrated inside Academic Management',
          'Vendor, Contractor, Staff & Staff Advance Tab Category Switcher with Staff matching',
          'Admin Branches & Approval Workflow Sync + Applied-Head Interactive Salary Sheet',
        ],
        type: 'updater_exe',
        filesManifestUrl: '/api/ota/files-manifest',
        updaterUrl: '/api/ota/download?file=SGPC%20Ledger%20Update.exe',
        patchUrl: '/api/ota/download?file=SGPC%20Ledger%20Update.exe',
        manifestUrl: '/api/ota/version',
      };
    }

    const latestVersion = String(manifest.version || '2.7.0');
    const updateAvailable = isNewerVersion(latestVersion, clientVersion);

    return NextResponse.json(
      {
        updateAvailable,
        clientVersion,
        latestVersion,
        releaseName: manifest.releaseName || 'SGPC Ledger ERP Release',
        releaseDate: manifest.releaseDate || new Date().toISOString(),
        features: manifest.features || [],
        updaterUrl: manifest.updaterUrl || manifest.patchUrl || '/api/ota/download?file=SGPC%20Ledger%20Update.exe',
        patchUrl: manifest.patchUrl || '/api/ota/download?file=SGPC%20Ledger%20Update.exe',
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
