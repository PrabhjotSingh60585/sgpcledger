import { NextResponse } from 'next/server';
import {
  parseFkCommBuffer,
  parseFkDateTime,
  processRealtimeFkPunch,
  buildFkResponse,
} from '@/lib/biometric-fk-server';
import { POST as ingestAttendance } from '@/app/api/biometric/sync/route';
import { getConfiguredBiometricApiKey } from '@/lib/biometric-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Universal Native Realtime FK Server & Log Client Gateway
 *
 * Fully supports:
 * 1. Direct Realtime biometric machines pushing punches via FK Web protocol:
 *    - Headers: request_code: realtime_glog, user_id, io_time, dev_id, verify_mode, io_mode
 *    - Binary BSCommBuffer in POST body
 *    - Periodic heartbeat polling: request_code: receive_cmd
 *    - Command results: request_code: send_cmd_result
 * 2. Realtime Log Client / Web Software JSON & Form pushes
 * 3. Local standalone database (local_biometric_db.json) + Embedded MySQL (AttendanceLogs, GLog) + ERP Ingestion
 */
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
  const devId = getHeader('dev_id') || getHeader('device_id') || getHeader('DeviceId') || '1';
  const transId = getHeader('trans_id') || getHeader('transId') || '0';
  const headerUserId = getHeader('user_id') || getHeader('UserId') || getHeader('EmployeeCode') || getHeader('PIN');
  const headerIoTime = getHeader('io_time') || getHeader('IoTime') || getHeader('LogDateTime');
  const headerVerifyMode = getHeader('verify_mode') || '1';
  const headerIoMode = getHeader('io_mode') || '0';

  console.log(`[Realtime FK Server] POST request received: code=${requestCode || 'none'}, dev=${devId}, trans=${transId}`);

  // 2. Handle Machine Heartbeat / Command Polling: receive_cmd
  if (requestCode === 'receive_cmd') {
    return buildFkResponse({
      responseCode: 'OK',
      transId,
      cmdCode: 'OK',
    });
  }

  // 3. Handle Machine Command Result Reporting: send_cmd_result
  if (requestCode === 'send_cmd_result') {
    return buildFkResponse({
      responseCode: 'OK',
      transId,
      cmdCode: 'OK',
    });
  }

  // 4. Handle Enrollment Data: realtime_enroll_data
  if (requestCode === 'realtime_enroll_data') {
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
      new Date().toISOString()
    ).trim();

    const finalVerifyMode = parsedData && parsedData.verify_mode !== undefined ? parsedData.verify_mode : headerVerifyMode;
    const finalIoMode = parsedData && parsedData.io_mode !== undefined ? parsedData.io_mode : headerIoMode;

    if (finalUserId) {
      const punchRecord = await processRealtimeFkPunch({
        userId: finalUserId,
        devId,
        ioTime: finalIoTime,
        verifyMode: finalVerifyMode,
        ioMode: finalIoMode,
        rawPayload: parsedData || { headerUserId, headerIoTime },
      });

      // Forward to ERP attendance pipeline asynchronously
      try {
        const localKey = getConfiguredBiometricApiKey();
        const fwdHeaders = new Headers();
        if (localKey) fwdHeaders.set('authorization', `Bearer ${localKey}`);
        fwdHeaders.set('content-type', 'application/json');

        const fwdReq = new Request('http://127.0.0.1:34567/api/biometric/sync', {
          method: 'POST',
          headers: fwdHeaders,
          body: JSON.stringify({
            branchId: 'main_branch',
            source: 'REALTIME_FK_SERVER',
            punches: [
              {
                biometricId: punchRecord.userId,
                employeeCode: punchRecord.userId,
                logDate: punchRecord.logDate,
                logTime: punchRecord.logTime,
                direction: punchRecord.direction,
                deviceNo: punchRecord.devId,
              },
            ],
          }),
        });
        ingestAttendance(fwdReq).catch(() => {});
      } catch (_) {}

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
      for (const rec of records) {
        const uid = String(rec.EmployeeCode || rec.UserId || rec.BiometricID || rec.PIN || '').trim();
        const dt = String(rec.LogDateTime || rec.PunchDateTime || `${rec.LogDate || ''} ${rec.LogTime || ''}`).trim();
        if (uid) {
          await processRealtimeFkPunch({
            userId: uid,
            devId: String(rec.DeviceId || devId || '1'),
            ioTime: dt,
            verifyMode: rec.VerifyMode || 1,
            ioMode: rec.Direction === 'Out' ? 1 : 0,
            staffName: rec.EmployeeName || rec.Name || '',
            rawPayload: rec,
          });
        }
      }

      return NextResponse.json({
        success: true,
        message: `Processed ${records.length} punches via Realtime FK Gateway`,
        processed: records.length,
      });
    }
  }

  // Default fallback response so machine never hangs
  return buildFkResponse({
    responseCode: 'OK',
    transId,
    cmdCode: 'OK',
  });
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
        'Realtime Log Client SQL Sync (MySQL port 3306)',
        'Batch JSON / Form Ingestion'
      ],
      endpoints: [
        '/Default.aspx',
        '/FK_server/Default.aspx',
        '/fk_server/Default.aspx',
        '/api/biometric/realtime-fkweb'
      ],
      defaultPort: 34567,
      mysqlDatabases: ['sgpc ledger', 'Attendance_DB', 'Realsoftwebuser'],
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
