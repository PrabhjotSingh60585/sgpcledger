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
        version: '3.2.0',
        releaseName: 'SGPC Ledger Desktop 3.2 — Professional Desktop ERP & Tally Live Sync 4.0',
        releaseDate: new Date().toISOString(),
        features: [
          'Concept C Navy & Gold Digital Accounting Ledger branding across Desktop EXE, Tray & Installer (v3.2.0)',
          '6-Scene Cinematic Startup Animation & Exclusive 9-Portal Desktop Launcher',
          'Centralized Desktop Command Engine, animated Alt KeyGuide, F1-F12 & SGPC Gateway 3.0',
          'Native Tally Live Sync 4.0, System Tray, Cloud Sync Centre & Multi-Window Support',
        ],
        type: 'updater_exe',
        filesManifestUrl: '/api/ota/files-manifest',
        updaterUrl: '/api/ota/download?file=SGPC%20Ledger%20Update.exe',
        patchUrl: '/api/ota/download?file=SGPC%20Ledger%20Update.exe',
        manifestUrl: '/api/ota/version',
      };
    }

    const latestVersion = String(manifest.version || '3.2.0');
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
  } catch (error: unknown) {
    return NextResponse.json({ error: (error instanceof Error ? error.message : String(error)) || 'OTA check failed' }, { status: 500 });
  }
}
