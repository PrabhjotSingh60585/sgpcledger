import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    version: '1.0.1',
    appName: 'SGPC Institutional Ledger ERP',
    developer: {
      name: 'Prabhjot Singh',
      role: 'Supreme System Architect & Super Administrator',
      institution: 'Shiromani Gurdwara Parbandhak Committee (SGPC)',
      division: 'SGPC IT & Digital Systems Architecture',
    },
    cloudUrl: 'https://www.sgpcledger.org',
    timestamp: new Date().toISOString(),
  });
}
