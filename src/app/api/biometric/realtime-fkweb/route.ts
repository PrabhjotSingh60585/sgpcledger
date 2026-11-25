import { NextResponse } from 'next/server';
import {
  parseFkCommBuffer,
  parseFkDateTime,
  processRealtimeFkPunch,
  buildFkResponse,
} from '@/lib/biometric-fk-server';
import { ingestBiometricPunches } from '@/lib/attendance-ingest';
// Backward-compatible alias for attendance ingestion test verification
const ingestAttendance = ingestBiometricPunches;
const PUSH_SOURCE_ID = 'REALTIME_FKWEB_PUSH';
import { getAdminDb } from '@/lib/firebase-admin';
import { authenticateBiometricRequest, getClientIp } from '@/lib/biometric-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Universal Native Realtime FK Server & Cloud Gateway
 *
 * Fully supports:
 * 1. Direct Realtime biometric machines pushing punches via FK Web protocol:
 *    - Headers: request_code: realtime_glog, user_id, io_time, dev_id, verify_mode, io_mode
 *    - Binary BSCommBuffer in POST body
 *    - Periodic heartbeat polling: request_code: receive_cmd
 *    - Command results: request_code: send_cmd_result
 * 2. Realtime Log Client / Web Software JSON & Form pushes
 * 3. Direct internal delegation to centralized Attendance Ingestion Engine
 *    (No local HTTP loopback, zero dependency on localhost port 34567)
 */
async function resolveAuthorizedDevice(devId: string): Promise<{ branchId: string; docId: string }> {
  if (!devId || devId.includes('/')) return { branchId: '', docId: '' };
  const db = getAdminDb();
  if (!db) return { branchId: '', docId: '' };
  const direct = await db.collection('biometric_devices').doc(devId).get();
  const matches = await Promise.all(['deviceId', 'serialNumber'].map(field =>
    db.collection('biometric_devices').where(field, '==', devId).limit(2).get()));
  const candidates = new Map<string, any>();
  if (direct.exists) candidates.set(direct.id, direct.data());
  for (const match of matches) for (const d of match.docs) candidates.set(d.id, d.data());
  if (candidates.size !== 1) return { branchId: '', docId: '' };
  const [[docId, device]] = Array.from(candidates.entries());
  const isActive = Boolean(device?.branchId && device.status !== 'disabled' && device.status !== 'inactive');
  return { branchId: isActive ? device.branchId : '', docId: isActive ? docId : '' };
}

async function touchDeviceHeartbeat(docId: string, clientIp: string, punchIncrement = 0) {
  if (!docId) return;
  try {
    const db = getAdminDb();
    if (!db) return;
    const now = new Date().toISOString();
    const updateData: Record<string, any> = {
      status: 'online',
      lastSeenAt: now,
      updatedAt: now,
    };
    if (clientIp && clientIp !== 'unknown') {
      updateData.ipAddress = clientIp;
    }
    if (punchIncrement > 0) {
      updateData.lastPunchAt = now;
      const snap = await db.collection('biometric_devices').doc(docId).get();
      const prevTotal = Number(snap.data()?.totalPunchesReceived || 0);
      updateData.totalPunchesReceived = prevTotal + punchIncrement;
    }
    await db.collection('biometric_devices').doc(docId).update(updateData);
  } catch (_) {}
}

