import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    version: '3.2.0',
    appName: 'SGPC Ledger — Institutional Resource Planning',
    edition: 'Professional Desktop Edition',
    developer: {
      name: 'Prabhjot Singh',
      credit: 'Developed by Prabhjot Singh',
      institution: 'Shiromani Gurdwara Parbandhak Committee (SGPC)',
    },
    cloudUrl: 'https://www.sgpcledger.org',
    timestamp: new Date().toISOString(),
  });
}
