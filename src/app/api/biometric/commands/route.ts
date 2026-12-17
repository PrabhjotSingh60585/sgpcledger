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

function formatDeviceTimestamp(input?: string): string {
  if (!input) {
    // Default IST timestamp YYYYMMDDHHMMSS matching SDK_Php_Mongo/admin.php
    const now = new Date();
    const ist = new Date(now.getTime() + 330 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return (
      `${ist.getUTCFullYear()}${pad(ist.getUTCMonth() + 1)}${pad(ist.getUTCDate())}` +
      `${pad(ist.getUTCHours())}${pad(ist.getUTCMinutes())}${pad(ist.getUTCSeconds())}`
    );
  }
  const digits = String(input).replace(/\D/g, '');
  if (digits.length >= 14) return digits.slice(0, 14);
  if (digits.length === 8) return `${digits}000000`;
  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${parsed.getFullYear()}${pad(parsed.getMonth() + 1)}${pad(parsed.getDate())}` +
    `${pad(parsed.getHours())}${pad(parsed.getMinutes())}${pad(parsed.getSeconds())}`
  );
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

    const snap = await db
      .collection('biometric_commands')
      .where('branchId', '==', branchId)
      .limit(100)
      .get();

    const commands = snap.docs
      .map((d: any) => ({ id: d.id, ...d.data() }))
      .filter((c: any) => !devId || c.devId === devId || c.deviceId === devId)
      .sort((a: any, b: any) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .slice(0, 30);

    return NextResponse.json({ success: true, commands });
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

    let cmdParamObj: Record<string, unknown> | null = null;
    if (cmdCode === 'SET_TIME') {
      cmdParamObj = { time: formatDeviceTimestamp(body?.time) };
    } else if (cmdCode === 'GET_LOG_DATA') {
      const begin = formatDeviceTimestamp(body?.fromDate || body?.beginTime) || formatDeviceTimestamp(new Date().toISOString().slice(0, 10));
      const endRaw = formatDeviceTimestamp(body?.toDate || body?.endTime);
      const end = endRaw && endRaw.endsWith('000000') && body?.toDate && !String(body.toDate).includes(':')
        ? `${endRaw.slice(0, 8)}235959`
        : endRaw || `${begin.slice(0, 8)}235959`;
      cmdParamObj = { begin_time: begin, end_time: end };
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
      status: 'pending',
      protocol: 'fkweb',
      result: null,
      resultSummary: null,
      createdAt: now,
      updatedAt: now,
    };

    await db.collection('biometric_commands').doc(id).set(docData);

    return NextResponse.json({ success: true, command: docData });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to queue command' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const authorization = await authorizeBiometricSetupRequest(req, searchParams.get('branchId'));
    if (!authorization.authorized) return authorization.response;
    const id = (searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Command id is required' }, { status: 400 });
    }
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Storage unavailable' }, { status: 503 });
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
