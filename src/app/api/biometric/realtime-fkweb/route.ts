import { NextResponse } from 'next/server';
import {
  parseFkCommBuffer,
  parseFkDateTime,
  processRealtimeFkPunch,
  buildFkResponse,
  encodeFkCommString,
  extractAllLeadingJsons,
  parseFkUserIdList,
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
async function resolveAuthorizedDevice(devId: string): Promise<{ branchId: string; docId: string; serialNumber: string; deviceId: string }> {
  if (!devId || devId.includes('/')) return { branchId: '', docId: '', serialNumber: '', deviceId: '' };
  const db = getAdminDb();
  if (!db) return { branchId: '', docId: '', serialNumber: '', deviceId: '' };
  const direct = await db.collection('biometric_devices').doc(devId).get();
  const matches = await Promise.all(['deviceId', 'serialNumber', 'cloudDeviceId'].map(field =>
    db.collection('biometric_devices').where(field, '==', devId).limit(2).get()));
  const candidates = new Map<string, any>();
  if (direct.exists) candidates.set(direct.id, direct.data());
  for (const match of matches) for (const d of match.docs) candidates.set(d.id, d.data());
  if (candidates.size !== 1) return { branchId: '', docId: '', serialNumber: '', deviceId: '' };
  const [[docId, device]] = Array.from(candidates.entries());
  const isActive = Boolean(device?.branchId && device.status !== 'disabled' && device.status !== 'inactive');
  return {
    branchId: isActive ? device.branchId : '',
    docId: isActive ? docId : '',
    serialNumber: isActive ? String(device?.serialNumber || '') : '',
    deviceId: isActive ? String(device?.deviceId || '') : '',
  };
}

async function touchDeviceHeartbeat(
  docId: string,
  clientIp: string,
  punchIncrement = 0,
  pollMeta?: {
    requestCode?: string;
    status?: 'ok' | 'cmd_dispatched' | 'result_received' | 'auth_failed';
    error?: string | null;
  }
) {
  if (!docId) return;
  try {
    const db = getAdminDb();
    if (!db) return;
    const now = new Date().toISOString();
    const updateData: Record<string, unknown> = {
      status: pollMeta?.status === 'auth_failed' ? 'error' : 'online',
      lastSeenAt: now,
      updatedAt: now,
    };
    if (pollMeta?.requestCode) {
      updateData.lastPollAt = now;
      updateData.lastPollRequestCode = pollMeta.requestCode;
      updateData.lastPollStatus = pollMeta.status || 'ok';
      updateData.lastPollError = pollMeta.error ?? null;
    }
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

async function recordPollDiagnostic(params: {
  branchId?: string;
  devId: string;
  requestCode: string;
  status: 'ok' | 'cmd_dispatched' | 'result_received' | 'auth_failed' | 'unregistered_device';
  httpCode: number;
  reason?: string | null;
  clientIp: string;
}) {
  if (!params.branchId) return;
  try {
    const db = getAdminDb();
    if (!db) return;
    const now = new Date().toISOString();
    await db
      .collection('system_settings')
      .doc(`biometric_poll_status_${params.branchId}`)
      .set(
        {
          devId: params.devId || 'unknown',
          requestCode: params.requestCode || 'unknown',
          status: params.status,
          httpCode: params.httpCode,
          reason: params.reason ?? null,
          clientIp: params.clientIp || 'unknown',
          at: now,
        },
        { merge: true }
      );
  } catch (_) {}
}

async function handleReceiveCmdPoll(params: {
  branchId: string;
  deviceDocId: string;
  devId: string;
  transId: string;
  deviceAliases: Set<string>;
  clientIp: string;
}): Promise<Response> {
  const { branchId, deviceDocId, devId, transId, deviceAliases, clientIp } = params;
  try {
    const db = getAdminDb();
    if (db && branchId && devId) {
      const pendingSnap = await db
        .collection('biometric_commands')
        .where('branchId', '==', branchId)
        .where('status', '==', 'pending')
        .limit(100)
        .get();

      const pendingCmd = pendingSnap.docs
        .map((d: any) => ({ docRef: d.ref, ...d.data() }))
        .filter((c: any) => {
          if (c.protocol !== 'fkweb') return false;
          const cDev = String(c.devId || c.deviceId || '').trim().toLowerCase();
          return Boolean(cDev && deviceAliases.has(cDev));
        })
        .sort((a: any, b: any) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')))[0];

      if (pendingCmd) {
        const now = new Date().toISOString();
        await pendingCmd.docRef.update({
          status: 'running',
          dispatchedAt: now,
          updatedAt: now,
        });
        await touchDeviceHeartbeat(deviceDocId, clientIp, 0, {
          requestCode: 'receive_cmd',
          status: 'cmd_dispatched',
          error: null,
        });
        await recordPollDiagnostic({
          branchId,
          devId,
          requestCode: 'receive_cmd',
          status: 'cmd_dispatched',
          httpCode: 200,
          reason: `Dispatched ${pendingCmd.cmdCode} (transId ${pendingCmd.transId || transId})`,
          clientIp,
        });
        const bodyBuffer = encodeFkCommString(String(pendingCmd.cmdParam || ''));
        return buildFkResponse({
          responseCode: 'OK',
          transId: String(pendingCmd.transId || transId || '1'),
          cmdCode: String(pendingCmd.cmdCode),
          bodyBuffer,
        });
      }
    }
  } catch (cmdErr: unknown) {
    console.warn('[Realtime FK Server] Pending command lookup notice:', (cmdErr instanceof Error ? cmdErr.message : String(cmdErr)));
  }

  await touchDeviceHeartbeat(deviceDocId, clientIp, 0, {
    requestCode: 'receive_cmd',
    status: 'ok',
    error: null,
  });
  await recordPollDiagnostic({
    branchId,
    devId,
    requestCode: 'receive_cmd',
    status: 'ok',
    httpCode: 200,
    reason: 'Device polled successfully (no pending commands).',
    clientIp,
  });
  return buildFkResponse({
    responseCode: 'OK',
    transId,
    cmdCode: 'OK',
  });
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
  let deviceAliases: Set<string>;
  let clientIp = getClientIp(req);
  try {
    const auth = await authenticateBiometricRequest(req);
    const resolved = await resolveAuthorizedDevice(devId);
    branchId = resolved.branchId;
    deviceDocId = resolved.docId;
    deviceAliases = new Set(
      [devId, resolved.docId, resolved.deviceId, resolved.serialNumber]
        .map((s) => String(s || '').trim().toLowerCase())
        .filter(Boolean)
    );
    clientIp = auth.clientIp || clientIp;
    if (!auth.authenticated || !auth.branchId || auth.branchId !== branchId) {
      const reason = !resolved.docId
        ? `Unregistered or inactive dev_id "${devId}".`
        : !auth.authenticated
          ? 'Missing or invalid branch API key (pass via ?apiKey=KEY, X-API-Key, or Authorization: Bearer KEY).'
          : `Branch API key belongs to "${auth.branchId}" but device "${devId}" belongs to "${branchId}".`;
      await recordPollDiagnostic({
        branchId: resolved.branchId || auth.branchId || undefined,
        devId,
        requestCode: requestCode || 'unknown',
        status: !resolved.docId ? 'unregistered_device' : 'auth_failed',
        httpCode: 403,
        reason,
        clientIp,
      });
      if (resolved.docId) {
        await touchDeviceHeartbeat(resolved.docId, clientIp, 0, {
          requestCode: requestCode || 'unknown',
          status: 'auth_failed',
          error: reason,
        });
      }
      return fail(403, 'device_not_authorized');
    }
  } catch { return fail(503, 'registry_unavailable'); }

  // 2. Handle Machine Heartbeat / Command Polling: receive_cmd (SDK_Php_Mongo FIFO command queue)
  if (requestCode === 'receive_cmd') {
    return handleReceiveCmdPoll({
      branchId,
      deviceDocId,
      devId,
      transId,
      deviceAliases,
      clientIp,
    });
  }

  // 3. Handle Machine Command Result Reporting: send_cmd_result (GET_LOG_DATA, GET_USER_ID_LIST, GET_USER_INFO)
  if (requestCode === 'send_cmd_result') {
    const cmdReturnCode = getHeader('cmd_return_code').toLowerCase() || 'ok';
    let cmdBodyBuffer: Buffer = Buffer.alloc(0);
    try {
      cmdBodyBuffer = Buffer.from(await req.arrayBuffer());
    } catch (_) {}

    let savedLogsCount = 0;
    try {
      const db = getAdminDb();
      if (db && branchId && devId && transId) {
        const cmdSnap = await db
          .collection('biometric_commands')
          .where('branchId', '==', branchId)
          .where('transId', '==', transId)
          .limit(5)
          .get();

        const cmdDoc = cmdSnap.docs.find((d: any) => {
          const data = d.data();
          const cDev = String(data.devId || data.deviceId || '').trim().toLowerCase();
          return Boolean(cDev && deviceAliases.has(cDev));
        });

        const cmdData = cmdDoc?.data();
        let resultSummary = cmdReturnCode === 'ok' ? 'Command completed cleanly.' : `Device error: ${cmdReturnCode}`;
        let resultMetrics: Record<string, unknown> | null = null;
        const errorDetails: string | null = cmdReturnCode === 'ok' ? null : `Device returned ${cmdReturnCode}`;
        const startedMs = Date.parse(String(cmdData?.dispatchedAt || cmdData?.createdAt || '')) || 0;
        const durationMs = startedMs > 0 ? Math.max(0, Date.now() - startedMs) : null;

        if (cmdReturnCode === 'ok' && cmdData) {
          if (cmdData.cmdCode === 'GET_LOG_DATA' && cmdBodyBuffer.length > 0) {
            const parsedRange = (() => {
              try {
                return JSON.parse(String(cmdData.cmdParam || '{}'));
              } catch {
                return {};
              }
            })();
            const allRecords = extractAllLeadingJsons(cmdBodyBuffer);
            const beginTimeStr = String(parsedRange.begin_time || '');
            const endTimeStr = String(parsedRange.end_time || '');
            const employeeFilter = String(parsedRange.user_id || cmdData.employeeFilter || '').trim().toLowerCase();

            const filteredPunches = allRecords
              .filter((r) => r && r.user_id && r.io_time)
              .filter((r) => !employeeFilter || String(r.user_id).trim().toLowerCase() === employeeFilter)
              .map((r) => {
                const parsedDt = parseFkDateTime(String(r.io_time));
                const compactDt = `${parsedDt.logDate.replace(/-/g, '')}${parsedDt.logTime.replace(/:/g, '')}`;
                return { record: r, parsedDt, compactDt };
              })
              .filter(({ compactDt }) => {
                if (beginTimeStr && compactDt < beginTimeStr) return false;
                if (endTimeStr && compactDt > endTimeStr) return false;
                return true;
              })
              .map(({ record, parsedDt }) => ({
                biometricId: String(record.user_id).trim(),
                logDate: parsedDt.logDate,
                logTime: parsedDt.logTime,
                direction: Number(record.io_mode) === 1 ? 'Out' : 'In',
                deviceNo: devId,
                verifyMode: record.verify_mode ?? 1,
                rawRecord: record,
              }));

            if (filteredPunches.length > 0) {
              const ingestRes = await ingestBiometricPunches({
                branchId,
                punches: filteredPunches,
                sourceConnectionType: 'cloud_fk',
              });
              savedLogsCount = ingestRes.saved;
              resultMetrics = {
                totalReceived: allRecords.length,
                matchedRange: filteredPunches.length,
                saved: ingestRes.saved,
                duplicates: ingestRes.duplicates,
                invalid: ingestRes.invalid,
                affectedPeriods: ingestRes.affectedPeriods,
                durationMs,
              };
              const periodSuffix =
                ingestRes.affectedPeriods.length > 0
                  ? ` Refreshed: ${ingestRes.affectedPeriods.join(', ')}.`
                  : '';
              resultSummary = `Pulled ${filteredPunches.length} log(s): ${ingestRes.saved} new, ${ingestRes.duplicates} existing${ingestRes.invalid > 0 ? `, ${ingestRes.invalid} invalid` : ''}.${periodSuffix}`;
            } else {
              resultMetrics = {
                totalReceived: allRecords.length,
                matchedRange: 0,
                saved: 0,
                duplicates: 0,
                invalid: 0,
                affectedPeriods: [],
                durationMs,
              };
              resultSummary = employeeFilter
                ? `Device replied OK; 0 logs matching employee "${employeeFilter}" in requested range.`
                : 'Device replied OK; 0 attendance logs in requested range.';
            }
          } else if (cmdData.cmdCode === 'GET_USER_ID_LIST' && cmdBodyBuffer.length > 0) {
            const ids = parseFkUserIdList(cmdBodyBuffer);
            if (ids.length > 0 && deviceDocId) {
              const devSnap = await db.collection('biometric_devices').doc(deviceDocId).get();
              const existingIds: string[] = Array.isArray(devSnap.data()?.enrolledUserIds) ? devSnap.data()?.enrolledUserIds : [];
              const merged = Array.from(new Set([...existingIds, ...ids]));
              await db.collection('biometric_devices').doc(deviceDocId).update({
                enrolledUserIds: merged,
                updatedAt: new Date().toISOString(),
              });
              resultSummary = `Received ${ids.length} enrolled user ID(s) (${merged.length} total cached).`;
            } else {
              resultSummary = 'Received GET_USER_ID_LIST metadata header.';
            }
          } else if (cmdData.cmdCode === 'GET_USER_INFO' && cmdBodyBuffer.length > 0) {
            const parsedUser = parseFkCommBuffer(cmdBodyBuffer);
            if (parsedUser?.jsonPayload) {
              resultSummary = `User ${parsedUser.jsonPayload.user_id || ''}: ${parsedUser.jsonPayload.user_name || 'N/A'} (${parsedUser.jsonPayload.user_privilege || 'User'})`;
              if (deviceDocId) {
                await db.collection('biometric_devices').doc(deviceDocId).update({
                  lastUserInfo: parsedUser.jsonPayload,
                  updatedAt: new Date().toISOString(),
                });
              }
            }
          }
        }

        if (cmdDoc) {
          await cmdDoc.ref.update({
            status: cmdReturnCode === 'ok' ? 'done' : 'error',
            result: cmdReturnCode,
            resultSummary,
            resultMetrics,
            errorDetails,
            completedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      }
    } catch (resErr: unknown) {
      console.warn('[Realtime FK Server] send_cmd_result handling notice:', (resErr instanceof Error ? resErr.message : String(resErr)));
    }

    await touchDeviceHeartbeat(deviceDocId, clientIp, savedLogsCount);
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
  } catch (err: unknown) {
    console.warn('[Realtime FK Server] Body read notice:', (err instanceof Error ? err.message : String(err)));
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

      // SDK_Php_Mongo lastIoMode(): if branch pullCenter.alternateIoMode is enabled,
      // alternate IN/OUT from this user's most recent punch on the same date.
      let resolvedDirection: 'In' | 'Out' = punchRecord.direction;
      try {
        const db = getAdminDb();
        if (db && branchId) {
          const cfgSnap = await db.collection('system_settings').doc(`biometric_config_${branchId}`).get();
          const alternateEnabled = cfgSnap.data()?.pullCenter?.alternateIoMode === true;
          if (alternateEnabled) {
            const existingDaySnap = await db
              .collection('attendance_logs')
              .where('branchId', '==', branchId)
              .where('biometricId', '==', punchRecord.userId)
              .limit(40)
              .get();
            const sameDayPrevious = existingDaySnap.docs
              .map((d: any) => d.data())
              .filter((d: any) => String(d.logDate || String(d.punchTime || '').slice(0, 10)) === punchRecord.logDate)
              .filter((d: any) => String(d.logTime || String(d.punchTime || '').slice(11, 19)) !== punchRecord.logTime)
              .sort((a: any, b: any) => String(b.punchTime || '').localeCompare(String(a.punchTime || '')));
            if (sameDayPrevious.length > 0) {
              const lastType = String(sameDayPrevious[0].punchType || '').toLowerCase();
              resolvedDirection = lastType === 'in' ? 'Out' : 'In';
            } else {
              resolvedDirection = 'In';
            }
          }
        }
      } catch (_) {}

      // Directly ingest into shared attendance pipeline (Zero external HTTP dependencies)
      try {
        const result = await ingestBiometricPunches({
          branchId,
          punches: [
            {
              biometricId: punchRecord.userId,
              logDate: punchRecord.logDate,
              logTime: punchRecord.logTime,
              direction: resolvedDirection,
              deviceNo: punchRecord.devId,
              rawRecord: { ...(punchRecord.rawRecord || {}), deviceIoMode: finalIoMode },
            },
          ],
          sourceConnectionType: 'cloud_fk',
        });
        if (!result.success || result.invalid || result.saved + result.duplicates !== 1) return fail(503, 'not_persisted');
        await touchDeviceHeartbeat(deviceDocId, clientIp, result.saved);
      } catch (err: unknown) {
        console.warn('[Realtime FK Server] Direct ingestion notice:', (err instanceof Error ? err.message : String(err)));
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
  const requestCode = (url.searchParams.get('request_code') || req.headers.get('request_code') || '').trim();
  const devId = (url.searchParams.get('dev_id') || url.searchParams.get('device_id') || req.headers.get('dev_id') || '').trim();
  const transId = (url.searchParams.get('trans_id') || req.headers.get('trans_id') || '0').trim();

  if (requestCode === 'receive_cmd') {
    const clientIp = getClientIp(req);
    try {
      const auth = await authenticateBiometricRequest(req);
      const resolved = await resolveAuthorizedDevice(devId);
      if (auth.authenticated && auth.branchId && resolved.branchId === auth.branchId) {
        const deviceAliases = new Set(
          [devId, resolved.docId, resolved.deviceId, resolved.serialNumber]
            .map((s) => String(s || '').trim().toLowerCase())
            .filter(Boolean)
        );
        return handleReceiveCmdPoll({
          branchId: resolved.branchId,
          deviceDocId: resolved.docId,
          devId,
          transId,
          deviceAliases,
          clientIp: auth.clientIp || clientIp,
        });
      }
      if (resolved.branchId || auth.branchId) {
        await recordPollDiagnostic({
          branchId: resolved.branchId || auth.branchId || undefined,
          devId,
          requestCode: 'receive_cmd',
          status: !resolved.docId ? 'unregistered_device' : 'auth_failed',
          httpCode: 403,
          reason: !resolved.docId
            ? `Unregistered or inactive dev_id "${devId}".`
            : 'GET receive_cmd missing or mismatched branch API key.',
          clientIp,
        });
      }
      return new Response(null, {
        status: 403,
        headers: { response_code: 'ERROR', trans_id: transId, cmd_code: 'ERROR', 'x-error-code': 'device_not_authorized', 'Cache-Control': 'no-store' },
      });
    } catch {
      return new Response(null, {
        status: 503,
        headers: { response_code: 'ERROR', trans_id: transId, cmd_code: 'ERROR', 'x-error-code': 'registry_unavailable', 'Cache-Control': 'no-store' },
      });
    }
  }

  return NextResponse.json(
    {
      service: 'SGPC Ledger ERP - Native Realtime FK Server',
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
