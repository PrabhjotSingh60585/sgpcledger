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
        version: '2.1.0',
        releaseName: 'SGPC Ledger ERP - Cloud OTA Delta Release',
        releaseDate: new Date().toISOString(),
        architect: 'Prabhjot Singh',
        institution: 'Shiromani Gurdwara Parbandhak Committee',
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
