import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { authorizeBiometricSetupRequest } from '@/lib/biometric-setup-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_CMD_CODES = new Set([
  'GET_LOG_DATA',
  'SET_TIME',
  'GET_USER_ID_LIST',
  'GET_USER_INFO',
  'SET_USER_PROFILE',
  'OPEN_DOOR',
]);

const COMMAND_TIMEOUT_MS = 10 * 60 * 1000;

function isValidCalendarDate(ymd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function toIstCompactTimestamp(date: Date): string {
  const ist = new Date(date.getTime() + 330 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${ist.getUTCFullYear()}${pad(ist.getUTCMonth() + 1)}${pad(ist.getUTCDate())}` +
    `${pad(ist.getUTCHours())}${pad(ist.getUTCMinutes())}${pad(ist.getUTCSeconds())}`
  );
}

function formatDeviceTimestamp(input?: string): string {
  if (!input) {
    return toIstCompactTimestamp(new Date());
  }
  const raw = String(input).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return isValidCalendarDate(raw) ? `${raw.replace(/-/g, '')}000000` : '';
  }
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 14) {
    const ymd = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
    return isValidCalendarDate(ymd) ? digits : '';
  }
  if (digits.length === 8) {
    const ymd = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
    return isValidCalendarDate(ymd) ? `${digits}000000` : '';
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  return toIstCompactTimestamp(parsed);
}

function parseCmdParam(raw: unknown): Record<string, unknown> {
  try {
    const parsed = JSON.parse(String(raw || '{}'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const authorization = await authorizeBiometricSetupRequest(req, searchParams.get('branchId'));
    if (!authorization.authorized) return authorization.response;
    const { branchId } = authorization;
    const devId = (searchParams.get('devId') || '').trim();

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: true, commands: [] });
    }

    const [snap, devSnap, pollSnap] = await Promise.all([
      db.collection('biometric_commands').where('branchId', '==', branchId).limit(100).get(),
      db.collection('biometric_devices').where('branchId', '==', branchId).limit(50).get(),
      db.collection('system_settings').doc(`biometric_poll_status_${branchId}`).get(),
    ]);

    const lastPoll = pollSnap.exists ? pollSnap.data() : null;
    const registeredDevices = devSnap.docs.map((d: any) => {
      const data = d.data() || {};
      return {
        id: d.id,
        deviceId: String(data.deviceId || d.id),
        serialNumber: String(data.serialNumber || ''),
        name: String(data.name || data.deviceName || data.deviceId || d.id),
        status: String(data.status || 'unknown'),
        lastSeenAt: data.lastSeenAt || null,
        lastPollAt: data.lastPollAt || null,
        lastPollStatus: data.lastPollStatus || null,
        lastPollError: data.lastPollError || null,
      };
    });

    const nowMs = Date.now();
    const staleUpdates: Promise<unknown>[] = [];
    const commands = snap.docs
      .map((d: any) => {
        const data = { id: d.id, ...d.data() };
        const status = String(data.status || 'pending').toLowerCase();
        const refTs = Date.parse(String(data.dispatchedAt || data.createdAt || '')) || 0;
        if ((status === 'pending' || status === 'running') && refTs > 0 && nowMs - refTs > COMMAND_TIMEOUT_MS) {
          const lastPollReason = lastPoll?.reason ? ` Last poll diagnostic: ${lastPoll.reason}` : '';
          const timeoutMsg =
            status === 'pending'
              ? `Timed out waiting for biometric device to poll FKWeb endpoint (>10 min).${lastPollReason}`
              : `Timed out waiting for biometric device command result (>10 min).${lastPollReason}`;
          const updatedAt = new Date(nowMs).toISOString();
          staleUpdates.push(
            d.ref
              .update({
                status: 'timeout',
                resultSummary: data.resultSummary || timeoutMsg,
                errorDetails: timeoutMsg,
                updatedAt,
              })
              .catch(() => {})
          );
          return {
            ...data,
            status: 'timeout',
            resultSummary: data.resultSummary || timeoutMsg,
            errorDetails: timeoutMsg,
            updatedAt,
          };
        }
        return data;
      })
      .filter((c: any) => !devId || c.devId === devId || c.deviceId === devId)
      .sort((a: any, b: any) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .slice(0, 50);

    if (staleUpdates.length > 0) {
      await Promise.allSettled(staleUpdates);
    }

    return NextResponse.json({
      success: true,
      commands,
      pollDiagnostics: {
        lastPoll,
        registeredDevices,
        pollEndpoint: '/api/biometric/realtime-fkweb',
        requiredRequestCode: 'receive_cmd',
        requiresApiKey: true,
      },
    });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to load commands' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const authorization = await authorizeBiometricSetupRequest(req, body?.branchId);
    if (!authorization.authorized) return authorization.response;
    const { branchId } = authorization;

    const devId = String(body?.devId || body?.deviceId || '').trim();
    const cmdCode = String(body?.cmdCode || '').trim().toUpperCase();

    if (!devId) {
      return NextResponse.json({ success: false, error: 'Device ID / Serial Number (devId) is required.' }, { status: 400 });
    }
    if (!ALLOWED_CMD_CODES.has(cmdCode)) {
      return NextResponse.json({ success: false, error: `Unsupported command code: ${cmdCode}` }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Command queue storage is unavailable.' }, { status: 503 });
    }

    // Pre-flight check: verify devId matches an active registered device for this branch
    // so commands never sit stuck on "pending" forever due to a typo or unregistered terminal.
    const devIdLower = devId.toLowerCase();
    const branchDevicesSnap = await db
      .collection('biometric_devices')
      .where('branchId', '==', branchId)
      .limit(50)
      .get();
    const matchedDeviceDoc = branchDevicesSnap.docs.find((d: any) => {
      const data = d.data() || {};
      if (data.status === 'disabled' || data.status === 'inactive') return false;
      const aliases = [d.id, data.deviceId, data.serialNumber, data.cloudDeviceId]
        .map((v) => String(v || '').trim().toLowerCase())
        .filter(Boolean);
      return aliases.includes(devIdLower);
    });
    if (!matchedDeviceDoc) {
      return NextResponse.json(
        {
          success: false,
          error: `Device "${devId}" is not registered or active in this branch. Register the terminal's real Device ID / Serial Number first so its FKWeb poll can match this command.`,
        },
        { status: 400 }
      );
    }

    let cmdParamObj: Record<string, unknown> | null = null;
    let fromDateNorm: string | null = null;
    let toDateNorm: string | null = null;
    const employeeFilter = String(body?.employeeId || body?.biometricId || '').trim();

    if (cmdCode === 'SET_TIME') {
      cmdParamObj = { time: formatDeviceTimestamp(body?.time) };
    } else if (cmdCode === 'GET_LOG_DATA') {
      const todayIst = toIstCompactTimestamp(new Date()).slice(0, 8);
      const rawFrom = body?.fromDate || body?.beginTime || `${todayIst.slice(0, 4)}-${todayIst.slice(4, 6)}-${todayIst.slice(6, 8)}`;
      const begin = formatDeviceTimestamp(String(rawFrom));
      if (!begin) {
        return NextResponse.json({ success: false, error: 'Invalid fromDate. Use YYYY-MM-DD.' }, { status: 400 });
      }
      const rawTo = body?.toDate || body?.endTime;
      const endRaw = rawTo ? formatDeviceTimestamp(String(rawTo)) : `${begin.slice(0, 8)}235959`;
      if (!endRaw) {
        return NextResponse.json({ success: false, error: 'Invalid toDate. Use YYYY-MM-DD.' }, { status: 400 });
      }
      const end = endRaw.endsWith('000000') && rawTo && !String(rawTo).includes(':')
        ? `${endRaw.slice(0, 8)}235959`
        : endRaw;
      if (begin > end) {
        return NextResponse.json({ success: false, error: 'fromDate cannot be after toDate.' }, { status: 400 });
      }
      fromDateNorm = `${begin.slice(0, 4)}-${begin.slice(4, 6)}-${begin.slice(6, 8)}`;
      toDateNorm = `${end.slice(0, 4)}-${end.slice(4, 6)}-${end.slice(6, 8)}`;
      cmdParamObj = {
        begin_time: begin,
        end_time: end,
        ...(employeeFilter ? { user_id: employeeFilter } : {}),
      };
    } else if (cmdCode === 'GET_USER_INFO') {
      const userId = String(body?.userId || '').trim();
      if (!userId) {
        return NextResponse.json({ success: false, error: 'userId is required for GET_USER_INFO.' }, { status: 400 });
      }
      cmdParamObj = { user_id: userId };
    } else if (cmdCode === 'OPEN_DOOR') {
      cmdParamObj = { set_Door_comm: '1' };
    } else if (cmdCode === 'SET_USER_PROFILE') {
      const userId = String(body?.userId || '').trim();
      const userName = String(body?.userName || '').trim();
      if (!userId || !userName) {
        return NextResponse.json({ success: false, error: 'userId and userName are required for SET_USER_PROFILE.' }, { status: 400 });
      }
      cmdParamObj = {
        user_id: userId,
        user_name: userName,
        user_privilege: String(body?.userPrivilege || 'user').toLowerCase(),
        user_depart_id: String(body?.userDepartId || '0'),
        user_enabled: String(body?.userEnabled ?? '1'),
        User_Date_Range: body?.useDateRange ? 'Use' : 'Not Use',
        From_Date: String(body?.fromDate || ''),
        To_Date: String(body?.toDate || ''),
      };
    }

    // Prevent duplicate active (pending/running) commands for identical device/range/employee
    if (cmdCode === 'GET_LOG_DATA' && !body?.force) {
      const activeSnap = await db
        .collection('biometric_commands')
        .where('branchId', '==', branchId)
        .limit(50)
        .get();
      const nowMs = Date.now();
      const existingActive = activeSnap.docs
        .map((d: any) => ({ id: d.id, ...d.data() }))
        .find((c: any) => {
          const st = String(c.status || '').toLowerCase();
          if (st !== 'pending' && st !== 'running') return false;
          const refTs = Date.parse(String(c.dispatchedAt || c.createdAt || '')) || 0;
          if (refTs > 0 && nowMs - refTs > COMMAND_TIMEOUT_MS) return false;
          if ((c.devId || c.deviceId) !== devId || c.cmdCode !== cmdCode) return false;
          const prevParam = parseCmdParam(c.cmdParam);
          return (
            String(prevParam.begin_time || '') === String(cmdParamObj?.begin_time || '') &&
            String(prevParam.end_time || '') === String(cmdParamObj?.end_time || '') &&
            String(prevParam.user_id || '') === String(cmdParamObj?.user_id || '')
          );
        });
      if (existingActive) {
        return NextResponse.json({ success: true, deduplicated: true, command: existingActive });
      }
    }

    const retryOf = typeof body?.retryOf === 'string' ? body.retryOf.trim() : '';
    const attemptCount = retryOf ? Math.max(2, Number(body?.attemptCount) || 2) : 1;
    const transId = String(Math.floor(10000 + Math.random() * 89999));
    const now = new Date().toISOString();
    const id = `${branchId}_${devId}_${transId}`.replace(/[^a-zA-Z0-9_-]/g, '_');

    const docData = {
      id,
      branchId,
      devId,
      deviceId: devId,
      transId,
      cmdCode,
      cmdParam: cmdParamObj ? JSON.stringify(cmdParamObj) : '',
      fromDate: fromDateNorm,
      toDate: toDateNorm,
      employeeFilter: employeeFilter || null,
      status: 'pending',
      protocol: 'fkweb',
      result: null,
      resultSummary: null,
      resultMetrics: null,
      errorDetails: null,
      retryOf: retryOf || null,
      attemptCount,
      createdAt: now,
      updatedAt: now,
    };

    await db.collection('biometric_commands').doc(id).set(docData);

    return NextResponse.json({ success: true, deduplicated: false, command: docData });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to queue command' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const authorization = await authorizeBiometricSetupRequest(req, searchParams.get('branchId'));
    if (!authorization.authorized) return authorization.response;
    const clearStale = searchParams.get('clearStale') === '1';
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Storage unavailable' }, { status: 503 });

    if (clearStale) {
      const staleSnap = await db
        .collection('biometric_commands')
        .where('branchId', '==', authorization.branchId)
        .limit(100)
        .get();
      let deleted = 0;
      const deletes: Promise<unknown>[] = [];
      for (const d of staleSnap.docs) {
        const st = String(d.data()?.status || '').toLowerCase();
        if (st === 'pending' || st === 'timeout' || st === 'error') {
          deleted++;
          deletes.push(d.ref.delete());
        }
      }
      await Promise.allSettled(deletes);
      return NextResponse.json({ success: true, deleted });
    }

    const id = (searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Command id is required' }, { status: 400 });
    }
    const ref = db.collection('biometric_commands').doc(id);
    const snap = await ref.get();
    if (snap.exists && snap.data()?.branchId === authorization.branchId) {
      await ref.delete();
    }
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Delete failed' }, { status: 500 });
  }
}
