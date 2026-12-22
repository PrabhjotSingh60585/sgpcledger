import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { authorizeBiometricSetupRequest } from '@/lib/biometric-setup-auth';
import { authenticateBiometricRequest, buildBiometricAuthError } from '@/lib/biometric-auth';
import {
  evaluateCloudBiometricDiagnostics,
  DEPRECATED_BIOMETRIC_METHODS,
} from '@/lib/biometric-cloud-diagnostics';

export const dynamic = 'force-dynamic';

/**
 * Unified Cloud Biometric API Diagnostics Endpoint (Stable 1.0)
 *
 * Legacy direct LAN TCP/IP (ZKLib) and MySQL/XAMPP probes have been removed
 * in favor of the single authenticated Cloud API architecture (`/api/biometric/sync`).
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const requestedBranchId = searchParams.get('branchId') || '';
    const authorization = await authorizeBiometricSetupRequest(req, requestedBranchId || null);
    if (!authorization.authorized) return authorization.response;

    const branchId = requestedBranchId.trim();
    let firestoreOk = false;
    let firebaseStatus = 'Unknown';
    let firebaseDetails = '';
    let hasApiKey = Boolean(process.env.BIOMETRIC_API_KEY?.trim());
    let lastDeliveryAt: string | null = null;
    let lastDeliverySuccess: boolean | undefined;
    let lastRecordTimestamp: string | null = null;
    let recordsReceived = 0;
    let recordsSaved = 0;
    let recordsDuplicated = 0;
    let recordsRejected = 0;

    try {
      const db = getAdminDb();
      if (db) {
        const testSnapshot = await db.collection('attendance_logs').limit(1).get();
        firestoreOk = true;
        firebaseStatus = 'Connected';
        firebaseDetails = `Firestore attendance store healthy (${testSnapshot.size} sample record(s) found).`;

        if (branchId) {
          const keySnap = await db
            .collection('api_keys')
            .where('branchId', '==', branchId)
            .where('active', '==', true)
            .limit(1)
            .get()
            .catch(() => null);
          if (keySnap && !keySnap.empty) hasApiKey = true;

          const logSnap = await db
            .collection('biometric_webhook_logs')
            .where('branchId', '==', branchId)
            .orderBy('createdAt', 'desc')
            .limit(1)
            .get()
            .catch(() => null);

          if (logSnap && !logSnap.empty) {
            const latest = logSnap.docs[0].data() || {};
            lastDeliveryAt = String(latest.createdAt || latest.timestamp || '') || null;
            lastDeliverySuccess = Boolean(latest.success);
            recordsReceived = Number(latest.received ?? latest.count ?? 0);
            recordsSaved = Number(latest.saved ?? latest.inserted ?? 0);
            recordsDuplicated = Number(latest.duplicates ?? latest.duplicated ?? 0);
            recordsRejected = Number(latest.rejected ?? latest.invalid ?? 0);
          }

          const latestPunchSnap = await db
            .collection('attendance_logs')
            .where('branchId', '==', branchId)
            .orderBy('timestamp', 'desc')
            .limit(1)
            .get()
            .catch(() => null);

          if (latestPunchSnap && !latestPunchSnap.empty) {
            const punch = latestPunchSnap.docs[0].data() || {};
            lastRecordTimestamp = String(punch.timestamp || punch.punchTime || '') || null;
          }
        }
      } else {
        firebaseStatus = 'Not Initialized';
        firebaseDetails = 'Firebase Admin DB could not be initialized.';
      }
    } catch (e: unknown) {
      firebaseStatus = 'Connection Failed';
      firebaseDetails = (e instanceof Error ? e.message : String(e)) || 'Could not connect to Firestore.';
    }

    const diagnostics = evaluateCloudBiometricDiagnostics({
      firestoreOk,
      hasApiKey,
      branchId,
      lastDeliveryAt,
      lastDeliverySuccess,
      lastRecordTimestamp,
      recordsReceived,
      recordsSaved,
      recordsDuplicated,
      recordsRejected,
      documentedPullEndpointConfigured: Boolean(process.env.REALTIME_CLOUD_PULL_URL?.trim()),
    });

    return NextResponse.json({
      ok: diagnostics.status === 'connected' || diagnostics.status === 'awaiting_first_sync',
      cloudApi: diagnostics,
      canonicalEndpoint: '/api/biometric/sync',
      firestore: { status: firebaseStatus, details: firebaseDetails },
      legacy: {
        mysql: { status: 'Deprecated', details: 'Removed from active Cloud API architecture.' },
        zklib: { status: 'Deprecated', details: 'Direct LAN TCP/IP polling removed from active Cloud API architecture.' },
        deprecatedMethods: DEPRECATED_BIOMETRIC_METHODS,
      },
      checkedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Diagnostics failed' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await authenticateBiometricRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json(buildBiometricAuthError(auth), {
      status: auth.reason === 'ip_not_allowed' ? 403 : 401,
    });
  }
  return NextResponse.json({
    ok: true,
    authenticated: true,
    branchId: auth.branchId,
    via: auth.via,
    canonicalEndpoint: '/api/biometric/sync',
    message: 'Cloud API credentials verified. POST attendance batches to /api/biometric/sync.',
  });
}
