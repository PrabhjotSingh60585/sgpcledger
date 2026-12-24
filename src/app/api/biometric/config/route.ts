import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { authorizeBiometricSetupRequest } from '@/lib/biometric-setup-auth';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

function isHostedBiometricServer(): boolean {
  return !!(process.env.VERCEL || process.env.FIREBASE_APP_HOSTING || process.env.K_SERVICE);
}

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
    '';

  const allowedIPs = process.env.BIOMETRIC_ALLOWED_IPS
    ? process.env.BIOMETRIC_ALLOWED_IPS.split(',').map((s) => s.trim()).filter(Boolean)
    : diskConfig.allowedIPs || ['127.0.0.1', '192.168.', '10.', '*'];
  const enforceIpWhitelist = process.env.BIOMETRIC_ENFORCE_IP_WHITELIST
    ? !['false', '0'].includes(process.env.BIOMETRIC_ENFORCE_IP_WHITELIST.toLowerCase())
    : diskConfig.enforceIpWhitelist === true;

  return {
    apiEnabled: diskConfig.apiEnabled !== undefined ? diskConfig.apiEnabled : true,
    apiKey,
    allowedIPs,
    enforceIpWhitelist,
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
    pullCenter: diskConfig.pullCenter || {
      protocolMode: 'hybrid',
      devId: '',
      serverPort: '34567',
      pushPath: '/index.php',
      alternateIoMode: true,
      timezone: 'Asia/Kolkata',
      autoRefreshEnabled: true,
      autoRefreshIntervalSec: 5,
      autoPullTcpOnRefresh: false,
      logFromDate: '',
      logToDate: '',
      fkBinDataLib: 'M50',
      mongoUri: 'mongodb://127.0.0.1:27017',
      mongoDb: 'biometric_db',
    },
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

function redactConfig(config: ReturnType<typeof getResolvedConfig>) {
  return {
    ...config,
    apiKey: '',
    apiKeyConfigured: Boolean(config.apiKey),
    mysql: {
      ...config.mysql,
      password: '',
      passwordConfigured: Boolean(config.mysql.password),
    },
  };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const authorization = await authorizeBiometricSetupRequest(req, searchParams.get('branchId'));
    if (!authorization.authorized) return authorization.response;
    const branchId = authorization.branchId;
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
          if (Array.isArray(cloudData.allowedIPs)) baseConfig.allowedIPs = cloudData.allowedIPs;
          if (typeof cloudData.enforceIpWhitelist === 'boolean') baseConfig.enforceIpWhitelist = cloudData.enforceIpWhitelist;
          if (cloudData.pullCenter) {
            baseConfig.pullCenter = {
              ...baseConfig.pullCenter,
              ...cloudData.pullCenter,
            };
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
      data: redactConfig(baseConfig),
      runtimeCapabilities: {
        directLanPull: !isHostedBiometricServer(),
      },
    });
  } catch (error: unknown) {
    console.error('Failed to get biometric config:', error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { branchId, ip, port, mysqlHost, mysqlUser, mysqlPassword, mysqlDatabase, mysqlPort, mysqlTable, apiKey, allowedIPs, enforceIpWhitelist, timeLimits, pullCenter } = body;
    const authorization = await authorizeBiometricSetupRequest(req, branchId);
    if (!authorization.authorized) return authorization.response;

    const hasConnectorFields = ['ip', 'port', 'mysqlHost', 'mysqlUser', 'mysqlPassword', 'mysqlDatabase', 'mysqlPort', 'mysqlTable', 'apiKey', 'timeLimits', 'pullCenter']
      .some((field) => Object.prototype.hasOwnProperty.call(body, field));
    if (!hasConnectorFields && (Array.isArray(allowedIPs) || typeof enforceIpWhitelist === 'boolean')) {
      const db = getAdminDb();
      if (!db) return NextResponse.json({ success: false, error: 'Biometric settings storage is unavailable.' }, { status: 503 });
      const safeAllowedIPs = Array.isArray(allowedIPs)
        ? allowedIPs.map((value: unknown) => String(value).trim()).filter(Boolean).slice(0, 100)
        : undefined;
      if (safeAllowedIPs?.some((value: string) => value.length > 128)) {
        return NextResponse.json({ success: false, error: 'Each allowed IP or prefix must be 128 characters or fewer.' }, { status: 400 });
      }
      const policy = {
        branchId: authorization.branchId,
        ...(safeAllowedIPs ? { allowedIPs: safeAllowedIPs } : {}),
        ...(typeof enforceIpWhitelist === 'boolean' ? { enforceIpWhitelist } : {}),
        updatedAt: new Date().toISOString(),
      };
      await db.collection('system_settings').doc(`biometric_config_${authorization.branchId}`).set(policy, { merge: true });

      // Also persist to local biometric.config.json on desktop/local installations for offline runtime reliability
      try {
        const configPath = getBiometricConfigPath();
        const base = fs.existsSync(configPath) ? JSON.parse(fs.readFileSync(configPath, 'utf-8')) : {};
        const merged = { ...base, ...policy };
        fs.writeFileSync(configPath, JSON.stringify(merged, null, 2), 'utf-8');
      } catch (_) {}

      return NextResponse.json({ success: true, message: 'Biometric API IP policy saved.', data: policy });
    }

    const baseConfig = getResolvedConfig();

    const updatedConfig = {
      ...baseConfig,
      branchId: authorization.branchId,
      apiKey: apiKey || baseConfig.apiKey,
      allowedIPs: allowedIPs || baseConfig.allowedIPs,
      enforceIpWhitelist: typeof enforceIpWhitelist === 'boolean' ? enforceIpWhitelist : baseConfig.enforceIpWhitelist,
      timeLimits: timeLimits !== undefined ? timeLimits : baseConfig.timeLimits,
      pullCenter: pullCenter !== undefined ? { ...baseConfig.pullCenter, ...pullCenter } : baseConfig.pullCenter,
      machine: {
        ip: ip !== undefined ? ip : baseConfig.machine.ip,
        port: port ? Number(port) : baseConfig.machine.port,
      },
      mysql: {
        host: mysqlHost !== undefined ? mysqlHost : baseConfig.mysql.host,
        user: mysqlUser !== undefined ? mysqlUser : baseConfig.mysql.user,
        password: mysqlPassword ? mysqlPassword : baseConfig.mysql.password,
        database: mysqlDatabase !== undefined ? mysqlDatabase : baseConfig.mysql.database,
        port: mysqlPort ? Number(mysqlPort) : baseConfig.mysql.port,
        table: mysqlTable || baseConfig.mysql.table || 'AttendanceLogs',
      },
      updatedAt: new Date().toISOString(),
    };

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Biometric settings storage is unavailable.' }, { status: 503 });
    }
    await db.collection('system_settings').doc(`biometric_config_${authorization.branchId}`).set(updatedConfig, { merge: true });

    // Persist non-secret runtime settings locally for Electron / self-hosted LAN engine
    if (!isHostedBiometricServer()) {
      try {
        const configPath = getBiometricConfigPath();
        const existingLocal = fs.existsSync(configPath) ? JSON.parse(fs.readFileSync(configPath, 'utf-8')) : {};
        const localSafe = {
          ...existingLocal,
          branchId: updatedConfig.branchId,
          allowedIPs: updatedConfig.allowedIPs,
          enforceIpWhitelist: updatedConfig.enforceIpWhitelist,
          timeLimits: updatedConfig.timeLimits,
          pullCenter: updatedConfig.pullCenter,
          machine: updatedConfig.machine,
          updatedAt: updatedConfig.updatedAt,
        };
        fs.writeFileSync(configPath, JSON.stringify(localSafe, null, 2), 'utf-8');
      } catch (_) {}
    }

    return NextResponse.json({
      success: true,
      message: 'Biometric configuration saved successfully.',
      data: redactConfig(updatedConfig),
    });
  } catch (error: unknown) {
    console.error('Failed to save biometric config:', error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}
