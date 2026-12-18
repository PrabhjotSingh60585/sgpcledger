import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import zlib from 'zlib';
import { getBiometricDbPath, getBiometricConfigPath } from './local-biometric-db';
import { normalizePunchDate, normalizePunchTime } from './biometric-normalize';

let mysql: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  mysql = require('mysql2/promise');
} catch (_) {}

export interface FkPunchRecord {
  userId: string;
  devId: string;
  ioTime: string;
  logDate: string;
  logTime: string;
  verifyMode: number | string;
  ioMode: number | string;
  direction: 'In' | 'Out';
  rawRecord?: any;
}

/**
 * Parses BSCommBuffer binary stream sent by Realtime biometric machines.
 * Format:
 * [0..3]: Int32 Little-Endian length of UTF-8 JSON metadata string
 * [4..4+length]: UTF-8 JSON metadata (e.g. {"fk_bin_data_lib":"M50","user_id":"101","verify_mode":1,"io_mode":0,"io_time":"2026-11-21 11:30:00"})
 * [4+length..]: Optional binary payload (photo, template)
 */
export function parseFkCommBuffer(buffer: Buffer): { jsonPayload: any; binaryData: Buffer | null } | null {
  if (!buffer || buffer.length < 4) return null;

  // 1. Support Gzipped payload (0x1f 0x8b) sent by RealTime machines
  let rawBuf = buffer;
  if (rawBuf.length >= 2 && rawBuf[0] === 0x1f && rawBuf[1] === 0x8b) {
    try {
      rawBuf = zlib.gunzipSync(rawBuf);
    } catch (_) {}
  }

  // 2. BSCommBuffer with 4-byte little endian JSON length prefix
  try {
    const jsonLen = rawBuf.readInt32LE(0);
    if (jsonLen > 0 && jsonLen <= rawBuf.length - 4) {
      const jsonStr = rawBuf.toString('utf8', 4, 4 + jsonLen);
      const jsonPayload = JSON.parse(jsonStr);
      let binaryData: Buffer | null = null;
      const binOffset = 4 + jsonLen;
      if (rawBuf.length >= binOffset + 4) {
        const binLen = rawBuf.readInt32LE(binOffset);
        if (binLen > 0 && rawBuf.length >= binOffset + 4 + binLen) {
          binaryData = rawBuf.subarray(binOffset + 4, binOffset + 4 + binLen);
        }
      }
      return { jsonPayload, binaryData };
    }
  } catch (err) {
    // If not standard BSCommBuffer, fall through
  }

  // 3. Leading JSON extraction (brace-aware parser matching RealTime SDK extractLeadingJson)
  try {
    const start = rawBuf.indexOf(0x7b); // '{'
    if (start !== -1) {
      let depth = 0;
      let inStr = false;
      let esc = false;
      for (let i = start; i < rawBuf.length; i++) {
        const b = rawBuf[i];
        if (inStr) {
          if (esc) esc = false;
          else if (b === 0x5c) esc = true; // '\'
          else if (b === 0x22) inStr = false; // '"'
          continue;
        }
        if (b === 0x22) inStr = true;
        else if (b === 0x7b) depth++;
        else if (b === 0x7d) {
          depth--;
          if (depth === 0) {
            const jsonText = rawBuf.toString('utf8', start, i + 1);
            const jsonPayload = JSON.parse(jsonText);
            const remaining = rawBuf.subarray(i + 1);
            return { jsonPayload, binaryData: remaining.length > 0 ? remaining : null };
          }
        }
      }
    }
  } catch (_) {}

  // 4. Fallback: Check if the buffer is a raw UTF-8 JSON string
  try {
    const text = rawBuf.toString('utf8').trim();
    if (text.startsWith('{') || text.startsWith('[')) {
      return { jsonPayload: JSON.parse(text), binaryData: null };
    }
  } catch (_) {}

  return null;
}

/**
 * Normalizes punch date/time from various Realtime machine formats
 */
