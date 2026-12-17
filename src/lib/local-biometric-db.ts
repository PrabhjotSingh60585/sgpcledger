import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { normalizePunchDate, normalizePunchTime } from './biometric-normalize';

export type RawBiometricPunch = {
  id: string; // SHA256 deterministic ID
  biometricId: string;
  employeeCode?: string;
  staffName?: string;
  employeeId?: string;
  branchId?: string;
  direction?: string;
  logDate: string; // YYYY-MM-DD
  logTime: string; // HH:mm:ss
  deviceNo?: string;
  deviceName?: string;
  receivedAt: string; // ISO
  source: 'API_PUSH' | 'DIRECT_PULL' | 'MYSQL_DB' | 'SQL_WEBHOOK';
};

export type FetchBiometricOptions = {
  startDate?: string;
  endDate?: string;
  table?: string;
  limit?: number;
  config?: {
    host?: string;
    port?: number;
    user?: string;
    password?: string;
    database?: string;
    table?: string;
  };
  columnMapping?: {
    biometricId?: string;
    staffName?: string;
    logDate?: string;
    logTime?: string;
    direction?: string;
    deviceNo?: string;
  };
};

export function quoteMysqlIdentifier(identifier: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_$]*$/.test(identifier)) {
    throw new Error(`Invalid MySQL identifier: ${identifier}`);
  }
  return `\`${identifier}\``;
}

export function getBiometricDbPath(): string {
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

export function getBiometricConfigPath(): string {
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
  const normalizedIp = ip.toLowerCase();
  return (
    normalizedIp === 'localhost' ||
    normalizedIp === '::1' ||
    normalizedIp.startsWith('192.168.') ||
    normalizedIp.startsWith('10.') ||
    normalizedIp.startsWith('127.') ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(normalizedIp)
  );
}

function initDb() {
  try {
    const targetPath = getBiometricDbPath();
    if (!fs.existsSync(targetPath)) {
      const dir = path.dirname(targetPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(targetPath, JSON.stringify({ punches: [], mappings: {} }, null, 2), 'utf-8');
    }
  } catch (_) {
    // In read-only cloud filesystems (Vercel), ignore safely
  }
}

// -------------------------------------------------------------
// WEBHOOK (API PUSH) LOGIC
// -------------------------------------------------------------
export function saveLocalPunches(
  newPunches: (Omit<RawBiometricPunch, 'id' | 'receivedAt' | 'source'> & { source?: RawBiometricPunch['source'] })[]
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
          source: punch.source || 'API_PUSH',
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
      } catch (writeErr: unknown) {
        console.warn('[Local Biometric DB Safe Notice]: Read-only filesystem. Punches kept in memory.');
      }
    }

    return { saved, duplicates };
  } catch (error) {
    console.warn('[Local Biometric DB Warning]: Failed to write local biometric db:', error);
    return { saved: 0, duplicates: 0 };
  }
}

export function saveLocalBiometricPunch(punch: Partial<RawBiometricPunch> & { biometricId: string; logDate: string; logTime: string }) {
  return saveLocalPunches([
    {
      biometricId: punch.biometricId,
      employeeCode: punch.employeeCode || punch.biometricId,
      staffName: punch.staffName,
      employeeId: punch.employeeId,
      logDate: punch.logDate,
      logTime: punch.logTime,
      direction: punch.direction || 'IN',
      deviceNo: punch.deviceNo || '1',
      source: punch.source || 'SQL_WEBHOOK',
    },
  ]);
}

