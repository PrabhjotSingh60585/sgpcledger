import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { CURRENT_APP_VERSION, getReleaseCopy, RELEASE_CLOSING_QUOTE } from '@/lib/desktop-release-manifest';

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
        return NextResponse.json({ ...parsed, closingQuote: parsed.closingQuote || RELEASE_CLOSING_QUOTE }, {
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
        version: CURRENT_APP_VERSION,
        ...getReleaseCopy(),
        releaseDate: new Date().toISOString(),
        architect: 'Prabhjot Singh',
        credit: 'Developed by Prabhjot Singh',
        institution: 'Shiromani Gurdwara Parbandhak Committee',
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
