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
        version: '3.0.0',
        releaseName: 'SGPC Ledger ERP v3.0 - Budget 3.0, Grant 3.0 & Accounts Management Control',
        releaseDate: new Date().toISOString(),
        architect: 'Prabhjot Singh',
        institution: 'Shiromani Gurdwara Parbandhak Committee',
        features: [
          'Direct ~80 MB SGPC Ledger Update.exe cloud self-updater delivery (v3.0.0)',
          'Budget Management 3.0: 7-tab institutional control centre, Demand Engine & authoritative PDF preview',
          'Grant Management 3.0: Transaction-ID deduplicated engine, bank-verified inflows, Salary linkage & Official UC PDFs',
          '33 Budget & Grant reports registered in Central Unified Report Catalogue',
          'Upgraded Accounts Management UI and Central Audit Grant Oversight',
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