export function getLocalJsonPunches(): RawBiometricPunch[] {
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

export function getLocalBiometricPunches(limit = 100, options?: FetchBiometricOptions): RawBiometricPunch[] {
  let punches = getLocalJsonPunches();
  if (options?.startDate) {
    punches = punches.filter((p) => p.logDate >= options.startDate!);
  }
  if (options?.endDate) {
    punches = punches.filter((p) => p.logDate <= options.endDate!);
  }
  return punches.slice(0, limit);
}

export function getBiometricMapping(biometricId: string): string | null {
  try {
    initDb();
    const targetPath = getBiometricDbPath();
    if (fs.existsSync(targetPath)) {
      const data = fs.readFileSync(targetPath, 'utf-8');
      const parsed = JSON.parse(data);
      const mappings: Record<string, string> = parsed.mappings || {};
      return mappings[biometricId] ?? null;
    }
    return null;
  } catch (e) {
    console.warn('[Local Biometric DB] Mapping read error:', e);
    return null;
  }
}

export function getAllBiometricMappings(): Record<string, string> {
  try {
    initDb();
    const targetPath = getBiometricDbPath();
    if (fs.existsSync(targetPath)) {
      const data = fs.readFileSync(targetPath, 'utf-8');
      const parsed = JSON.parse(data);
      return parsed.mappings || {};
    }
    return {};
  } catch (e) {
    console.warn('[Local Biometric DB] Mapping read error:', e);
    return {};
  }
}

export function saveBiometricMapping(biometricId: string, employeeId: string): boolean {
  try {
    initDb();
    const targetPath = getBiometricDbPath();
    if (fs.existsSync(targetPath)) {
      const data = fs.readFileSync(targetPath, 'utf-8');
      const parsed = JSON.parse(data);
      const punches: RawBiometricPunch[] = parsed.punches || [];
      const mappings: Record<string, string> = parsed.mappings || {};
      mappings[biometricId] = employeeId;

      punches.forEach((p) => {
        if (p.biometricId === biometricId) {
          p.employeeId = employeeId;
        }
      });

      fs.writeFileSync(targetPath, JSON.stringify({ punches, mappings }, null, 2), 'utf-8');
      return true;
    }
    return false;
  } catch (e) {
    console.warn('[Local Biometric DB] Mapping save error:', e);
    return false;
  }
}

// -------------------------------------------------------------
// DIRECT IP CONNECTION LOGIC (ZKLib Pull)
// -------------------------------------------------------------
export async function fetchDirectMachinePunches(options?: FetchBiometricOptions): Promise<RawBiometricPunch[]> {
  let machineIp = options?.config?.host || process.env.BIOMETRIC_DEVICE_IP || process.env.BIOMETRIC_MACHINE_IP || '';
  let machinePort = options?.config?.port || Number(process.env.BIOMETRIC_DEVICE_PORT || process.env.BIOMETRIC_MACHINE_PORT) || 4370;

  if (!machineIp) {
    const configPath = getBiometricConfigPath();
    if (fs.existsSync(configPath)) {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      if (config.machine?.ip) machineIp = config.machine.ip;
      if (config.machine?.port) machinePort = config.machine.port;
    }
  }

  if (!machineIp) return [];
  const zkMod: any = await import('node-zklib').catch(() => null);
  const ZKLib = zkMod?.default ?? zkMod;
  if (!ZKLib) throw new Error('ZKTeco device driver is not available in this server environment.');

  const isCloud = !!(process.env.VERCEL || process.env.FIREBASE_APP_HOSTING || process.env.K_SERVICE);
  if (isCloud && isPrivateIp(machineIp)) {
    throw new Error('This server cannot reach a private LAN device. Use the terminal\'s ADMS push or configure the attendance software API Integration to POST punches to /api/biometric/sync with the branch Bearer API key.');
  }

  console.log(`[ZKLib] Attempting direct pull from Biometric Machine at ${machineIp}:${machinePort}...`);

  const zkInstance = new ZKLib({
    ip: machineIp,
    port: machinePort,
    timeout: 4000,
    inport: 5200,
  });

  let logs: any;
  let connected = false;
  try {
    await zkInstance.createSocket();
    connected = true;
    logs = await zkInstance.getAttendances();
  } finally {
    if (connected) {
      try {
        await zkInstance.disconnect();
      } catch (disconnectError: unknown) {
        console.warn('[ZKLib] Device disconnect notice:', (disconnectError instanceof Error ? disconnectError.message : String(disconnectError)) || disconnectError);
      }
    }
  }

  if (!logs || !Array.isArray(logs.data)) return [];

  const pulls: RawBiometricPunch[] = [];

  logs.data.forEach((record: any) => {
    if (record.recordTime) {
      const rt = new Date(record.recordTime);
      if (!isNaN(rt.getTime())) {
        const logDate = `${rt.getFullYear()}-${String(rt.getMonth() + 1).padStart(2, '0')}-${String(rt.getDate()).padStart(2, '0')}`;
        const logTime = `${String(rt.getHours()).padStart(2, '0')}:${String(rt.getMinutes()).padStart(2, '0')}:${String(rt.getSeconds()).padStart(2, '0')}`;

        const cleanDate = normalizePunchDate(logDate);
        const cleanTime = normalizePunchTime(logTime);

        if (!cleanDate || !cleanTime) return;
        if (options?.startDate && cleanDate < options.startDate) return;
        if (options?.endDate && cleanDate > options.endDate) return;

        const bId = String(record.deviceUserId || '').trim();
        if (!bId) return;

        const rawString = `${bId}_${cleanDate}_${cleanTime}_${machineIp}`;
        const hashId = crypto.createHash('sha256').update(rawString).digest('hex');

        pulls.push({
          id: hashId,
          biometricId: bId,
          employeeCode: bId,
          direction: 'In',
          logDate: cleanDate,
          logTime: cleanTime,
          deviceNo: machineIp,
          receivedAt: new Date().toISOString(),
          source: 'DIRECT_PULL',
        });
      }
    }
  });

  return pulls;
}

// -------------------------------------------------------------
// MYSQL DATABASE CONNECTION LOGIC (Configurable Columns & Date Range)
// -------------------------------------------------------------
export async function fetchMysqlPunches(options?: FetchBiometricOptions): Promise<RawBiometricPunch[]> {
  try {
    let mysqlHost = options?.config?.host || process.env.BIOMETRIC_MYSQL_HOST || process.env.MYSQL_HOST || '';
    let mysqlUser = options?.config?.user || process.env.BIOMETRIC_MYSQL_USER || process.env.MYSQL_USER || '';
    let mysqlPassword = options?.config?.password !== undefined ? options.config.password : (process.env.BIOMETRIC_MYSQL_PASSWORD || process.env.MYSQL_PASSWORD || '');
    let mysqlDatabase = options?.config?.database || process.env.BIOMETRIC_MYSQL_DATABASE || process.env.MYSQL_DATABASE || '';
    let mysqlPort = options?.config?.port || Number(process.env.BIOMETRIC_MYSQL_PORT || process.env.MYSQL_PORT) || 3306;
    let mysqlTable = options?.table || options?.config?.table || process.env.BIOMETRIC_MYSQL_TABLE || process.env.MYSQL_TABLE || 'AttendanceLogs';

    if (!mysqlHost) {
      const configPath = getBiometricConfigPath();
      if (fs.existsSync(configPath)) {
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        const mysqlConfig = config.mysql;
        if (mysqlConfig?.host) mysqlHost = mysqlConfig.host;
        if (mysqlConfig?.user) mysqlUser = mysqlConfig.user;
        if (mysqlConfig?.password !== undefined) mysqlPassword = mysqlConfig.password;
        if (mysqlConfig?.database) mysqlDatabase = mysqlConfig.database;
        if (mysqlConfig?.port) mysqlPort = mysqlConfig.port;
        if (mysqlConfig?.table) mysqlTable = mysqlConfig.table;
      }
    }

    if (!mysqlHost || !mysqlDatabase || !mysqlUser) return [];
    const mysql: any = await import('mysql2/promise').catch(() => null);
    if (!mysql) throw new Error('MySQL driver is not available in this server environment.');

    const isCloud = !!(process.env.VERCEL || process.env.FIREBASE_APP_HOSTING || process.env.K_SERVICE);
    if (isCloud && isPrivateIp(mysqlHost)) {
      throw new Error('This hosted server cannot reach a private/local MySQL server. For cloud sync without Python, configure the attendance software to POST punches to /api/biometric/sync with the branch Bearer API key, or enable ADMS push. Direct SQL requires a database host reachable from the cloud.');
    }

    console.log(`[MySQL] Querying MySQL Database (${mysqlHost}:${mysqlPort}/${mysqlDatabase}, table: ${mysqlTable})...`);
    const tableIdentifier = quoteMysqlIdentifier(mysqlTable);

    const connection = await mysql.createConnection({
      host: mysqlHost,
      user: mysqlUser,
      password: mysqlPassword || '',
      database: mysqlDatabase,
      port: mysqlPort,
      connectTimeout: 2000,
    });

    const limit = Math.min(5000, Math.max(1, Math.trunc(Number(options?.limit) || 5000)));
    const limitClause = `LIMIT ${limit}`;
    const colMap = options?.columnMapping || {};
    const startDate = options?.startDate ? normalizePunchDate(options.startDate) : '';
    const endDate = options?.endDate ? normalizePunchDate(options.endDate) : '';
    if ((options?.startDate && !startDate) || (options?.endDate && !endDate)) {
      throw new Error('Invalid date range. Use YYYY-MM-DD dates.');
    }
    if (startDate && endDate && startDate > endDate) {
      throw new Error('Start date must be on or before end date.');
    }

    const dateConditions: string[] = [];
    const dateParameters: string[] = [];
    if (colMap.logDate && startDate) {
      dateConditions.push(`DATE(${quoteMysqlIdentifier(colMap.logDate)}) >= ?`);
      dateParameters.push(startDate);
    }
    if (colMap.logDate && endDate) {
      dateConditions.push(`DATE(${quoteMysqlIdentifier(colMap.logDate)}) <= ?`);
      dateParameters.push(endDate);
    }
    const whereClause = dateConditions.length ? `WHERE ${dateConditions.join(' AND ')}` : '';
    let rows: any[] = [];
    try {
      try {
        const [result]: any = await connection.execute(
          `SELECT * FROM ${tableIdentifier} ${whereClause} ORDER BY id DESC ${limitClause}`,
          dateParameters
        );
        rows = Array.isArray(result) ? result : [];
      } catch {
        // Some attendance tables do not have an id column.
        const [fallback]: any = await connection.execute(
          `SELECT * FROM ${tableIdentifier} ${whereClause} ${limitClause}`,
          dateParameters
        );
        rows = Array.isArray(fallback) ? fallback : [];
      }
    } finally {
      await connection.end();
    }

    const pulls: RawBiometricPunch[] = [];

    rows.forEach((row: any) => {
      // Support custom column mapping + universal machine software column conventions
      const rawEmp = String(
        (colMap.biometricId && row[colMap.biometricId]) ||
        row.EmployeeCode ||
        row.EmpCode ||
        row.BiometricID ||
        row.EnrollmentId ||
        row.UserId ||
        row.empId ||
        row.biometricId ||
        row.Badgenumber ||
        row.CardNo ||
        row.PIN ||
        ''
      ).trim();

      if (!rawEmp || rawEmp === 'null' || rawEmp === 'undefined') return;

      const staffName = String(
        (colMap.staffName && row[colMap.staffName]) ||
        row.EmployeeName ||
        row.Name ||
        row.StaffName ||
        row.EmpName ||
        row.UserName ||
        ''
      ).trim();

      // Extract LogDate
      let formattedLogDate = '';
      const rawDateVal = (colMap.logDate && row[colMap.logDate]) || row.LogDate || row.PunchDate || row.Date || row.AttDate;
      const rawDateTimeVal = row.LogDateTime || row.PunchDateAndTime || row.PunchDateTime || row.PunchTime || row.DateTime;

      if (rawDateVal instanceof Date) {
        const dateOffset = new Date(rawDateVal.getTime() - rawDateVal.getTimezoneOffset() * 60000);
        formattedLogDate = dateOffset.toISOString().split('T')[0];
      } else if (typeof rawDateVal === 'string' && rawDateVal.trim() !== '') {
        formattedLogDate = rawDateVal.trim().split(' ')[0];
      } else if (rawDateTimeVal) {
        if (rawDateTimeVal instanceof Date) {
          const dateOffset = new Date(rawDateTimeVal.getTime() - rawDateTimeVal.getTimezoneOffset() * 60000);
          formattedLogDate = dateOffset.toISOString().split('T')[0];
        } else if (typeof rawDateTimeVal === 'string') {
          formattedLogDate = rawDateTimeVal.trim().split(' ')[0];
        }
      }

      formattedLogDate = normalizePunchDate(formattedLogDate);
      if (!formattedLogDate) return;

      // Filter by Date Range if specified
      if (startDate && formattedLogDate < startDate) return;
      if (endDate && formattedLogDate > endDate) return;

      // Extract LogTime
      let formattedLogTime = '';
      const rawTimeVal = (colMap.logTime && row[colMap.logTime]) || row.LogTime || row.PunchTime || row.Time || row.AttTime;

      if (rawTimeVal instanceof Date) {
        formattedLogTime = rawTimeVal.toISOString().split('T')[1]?.substring(0, 8) || '';
      } else if (typeof rawTimeVal === 'string' && rawTimeVal.trim() !== '') {
        const parts = rawTimeVal.trim().split(' ');
        formattedLogTime = parts.length > 1 ? parts[parts.length - 1] : rawTimeVal.trim();
      } else if (rawDateTimeVal) {
        if (rawDateTimeVal instanceof Date) {
          formattedLogTime = rawDateTimeVal.toISOString().split('T')[1]?.substring(0, 8) || '';
        } else if (typeof rawDateTimeVal === 'string') {
          const parts = rawDateTimeVal.trim().split(' ');
          if (parts.length > 1) {
            formattedLogTime = parts[parts.length - 1];
          }
        }
      }

      formattedLogTime = normalizePunchTime(formattedLogTime);
      if (!formattedLogTime) return;

      const deviceNo = String(
        (colMap.deviceNo && row[colMap.deviceNo]) ||
        row.DeviceId ||
        row.DeviceNo ||
        row.MachineNo ||
        row.TerminalId ||
        row.DeviceSerialNumber ||
        'MySQL'
      ).trim();

      const direction = String(
        (colMap.direction && row[colMap.direction]) ||
        row.Direction ||
        row.PunchType ||
        row.Type ||
        row.InOutMode ||
        row.PunchMode ||
        'In'
      ).trim();

      const rawString = `${rawEmp}_${formattedLogDate}_${formattedLogTime}_${deviceNo}`;
      const hashId = crypto.createHash('sha256').update(rawString).digest('hex');

      pulls.push({
        id: hashId,
        biometricId: rawEmp,
        employeeCode: rawEmp,
        staffName: staffName || undefined,
        direction,
        logDate: formattedLogDate,
        logTime: formattedLogTime,
        deviceNo,
        receivedAt: new Date().toISOString(),
        source: 'MYSQL_DB',
      });
    });

    return pulls;
  } catch (error: unknown) {
    console.warn('[MySQL] Notice: MySQL pull skipped:', (error instanceof Error ? error.message : String(error)) || error);
    throw error;
  }
}

// -------------------------------------------------------------
// 3-WAY HYBRID AGGREGATOR WITH DATE RANGE
// -------------------------------------------------------------
export async function getLocalPunches(options?: FetchBiometricOptions): Promise<RawBiometricPunch[]> {
  const pushedLogs = getLocalJsonPunches();
  const existingIds = new Set(pushedLogs.map((p) => p.id));

  let directLogs: RawBiometricPunch[] = [];
  let mysqlLogs: RawBiometricPunch[] = [];
  try {
    directLogs = await fetchDirectMachinePunches(options);
  } catch (error: unknown) {
    console.warn('[Biometric Pull] Direct device source unavailable:', (error instanceof Error ? error.message : String(error)) || error);
  }
  try {
    mysqlLogs = await fetchMysqlPunches(options);
  } catch (error: unknown) {
    console.warn('[Biometric Pull] MySQL source unavailable:', (error instanceof Error ? error.message : String(error)) || error);
  }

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

  let filtered = pushedLogs.filter(
    (p) =>
      p.biometricId &&
      normalizePunchDate(p.logDate) !== '' &&
      normalizePunchTime(p.logTime) !== ''
  );

  if (options?.startDate) {
    filtered = filtered.filter((p) => p.logDate >= options.startDate!);
  }
  if (options?.endDate) {
    filtered = filtered.filter((p) => p.logDate <= options.endDate!);
  }

  return filtered;
}