export function parseFkDateTime(rawIoTime?: string): { logDate: string; logTime: string; fullIso: string } {
  const now = new Date();
  if (!rawIoTime) {
    const logDate = now.toISOString().split('T')[0];
    const logTime = now.toTimeString().split(' ')[0];
    return { logDate, logTime, fullIso: `${logDate}T${logTime}` };
  }

  const str = String(rawIoTime).trim();

  // Format: "YYYY-MM-DD HH:mm:ss" or "YYYY/MM/DD HH:mm:ss"
  if (str.includes(' ') || str.includes('T')) {
    const sep = str.includes('T') ? 'T' : ' ';
    const [datePart, timePart] = str.split(sep);
    const logDate = normalizePunchDate(datePart) || now.toISOString().split('T')[0];
    const logTime = normalizePunchTime(timePart) || now.toTimeString().split(' ')[0];
    return { logDate, logTime, fullIso: `${logDate}T${logTime}` };
  }

  // Format: "YYYYMMDDHHmmss" (14 chars)
  if (/^\d{14}$/.test(str)) {
    const y = str.substring(0, 4);
    const m = str.substring(4, 6);
    const d = str.substring(6, 8);
    const hh = str.substring(8, 10);
    const mm = str.substring(10, 12);
    const ss = str.substring(12, 14);
    const logDate = `${y}-${m}-${d}`;
    const logTime = `${hh}:${mm}:${ss}`;
    return { logDate, logTime, fullIso: `${logDate}T${logTime}` };
  }

  // Fallback
  const logDate = now.toISOString().split('T')[0];
  const logTime = now.toTimeString().split(' ')[0];
  return { logDate, logTime, fullIso: `${logDate}T${logTime}` };
}

/**
 * Ingests a Realtime FK punch into local JSON store, MySQL, and returns normalized punch
 */
export async function processRealtimeFkPunch(punch: {
  userId: string;
  devId?: string;
  ioTime?: string;
  verifyMode?: number | string;
  ioMode?: number | string;
  staffName?: string;
  rawPayload?: any;
  skipLocalPersistence?: boolean;
}): Promise<FkPunchRecord> {
  const { logDate, logTime } = parseFkDateTime(punch.ioTime);
  const devId = String(punch.devId || '1').trim();
  const userId = String(punch.userId || '').trim();

  const ioModeNum = Number(punch.ioMode);
  const direction: 'In' | 'Out' = ioModeNum === 1 ? 'Out' : 'In';
  const verifyMode = punch.verifyMode !== undefined ? punch.verifyMode : 1;

  const record: FkPunchRecord = {
    userId,
    devId,
    ioTime: `${logDate} ${logTime}`,
    logDate,
    logTime,
    verifyMode,
    ioMode: punch.ioMode !== undefined ? punch.ioMode : 0,
    direction,
    rawRecord: punch.rawPayload || punch,
  };

  if (punch.skipLocalPersistence) return record;

  // 1. Persist to local JSON DB (local_biometric_db.json)
  try {
    const dbPath = getBiometricDbPath();
    let localData: { punches: any[] } = { punches: [] };
    if (fs.existsSync(dbPath)) {
      try {
        localData = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
      } catch (_) {}
    }
    if (!Array.isArray(localData.punches)) localData.punches = [];

    const punchId = crypto
      .createHash('sha256')
      .update(`${userId}_${logDate}_${logTime}_${devId}`)
      .digest('hex');

    const exists = localData.punches.some((p: any) => p.id === punchId || (p.biometricId === userId && p.logDate === logDate && p.logTime === logTime));

    if (!exists) {
      localData.punches.unshift({
        id: punchId,
        biometricId: userId,
        employeeCode: userId,
        staffName: punch.staffName || '',
        direction,
        logDate,
        logTime,
        deviceNo: devId,
        deviceName: `Realtime FK Device [${devId}]`,
        receivedAt: new Date().toISOString(),
        source: 'API_PUSH',
        verifyMode,
      });

      // Keep recent 10,000 punches locally
      if (localData.punches.length > 10000) {
        localData.punches = localData.punches.slice(0, 10000);
      }

      fs.writeFileSync(dbPath, JSON.stringify(localData, null, 2), 'utf8');
      console.log(`[Realtime FK Server] Saved punch for User ${userId} at ${logDate} ${logTime} (Device: ${devId})`);
    }
  } catch (err: any) {
    console.warn('[Realtime FK Server] Local DB write notice:', err.message);
  }

  // 2. Persist to MySQL on port 3306 if available
  try {
    if (mysql) {
      const conn = await mysql.createConnection({
        host: '127.0.0.1',
        user: 'root',
        password: '',
        port: 3306,
        connectTimeout: 1000,
      });

      const databases = ['sgpc ledger', 'Attendance_DB', 'Realsoftwebuser'];
      for (const dbName of databases) {
        try {
          await conn.query(`USE \`${dbName}\``);

          // Insert into AttendanceLogs
          await conn.query(
            `INSERT INTO AttendanceLogs (EmployeeCode, EmployeeName, LogDate, LogTime, Direction, DeviceId)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [userId, punch.staffName || null, logDate, logTime, direction, devId]
          );

          // Insert into DeviceLogs_2026
          await conn.query(
            `INSERT INTO DeviceLogs_2026 (DeviceId, UserId, LogDate, Direction, AttDate, AttTime, LogDateTime, EmployeeCode, EmployeeName)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [devId, userId, logDate, direction, logDate, logTime, `${logDate} ${logTime}`, userId, punch.staffName || null]
          );

          // Insert into GLog
          await conn.query(
            `INSERT INTO GLog (DEV_ID, USER_ID, VERIFY_MODE, IO_MODE, IO_TIME)
             VALUES (?, ?, ?, ?, ?)`,
            [devId, userId, typeof verifyMode === 'number' ? verifyMode : 1, typeof punch.ioMode === 'number' ? punch.ioMode : 0, `${logDate} ${logTime}`]
          );

          // Insert into tbl_realtime_glog
          await conn.query(
            `INSERT INTO tbl_realtime_glog (update_time, device_id, user_id, verify_mode, io_mode, io_time)
             VALUES (NOW(), ?, ?, ?, ?, ?)`,
            [devId, userId, String(verifyMode), direction, `${logDate} ${logTime}`]
          );
        } catch (_) {}
      }

      await conn.end();
    }
  } catch (_) {}

  return record;
}