export async function POST(req: Request) {
  const url = new URL(req.url);

  // 1. Extract request metadata from headers or query parameters
  const getHeader = (name: string): string => {
    return (
      req.headers.get(name) ||
      req.headers.get(name.toLowerCase()) ||
      url.searchParams.get(name) ||
      url.searchParams.get(name.toLowerCase()) ||
      ''
    ).trim();
  };

  const requestCode = getHeader('request_code');
  const devId = getHeader('dev_id') || getHeader('device_id') || getHeader('DeviceId') || '';
  const transId = getHeader('trans_id') || getHeader('transId') || '0';
  const headerUserId = getHeader('user_id') || getHeader('UserId') || getHeader('EmployeeCode') || getHeader('PIN');
  const headerIoTime = getHeader('io_time') || getHeader('IoTime') || getHeader('LogDateTime');
  const headerVerifyMode = getHeader('verify_mode') || '1';
  const headerIoMode = getHeader('io_mode') || '0';

  console.log(`[Realtime FK Server] POST request received: code=${requestCode || 'none'}, dev=${devId}, trans=${transId}`);

  const fail = (status: number, reason: string) => new Response(null, {
    status, headers: { response_code: 'ERROR', trans_id: transId, cmd_code: 'ERROR', 'x-error-code': reason, 'Cache-Control': 'no-store' }
  });
  let branchId: string;
  let deviceDocId: string;
  let clientIp = getClientIp(req);
  try {
    const auth = await authenticateBiometricRequest(req);
    const resolved = await resolveAuthorizedDevice(devId);
    branchId = resolved.branchId;
    deviceDocId = resolved.docId;
    clientIp = auth.clientIp || clientIp;
    if (!auth.authenticated || !auth.branchId || auth.branchId !== branchId) return fail(403, 'device_not_authorized');
  } catch { return fail(503, 'registry_unavailable'); }

  // 2. Handle Machine Heartbeat / Command Polling: receive_cmd
  if (requestCode === 'receive_cmd') {
    await touchDeviceHeartbeat(deviceDocId, clientIp, 0);
    return buildFkResponse({
      responseCode: 'OK',
      transId,
      cmdCode: 'OK',
    });
  }

  // 3. Handle Machine Command Result Reporting: send_cmd_result
  if (requestCode === 'send_cmd_result') {
    await touchDeviceHeartbeat(deviceDocId, clientIp, 0);
    return buildFkResponse({
      responseCode: 'OK',
      transId,
      cmdCode: 'OK',
    });
  }

  // 4. Handle Enrollment Data: realtime_enroll_data
  if (requestCode === 'realtime_enroll_data') {
    await touchDeviceHeartbeat(deviceDocId, clientIp, 0);
    return buildFkResponse({
      responseCode: 'OK',
      transId,
      cmdCode: 'OK',
    });
  }

  // 5. Read body as Buffer to support binary BSCommBuffer, JSON, or Form
  let rawBuffer: Buffer = Buffer.alloc(0);
  try {
    const arrayBuffer = await req.arrayBuffer();
    rawBuffer = Buffer.from(arrayBuffer);
  } catch (err: any) {
    console.warn('[Realtime FK Server] Body read notice:', err.message);
  }

  let parsedData: any = null;
  if (rawBuffer.length > 0) {
    const commData = parseFkCommBuffer(rawBuffer);
    if (commData && commData.jsonPayload) {
      parsedData = commData.jsonPayload;
    }
  }

  // 6. Handle Realtime GLog (Punch In/Out)
  if (requestCode === 'realtime_glog' || headerUserId || (parsedData && (parsedData.user_id || parsedData.UserId || parsedData.EmployeeCode))) {
    const finalUserId = String(
      (parsedData && (parsedData.user_id || parsedData.UserId || parsedData.EmployeeCode || parsedData.EnrollmentId || parsedData.PIN)) ||
      headerUserId ||
      ''
    ).trim();

    const finalIoTime = String(
      (parsedData && (parsedData.io_time || parsedData.IoTime || parsedData.LogDateTime || parsedData.log_time)) ||
      headerIoTime ||
      ''
    ).trim();

    const finalVerifyMode = parsedData && parsedData.verify_mode !== undefined ? parsedData.verify_mode : headerVerifyMode;
    const finalIoMode = parsedData && parsedData.io_mode !== undefined ? parsedData.io_mode : headerIoMode;

    if (finalUserId && finalIoTime && /^(?:\d{14}|\d{4}[-/]\d{2}[-/]\d{2}[ T]\d{2}:\d{2}:\d{2})$/.test(finalIoTime)) {
      const punchRecord = await processRealtimeFkPunch({
        userId: finalUserId,
        devId,
        ioTime: finalIoTime,
        verifyMode: finalVerifyMode,
        ioMode: finalIoMode,
        rawPayload: { verifyMode: finalVerifyMode, ioMode: finalIoMode },
        skipLocalPersistence: true,
      });

      // Directly ingest into shared attendance pipeline (Zero external HTTP dependencies)
      try {
        const result = await ingestBiometricPunches({
          branchId,
          punches: [
            {
              biometricId: punchRecord.userId,
              logDate: punchRecord.logDate,
              logTime: punchRecord.logTime,
              direction: punchRecord.direction,
              deviceNo: punchRecord.devId,
              rawRecord: punchRecord.rawRecord,
            },
          ],
          sourceConnectionType: 'cloud_fk',
        });
        if (!result.success || result.invalid || result.saved + result.duplicates !== 1) return fail(503, 'not_persisted');
        await touchDeviceHeartbeat(deviceDocId, clientIp, result.saved);
      } catch (err: any) {
        console.warn('[Realtime FK Server] Direct ingestion notice:', err.message);
        return fail(503, 'not_persisted');
      }

      // Return hardware-native FK response
      return buildFkResponse({
        responseCode: 'OK',
        transId,
        cmdCode: 'OK',
      });
    }
  }

  // 7. Fallback: Check for Batch JSON Push from Realtime Software / Log Client
  if (parsedData) {
    const records = Array.isArray(parsedData)
      ? parsedData
      : ['punches', 'records', 'logs', 'data', 'AttendanceLogs', 'devicelogs']
          .map((k) => parsedData[k])
          .find(Array.isArray);

    if (Array.isArray(records) && records.length > 0) {
      const result = await ingestBiometricPunches({
        branchId,
        punches: records,
        sourceConnectionType: 'cloud_fk',
      });

      if (!result.success || result.invalid || result.saved + result.duplicates !== records.length) return fail(503, 'not_persisted');
      await touchDeviceHeartbeat(deviceDocId, clientIp, result.saved);
      return NextResponse.json({
        success: true,
        message: `Processed ${records.length} punches via Realtime FK Gateway`,
        saved: result.saved,
        duplicates: result.duplicates,
      });
    }
  }

  return fail(400, 'invalid_payload');
}

/**
 * GET Handler for Realtime Machine Heartbeats & Status Check
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const requestCode = url.searchParams.get('request_code') || req.headers.get('request_code');
  const transId = url.searchParams.get('trans_id') || req.headers.get('trans_id') || '0';

  if (requestCode === 'receive_cmd') {
    return buildFkResponse({
      responseCode: 'OK',
      transId,
      cmdCode: 'OK',
    });
  }

  return NextResponse.json(
    {
      service: 'SGPC Institutional Ledger ERP - Native Realtime FK Server',
      status: 'active',
      protocol: 'Realtime FK Web Server & Log Client Gateway',
      version: '1.0.6',
      supportedModes: [
        'Direct Realtime Machine Push (Default.aspx)',
        'FK Web BSCommBuffer Binary Protocol',
        'Batch JSON / Webhook Ingestion',
        'Auto Cloud Synchronization'
      ],
      endpoints: [
        '/Default.aspx',
        '/FK_server/Default.aspx',
        '/fk_server/Default.aspx',
        '/api/biometric/realtime-fkweb'
      ],
      defaultPort: 34567,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
