import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  authenticateBiometricRequest,
  buildBiometricAuthError,
  resolveBiometricBranchId,
} from '@/lib/biometric-auth';
import { authorizeBiometricPullRequest } from '@/lib/biometric-setup-auth';
import {
  ingestBiometricPunches,
  BiometricSourceConnectionType,
} from '@/lib/attendance-ingest';
import { extractDeviceIdentity } from '@/lib/biometric-device-identity';
import { recordBiometricWebhookDelivery } from '@/lib/biometric-webhook-log';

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
      await recordBiometricWebhookDelivery(auth.branchId || '', {
        httpStatus: auth.reason === 'ip_not_allowed' ? 403 : 401,
        success: false,
        reason: auth.reason,
        via: auth.via,
        clientIp: auth.clientIp,
      });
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
    const rawText = await req.text().catch(() => '');
    let body: any = null;
    try {
      body = rawText ? JSON.parse(rawText) : null;
    } catch (_) {
      body = null;
    }
    if (!body) {
      await recordBiometricWebhookDelivery(branchId, {
        httpStatus: 400,
        success: false,
        reason: 'invalid_json',
        via: auth.via,
        clientIp: auth.clientIp,
        sample: rawText.slice(0, 800),
      });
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

      const possibleKeys = ['data', 'Data', 'logs', 'Logs', 'records', 'Records', 'punches', 'Punches', 'attendance', 'Attendance'];
      let found = false;
      for (const k of possibleKeys) {
        if (Array.isArray(body[k])) {
          records = body[k];
          found = true;
          break;
        }
      }
      if (!found) {
        const singleObjectKeys = ['data', 'Data', 'record', 'Record', 'punch', 'Punch', 'log', 'Log', 'attendance', 'Attendance', 'payload', 'Payload'];
        for (const k of singleObjectKeys) {
          if (body[k] && typeof body[k] === 'object' && !Array.isArray(body[k])) {
            records = [body[k]];
            found = true;
            break;
          }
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

    const firstRecord = records[0];
    const recordKeys =
      firstRecord && typeof firstRecord === 'object' && !Array.isArray(firstRecord)
        ? Object.keys(firstRecord).slice(0, 40)
        : [];
    const sample = JSON.stringify(firstRecord ?? null).slice(0, 800);

    if (records.length === 0) {
      await recordBiometricWebhookDelivery(branchId, {
        httpStatus: 200,
        success: true,
        reason: 'no_records',
        via: auth.via,
        clientIp: auth.clientIp,
        sample: rawText.slice(0, 800),
      });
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

    // 3. Resolve optional verified envelope-level device identity (or single active branch device)
    let envelopeDeviceNo: string | undefined;
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      const envDevice = extractDeviceIdentity(body as Record<string, unknown>);
      envelopeDeviceNo =
        envDevice.serialNumber || envDevice.cloudDeviceId || envDevice.rawDeviceId || undefined;
    }
    if (!envelopeDeviceNo) {
      try {
        const devSnap = await db
          .collection('biometric_devices')
          .where('branchId', '==', branchId)
          .limit(5)
          .get();
        const activeDevices = devSnap.docs
          .map((d: any) => ({ id: d.id, ...(d.data() || {}) }))
          .filter((d: any) => !d.status || String(d.status).toLowerCase() === 'active');
        if (activeDevices.length === 1) {
          const single = activeDevices[0];
          const realId = String(single.serialNumber || single.cloudDeviceId || single.deviceId || '').trim();
          if (realId) envelopeDeviceNo = realId;
        }
      } catch {
        // Non-fatal: per-record device validation will still run strictly.
      }
    }

    // 4. Delegate to centralized Attendance Ingestion Engine
    const result = await ingestBiometricPunches({
      branchId,
      punches: records,
      sourceConnectionType,
      envelopeDeviceNo,
      db,
    });

    await recordBiometricWebhookDelivery(branchId, {
      httpStatus: 200,
      success: result.success,
      reason:
        result.saved > 0
          ? 'saved'
          : result.invalid > 0 && result.duplicates === 0
            ? 'invalid_records'
            : 'duplicates_or_unmapped',
      via: auth.via,
      clientIp: auth.clientIp,
      saved: result.saved,
      duplicates: result.duplicates,
      invalid: result.invalid,
      total: result.total,
      recordKeys,
      sample,
      invalidReasonCounts: result.invalidReasonCounts as Record<string, number> | undefined,
      invalidDetails: result.invalidDetails,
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
      invalidReasonCounts: result.invalidReasonCounts,
      invalidDetails: result.invalidDetails,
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
    const requestedBranchId = searchParams.get('branchId') || null;

    // Enforce authentication & branch isolation: accept either a branch-bound API key
    // OR an authorized signed-in attendance/payroll user.
    const apiKeyHeader = req.headers.get('x-api-key') || '';
    const authHeader = req.headers.get('authorization') || '';
    let branchId: string | undefined;

    if (apiKeyHeader || (authHeader.startsWith('Bearer ') && authHeader.length < 180)) {
      const apiAuth = await authenticateBiometricRequest(req);
      if (apiAuth.authenticated) {
        branchId = apiAuth.branchId || requestedBranchId || undefined;
      } else {
        const userAuth = await authorizeBiometricPullRequest(req, requestedBranchId);
        if (!userAuth.authorized) return userAuth.response;
        branchId = userAuth.branchId;
      }
    } else {
      const userAuth = await authorizeBiometricPullRequest(req, requestedBranchId);
      if (!userAuth.authorized) return userAuth.response;
      branchId = userAuth.branchId;
    }

    const fromDate = (searchParams.get('fromDate') || '').trim();
    const toDate = (searchParams.get('toDate') || '').trim();
    const employeeFilter = (searchParams.get('employeeId') || '').trim().toLowerCase();
    const deviceFilter = (searchParams.get('deviceId') || '').trim();
    const limit = Math.min(2000, Math.max(1, Number(searchParams.get('limit')) || 500));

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
        // Apply server-side date bounds when ISO dates are provided (best-effort; also filtered below for legacy formats)
        const snap = await q.limit(Math.max(limit, 1000)).get();
        snap.forEach((d: any) => {
          const log = d.data();
          const rawDev = String(log.serialNumber || log.deviceNo || log.deviceId || '').trim();
          const realDev = rawDev && rawDev.toLowerCase() !== 'biometric_device' ? rawDev : '';
          records.push({
            id: d.id,
            employeeCode: log.biometricId || log.employeeCode,
            biometricId: log.biometricId,
            employeeId: log.employeeId,
            employeeName: log.staffName || log.employeeName || '',
            logDate: log.punchTime?.substring(0, 10) || log.logDate || '',
            logTime: log.punchTime?.split('T')[1]?.substring(0, 8) || log.logTime || '',
            timestamp: log.punchTime || log.timestamp || '',
            direction: log.punchType || log.direction || 'IN',
            deviceId: realDev,
            deviceNo: realDev,
            serialNumber: String(log.serialNumber || '').trim() || realDev,
            source: log.source || 'cloud_api',
          });
        });
      }
    }

    // Collect distinct real device IDs discovered from provider records (never fabricate IDs)
    const discoveredSet = new Set<string>();
    for (const r of records) {
      const id = String(r.serialNumber || r.deviceId || r.deviceNo || '').trim();
      if (id && id.toLowerCase() !== 'biometric_device') discoveredSet.add(id);
    }

    // Apply server-side date, employee, and device filters before returning
    const filtered = records.filter((r) => {
      const d = String(r.logDate || r.timestamp || r.punchTime || '').slice(0, 10);
      if (fromDate && d && d < fromDate) return false;
      if (toDate && d && d > toDate) return false;
      if (deviceFilter && deviceFilter !== 'ALL') {
        const dev = String(r.serialNumber || r.deviceId || r.deviceNo || '').trim();
        if (dev !== deviceFilter) return false;
      }
      if (employeeFilter) {
        const hay = `${r.employeeId || ''} ${r.biometricId || ''} ${r.employeeCode || ''} ${r.employeeName || ''}`.toLowerCase();
        if (!hay.includes(employeeFilter)) return false;
      }
      return true;
    });

    const sorted = filtered
      .sort((a, b) =>
        `${b.logDate || ''} ${b.logTime || b.timestamp || ''}`.localeCompare(
          `${a.logDate || ''} ${a.logTime || a.timestamp || ''}`
        )
      )
      .slice(0, limit);

    return NextResponse.json({
      success: true,
      records: sorted,
      dataTable: sorted,
      count: sorted.length,
      totalUnfiltered: records.length,
      discoveredDevices: Array.from(discoveredSet).sort(),
      fromDate: fromDate || null,
      toDate: toDate || null,
      queriedAt: new Date().toISOString(),
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, records: [], dataTable: [], discoveredDevices: [], error: (error instanceof Error ? error.message : String(error)) },
      { status: 200 }
    );
  }
}
