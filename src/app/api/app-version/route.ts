import { NextResponse } from 'next/server';
import {
  CURRENT_APP_VERSION,
  CURRENT_BUILD_NUMBER,
  PRODUCT_EDITION,
  PRODUCT_SUBTITLE,
  PRODUCT_TITLE,
} from '@/lib/desktop-release-manifest';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    version: CURRENT_APP_VERSION,
    buildNumber: CURRENT_BUILD_NUMBER,
    appName: `${PRODUCT_TITLE} — ${PRODUCT_SUBTITLE}`,
    edition: PRODUCT_EDITION,
    developer: {
      name: 'Prabhjot Singh',
      credit: 'Developed by Prabhjot Singh',
      institution: 'Shiromani Gurdwara Parbandhak Committee (SGPC)',
    },
    cloudUrl: 'https://www.sgpcledger.org',
    timestamp: new Date().toISOString(),
  });
}
