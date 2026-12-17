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
        version: '3.2.0',
        releaseName: 'SGPC Ledger Desktop 3.2 — Professional Desktop ERP & Tally Live Sync 4.0',
        releaseDate: new Date().toISOString(),
        architect: 'Prabhjot Singh',
        credit: 'Developed by Prabhjot Singh',
        institution: 'Shiromani Gurdwara Parbandhak Committee',
        features: [
          'Concept C Navy & Gold Digital Accounting Ledger branding across Desktop EXE, Tray & Installer (v3.2.0)',
          '6-Scene Cinematic Startup Animation with real engine, security, and integration checks',
          'Exclusive Desktop Portal Launcher with all 9 institutional portals & external public website card',
          'Centralized Desktop Command Engine, animated Alt SGPC KeyGuide & contextual F1-F12 actions',
          'SGPC Gateway 3.0 with bilingual search, recent/favourite commands, registers & report discovery',
          'Native Tally Live Sync 4.0 over 127.0.0.1:9000 with master-first order and idempotent voucher push',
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
  } catch (error: unknown) {
    return NextResponse.json({ error: (error instanceof Error ? error.message : String(error)) || 'Failed to read version manifest' }, { status: 500 });
  }
}
