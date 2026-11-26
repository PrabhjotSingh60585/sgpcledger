import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const candidates = [
      path.join(process.cwd(), 'version.json'),
      path.join(process.cwd(), 'public', 'version.json'),
      path.join(process.cwd(), '.next', 'standalone', 'version.json'),
    ];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        const raw = fs.readFileSync(candidate, 'utf8');
        const parsed = JSON.parse(raw);
        return NextResponse.json(parsed, {
          headers: {
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            'Access-Control-Allow-Origin': '*',
          },
        });
      }
    }

    // Default release metadata fallback
    return NextResponse.json(
      {
        version: '2.3.1',
        releaseName: 'SGPC Ledger ERP - Direct Updater EXE Release',
        releaseDate: new Date().toISOString(),
        architect: 'Prabhjot Singh',
        institution: 'Shiromani Gurdwara Parbandhak Committee',
        features: [
          'Direct ~80 MB SGPC Ledger Update.exe cloud self-updater delivery (replaces ZIP OTA download)',
          'In-App Downloader & Multi-File Previewer (PDF, Images, Excel/CSV, Text/JSON/Logs)',
          'Consolidated Single Online Biometric Pull Center (Desktop) with SDK_Php_Mongo command queue and live auto-refresh',
          'Strict Web App Offline-Only USB & File Importer mode while preserving offline queue sync',
          'Internal Auditor Control Centre with 15-Rule Engine, Objections Desk, and Central Governance',
        ],
        type: 'updater_exe',
        filesManifestUrl: 'https://www.sgpcledger.org/api/ota/files-manifest',
        updaterUrl: 'https://www.sgpcledger.org/assets/SGPC%20Ledger%20Update.exe',
        patchUrl: 'https://www.sgpcledger.org/assets/SGPC%20Ledger%20Update.exe',
        manifestUrl: 'https://www.sgpcledger.org/version.json',
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to read version manifest' }, { status: 500 });
  }
}
