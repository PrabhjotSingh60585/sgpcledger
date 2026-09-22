import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import mysql from 'mysql2/promise';

// @ts-ignore
import ZKLib from 'node-zklib';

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

const DB_FILE_PATH = path.join(process.cwd(), 'local_biometric_db.json');

function initDb() {
  if (!fs.existsSync(DB_FILE_PATH)) {
    fs.writeFileSync(DB_FILE_PATH, JSON.stringify({ punches: [] }, null, 2), 'utf-8');
  }
}

// -------------------------------------------------------------
// WEBHOOK (API PUSH) LOGIC
// -------------------------------------------------------------
export function saveLocalPunches(newPunches: Omit<RawBiometricPunch, 'id' | 'receivedAt' | 'source'>[]): { saved: number, duplicates: number } {
  try {
    initDb();
    const existingPunches = getLocalJsonPunches();
    const existingIds = new Set(existingPunches.map(p => p.id));
    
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
          source: 'API_PUSH'
        });
        existingIds.add(hashId);
        saved++;
      } else {
        duplicates++;
      }
    }

    if (saved > 0) {
      fs.writeFileSync(DB_FILE_PATH, JSON.stringify({ punches: existingPunches }, null, 2), 'utf-8');
    }

    return { saved, duplicates };
  } catch (error) {
    console.error('Failed to write to local biometric db:', error);
    throw new Error('Failed to save biometric logs locally');
  }
}

function getLocalJsonPunches(): RawBiometricPunch[] {
  try {
    initDb();
    const data = fs.readFileSync(DB_FILE_PATH, 'utf-8');
    const parsed = JSON.parse(data);
    return parsed.punches || [];
  } catch (error) {
    console.error('Failed to read local biometric db:', error);
    return [];
  }
}

// -------------------------------------------------------------
// DIRECT IP CONNECTION LOGIC
// -------------------------------------------------------------
async function fetchDirectMachinePunches(): Promise<RawBiometricPunch[]> {
  try {
    const configPath = path.join(process.cwd(), 'biometric.config.json');
    if (!fs.existsSync(configPath)) return [];
    
    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    const machineConfig = config.machine;

    if (!machineConfig || !machineConfig.ip) return [];

    console.log(`[ZKLib] Attempting direct pull from Biometric Machine at ${machineConfig.ip}:${machineConfig.port || 4370}...`);
    
    const zkInstance = new ZKLib({
        ip: machineConfig.ip,
        port: machineConfig.port || 4370,
        timeout: 5000,
        inport: 5200 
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
              
              const rawString = `${record.deviceUserId}_${logDate}_${logTime}_${machineConfig.ip}`;
              const hashId = crypto.createHash('sha256').update(rawString).digest('hex');

              pulls.push({
                id: hashId,
                biometricId: String(record.deviceUserId || ''),
                direction: 'In',
                logDate: logDate,
                logTime: logTime,
                deviceNo: machineConfig.ip,
                receivedAt: new Date().toISOString(),
                source: 'DIRECT_PULL'
              });
          }
      }
    });

    return pulls;
  } catch (error: any) {
    console.error('[ZKLib] Failed to pull directly from Biometric Machine:', error.message || error);
    return [];
  }
}

