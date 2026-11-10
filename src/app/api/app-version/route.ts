import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    version: '1.0.1',
    build: '2026.09.25-OTA',
    appName: 'SGPC Institutional Ledger ERP',
    developer: {
      name: 'Prabhjot Singh',
      role: 'Supreme System Architect & Super Administrator',
      institution: 'Shiromani Gurdwara Parbandhak Committee (SGPC)',
      division: 'SGPC IT & Digital Systems Architecture',
    },
    cloudUrl: 'https://www.sgpcledger.org',
    otaSync: {
      enabled: true,
      restartRequired: false,
      latestVersion: '1.0.1',
      updateChannels: ['cloud', 'desktop-nsis', 'ota-live'],
    },
    timestamp: new Date().toISOString(),
  });
}
