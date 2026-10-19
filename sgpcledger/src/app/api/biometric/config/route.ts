import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

function getBiometricConfigPath(): string {
  if (process.env.SGPC_USER_DATA_DIR) {
    const userPath = path.join(process.env.SGPC_USER_DATA_DIR, 'biometric.config.json');
    if (fs.existsSync(userPath)) return userPath;
  }
  const cwdPath = path.join(process.cwd(), 'biometric.config.json');
  if (fs.existsSync(cwdPath)) return cwdPath;
  if (process.env.APPDATA) {
    const appDataPath = path.join(process.env.APPDATA, 'SGPC Ledger', 'biometric.config.json');
    if (fs.existsSync(appDataPath)) return appDataPath;
  }
  return cwdPath;
}

function getResolvedConfig() {
  let diskConfig: any = {};
  try {
    const configPath = getBiometricConfigPath();
    if (fs.existsSync(configPath)) {
      diskConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    }
  } catch (_) {}

  const machineIp =
    process.env.BIOMETRIC_DEVICE_IP ||
    process.env.BIOMETRIC_MACHINE_IP ||
    diskConfig.machine?.ip ||
    '';

  const machinePort =
    Number(process.env.BIOMETRIC_DEVICE_PORT || process.env.BIOMETRIC_MACHINE_PORT) ||
    diskConfig.machine?.port ||
    4370;

  const mysqlHost =
    process.env.BIOMETRIC_MYSQL_HOST ||
    process.env.MYSQL_HOST ||
    diskConfig.mysql?.host ||
    '';

  const mysqlUser =
    process.env.BIOMETRIC_MYSQL_USER ||
    process.env.MYSQL_USER ||
    diskConfig.mysql?.user ||
    '';

  const mysqlPassword =
    process.env.BIOMETRIC_MYSQL_PASSWORD ||
    process.env.MYSQL_PASSWORD ||
    diskConfig.mysql?.password ||
    '';

  const mysqlDatabase =
    process.env.BIOMETRIC_MYSQL_DATABASE ||
    process.env.MYSQL_DATABASE ||
    diskConfig.mysql?.database ||
    '';

  const mysqlPort =
    Number(process.env.BIOMETRIC_MYSQL_PORT || process.env.MYSQL_PORT) ||
    diskConfig.mysql?.port ||
    3306;

  const mysqlTable =
    process.env.BIOMETRIC_MYSQL_TABLE ||
    process.env.MYSQL_TABLE ||
    diskConfig.mysql?.table ||
    'AttendanceLogs';

  const apiKey =
    process.env.BIOMETRIC_API_KEY ||
    diskConfig.apiKey ||
    'SGPC_LOCAL_BIO_SECRET_2025';

  const allowedIPs = process.env.BIOMETRIC_ALLOWED_IPS
    ? process.env.BIOMETRIC_ALLOWED_IPS.split(',').map((s) => s.trim()).filter(Boolean)
    : diskConfig.allowedIPs || ['127.0.0.1', '192.168.', '10.', '*'];

  return {
    apiEnabled: diskConfig.apiEnabled !== undefined ? diskConfig.apiEnabled : true,
    apiKey,
    allowedIPs,
    ip: machineIp,
    port: machinePort,
    machine: {
      ip: machineIp,
      port: machinePort,
    },
    mysql: {
      host: mysqlHost,
      user: mysqlUser,
      password: mysqlPassword,
      database: mysqlDatabase,
      port: mysqlPort,
      table: mysqlTable,
    },
    branchId: diskConfig.branchId || '',
    timeLimits: diskConfig.timeLimits || {
      enforceTimeLimits: false,
      maxInTime: '09:30',
      halfDayInTimeCutoff: '11:00',
      minOutTime: '17:00',
      minFullDayHours: 7,
      minHalfDayHours: 4,
    },
  };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const branchId = searchParams.get('branchId') || undefined;
    const baseConfig = getResolvedConfig();

    // Check if cloud settings exist in Firestore (branch-specific or biometric_config)
    try {
      const db = getAdminDb();
      if (db) {
        let cloudData: any = null;
        if (branchId) {
          const bSnap = await db.collection('system_settings').doc(`biometric_config_${branchId}`).get();
          if (bSnap.exists) cloudData = bSnap.data();
        }
        if (!cloudData) {
          const docSnap = await db.collection('system_settings').doc('biometric_config').get();
          if (docSnap.exists) cloudData = docSnap.data();
        }

        if (cloudData) {
          if (cloudData.machine?.ip && !process.env.BIOMETRIC_DEVICE_IP) {
            baseConfig.ip = cloudData.machine.ip;
            baseConfig.machine.ip = cloudData.machine.ip;
          }
          if (cloudData.machine?.port && !process.env.BIOMETRIC_DEVICE_PORT) {
            baseConfig.port = cloudData.machine.port;
            baseConfig.machine.port = cloudData.machine.port;
          }
          if (cloudData.mysql?.host && !process.env.MYSQL_HOST) {
            baseConfig.mysql.host = cloudData.mysql.host;
          }
          if (cloudData.mysql?.user && !process.env.MYSQL_USER) {
            baseConfig.mysql.user = cloudData.mysql.user;
          }
          if (cloudData.mysql?.database && !process.env.MYSQL_DATABASE) {
            baseConfig.mysql.database = cloudData.mysql.database;
          }
          if (cloudData.mysql?.port && !process.env.MYSQL_PORT) {
            baseConfig.mysql.port = cloudData.mysql.port;
          }
          if (cloudData.mysql?.table && !process.env.MYSQL_TABLE) {
            baseConfig.mysql.table = cloudData.mysql.table;
          }
          if (cloudData.apiKey) {
            baseConfig.apiKey = cloudData.apiKey;
          }
          if (cloudData.timeLimits) {
            baseConfig.timeLimits = {
              ...baseConfig.timeLimits,
              ...cloudData.timeLimits,
            };
          }
        }
      }
    } catch (_) {}

    return NextResponse.json({
      success: true,
      data: baseConfig,
    });
  } catch (error: any) {
    console.error('Failed to get biometric config:', error);
    return NextResponse.json({ success: false, data: getResolvedConfig(), error: error.message }, { status: 200 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { branchId, ip, port, mysqlHost, mysqlUser, mysqlPassword, mysqlDatabase, mysqlPort, mysqlTable, apiKey, allowedIPs, timeLimits } = body;

    const baseConfig = getResolvedConfig();

    const updatedConfig = {
      ...baseConfig,
      branchId: branchId || baseConfig.branchId,
      apiKey: apiKey || baseConfig.apiKey,
      allowedIPs: allowedIPs || baseConfig.allowedIPs,
      timeLimits: timeLimits !== undefined ? timeLimits : baseConfig.timeLimits,
      machine: {
        ip: ip !== undefined ? ip : baseConfig.machine.ip,
        port: port ? Number(port) : baseConfig.machine.port,
      },
      mysql: {
        host: mysqlHost !== undefined ? mysqlHost : baseConfig.mysql.host,
        user: mysqlUser !== undefined ? mysqlUser : baseConfig.mysql.user,
        password: mysqlPassword !== undefined ? mysqlPassword : baseConfig.mysql.password,
        database: mysqlDatabase !== undefined ? mysqlDatabase : baseConfig.mysql.database,
        port: mysqlPort ? Number(mysqlPort) : baseConfig.mysql.port,
        table: mysqlTable || baseConfig.mysql.table || 'AttendanceLogs',
      },
      updatedAt: new Date().toISOString(),
    };

    // 1. Persist to Firestore `system_settings/biometric_config` and per-branch doc
    try {
      const db = getAdminDb();
      if (db) {
        await db.collection('system_settings').doc('biometric_config').set(updatedConfig, { merge: true });
        if (branchId) {
          await db.collection('system_settings').doc(`biometric_config_${branchId}`).set(updatedConfig, { merge: true });
        }
      }
    } catch (dbErr: any) {
      console.warn('[Biometric Config] Firestore save notice:', dbErr.message);
    }

    // 2. Persist to local disk if filesystem is writable (desktop / local mode)
    try {
      const configPath = getBiometricConfigPath();
      fs.writeFileSync(configPath, JSON.stringify(updatedConfig, null, 2), 'utf-8');
    } catch (_) {
      // In cloud / read-only filesystem, file write is safely ignored
    }

    return NextResponse.json({
      success: true,
      message: 'Biometric configuration saved successfully.',
      data: updatedConfig,
    });
  } catch (error: any) {
    console.error('Failed to save biometric config:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 200 });
  }
}
