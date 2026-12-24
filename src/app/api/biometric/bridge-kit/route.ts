import { NextResponse } from 'next/server';
import crypto from 'crypto';
import fs from 'fs';
import { getAdminDb } from '@/lib/firebase-admin';
import { authorizeBiometricSetupRequest } from '@/lib/biometric-setup-auth';
import { getBiometricConfigPath } from '@/lib/local-biometric-db';
import { buildBridgeKit, type BridgeKitColumnMapping } from '@/lib/biometric-bridge-kit';

export const dynamic = 'force-dynamic';

function safeAdminDb() {
  try {
    return getAdminDb();
  } catch (err: unknown) {
    console.warn('[Bridge Kit] Admin DB init notice:', (err instanceof Error ? err.message : String(err)));
    return null;
  }
}

function readDiskConfig(): any {
  try {
    const configPath = getBiometricConfigPath();
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    }
  } catch (_) {
    // Read-only or missing local config: the cloud copy is used instead.
  }
  return {};
}

type ResolvedBridgeConfig = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  table: string;
  apiKey: string;
  columnMapping: Required<BridgeKitColumnMapping>;
  updatedAt: string;
};

const DEFAULT_COLUMNS: Required<BridgeKitColumnMapping> = {
  biometricId: 'EmployeeCode',
  staffName: 'EmployeeName',
  logDate: 'LogDate',
  logTime: 'LogTime',
  direction: 'Direction',
  deviceNo: 'DeviceId',
};

async function resolveBranchConfig(branchId: string): Promise<ResolvedBridgeConfig> {
  const db = safeAdminDb();
  let cloud: any = {};
  if (db) {
    try {
      const branchDoc = await db.collection('biometric_configs').doc(branchId).get();
      if (branchDoc.exists) cloud = { ...(branchDoc.data() || {}) };
      const settingsDoc = await db.collection('system_settings').doc(`biometric_config_${branchId}`).get();
      if (settingsDoc.exists) {
        const data = settingsDoc.data() || {};
        cloud = {
          ...data,
          ...cloud,
          mysql: { ...(data.mysql || {}), ...(cloud.mysql || {}) },
          columnMapping: { ...(data.columnMapping || {}), ...(cloud.columnMapping || {}) },
          // The system_settings copy is the one the save action writes last.
          apiKey: data.apiKey || cloud.apiKey || '',
        };
      }
    } catch (err: unknown) {
      console.warn('[Bridge Kit] Branch config read notice:', (err instanceof Error ? err.message : String(err)));
    }
  }

  const disk = readDiskConfig();
  const mysql = cloud.mysql || {};
  return {
    host: String(cloud.host || mysql.host || disk.mysql?.host || '127.0.0.1'),
    port: Number(cloud.port || mysql.port || disk.mysql?.port) || 3306,
    user: String(cloud.user || mysql.user || disk.mysql?.user || 'root'),
    password: String(
      cloud.password !== undefined
        ? cloud.password
        : mysql.password !== undefined
          ? mysql.password
          : disk.mysql?.password || ''
    ),
    database: String(cloud.database || mysql.database || disk.mysql?.database || ''),
    table: String(cloud.table || mysql.table || disk.mysql?.table || 'AttendanceLogs'),
    apiKey: String(cloud.apiKey || disk.apiKey || ''),
    columnMapping: { ...DEFAULT_COLUMNS, ...(cloud.columnMapping || {}) },
    updatedAt: String(cloud.updatedAt || ''),
  };
}