// -------------------------------------------------------------
// MYSQL DATABASE CONNECTION LOGIC (Parallel Database Export)
// -------------------------------------------------------------
async function fetchMysqlPunches(): Promise<RawBiometricPunch[]> {
  try {
    const configPath = path.join(process.cwd(), 'biometric.config.json');
    if (!fs.existsSync(configPath)) return [];
    
    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    const mysqlConfig = config.mysql;

    if (!mysqlConfig || !mysqlConfig.host || !mysqlConfig.database) return [];

    console.log(`[MySQL] Attempting direct pull from local MySQL Database...`);
    
    const connection = await mysql.createConnection({
      host: mysqlConfig.host,
      user: mysqlConfig.user,
      password: mysqlConfig.password || '',
      database: mysqlConfig.database,
      port: mysqlConfig.port || 3306,
    });
    
    const tableName = mysqlConfig.table || 'AttendanceLogs';
    // VERY IMPORTANT: Do NOT inject table names dynamically without validation in a real app, but this is a local config string.
    const [rows]: any = await connection.execute(`SELECT * FROM \`${tableName}\``);
    await connection.end();

    const pulls: RawBiometricPunch[] = [];

    rows.forEach((row: any) => {
      let formattedLogDate = '';
      if (row.LogDate instanceof Date) {
        const dateOffset = new Date(row.LogDate.getTime() - (row.LogDate.getTimezoneOffset() * 60000));
        formattedLogDate = dateOffset.toISOString().split('T')[0];
      } else if (typeof row.LogDate === 'string' && row.LogDate.trim() !== '') {
        formattedLogDate = row.LogDate.split(' ')[0];
      } else if (row.LogDateTime) {
        // Fallback to LogDateTime if LogDate is missing
        if (row.LogDateTime instanceof Date) {
            const dateOffset = new Date(row.LogDateTime.getTime() - (row.LogDateTime.getTimezoneOffset() * 60000));
            formattedLogDate = dateOffset.toISOString().split('T')[0];
        } else if (typeof row.LogDateTime === 'string') {
            formattedLogDate = row.LogDateTime.split(' ')[0];
        }
      }

      let formattedLogTime = '';
      if (row.LogTime instanceof Date) {
        formattedLogTime = row.LogTime.toISOString().split('T')[1].substring(0, 8);
      } else if (typeof row.LogTime === 'string' && row.LogTime.trim() !== '') {
        formattedLogTime = row.LogTime;
      } else if (row.LogDateTime) {
        // Fallback to LogDateTime if LogTime is missing
        if (row.LogDateTime instanceof Date) {
            formattedLogTime = row.LogDateTime.toISOString().split('T')[1].substring(0, 8);
        } else if (typeof row.LogDateTime === 'string') {
            const parts = row.LogDateTime.split(' ');
            if (parts.length > 1) {
                formattedLogTime = parts[1];
            }
        }
      }

      const deviceNo = row.DeviceId || row.DeviceSerialNumber || 'MySQL';
      const biometricId = String(row.EmployeeCode || '');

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
            source: 'MYSQL_DB'
          });
      }
    });

    return pulls;
  } catch (error: any) {
    console.error('[MySQL] Failed to read from MySQL database:', error.message || error);
    return [];
  }
}

// -------------------------------------------------------------
// 3-WAY HYBRID AGGREGATOR
// -------------------------------------------------------------
export async function getLocalPunches(): Promise<RawBiometricPunch[]> {
  // 1. Get all pushed logs from the local JSON DB
  const pushedLogs = getLocalJsonPunches();
  const existingIds = new Set(pushedLogs.map(p => p.id));

  // 2. Try to pull directly from the machine (Silent fail if offline)
  const directLogs = await fetchDirectMachinePunches();

  // 3. Try to pull directly from MySQL DB (Silent fail if offline/unconfigured)
  const mysqlLogs = await fetchMysqlPunches();

  let newPullsToSave = 0;

  // Merge ZKLib Direct Logs
  for (const punch of directLogs) {
    if (!existingIds.has(punch.id)) {
      pushedLogs.push(punch);
      existingIds.add(punch.id);
      newPullsToSave++;
    }
  }

  // Merge MySQL Logs
  for (const punch of mysqlLogs) {
    if (!existingIds.has(punch.id)) {
      pushedLogs.push(punch);
      existingIds.add(punch.id);
      newPullsToSave++;
    }
  }

  // Cache newly discovered pulls back to the local DB
  if (newPullsToSave > 0) {
    try {
      fs.writeFileSync(DB_FILE_PATH, JSON.stringify({ punches: pushedLogs }, null, 2), 'utf-8');
    } catch(e) {}
  }

  return pushedLogs.filter(p => p.biometricId && p.logDate);
}
