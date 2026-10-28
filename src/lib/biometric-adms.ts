import crypto from 'crypto';
import { getAdminDb } from './firebase-admin';
import type { AttendanceLog, BiometricCommand, BiometricDevice } from './types';
import {
  monthKeyFromDate,
  normalizePunchDate,
  normalizePunchTime,
  normalizePunchType,
} from './biometric-normalize';
import { autoProcessAttendance } from './attendance-auto-process';

/**
 * ---------------------------------------------------------------------------
 * ZKTeco / eSSL NATIVE ADMS PROTOCOL SERVICE
 * ---------------------------------------------------------------------------
 * Implements wire-level ADMS/PUSH protocol for biometric attendance terminals:
 * 1. Handshake & config negotiation (GET /iclock/cdata)
 * 2. Punch ingestion (POST /iclock/cdata table=ATTLOG)
 * 3. Command polling (GET /iclock/getrequest)
 * 4. Command acknowledgement (POST /iclock/devicecmd)
 * 5. Device registry and two-way employee synchronization
 * ---------------------------------------------------------------------------
 */

export interface AdmsHandshakeOptions {
  serialNumber: string;
  options?: string;
  pushVersion?: string;
  language?: string;
  clientIp?: string;
}

export interface AdmsPunchRecord {
  pin: string;
  dateTime: string;
  logDate: string;
  logTime: string;
  status: string; // 'In' | 'Out' | etc.
  verifyType?: number;
  workCode?: string;
  rawLine: string;
}

export interface AdmsIngestResult {
  success: boolean;
  count: number;
  saved: number;
  duplicates: number;
  invalid: number;
  branchId: string;
  deviceSerialNumber: string;
  error?: string;
}

/**
 * Generates the standardized ADMS handshake configuration text.
 * Configured for Punjab/India standard timezone (UTC+5:30 -> TimeZone=330).
 * Realtime=1 instructs terminal to push punches immediately upon scanning.
 */
export function buildAdmsHandshakeResponse(options: AdmsHandshakeOptions): string {
  const sn = options.serialNumber || 'UNKNOWN';
  return [
    `GET OPTION FROM: ${sn}`,
    'Stamp=9999',
    'OpStamp=9999',
    'PhotoStamp=0',
    'ErrorDelay=60',
    'Delay=30',
    'TransTimes=00:00;14:05',
    'TransInterval=1',
    'TransFlag=TransData AttLog\tOpLog\tEnrollUser\tChgUser\tEnrollFP\tChgFP',
    'TimeZone=330', // IST (+05:30)
    'Realtime=1',   // Push immediately upon punch
    'Encrypt=0',
    '',
  ].join('\n');
}

/**
 * Parses ADMS ATTLOG wire body into normalized punch objects.
 * Handles both tab-separated and whitespace-separated formats emitted by
 * ZKTeco 315F+, eSSL T304F+, and generic ADMS terminals.
 */
export function parseAdmsAttLog(rawBody: string): AdmsPunchRecord[] {
  if (!rawBody || typeof rawBody !== 'string') return [];

  const lines = rawBody
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const records: AdmsPunchRecord[] = [];

  for (const line of lines) {
    // Standard format: PIN \t Date Time \t Status \t VerifyType \t WorkCode \t Reserved
    let tokens = line.split('\t').map((t) => t.trim());

    if (tokens.length < 2) {
      // Space-separated fallback: e.g. "101 2026-10-28 09:15:32 0 1"
      tokens = line.split(/\s+/).filter(Boolean);
      if (tokens.length >= 3) {
        // tokens[0] = PIN, tokens[1] = Date, tokens[2] = Time, tokens[3] = Status
        const pin = tokens[0];
        const dateStr = tokens[1];
        const timeStr = tokens[2];
        const statusVal = tokens[3] || '0';
        const verifyVal = tokens[4] ? parseInt(tokens[4], 10) : 1;

        const cleanDate = normalizePunchDate(dateStr);
        const cleanTime = normalizePunchTime(timeStr);

        if (pin && cleanDate && cleanTime) {
          records.push({
            pin,
            dateTime: `${cleanDate} ${cleanTime}`,
            logDate: cleanDate,
            logTime: cleanTime,
            status: mapAdmsStatusToDirection(statusVal),
            verifyType: verifyVal,
            rawLine: line,
          });
        }
        continue;
      }
    }

    if (tokens.length >= 2) {
      const pin = tokens[0];
      const rawDateTime = tokens[1];
      const statusVal = tokens[2] || '0';
      const verifyVal = tokens[3] ? parseInt(tokens[3], 10) : 1;
      const workCode = tokens[4] || '';

      let logDate = '';
      let logTime = '';

      if (rawDateTime.includes('T')) {
        const parts = rawDateTime.split('T');
        logDate = parts[0] || '';
        logTime = parts[1] || '';
      } else if (rawDateTime.includes(' ')) {
        const parts = rawDateTime.split(' ');
        logDate = parts[0] || '';
        logTime = parts[1] || '';
      }

      const cleanDate = normalizePunchDate(logDate);
      const cleanTime = normalizePunchTime(logTime);

      if (pin && cleanDate && cleanTime) {
        records.push({
          pin,
          dateTime: `${cleanDate} ${cleanTime}`,
          logDate: cleanDate,
          logTime: cleanTime,
          status: mapAdmsStatusToDirection(statusVal),
          verifyType: verifyVal,
          workCode,
          rawLine: line,
        });
      }
    }
  }

  return records;
}