/** Reuses the branch's live key, or mints one so the operator never has to. */
async function ensureBranchApiKey(branchId: string, existingKey: string): Promise<{ key: string; created: boolean }> {
  if (existingKey) return { key: existingKey, created: false };

  const db = safeAdminDb();
  if (!db) {
    throw new Error('Biometric key storage is unavailable. Generate a key in the Server API section first.');
  }

  try {
    const snapshot = await db.collection('api_keys').where('branchId', '==', branchId).get();
    const active = snapshot.docs.find((doc: any) => doc.data()?.status === 'active' && doc.data()?.key);
    if (active) {
      const key = String(active.data().key);
      await db.collection('system_settings').doc(`biometric_config_${branchId}`).set(
        { branchId, apiKey: key, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      return { key, created: false };
    }
  } catch (err: unknown) {
    console.warn('[Bridge Kit] API key lookup notice:', (err instanceof Error ? err.message : String(err)));
  }

  const newKey = crypto.randomBytes(16).toString('hex');
  const nowIso = new Date().toISOString();
  const keyRef = db.collection('api_keys').doc();
  await keyRef.set({
    id: keyRef.id,
    key: newKey,
    branchId,
    name: 'Attendance Bridge (plug and play)',
    status: 'active',
    createdAt: nowIso,
    createdBy: 'bridge-kit',
    lastUsedAt: null,
  });
  await db.collection('system_settings').doc(`biometric_config_${branchId}`).set(
    { branchId, apiKey: newKey, updatedAt: nowIso },
    { merge: true }
  );
  return { key: newKey, created: true };
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({} as any));
    const authorization = await authorizeBiometricSetupRequest(req, body?.branchId);
    if (!authorization.authorized) return authorization.response;

    const branchId = authorization.branchId;
    if (!branchId || branchId === 'ALL') {
      return NextResponse.json(
        { success: false, error: 'Select one branch before building the installer.' },
        { status: 400 }
      );
    }

    const resolved = await resolveBranchConfig(branchId);
    const incoming = body?.mysql || {};
    const incomingColumns = body?.columnMapping || {};

    const mysql = {
      host: String(incoming.host || resolved.host).trim(),
      port: Number(incoming.port || resolved.port) || 3306,
      user: String(incoming.user || resolved.user).trim(),
      password: incoming.password !== undefined && incoming.password !== null && incoming.password !== ''
        ? String(incoming.password)
        : resolved.password,
      database: String(incoming.database || resolved.database).trim(),
      table: String(incoming.table || resolved.table).trim(),
    };

    const columnMapping = {
      biometricId: String(incomingColumns.biometricId || resolved.columnMapping.biometricId || ''),
      staffName: String(incomingColumns.staffName || resolved.columnMapping.staffName || ''),
      logDate: String(incomingColumns.logDate || resolved.columnMapping.logDate || ''),
      logTime: String(incomingColumns.logTime || resolved.columnMapping.logTime || ''),
      direction: String(incomingColumns.direction || resolved.columnMapping.direction || ''),
      deviceNo: String(incomingColumns.deviceNo || resolved.columnMapping.deviceNo || ''),
    };

    if (!mysql.database || !mysql.table) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Press "Auto-detect Local MySQL" first (or enter the database and attendance table), then download the installer.',
        },
        { status: 400 }
      );
    }

    const apiKeyState = await ensureBranchApiKey(branchId, resolved.apiKey);

    let serverUrl = String(body?.serverUrl || '').trim();
    if (!serverUrl) {
      const forwardedHost = req.headers.get('x-forwarded-host') || req.headers.get('host');
      serverUrl = forwardedHost ? `https://${forwardedHost}` : new URL(req.url).origin;
    }
    try {
      const parsed = new URL(serverUrl);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('unsupported protocol');
      serverUrl = parsed.origin;
    } catch {
      return NextResponse.json({ success: false, error: 'Invalid SGPC Ledger server URL.' }, { status: 400 });
    }

    const kit = buildBridgeKit({
      serverUrl,
      branchId,
      apiKey: apiKeyState.key,
      mysql,
      columnMapping,
    });

    // Remember what the installer uses so a second download needs no answers.
    try {
      const db = safeAdminDb();
      if (db) {
        const saved = {
          branchId,
          host: mysql.host,
          user: mysql.user,
          database: mysql.database,
          table: mysql.table,
          port: mysql.port,
          password: mysql.password,
          mysql,
          columnMapping,
          bridgeKit: { downloadedAt: new Date().toISOString(), serverUrl, apiKeyCreated: apiKeyState.created },
          updatedAt: new Date().toISOString(),
        };
        await db.collection('system_settings').doc(`biometric_config_${branchId}`).set(saved, { merge: true });
        await db.collection('biometric_configs').doc(branchId).set(saved, { merge: true });
      }
    } catch (err: unknown) {
      console.warn('[Bridge Kit] Could not persist installer settings:', (err instanceof Error ? err.message : String(err)));
    }

    return NextResponse.json({
      success: true,
      filename: kit.filename,
      content: kit.content,
      warnings: kit.warnings,
      apiKeyCreated: apiKeyState.created,
      // The authenticated local-daemon download needs the active key and saved
      // SQL password embedded into a file on the operator's own attendance PC.
      daemonConfig: {
        apiKey: apiKeyState.key,
        mysqlPassword: mysql.password,
      },
      summary: {
        branchId,
        serverUrl,
        host: mysql.host,
        port: mysql.port,
        database: mysql.database,
        table: mysql.table,
        passwordIncluded: Boolean(mysql.password),
      },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error: unknown) {
    console.error('[Bridge Kit] Build failed:', error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Could not build the installer.' }, { status: 500 });
  }
}
