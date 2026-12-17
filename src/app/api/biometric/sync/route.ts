import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  authenticateBiometricRequest,
  buildBiometricAuthError,
  resolveBiometricBranchId,
} from '@/lib/biometric-auth';
import {
  ingestBiometricPunches,
  BiometricSourceConnectionType,
} from '@/lib/attendance-ingest';

export const dynamic = 'force-dynamic';

/**
 * Canonical Cloud Ingestion Gateway for Biometric Punches
 *
 * Used by:
 * - Web Application: Official RealTime Cloud Webhooks and Third-Party API integrations
 * - Desktop Application: Cloud Synchronization of local offline attendance queue
 *
 * Security: The branchId is cryptographically bound to the authenticated API key
 * and cannot be spoofed or overridden by request payloads.
 */
export async function POST(req: Request) {
  try {
    // 1. Authenticate request using configured API key or Firestore api_keys
    const auth = await authenticateBiometricRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json(buildBiometricAuthError(auth), {
        status: auth.reason === 'ip_not_allowed' ? 403 : 401,
      });
    }

    let db: any = null;
    try {
      db = getAdminDb();
    } catch (e: unknown) {
      console.warn('[Biometric Sync] Firestore init notice:', (e instanceof Error ? e.message : String(e)));
    }

    if (!db) {
      return NextResponse.json(
        { success: false, error: 'Attendance database unavailable; retry the batch.' },
        { status: 503 }
      );
    }

    // Security: Authenticated API key's branchId is mandatory and immutable
    const branchId = await resolveBiometricBranchId(auth.branchId, db);

    // 2. Parse Incoming JSON Payload
    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ success: false, error: 'Invalid JSON payload' }, { status: 400 });
    }

    let records: any[] = [];
    let sourceConnectionType: BiometricSourceConnectionType = 'online_api';

    if (Array.isArray(body)) {
      records = body;
    } else if (body && typeof body === 'object') {
      if (body.sourceConnectionType && typeof body.sourceConnectionType === 'string') {
        sourceConnectionType = body.sourceConnectionType as BiometricSourceConnectionType;
      } else if (body.source === 'DESKTOP_DIRECT' || body.source === 'desktop_sync') {
        sourceConnectionType = 'desktop_direct_tcp';
      } else if (body.source === 'REALTIME_FK_SERVER') {
        sourceConnectionType = 'cloud_fk';
      }

      const possibleKeys = ['data', 'Data', 'logs', 'Logs', 'records', 'Records', 'punches', 'Punches'];
      let found = false;
      for (const k of possibleKeys) {
        if (Array.isArray(body[k])) {
          records = body[k];
          found = true;
          break;
        }
      }
      if (!found) records = [body];
    }

    if (records.length > 2000) {
      return NextResponse.json(
        { success: false, error: 'Maximum 2000 punches per request. Send smaller batches.' },
        { status: 413 }
      );
    }

    if (records.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No records to process.',
        saved: 0,
        duplicates: 0,
        invalid: 0,
        total: 0,
        branchId,
      });
    }

    // 3. Delegate to centralized Attendance Ingestion Engine
    const result = await ingestBiometricPunches({
      branchId,
      punches: records,
      sourceConnectionType,
      db,
    });

    return NextResponse.json({
      success: result.success,
      message: result.message,
      saved: result.saved,
      duplicates: result.duplicates,
      invalid: result.invalid,
      total: result.total,
      branchId: result.branchId,
      affectedPeriods: result.affectedPeriods,
      authenticatedVia: auth.via,
    });
  } catch (error: unknown) {
    console.error('[Biometric Sync API Error]:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const branchId = searchParams.get('branchId') || undefined;
    const limit = Math.min(2000, Number(searchParams.get('limit')) || 500);

    let db: any = null;
    try {
      db = getAdminDb();
    } catch (_) {}

    let records: any[] = [];
    if (db) {
      if (branchId) {
        const bioDoc = await db.collection('biometricData').doc(branchId).get();
        if (bioDoc.exists && Array.isArray(bioDoc.data()?.data)) {
          records = bioDoc.data().data;
        }
      }
      if (records.length === 0) {
        let q: any = db.collection('attendance_logs');
        if (branchId) q = q.where('branchId', '==', branchId);
        const snap = await q.limit(limit).get();
        snap.forEach((d: any) => {
          const log = d.data();
          records.push({
            id: d.id,
            employeeCode: log.biometricId || log.employeeCode,
            biometricId: log.biometricId,
            employeeId: log.employeeId,
            logDate: log.punchTime?.substring(0, 10) || log.logDate,
            logTime: log.punchTime?.split('T')[1]?.substring(0, 8) || log.logTime,
            direction: log.punchType || log.direction || 'IN',
            source: log.source,
          });
        });
      }
    }

    return NextResponse.json({
      success: true,
      records,
      dataTable: records,
      count: records.length,
    });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, records: [], dataTable: [], error: (error instanceof Error ? error.message : String(error)) }, { status: 200 });
  }
}
