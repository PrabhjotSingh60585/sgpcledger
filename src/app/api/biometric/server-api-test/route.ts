import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { authorizeBiometricSetupRequest } from '@/lib/biometric-setup-auth';
import { normalizePunchDate, normalizePunchTime } from '@/lib/biometric-normalize';
import { POST as biometricSyncPost } from '../sync/route';

export const dynamic = 'force-dynamic';

function safeAdminDb() {
  try {
    return getAdminDb();
  } catch (err: unknown) {
    console.warn('[Server API Test] Admin DB init notice:', (err instanceof Error ? err.message : String(err)));
    return null;
  }
}

function resolveOrigin(req: Request): string {
  const forwardedHost = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const forwardedProto = req.headers.get('x-forwarded-proto') || 'https';
  if (forwardedHost) return `${forwardedProto}://${forwardedHost}`;
  try {
    return new URL(req.url).origin;
  } catch (_) {
    return 'http://localhost';
  }
}

/** The branch key the external sender would use, read server-side only. */
async function resolveBranchApiKey(branchId: string): Promise<string> {
  const db = safeAdminDb();
  if (db) {
    try {
      const snapshot = await db.collection('api_keys').where('branchId', '==', branchId).get();
      const active = snapshot.docs.find((doc: any) => doc.data()?.status === 'active' && doc.data()?.key);
      if (active) return String(active.data().key);

      const settingsDoc = await db.collection('system_settings').doc(`biometric_config_${branchId}`).get();
      if (settingsDoc.exists && settingsDoc.data()?.apiKey) {
        return String(settingsDoc.data()!.apiKey);
      }
    } catch (err: unknown) {
      console.warn('[Server API Test] Key lookup notice:', (err instanceof Error ? err.message : String(err)));
    }
  }
  return String(process.env.BIOMETRIC_API_KEY || '');
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({} as any));
    const authorization = await authorizeBiometricSetupRequest(req, body?.branchId);
    if (!authorization.authorized) return authorization.response;

    const branchId = authorization.branchId;
    if (!branchId || branchId === 'ALL') {
      return NextResponse.json({ success: false, error: 'Select one branch before sending a test punch.' }, { status: 400 });
    }

    const employeeCode = String(body?.employeeCode || '').trim();
    if (!employeeCode) {
      return NextResponse.json({ success: false, error: 'Choose a staff member (or enter an employee code) first.' }, { status: 400 });
    }

    const logDate = normalizePunchDate(String(body?.logDate || ''));
    const logTime = normalizePunchTime(String(body?.logTime || ''));
    if (!logDate || !logTime) {
      return NextResponse.json({ success: false, error: 'Enter a valid punch date and time.' }, { status: 400 });
    }

    const apiKey = await resolveBranchApiKey(branchId);
    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: 'This branch has no API key yet. Press "Generate Key" and try again.' },
        { status: 400 }
      );
    }

    // Reuse the exact ingestion route an external sender hits, with the branch
    // key attached, so a green result proves the real API path works.
    const syncRequest = new Request(`${resolveOrigin(req)}/api/biometric/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
      body: JSON.stringify({
        branchId,
        source: 'BROWSER_TEST',
        punches: [
          {
            EmployeeCode: employeeCode,
            LogDate: logDate,
            LogTime: logTime,
            Direction: String(body?.direction || 'In').trim() || 'In',
            DeviceId: 'BROWSER_TEST',
          },
        ],
      }),
    });

    const syncResponse = await biometricSyncPost(syncRequest);
    const result = await syncResponse.json().catch(() => null);

    if (!syncResponse.ok || !result?.success) {
      return NextResponse.json(
        {
          success: false,
          error: result?.error || 'The server API rejected the test punch.',
          hint: result?.hint,
          status: syncResponse.status,
        },
        { status: syncResponse.status === 200 ? 400 : syncResponse.status }
      );
    }

    if (!result.saved && !result.duplicates) {
      return NextResponse.json(
        {
          success: false,
          error: 'The API received the punch but could not use it. Check the employee code and the date/time format.',
          detail: result.message,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: result.saved
        ? `Accepted: 1 punch saved for ${employeeCode} at ${logDate} ${logTime}.`
        : `Accepted, but this exact punch already existed (${employeeCode} at ${logDate} ${logTime}), so nothing was duplicated.`,
      saved: result.saved || 0,
      duplicates: result.duplicates || 0,
      authenticatedVia: result.authenticatedVia || '',
      note: 'The in-app test calls the server API directly, so the optional IP allowlist is not evaluated for this request.',
    });
  } catch (error: unknown) {
    console.error('[Server API Test] Failed:', error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Could not send the test punch.' }, { status: 500 });
  }
}