/**
 * Maps numeric ADMS punch status to human-readable direction:
 * 0: Check-In, 1: Check-Out, 2: Break-Out, 3: Break-In, 4: Overtime-In, 5: Overtime-Out
 */
export function mapAdmsStatusToDirection(statusVal: string | number): string {
  const s = String(statusVal).trim();
  switch (s) {
    case '0':
      return 'In';
    case '1':
      return 'Out';
    case '2':
      return 'Break-Out';
    case '3':
      return 'Break-In';
    case '4':
      return 'Overtime-In';
    case '5':
      return 'Overtime-Out';
    default:
      return normalizePunchType(s);
  }
}

/**
 * Resolves the device and its assigned branch from Firestore `biometric_devices`.
 * If device does not exist, registers it automatically in `pending_authorization` or `online`.
 */
export async function resolveOrRegisterDevice(
  serialNumber: string,
  meta?: { clientIp?: string; pushVersion?: string; model?: string }
): Promise<{ device: BiometricDevice | null; isAllowed: boolean; branchId: string }> {
  const db = getAdminDb();
  const cleanSn = String(serialNumber || '').trim();

  if (!cleanSn) {
    return { device: null, isAllowed: false, branchId: 'central' };
  }

  let defaultBranchId = process.env.BIOMETRIC_BRANCH_ID || 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2';

  if (!db) {
    return {
      device: {
        id: cleanSn,
        serialNumber: cleanSn,
        name: `ZKTeco ${cleanSn}`,
        branchId: defaultBranchId,
        status: 'online',
        allowlisted: true,
        createdAt: new Date().toISOString(),
      },
      isAllowed: true,
      branchId: defaultBranchId,
    };
  }

  try {
    const deviceRef = db.collection('biometric_devices').doc(cleanSn);
    const snap = await deviceRef.get();

    if (snap.exists) {
      const data = snap.data() as BiometricDevice;
      // Update heartbeat
      await deviceRef.update({
        lastSeenAt: new Date().toISOString(),
        status: 'online',
        ipAddress: meta?.clientIp || data.ipAddress || '',
        pushVersion: meta?.pushVersion || data.pushVersion || '',
        updatedAt: new Date().toISOString(),
      });

      return {
        device: { ...data, id: snap.id },
        isAllowed: data.allowlisted !== false,
        branchId: data.branchId || defaultBranchId,
      };
    }

    // Attempt to inherit branch from existing registered devices or first branch
    try {
      const branchesSnap = await db.collection('branches').limit(1).get();
      if (!branchesSnap.empty) {
        defaultBranchId = branchesSnap.docs[0].id;
      }
    } catch (_) {}

    // First time seeing this device: auto-register with default allowlist=true
    const newDevice: BiometricDevice = {
      id: cleanSn,
      serialNumber: cleanSn,
      name: `ZKTeco ${cleanSn}`,
      branchId: defaultBranchId,
      model: meta?.model || 'ZKTeco 315F+ / eSSL',
      ipAddress: meta?.clientIp || '',
      pushVersion: meta?.pushVersion || '',
      status: 'online',
      allowlisted: true,
      lastSeenAt: new Date().toISOString(),
      totalPunchesReceived: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await deviceRef.set(newDevice);
    return { device: newDevice, isAllowed: true, branchId: defaultBranchId };
  } catch (err: any) {
    console.warn('[ADMS Device Resolver Notice]:', err?.message);
    return { device: null, isAllowed: true, branchId: defaultBranchId };
  }
}

/**
 * Ingests ADMS punch records into Firestore `attendance_logs` and local DB with
 * SHA-256 deduplication and automatic employee PIN mapping.
 */
export async function ingestAdmsPunches(
  serialNumber: string,
  records: AdmsPunchRecord[],
  branchId: string,
  clientIp?: string
): Promise<AdmsIngestResult> {
  const cleanSn = String(serialNumber || '').trim();
  if (records.length === 0) {
    return {
      success: true,
      count: 0,
      saved: 0,
      duplicates: 0,
      invalid: 0,
      branchId,
      deviceSerialNumber: cleanSn,
    };
  }

  const db = getAdminDb();
  let saved = 0;
  let duplicates = 0;
  let invalid = 0;
  const affectedPeriods = new Set<string>();

  // 1. Resolve employee mappings in branch
  const employeeMap = new Map<string, string>(); // biometricId/pin -> docId
  const employeeNameMap = new Map<string, string>();

  if (db) {
    try {
      const empSnap = await db.collection('employees').where('branchId', '==', branchId).get();
      empSnap.forEach((doc) => {
        const d = doc.data();
        const docId = doc.id;
        const name = d.name || '';
        if (d.biometricId) {
          const b = String(d.biometricId).trim();
          employeeMap.set(b, docId);
          employeeMap.set(b.replace(/^0+/, ''), docId);
          employeeNameMap.set(b, name);
        }
        if (d.employeeId) {
          const e = String(d.employeeId).trim();
          employeeMap.set(e, docId);
          employeeNameMap.set(e, name);
        }
      });
    } catch (e: any) {
      console.warn('[ADMS Punch Ingest] Employee mapping lookup notice:', e?.message);
    }
  }

  // 2. Process in deterministic batches
  const batchSize = 400;
  for (let i = 0; i < records.length; i += batchSize) {
    const chunk = records.slice(i, i + batchSize);

    const entries = chunk.map((r) => {
      const rawHashKey = `${branchId}_${r.pin}_${r.logDate}_${r.logTime}`;
      const hashId = crypto.createHash('sha256').update(rawHashKey).digest('hex');
      const docRef = db ? db.collection('attendance_logs').doc(hashId) : null;
      return { r, hashId, docRef };
    });

    let existingDocs: any[] = [];
    if (db && entries.length > 0) {
      try {
        const validRefs = entries.map((e) => e.docRef).filter(Boolean) as any[];
        if (validRefs.length > 0) {
          existingDocs = await db.getAll(...validRefs);
        }
      } catch (err: any) {
        console.warn('[ADMS Ingest] Existing check notice:', err?.message);
      }
    }

    if (db) {
      const batch = db.batch();

      for (let idx = 0; idx < entries.length; idx++) {
        const { r, hashId, docRef } = entries[idx];
        const alreadyExists = Boolean(existingDocs[idx]?.exists);

        if (alreadyExists) {
          duplicates++;
        } else {
          saved++;
        }

        const matchedEmployeeId = employeeMap.get(r.pin) || employeeMap.get(r.pin.replace(/^0+/, ''));
        const matchedName = employeeNameMap.get(r.pin);
        const monthKey = monthKeyFromDate(r.logDate);

        const logDoc: AttendanceLog = {
          id: hashId,
          branchId,
          employeeId: matchedEmployeeId,
          employeeName: matchedName,
          biometricId: r.pin,
          deviceId: cleanSn || 'ZKTeco_ADMS',
          punchTime: `${r.logDate}T${r.logTime}`,
          punchType: r.status,
          syncStatus: 'success',
          source: 'ADMS_PUSH',
          monthKey,
          logDate: r.logDate,
          logTime: r.logTime,
          metadata: {
            verifyType: r.verifyType,
            workCode: r.workCode,
            clientIp,
            rawLine: r.rawLine,
          },
          createdAt: new Date().toISOString(),
        };

        if (docRef) {
          batch.set(docRef, logDoc);
        }

        if (/^\d{4}-\d{2}$/.test(monthKey)) {
          affectedPeriods.add(monthKey);
        }
      }

      await batch.commit();
    }
  }

  // 3. Save to local desktop database if available
  try {
    const { saveLocalPunches } = require('./local-biometric-db');
    saveLocalPunches(
      records.map((r) => ({
        biometricId: r.pin,
        logDate: r.logDate,
        logTime: r.logTime,
        direction: r.status,
        deviceNo: cleanSn,
        source: 'API_PUSH',
      }))
    );
  } catch (_) {}

  // 4. Update device stats
  if (db && cleanSn) {
    try {
      const deviceRef = db.collection('biometric_devices').doc(cleanSn);
      const snap = await deviceRef.get();
      if (snap.exists) {
        const currentTotal = snap.data()?.totalPunchesReceived || 0;
        await deviceRef.update({
          totalPunchesReceived: currentTotal + saved,
          lastPunchAt: new Date().toISOString(),
          lastSeenAt: new Date().toISOString(),
        });
      }
    } catch (_) {}
  }

  // 5. Trigger background auto-process for affected calendar months
  if (saved > 0 && affectedPeriods.size > 0) {
    for (const period of Array.from(affectedPeriods)) {
      const [y, m] = period.split('-');
      autoProcessAttendance(branchId, parseInt(m, 10), parseInt(y, 10)).catch((e) =>
        console.warn('[ADMS Auto Process Notice]:', e?.message)
      );
    }
  }

  return {
    success: true,
    count: records.length,
    saved,
    duplicates,
    invalid,
    branchId,
    deviceSerialNumber: cleanSn,
  };
}

/**
 * ---------------------------------------------------------------------------
 * TWO-WAY COMMAND QUEUE (GET /iclock/getrequest & POST /iclock/devicecmd)
 * ---------------------------------------------------------------------------
 */

/**
 * Fetches the oldest pending command for this device, marks it dispatched, and
 * formats it into the native ADMS wire string: `C:<COMMAND_ID>:<COMMAND_PAYLOAD>\n`.
 * If no command is pending, returns `OK\n`.
 */
export async function pollNextAdmsCommand(
  serialNumber: string,
  clientIp?: string
): Promise<string> {
  const cleanSn = String(serialNumber || '').trim();
  const db = getAdminDb();

  if (!db || !cleanSn) {
    return 'OK\n';
  }

  try {
    // Update device heartbeat
    const deviceRef = db.collection('biometric_devices').doc(cleanSn);
    deviceRef
      .update({
        lastSeenAt: new Date().toISOString(),
        ipAddress: clientIp || undefined,
        status: 'online',
      })
      .catch(() => {});

    // Query pending command for this device
    const cmdSnapshot = await db
      .collection('biometric_commands')
      .where('serialNumber', '==', cleanSn)
      .where('status', '==', 'pending')
      .orderBy('createdAt', 'asc')
      .limit(1)
      .get();

    if (cmdSnapshot.empty) {
      return 'OK\n';
    }

    const doc = cmdSnapshot.docs[0];
    const cmd = doc.data() as BiometricCommand;

    // Mark as dispatched
    await doc.ref.update({
      status: 'dispatched',
      dispatchedAt: new Date().toISOString(),
    });

    // Format wire command string: C:<ID>:<PAYLOAD>
    return `C:${doc.id}:${cmd.payload}\n`;
  } catch (err: any) {
    console.warn('[ADMS Command Polling Notice]:', err?.message);
    return 'OK\n';
  }
}

/**
 * Acknowledges device command results emitted via `POST /iclock/devicecmd`.
 * Expected wire formats:
 * `ID=<cmdId>&Return=<returnCode>&CMD=<cmdName>`
 * or multiple lines separated by newline.
 */
export async function acknowledgeAdmsCommand(
  serialNumber: string,
  rawBody: string
): Promise<{ acknowledged: number; errors: number }> {
  if (!rawBody) return { acknowledged: 0, errors: 0 };

  const db = getAdminDb();
  const lines = rawBody
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let acknowledged = 0;
  let errors = 0;

  for (const line of lines) {
    // Parse key-value pairs (e.g. ID=cmd_123&Return=0&CMD=DATA USER)
    const params = new URLSearchParams(line.replace(/&amp;/g, '&'));
    const id = params.get('ID') || params.get('id');
    const returnCodeStr = params.get('Return') || params.get('return') || '0';
    const returnCode = parseInt(returnCodeStr, 10);
    const cmdName = params.get('CMD') || params.get('cmd') || '';

    if (!id) continue;

    if (db) {
      try {
        const cmdRef = db.collection('biometric_commands').doc(id);
        const snap = await cmdRef.get();

        if (snap.exists) {
          const isSuccess = returnCode === 0;
          await cmdRef.update({
            status: isSuccess ? 'acknowledged' : 'failed',
            returnCode,
            acknowledgedAt: new Date().toISOString(),
            errorDetails: isSuccess ? null : `Device reported return code ${returnCode} for ${cmdName}`,
          });

          if (isSuccess) acknowledged++;
          else errors++;
        }
      } catch (err: any) {
        console.warn(`[ADMS Acknowledge Notice for ${id}]:`, err?.message);
        errors++;
      }
    }
  }

  return { acknowledged, errors };
}

/**
 * ---------------------------------------------------------------------------
 * COMMAND CREATION HELPERS
 * ---------------------------------------------------------------------------
 */

export async function queueAdmsCommand(params: {
  serialNumber: string;
  branchId: string;
  type: BiometricCommand['type'];
  payload: string;
}): Promise<{ success: boolean; commandId?: string; error?: string }> {
  const db = getAdminDb();
  if (!db) {
    return { success: false, error: 'Database unavailable' };
  }

  try {
    const id = `cmd_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newCmd: BiometricCommand = {
      id,
      serialNumber: params.serialNumber,
      branchId: params.branchId,
      type: params.type,
      payload: params.payload,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    await db.collection('biometric_commands').doc(id).set(newCmd);

    // Update pending counter on device doc
    try {
      const devRef = db.collection('biometric_devices').doc(params.serialNumber);
      const snap = await devRef.get();
      if (snap.exists) {
        const cur = snap.data()?.pendingCommandsCount || 0;
        await devRef.update({ pendingCommandsCount: cur + 1 });
      }
    } catch (_) {}

    return { success: true, commandId: id };
  } catch (error: any) {
    return { success: false, error: error?.message };
  }
}

/**
 * Queues employee creation/update down to the biometric device.
 * Command format: `DATA USER PIN=<PIN>\tName=<NAME>\tPri=0\tCard=<CARD>\tGrp=1`
 */
export async function queueEmployeePushCommand(params: {
  serialNumber: string;
  branchId: string;
  biometricId: string;
  name: string;
  card?: string;
  privilege?: number;
}) {
  const cleanPin = String(params.biometricId).trim();
  const cleanName = params.name.replace(/[\t\r\n]/g, ' ').trim();
  const payload = `DATA USER PIN=${cleanPin}\tName=${cleanName}\tPri=${params.privilege || 0}\tCard=${params.card || ''}\tGrp=1`;

  return queueAdmsCommand({
    serialNumber: params.serialNumber,
    branchId: params.branchId,
    type: 'DATA_USER',
    payload,
  });
}

/**
 * Queues user deletion from the biometric device.
 * Command format: `DATA USER DELETE PIN=<PIN>`
 */
export async function queueEmployeeDeleteCommand(params: {
  serialNumber: string;
  branchId: string;
  biometricId: string;
}) {
  const cleanPin = String(params.biometricId).trim();
  const payload = `DATA USER DELETE PIN=${cleanPin}`;

  return queueAdmsCommand({
    serialNumber: params.serialNumber,
    branchId: params.branchId,
    type: 'DATA_USER_DELETE',
    payload,
  });
}

/**
 * Synchronizes terminal hardware clock to exact local time.
 * Command format: `SET TIME <YYYY-MM-DD HH:MM:SS>`
 */
export async function queueTimeSyncCommand(params: {
  serialNumber: string;
  branchId: string;
  customTime?: string;
}) {
  let timeStr = params.customTime;
  if (!timeStr) {
    const now = new Date();
    // Offset for IST (UTC+5:30)
    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    const istDate = new Date(now.getTime() + istOffsetMs);
    timeStr = istDate.toISOString().replace('T', ' ').substring(0, 19);
  }

  const payload = `SET TIME ${timeStr}`;

  return queueAdmsCommand({
    serialNumber: params.serialNumber,
    branchId: params.branchId,
    type: 'SET_TIME',
    payload,
  });
}

/**
 * Queues a device CHECK or REBOOT command.
 */
export async function queueDeviceSystemCommand(params: {
  serialNumber: string;
  branchId: string;
  action: 'CHECK' | 'INFO' | 'REBOOT' | 'CLEAR_LOG';
}) {
  const payload = params.action === 'CLEAR_LOG' ? 'CLEAR LOG' : params.action;
  return queueAdmsCommand({
    serialNumber: params.serialNumber,
    branchId: params.branchId,
    type: params.action,
    payload,
  });
}
