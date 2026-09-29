import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { normalizePunchDate, normalizePunchTime } from './biometric-normalize';

let mysql: any = null;
try {
  mysql = require('mysql2/promise');
} catch (_) {}

let ZKLib: any = null;
try {
  ZKLib = require('node-zklib');
} catch (_) {}

export type RawBiometricPunch = {
  id: string; // SHA256 deterministic ID
  biometricId: string;
  direction?: string;
  logDate: string; // YYYY-MM-DD
  logTime: string; // HH:mm:ss
  deviceNo?: string;
  deviceName?: string;
  receivedAt: string; // ISO
  source: 'API_PUSH' | 'DIRECT_PULL' | 'MYSQL_DB';
};

function getBiometricDbPath(): string {
  if (process.env.SGPC_USER_DATA_DIR) {
    const userDir = process.env.SGPC_USER_DATA_DIR;
    if (!fs.existsSync(userDir)) {
      try { fs.mkdirSync(userDir, { recursive: true }); } catch (_) {}
    }
    return path.join(userDir, 'local_biometric_db.json');
  }
  const cwdPath = path.join(process.cwd(), 'local_biometric_db.json');
  if (fs.existsSync(cwdPath)) return cwdPath;
  if (process.env.APPDATA) {
    const appDataDir = path.join(process.env.APPDATA, 'SGPC Ledger');
    if (!fs.existsSync(appDataDir)) {
      try { fs.mkdirSync(appDataDir, { recursive: true }); } catch (_) {}
    }
    return path.join(appDataDir, 'local_biometric_db.json');
  }
  return cwdPath;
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

function isPrivateIp(ip: string): boolean {
  if (!ip) return false;
  return (
    ip.startsWith('192.168.') ||
    ip.startsWith('10.') ||
    ip.startsWith('127.') ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(ip)
  );
}

function initDb() {
  try {
    const targetPath = getBiometricDbPath();
    if (!fs.existsSync(targetPath)) {
      const dir = path.dirname(targetPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(targetPath, JSON.stringify({ punches: [] }, null, 2), 'utf-8');
    }
  } catch (_) {
    // In read-only cloud filesystems (Vercel), ignore safely
  }
}

// -------------------------------------------------------------
// WEBHOOK (API PUSH) LOGIC
// -------------------------------------------------------------
export function saveLocalPunches(
  newPunches: Omit<RawBiometricPunch, 'id' | 'receivedAt' | 'source'>[]
): { saved: number; duplicates: number } {
  try {
    initDb();
    const existingPunches = getLocalJsonPunches();
    const existingIds = new Set(existingPunches.map((p) => p.id));

    let saved = 0;
    let duplicates = 0;

    for (const punch of newPunches) {
      const rawString = `${punch.biometricId}_${punch.logDate}_${punch.logTime}_${punch.deviceNo || ''}`;
      const hashId = crypto.createHash('sha256').update(rawString).digest('hex');

      if (!existingIds.has(hashId)) {
        existingPunches.push({
          ...punch,
          id: hashId,
          receivedAt: new Date().toISOString(),
          source: 'API_PUSH',
        });
        existingIds.add(hashId);
        saved++;
      } else {
        duplicates++;
      }
    }

    if (saved > 0) {
      try {
        const targetPath = getBiometricDbPath();
        fs.writeFileSync(targetPath, JSON.stringify({ punches: existingPunches }, null, 2), 'utf-8');
      } catch (writeErr: any) {
        console.warn('[Local Biometric DB Safe Notice]: Read-only filesystem. Punches kept in memory.');
      }
    }

    return { saved, duplicates };
  } catch (error) {
    console.warn('[Local Biometric DB Warning]: Failed to write local biometric db:', error);
    return { saved: 0, duplicates: 0 };
  }
}

function getLocalJsonPunches(): RawBiometricPunch[] {
  try {
    initDb();
    const targetPath = getBiometricDbPath();
    if (fs.existsSync(targetPath)) {
      const data = fs.readFileSync(targetPath, 'utf-8');
      const parsed = JSON.parse(data);
      return parsed.punches || [];
    }
    return [];
  } catch (error) {
    return [];
  }
}

// -------------------------------------------------------------
// DIRECT IP CONNECTION LOGIC
// -------------------------------------------------------------
async function fetchDirectMachinePunches(): Promise<RawBiometricPunch[]> {
  try {
    let machineIp = process.env.BIOMETRIC_DEVICE_IP || process.env.BIOMETRIC_MACHINE_IP || '';
    let machinePort = Number(process.env.BIOMETRIC_DEVICE_PORT || process.env.BIOMETRIC_MACHINE_PORT) || 4370;

    if (!machineIp) {
      const configPath = getBiometricConfigPath();
      if (fs.existsSync(configPath)) {
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (config.machine?.ip) machineIp = config.machine.ip;
        if (config.machine?.port) machinePort = config.machine.port;
      }
    }

    if (!machineIp || !ZKLib) return [];

    // If on Vercel/cloud and device is a private LAN IP, skip to avoid 5s socket timeout
    const isCloud = !!(process.env.VERCEL || process.env.FIREBASE_APP_HOSTING || process.env.K_SERVICE);
    if (isCloud && isPrivateIp(machineIp)) {
      return [];
    }

    console.log(`[ZKLib] Attempting direct pull from Biometric Machine at ${machineIp}:${machinePort}...`);

    const zkInstance = new ZKLib({
      ip: machineIp,
      port: machinePort,
      timeout: 4000,
      inport: 5200,
    });

    await zkInstance.createSocket();
    const logs = await zkInstance.getAttendances();
    await zkInstance.disconnect();

    if (!logs || !logs.data) return [];

    const pulls: RawBiometricPunch[] = [];

    logs.data.forEach((record: any) => {
      if (record.recordTime) {
        const rt = new Date(record.recordTime);
        if (!isNaN(rt.getTime())) {
          const logDate = `${rt.getFullYear()}-${String(rt.getMonth() + 1).padStart(2, '0')}-${String(rt.getDate()).padStart(2, '0')}`;
          const logTime = `${String(rt.getHours()).padStart(2, '0')}:${String(rt.getMinutes()).padStart(2, '0')}:${String(rt.getSeconds()).padStart(2, '0')}`;

          const rawString = `${record.deviceUserId}_${logDate}_${logTime}_${machineIp}`;
          const hashId = crypto.createHash('sha256').update(rawString).digest('hex');

          pulls.push({
            id: hashId,
            biometricId: String(record.deviceUserId || ''),
            direction: 'In',
            logDate: logDate,
            logTime: logTime,
            deviceNo: machineIp,
            receivedAt: new Date().toISOString(),
            source: 'DIRECT_PULL',
          });
        }
      }
    });

    return pulls;
  } catch (error: any) {
    console.warn('[ZKLib] Notice: Machine direct pull skipped:', error.message || error);
    return [];
  }
}

// -------------------------------------------------------------
// MYSQL DATABASE CONNECTION LOGIC (Parallel Database Export)
// -------------------------------------------------------------
async function fetchMysqlPunches(): Promise<RawBiometricPunch[]> {
  try {
    let mysqlHost = process.env.BIOMETRIC_MYSQL_HOST || process.env.MYSQL_HOST || '';
    let mysqlUser = process.env.BIOMETRIC_MYSQL_USER || process.env.MYSQL_USER || '';
    let mysqlPassword = process.env.BIOMETRIC_MYSQL_PASSWORD || process.env.MYSQL_PASSWORD || '';
    let mysqlDatabase = process.env.BIOMETRIC_MYSQL_DATABASE || process.env.MYSQL_DATABASE || '';
    let mysqlPort = Number(process.env.BIOMETRIC_MYSQL_PORT || process.env.MYSQL_PORT) || 3306;
    let mysqlTable = process.env.BIOMETRIC_MYSQL_TABLE || process.env.MYSQL_TABLE || 'AttendanceLogs';

    if (!mysqlHost) {
      const configPath = getBiometricConfigPath();
      if (fs.existsSync(configPath)) {
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        const mysqlConfig = config.mysql;
        if (mysqlConfig?.host) mysqlHost = mysqlConfig.host;
        if (mysqlConfig?.user) mysqlUser = mysqlConfig.user;
        if (mysqlConfig?.password) mysqlPassword = mysqlConfig.password;
        if (mysqlConfig?.database) mysqlDatabase = mysqlConfig.database;
        if (mysqlConfig?.port) mysqlPort = mysqlConfig.port;
        if (mysqlConfig?.table) mysqlTable = mysqlConfig.table;
      }
    }

    if (!mysqlHost || !mysqlDatabase || !mysqlUser || !mysql) return [];

    const isCloud = !!(process.env.VERCEL || process.env.FIREBASE_APP_HOSTING || process.env.K_SERVICE);
    if (isCloud && isPrivateIp(mysqlHost)) {
      return [];
    }

    console.log(`[MySQL] Attempting pull from MySQL Database (${mysqlHost})...`);

    const connection = await mysql.createConnection({
      host: mysqlHost,
      user: mysqlUser,
      password: mysqlPassword || '',
      database: mysqlDatabase,
      port: mysqlPort,
      connectTimeout: 4000,
    });

    const [rows]: any = await connection.execute(`SELECT * FROM \`${mysqlTable}\``);
    await connection.end();

    const pulls: RawBiometricPunch[] = [];

    rows.forEach((row: any) => {
      const rawEmp = String(row.EmployeeCode || '').trim();
      if (!rawEmp || rawEmp === 'null' || rawEmp === 'undefined') return;

      let formattedLogDate = '';
      if (row.LogDate instanceof Date) {
        const dateOffset = new Date(row.LogDate.getTime() - row.LogDate.getTimezoneOffset() * 60000);
        formattedLogDate = dateOffset.toISOString().split('T')[0];
      } else if (typeof row.LogDate === 'string' && row.LogDate.trim() !== '') {
        formattedLogDate = row.LogDate.trim().split(' ')[0];
      } else if (row.LogDateTime) {
        if (row.LogDateTime instanceof Date) {
          const dateOffset = new Date(row.LogDateTime.getTime() - row.LogDateTime.getTimezoneOffset() * 60000);
          formattedLogDate = dateOffset.toISOString().split('T')[0];
        } else if (typeof row.LogDateTime === 'string') {
          formattedLogDate = row.LogDateTime.trim().split(' ')[0];
        }
      }
      if (formattedLogDate && formattedLogDate.length >= 10) {
        formattedLogDate = formattedLogDate.substring(0, 10);
      }
      // Reject unusable dates such as the truncated "2026-08-" rows that were
      // previously imported from MySQL and stored in local_biometric_db.json.
      formattedLogDate = normalizePunchDate(formattedLogDate);

      let formattedLogTime = '';
      if (row.LogTime instanceof Date) {
        formattedLogTime = row.LogTime.toISOString().split('T')[1].substring(0, 8);
      } else if (typeof row.LogTime === 'string' && row.LogTime.trim() !== '') {
        const parts = row.LogTime.trim().split(' ');
        formattedLogTime = parts.length > 1 ? parts[parts.length - 1] : row.LogTime.trim();
      } else if (row.LogDateTime) {
        if (row.LogDateTime instanceof Date) {
          formattedLogTime = row.LogDateTime.toISOString().split('T')[1].substring(0, 8);
        } else if (typeof row.LogDateTime === 'string') {
          const parts = row.LogDateTime.trim().split(' ');
          if (parts.length > 1) {
            formattedLogTime = parts[parts.length - 1];
          }
        }
      }
      if (formattedLogTime && formattedLogTime.length >= 8) {
        formattedLogTime = formattedLogTime.substring(0, 8);
      }
      // Validate the time as well so partially parsed values never reach Firestore.
      formattedLogTime = normalizePunchTime(formattedLogTime);

      const deviceNo = row.DeviceId || row.DeviceSerialNumber || 'MySQL';
      const biometricId = rawEmp;

      if (biometricId && formattedLogDate && formattedLogTime) {
        const rawString = `${biometricId}_${formattedLogDate}_${formattedLogTime}_${deviceNo}`;
        const hashId = crypto.createHash('sha256').update(rawString).digest('hex');

        pulls.push({
          id: hashId,
          biometricId: biometricId,
          direction: row.Direction || 'In',
          logDate: formattedLogDate,
          logTime: formattedLogTime,
          deviceNo: deviceNo,
          receivedAt: new Date().toISOString(),
          source: 'MYSQL_DB',
        });
      }
    });

    return pulls;
  } catch (error: any) {
    console.warn('[MySQL] Notice: MySQL pull skipped:', error.message || error);
    return [];
  }
}

// -------------------------------------------------------------
// 3-WAY HYBRID AGGREGATOR
// -------------------------------------------------------------
export async function getLocalPunches(): Promise<RawBiometricPunch[]> {
  const pushedLogs = getLocalJsonPunches();
  const existingIds = new Set(pushedLogs.map((p) => p.id));

  const directLogs = await fetchDirectMachinePunches();
  const mysqlLogs = await fetchMysqlPunches();

  let newPullsToSave = 0;

  for (const punch of directLogs) {
    if (!existingIds.has(punch.id)) {
      pushedLogs.push(punch);
      existingIds.add(punch.id);
      newPullsToSave++;
    }
  }

  for (const punch of mysqlLogs) {
    if (!existingIds.has(punch.id)) {
      pushedLogs.push(punch);
      existingIds.add(punch.id);
      newPullsToSave++;
    }
  }

  if (newPullsToSave > 0) {
    try {
      const targetPath = getBiometricDbPath();
      fs.writeFileSync(targetPath, JSON.stringify({ punches: pushedLogs }, null, 2), 'utf-8');
    } catch (_) {}
  }

  return pushedLogs.filter(
    (p) =>
      p.biometricId &&
      normalizePunchDate(p.logDate) !== '' &&
      normalizePunchTime(p.logTime) !== ''
  );
}
