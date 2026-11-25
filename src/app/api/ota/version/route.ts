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
        version: '2.3.0',
        releaseName: 'SGPC Ledger ERP - Cloud OTA Delta Release',
        releaseDate: new Date().toISOString(),
        architect: 'Prabhjot Singh',
        institution: 'Shiromani Gurdwara Parbandhak Committee',
        features: [
          'Consolidated Single Online Biometric Pull Center (Desktop) with SDK_Php_Mongo command queue, full parameters, and live auto-refresh',
          'Strict Web App Offline-Only USB & File Importer mode while preserving offline queue sync',
          'Internal Auditor Control Centre with 15-Rule Engine, Objections Desk, and Central Governance',
          'Per-report tailored Fee Reports filters and unified reporting controls',
          'Upgraded SGPC Ledger Update.exe rapid updater with node/Electron lock cleanup and stale chunk pruning',
        ],
        type: 'delta_patch',
        filesManifestUrl: 'https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/main/files-manifest.json',
        patchUrl: 'https://github.com/PrabhjotSingh60585/sgpcledger/releases/latest/download/sgpc-ledger-ota-update.zip',
        manifestUrl: 'https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/main/version.json',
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
