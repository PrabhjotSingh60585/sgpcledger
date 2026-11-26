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
        version: '2.6.0',
        releaseName: 'SGPC Ledger ERP v2.6 - Unified ERP, Interactive Salary Sheet & Direct Updater',
        releaseDate: new Date().toISOString(),
        architect: 'Prabhjot Singh',
        institution: 'Shiromani Gurdwara Parbandhak Committee',
        features: [
          'Direct ~80 MB SGPC Ledger Update.exe cloud self-updater delivery',
          'In-App Downloader & Multi-File Previewer (PDF, Images, Excel/CSV, Text/JSON/Logs)',
          'One-Page Interactive Attendance & Salary Glance Sheet with full earnings, deductions & group filter',
          'Direct-to-Branch Leave Management Desk with 4 institutional PDF/Excel reports',
          'Vendors, Contractors, Staff & Staff Advance tabs with Staff ID linking',
          'Merged Academic Enrichment & Services and Alumni Desk inside Academic Management',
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
