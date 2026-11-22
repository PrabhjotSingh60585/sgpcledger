import { POST as handleBiometricSync, GET as handleBiometricGet } from '@/app/api/biometric/sync/route';

export const dynamic = 'force-dynamic';

/**
 * Legacy Webhook Bridge for /api/attendance/biometric/sync
 * Delegates directly to the canonical biometric sync route with unified authentication
 * and centralized attendance ingestion.
 */
export async function POST(req: Request) {
  return handleBiometricSync(req);
}

export async function GET(req: Request) {
  return handleBiometricGet(req);
}