/**
 * Encodes a UTF-8 command parameter string into BSCommBuffer format:
 * [4-byte LE uint32 (bytes.length + 1)][UTF-8 bytes][0x00 terminator]
 * Matches `createBSCommBufferFromString` in SDK_Php_Mongo/index.php.
 */
export function encodeFkCommString(commandParameterText: string): Buffer {
  if (!commandParameterText) {
    return Buffer.alloc(4, 0);
  }
  const textBytes = Buffer.from(commandParameterText, 'utf8');
  const out = Buffer.alloc(4 + textBytes.length + 1);
  out.writeUInt32LE(textBytes.length + 1, 0);
  textBytes.copy(out, 4);
  out[4 + textBytes.length] = 0;
  return out;
}

/**
 * Extracts multiple back-to-back JSON records from a binary GET_LOG_DATA stream
 * (supporting optional gzip compression and BSComm string/binary wrapping).
 * Matches `saveDownloadedLogData` in SDK_Php_Mongo/index.php.
 */
export function extractAllLeadingJsons(rawInput: Buffer): any[] {
  if (!rawInput || rawInput.length === 0) return [];
  let buf = rawInput;
  if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    try {
      buf = zlib.gunzipSync(buf);
    } catch (_) {}
  }

  // If BSComm wrapped ([lenText][string][lenBin][bin]), inspect both string + binary blocks
  const textStr = buf.toString('utf8');
  const results: any[] = [];
  let idx = 0;
  const len = textStr.length;

  while (idx < len) {
    const start = textStr.indexOf('{', idx);
    if (start === -1) break;
    let depth = 0;
    let inStr = false;
    let esc = false;
    let endPos = -1;

    for (let i = start; i < len; i++) {
      const ch = textStr[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          endPos = i;
          break;
        }
      }
    }

    if (endPos === -1) break;
    const slice = textStr.slice(start, endPos + 1);
    try {
      const parsed = JSON.parse(slice);
      if (parsed && typeof parsed === 'object') {
        results.push(parsed);
      }
    } catch (_) {}
    idx = endPos + 1;
  }

  return results;
}

/**
 * Extracts unique digit user IDs from fixed-width space-padded GET_USER_ID_LIST payload.
 * Matches `saveUserIdList` in SDK_Php_Mongo/index.php.
 */
export function parseFkUserIdList(rawInput: Buffer | string): string[] {
  const text = Buffer.isBuffer(rawInput) ? rawInput.toString('utf8') : String(rawInput || '');
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === 'object' && ('user_id_count' in obj || 'one_user_id_size' in obj)) {
        return [];
      }
    } catch (_) {}
  }
  const matches = trimmed.match(/[0-9]+/g) || [];
  return Array.from(new Set(matches.filter(Boolean)));
}

/**
 * Builds standard FK Server HTTP response headers and body
 */
export function buildFkResponse(options: {
  responseCode?: string;
  transId?: string;
  cmdCode?: string;
  bodyText?: string;
  bodyBuffer?: Buffer;
}): Response {
  const responseCode = options.responseCode || 'OK';
  const transId = options.transId || '0';
  const cmdCode = options.cmdCode || 'OK';

  const headers = new Headers();
  headers.set('response_code', responseCode);
  headers.set('trans_id', transId);
  headers.set('cmd_code', cmdCode);
  headers.set('Content-Type', 'application/octet-stream');
  headers.set('Server', 'SGPC-Realtime-BioServer/2.2.0');
  headers.set('Cache-Control', 'no-cache, no-store');

  const body = options.bodyBuffer
    ? options.bodyBuffer
    : options.bodyText
    ? Buffer.from(options.bodyText, 'utf8')
    : Buffer.alloc(0);
  headers.set('Content-Length', String(body.length));

  return new Response(new Uint8Array(body), {
    status: 200,
    headers,
  });
}
