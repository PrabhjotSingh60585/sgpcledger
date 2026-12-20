import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  normalizePunchDate,
  normalizePunchTime,
  normalizePunchType,
  monthKeyFromDate,
} from '@/lib/biometric-normalize';
import { autoProcessAttendance } from '@/lib/attendance-auto-process';
import {
  getLocalBiometricPunches,
  saveLocalBiometricPunch,
  saveBiometricMapping,
  fetchDirectMachinePunches,
  fetchMysqlPunches,
  getBiometricConfigPath,
  quoteMysqlIdentifier,
  type RawBiometricPunch,
} from '@/lib/local-biometric-db';
import { normalizeName, matchEmployee } from '@/lib/attendance-parser';
import fs from 'fs';
import { isIP } from 'node:net';
import { authenticateBiometricRequest, buildBiometricAuthError } from '@/lib/biometric-auth';
import { authorizeBiometricPullRequest, authorizeBiometricSetupRequest } from '@/lib/biometric-setup-auth';

export const dynamic = 'force-dynamic';

function isPrivateIpv4(host: string): boolean {
  if (isIP(host) !== 4) return false;
  return host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host) ||
    host === '127.0.0.1';
}

function isHostedBiometricServer(): boolean {
  return !!(process.env.VERCEL || process.env.FIREBASE_APP_HOSTING || process.env.K_SERVICE);
}

function getSafeAdminDb() {
  try {
    return getAdminDb();
  } catch (err: unknown) {
    console.warn('[SQL Webhook] Safe Admin DB notice:', (err instanceof Error ? err.message : String(err)));
    return null;
  }
}

async function getResolvedSqlConfig(branchId?: string) {
  let diskConfig: any = {};
  try {
    const configPath = getBiometricConfigPath();
    if (fs.existsSync(configPath)) {
      diskConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    }
  } catch (_) {}

  let branchConfig: any = {};
  if (branchId) {
    try {
      const adminDb = getAdminDb();
      if (adminDb) {
        const bDoc = await adminDb.collection('biometric_configs').doc(branchId).get();
        if (bDoc.exists) {
          branchConfig = bDoc.data() || {};
        } else {
          const branchSnap = await adminDb.collection('branches').doc(branchId).get();
          if (branchSnap.exists) {
            branchConfig = branchSnap.data()?.biometricSqlConfig || {};
          }
        }
      }
    } catch (_) {}
  }

  const bMysql = branchConfig.mysql || {};
  const bMachine = branchConfig.machine || {};

  return {
    host: branchConfig.host || bMysql.host || process.env.BIOMETRIC_MYSQL_HOST || process.env.MYSQL_HOST || diskConfig.mysql?.host || '',
    user: branchConfig.user || bMysql.user || process.env.BIOMETRIC_MYSQL_USER || process.env.MYSQL_USER || diskConfig.mysql?.user || '',
    password: branchConfig.password !== undefined ? branchConfig.password : (bMysql.password !== undefined ? bMysql.password : (process.env.BIOMETRIC_MYSQL_PASSWORD || process.env.MYSQL_PASSWORD || diskConfig.mysql?.password || '')),
    database: branchConfig.database || bMysql.database || process.env.BIOMETRIC_MYSQL_DATABASE || process.env.MYSQL_DATABASE || diskConfig.mysql?.database || '',
    port: Number(branchConfig.port || bMysql.port || process.env.BIOMETRIC_MYSQL_PORT || process.env.MYSQL_PORT) || diskConfig.mysql?.port || 3306,
    table: branchConfig.table || bMysql.table || process.env.BIOMETRIC_MYSQL_TABLE || process.env.MYSQL_TABLE || diskConfig.mysql?.table || 'AttendanceLogs',
    apiKey: branchConfig.apiKey || process.env.BIOMETRIC_API_KEY || diskConfig.apiKey || '',
    machineIp: branchConfig.machineIp || bMachine.ip || process.env.BIOMETRIC_DEVICE_IP || diskConfig.machine?.ip || '',
    machinePort: Number(branchConfig.machinePort || bMachine.port || process.env.BIOMETRIC_DEVICE_PORT) || diskConfig.machine?.port || 4370,
    columnMapping: branchConfig.columnMapping || diskConfig.columnMapping || {
      biometricId: 'EmployeeCode',
      staffName: 'EmployeeName',
      logDate: 'LogDate',
      logTime: 'LogTime',
      direction: 'Direction',
      deviceNo: 'DeviceId',
    },
    fkServer: branchConfig.fkServer || diskConfig.fkServer || {}
  };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const authorization = await authorizeBiometricSetupRequest(req, searchParams.get('branchId'));
    if (!authorization.authorized) {
      // For read-only GET requests, return safe default config instead of a hard 400 error
      const defaultSqlConfig = await getResolvedSqlConfig('');
      return NextResponse.json({
        success: true,
        sqlConfig: defaultSqlConfig,
        runtimeCapabilities: { directLanPull: false },
        branchScope: 'all',
        notice: 'Select a specific branch to manage dedicated biometric hardware settings.'
      });
    }
    const { branchId } = authorization;
    let sqlConfig = await getResolvedSqlConfig(branchId);
    const limit = Math.min(2000, Math.max(10, Math.trunc(Number(searchParams.get('limit')) || 200)));
    const startDate = searchParams.get('startDate') || undefined;
    const endDate = searchParams.get('endDate') || undefined;

    // Load cloud Firestore biometric config if available (branch-specific first, then global)
    try {
      const adminDb = getSafeAdminDb();
      if (adminDb) {
        let loaded = false;
        if (branchId) {
          const bSnap = await adminDb.collection('system_settings').doc(`biometric_config_${branchId}`).get();
          if (bSnap.exists && bSnap.data()) {
            const d = bSnap.data()!;
            sqlConfig = {
              ...sqlConfig,
              host: d.mysql?.host || d.host || sqlConfig.host,
              user: d.mysql?.user || d.user || sqlConfig.user,
              password: d.mysql?.password !== undefined ? d.mysql.password : (d.password !== undefined ? d.password : sqlConfig.password),
              database: d.mysql?.database || d.database || sqlConfig.database,
              port: Number(d.mysql?.port || d.port) || sqlConfig.port,
              table: d.mysql?.table || d.table || sqlConfig.table,
              apiKey: d.apiKey || sqlConfig.apiKey,
              machineIp: d.machine?.ip || d.machineIp || sqlConfig.machineIp,
              machinePort: Number(d.machine?.port || d.machinePort) || sqlConfig.machinePort,
              columnMapping: d.columnMapping || sqlConfig.columnMapping,
              fkServer: d.fkServer || sqlConfig.fkServer,
            };
            loaded = true;
          }
        }
        if (!loaded) {
          const gSnap = await adminDb.collection('system_settings').doc('biometric_config').get();
          if (gSnap.exists && gSnap.data()) {
            const d = gSnap.data()!;
            sqlConfig = {
              ...sqlConfig,
              host: d.mysql?.host || d.host || sqlConfig.host,
              user: d.mysql?.user || d.user || sqlConfig.user,
              password: d.mysql?.password !== undefined ? d.mysql.password : (d.password !== undefined ? d.password : sqlConfig.password),
              database: d.mysql?.database || d.database || sqlConfig.database,
              port: Number(d.mysql?.port || d.port) || sqlConfig.port,
              table: d.mysql?.table || d.table || sqlConfig.table,
              apiKey: d.apiKey || sqlConfig.apiKey,
              machineIp: d.machine?.ip || d.machineIp || sqlConfig.machineIp,
              machinePort: Number(d.machine?.port || d.machinePort) || sqlConfig.machinePort,
              columnMapping: d.columnMapping || sqlConfig.columnMapping,
              fkServer: d.fkServer || sqlConfig.fkServer,
            };
          }
        }
      }
    } catch (_) {}
    const targetTable = searchParams.get('table') || sqlConfig.table;

    let liveRows: any[] = [];
    let dataSource = 'firestore_and_local_cache';
    let sqlError: string | null = null;

    // 1. Try pulling directly from SQL database with date range
    if (sqlConfig.host && sqlConfig.user && sqlConfig.database) {
      try {
        const punches = await fetchMysqlPunches({
          startDate,
          endDate,
          table: targetTable,
          limit,
          config: {
            host: sqlConfig.host,
            port: sqlConfig.port,
            user: sqlConfig.user,
            password: sqlConfig.password,
            database: sqlConfig.database,
            table: targetTable,
          },
          columnMapping: sqlConfig.columnMapping,
        });

        if (punches && punches.length > 0) {
          dataSource = 'live_sql_database';
          liveRows = punches.map((p, idx) => ({
            id: p.id || `sql_${idx}_${p.biometricId}`,
            biometricId: p.biometricId,
            employeeCode: p.employeeCode || p.biometricId,
            staffName: p.staffName || '',
            logDate: p.logDate,
            logTime: p.logTime,
            direction: p.direction || 'IN',
            deviceNo: p.deviceNo || '1',
            source: 'SQL Database',
            status: 'Live',
            raw: p,
          }));
        }
      } catch (err: unknown) {
        sqlError = (err instanceof Error ? err.message : String(err));
      }
    }

    // 2. Fallback to Firestore and local biometric cache if SQL returned nothing
    if (liveRows.length === 0) {
      const cachedLogs = getLocalBiometricPunches(limit, { startDate, endDate });
      liveRows = cachedLogs.map((p, idx) => ({
        id: p.id || `cache_${idx}`,
        biometricId: p.biometricId,
        employeeCode: p.employeeCode || p.biometricId,
        staffName: p.staffName || '',
        logDate: p.logDate,
        logTime: p.logTime,
        direction: p.direction || 'IN',
        deviceNo: p.deviceNo || '1',
        source: p.source || 'Local Cache',
        status: 'Synchronized',
      }));

      // Merge with Firestore logs
      try {
        const adminDb = getSafeAdminDb();
        if (adminDb) {
          let q: any = adminDb.collection('attendance_logs');
          if (branchId) q = q.where('branchId', '==', branchId);
          if (startDate) q = q.where('punchTime', '>=', startDate);
          if (endDate) q = q.where('punchTime', '<=', `${endDate}T23:59:59`);

          const snap = await q.orderBy('punchTime', 'desc').limit(limit).get();
          const firestoreLogs = snap.docs.map((docSnap: any) => {
            const data = docSnap.data();
            const logDate = data.punchTime ? data.punchTime.substring(0, 10) : data.logDate || '';
            const logTime = data.punchTime && data.punchTime.includes('T') ? data.punchTime.split('T')[1]?.substring(0, 8) : data.logTime || '';
            return {
              id: docSnap.id,
              biometricId: data.biometricId || '',
              employeeCode: data.employeeCode || data.biometricId || '',
              staffName: data.staffName || data.metadata?.EmployeeName || '',
              employeeId: data.employeeId || null,
              logDate,
              logTime,
              direction: data.punchType || data.direction || 'IN',
              deviceNo: data.deviceId || data.deviceNo || '1',
              source: data.source || 'Firestore Cloud',
              status: 'Synchronized',
            };
          });

          if (firestoreLogs.length > 0) {
            liveRows = firestoreLogs;
            dataSource = 'firestore_attendance_logs';
          }
        }
      } catch (_) {}
    }

    // 3. Employee cross-reference to compute Mapped vs Unmapped Biometric IDs
    const adminDb = getSafeAdminDb();
    const employeeMap = new Map<string, any>(); // biometricId -> employee
    const employeesList: any[] = [];

    if (adminDb) {
      try {
        let empQuery: any = adminDb.collection('employees');
        if (branchId) empQuery = empQuery.where('branchId', '==', branchId);
        const empSnap = await empQuery.get();
        empSnap.forEach((doc: any) => {
          const emp = { id: doc.id, ...doc.data() };
          employeesList.push(emp);
          if (emp.biometricId) {
            employeeMap.set(String(emp.biometricId).trim(), emp);
          }
          if (emp.employeeId) {
            employeeMap.set(String(emp.employeeId).trim(), emp);
          }
        });
      } catch (_) {}
    }

    // Group unmapped biometric IDs
    const unmappedProfilesMap = new Map<string, {
      biometricId: string;
      employeeCode: string;
      staffName?: string;
      punchCount: number;
      firstDate: string;
      lastDate: string;
      devices: Set<string>;
      suggestedEmployee?: any;
    }>();

    liveRows.forEach((row) => {
      const bId = String(row.biometricId || row.employeeCode || '').trim();
      if (!bId) return;

      const matchedEmp = row.employeeId
        ? employeesList.find((e) => e.id === row.employeeId)
        : (employeeMap.get(bId) || matchEmployee(bId, row.staffName, employeesList));

      if (matchedEmp) {
        row.isMapped = true;
        row.employeeId = matchedEmp.id;
        row.matchedStaffName = matchedEmp.name;
      } else {
        row.isMapped = false;
        row.employeeId = null;

        let entry = unmappedProfilesMap.get(bId);
        if (!entry) {
          // Check for suggested employee (by name similarity or employee code)
          let suggestion: any = null;
          const cleanDetectedName = normalizeName(row.staffName || '');
          if (cleanDetectedName) {
            suggestion = employeesList.find((e) => normalizeName(e.name) === cleanDetectedName);
          }
          if (!suggestion) {
            suggestion = employeesList.find((e) => String(e.id) === bId || String(e.employeeId) === bId);
          }

          entry = {
            biometricId: bId,
            employeeCode: row.employeeCode || bId,
            staffName: row.staffName || undefined,
            punchCount: 0,
            firstDate: row.logDate,
            lastDate: row.logDate,
            devices: new Set<string>(),
            suggestedEmployee: suggestion ? { id: suggestion.id, name: suggestion.name, designation: suggestion.designation } : undefined,
          };
          unmappedProfilesMap.set(bId, entry);
        }

        entry.punchCount++;
        if (row.logDate < entry.firstDate) entry.firstDate = row.logDate;
        if (row.logDate > entry.lastDate) entry.lastDate = row.logDate;
        if (row.deviceNo) entry.devices.add(String(row.deviceNo));
      }
    });

    const unmappedList = Array.from(unmappedProfilesMap.values()).map((item) => ({
      ...item,
      devices: Array.from(item.devices),
    }));

    const mappedCount = liveRows.filter((r) => r.isMapped).length;
    const unmappedPunchesCount = liveRows.length - mappedCount;

    let origin = 'https://www.sgpcledger.org';
    try {
      if (req.url) origin = new URL(req.url).origin;
    } catch (_) {
      origin = req.headers.get('origin') || 'https://www.sgpcledger.org';
    }
    const webhookEndpoint = `${origin}/api/biometric/sql-webhook`;

    return NextResponse.json({
      success: true,
      dataSource,
      sqlError,
      sqlConfig: {
        host: sqlConfig.host,
        port: sqlConfig.port,
        database: sqlConfig.database,
        table: targetTable,
        user: sqlConfig.user,
        passwordConfigured: Boolean(sqlConfig.password),
        machineIp: sqlConfig.machineIp,
        machinePort: sqlConfig.machinePort,
        columnMapping: sqlConfig.columnMapping,
        fkServer: {
          baseUrl: sqlConfig.fkServer?.baseUrl || '',
          attendanceApiUrl: sqlConfig.fkServer?.attendanceApiUrl || '',
          enabled: Boolean(sqlConfig.fkServer?.enabled),
          configured: Boolean(sqlConfig.fkServer?.attendanceApiUrl || sqlConfig.fkServer?.baseUrl),
        },
        apiKey: sqlConfig.apiKey ? `${sqlConfig.apiKey.substring(0, 4)}***` : 'None',
      },
      runtimeCapabilities: {
        directLanPull: !isHostedBiometricServer(),
      },
      webhookEndpoint,
      totalRecords: liveRows.length,
      mappedCount,
      unmappedPunchesCount,
      unmappedCount: unmappedList.length,
      unmappedList,
      dataTable: liveRows,
    }, {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ success: false, error: 'Valid JSON payload required.' }, { status: 400 });
    }

    const { action = 'webhook_push' } = body;
    if (action !== 'webhook_push') {
      const pullActions = new Set([
        'live_pull_sql',
        'live_pull_universal',
        'live_pull_fkserver',
        'test_fk_server_connection',
      ]);
      const authorization = pullActions.has(action)
        ? await authorizeBiometricPullRequest(req, body.branchId)
        : await authorizeBiometricSetupRequest(req, body.branchId);
      if (!authorization.authorized) return authorization.response;
      body.branchId = authorization.branchId;
    }

    // ─── ACTION: TEST REALTIME FK SERVER CONNECTION ────────────────
    if (action === 'test_fk_server_connection') {
      const { baseUrl = '', attendanceApiUrl = '', branchId } = body;
      const targetUrl = String(attendanceApiUrl || baseUrl || '').trim();
      if (!targetUrl) {
        return NextResponse.json({ success: false, error: 'Provide a FK Server URL or Attendance API URL to test.' }, { status: 400 });
      }

      try {
        const start = Date.now();
        const res = await fetch(targetUrl, {
          method: 'GET',
          headers: { 'Accept': 'application/json, text/plain, */*' },
          signal: AbortSignal.timeout(4000),
        });
        const latencyMs = Date.now() - start;
        return NextResponse.json({
          success: true,
          status: 'connected',
          latencyMs,
          httpStatus: res.status,
          message: `Connected to FK Server at ${targetUrl} (${latencyMs}ms, HTTP ${res.status}).`,
        });
      } catch (err: unknown) {
        return NextResponse.json({
          success: false,
          status: 'offline',
          error: `FK Server connection test failed: ${(err instanceof Error ? err.message : String(err)) || 'Host unreachable'}`,
        }, { status: 502 });
      }
    }

    // ─── ACTION: SAVE REALTIME FK SERVER CONFIGURATION ─────────────
    if (action === 'save_fk_server_config') {
      const { baseUrl = '', attendanceApiUrl = '', enabled = false, branchId } = body;
      const normalizeHttpUrl = (value: string, label: string) => {
        if (!value) return '';
        let parsed: URL;
        try { parsed = new URL(value); } catch { throw new Error(`${label} must be a valid URL.`); }
        if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error(`${label} must use HTTP or HTTPS.`);
        if (parsed.username || parsed.password) throw new Error(`${label} must not contain embedded credentials.`);
        return parsed.toString().replace(/\/$/, '');
      };
      const safeBaseUrl = normalizeHttpUrl(String(baseUrl).trim(), 'FK Server URL');
      const safeAttendanceApiUrl = normalizeHttpUrl(String(attendanceApiUrl).trim(), 'Attendance API URL');
      const fkServer = {
        baseUrl: safeBaseUrl,
        attendanceApiUrl: safeAttendanceApiUrl,
        enabled: Boolean(enabled),
        updatedAt: new Date().toISOString(),
      };

      const adminDb = getAdminDb();
      if (adminDb && branchId) {
        await adminDb.collection('system_settings').doc(`biometric_config_${branchId}`).set({ branchId, fkServer }, { merge: true });
        await adminDb.collection('biometric_configs').doc(branchId).set({ branchId, fkServer }, { merge: true });
      }

      // Persist to local biometric.config.json if running in standalone/desktop mode
      try {
        const configPath = getBiometricConfigPath();
        if (fs.existsSync(configPath)) {
          const currentDisk = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
          currentDisk.fkServer = fkServer;
          fs.writeFileSync(configPath, JSON.stringify(currentDisk, null, 2), 'utf-8');
        }
      } catch (_) {}

      return NextResponse.json({
        success: true,
        message: fkServer.enabled
          ? 'RealTime FK Server attendance integration is enabled and active.'
          : 'RealTime FK Server settings saved successfully.',
        data: {
          baseUrl: fkServer.baseUrl,
          attendanceApiUrl: fkServer.attendanceApiUrl,
          enabled: fkServer.enabled,
          configured: Boolean(fkServer.attendanceApiUrl || fkServer.baseUrl),
        },
      });
    }

    // ─── ACTION: SAVE SQL CONFIGURATION ───────────────────────────
    if (action === 'save_sql_config') {
      const { host, port, user, password, database, table, apiKey, machineIp, machinePort, columnMapping, branchId } = body;
      const configPath = getBiometricConfigPath();
      const resolvedConfig = await getResolvedSqlConfig(branchId);
      let diskConfig: any = {};

      if (fs.existsSync(configPath)) {
        try {
          diskConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        } catch (_) {}
      }

      const updated = {
        branchId,
        apiKey: apiKey || resolvedConfig.apiKey || diskConfig.apiKey || '',
        machine: {
          ip: machineIp || resolvedConfig.machineIp || diskConfig.machine?.ip || '',
          port: Number(machinePort) || resolvedConfig.machinePort || diskConfig.machine?.port || 4370,
        },
        mysql: {
          host: host || resolvedConfig.host || diskConfig.mysql?.host || '',
          port: Number(port) || resolvedConfig.port || diskConfig.mysql?.port || 3306,
          user: user || resolvedConfig.user || diskConfig.mysql?.user || '',
          password: password || resolvedConfig.password || diskConfig.mysql?.password || '',
          database: database || resolvedConfig.database || diskConfig.mysql?.database || '',
          table: table || resolvedConfig.table || diskConfig.mysql?.table || 'AttendanceLogs',
        },
        columnMapping: columnMapping || resolvedConfig.columnMapping || diskConfig.columnMapping || {
          biometricId: 'EmployeeCode',
          staffName: 'EmployeeName',
          logDate: 'LogDate',
          logTime: 'LogTime',
          direction: 'Direction',
          deviceNo: 'DeviceId',
        },
        fkServer: resolvedConfig.fkServer || diskConfig.fkServer || {},
        updatedAt: new Date().toISOString(),
      };

      const adminDb = getAdminDb();
      let diskSaved = false;
      if (!branchId) {
        try {
          fs.writeFileSync(configPath, JSON.stringify(updated, null, 2), 'utf-8');
          diskSaved = true;
        } catch (diskError: unknown) {
          if (!adminDb) {
            throw new Error(`Could not persist biometric configuration: ${(diskError instanceof Error ? diskError.message : String(diskError))}`);
          }
        }
      }

      if (adminDb) {
        if (branchId) {
          await adminDb.collection('system_settings').doc(`biometric_config_${branchId}`).set(updated, { merge: true });
          await adminDb.collection('biometric_configs').doc(branchId).set(updated, { merge: true });
        } else {
          await adminDb.collection('system_settings').doc('biometric_config').set(updated, { merge: true });
        }
      } else if (branchId) {
        throw new Error('Biometric settings storage is unavailable.');
      } else if (!diskSaved) {
        throw new Error('No persistent storage is available for biometric settings.');
      }

      return NextResponse.json({
        success: true,
        message: branchId
          ? `Biometric SQL & Column Configuration saved successfully for branch '${branchId}'.`
          : 'Biometric SQL & Column Configuration saved successfully.',
        data: {
          branchId: updated.branchId,
          host: updated.mysql.host,
          port: updated.mysql.port,
          user: updated.mysql.user,
          passwordConfigured: Boolean(updated.mysql.password),
          database: updated.mysql.database,
          table: updated.mysql.table,
          machine: updated.machine,
          columnMapping: updated.columnMapping,
          apiKeyConfigured: Boolean(updated.apiKey),
          updatedAt: updated.updatedAt,
        },
      });
    }

    if (action === 'save_device_config') {
      const branchId = String(body.branchId || '').trim();
      const machineIp = String(body.machineIp || '').trim();
      const machinePort = Number(body.machinePort);
      if (!branchId || !machineIp) {
        return NextResponse.json({ success: false, error: 'Branch and device IP address are required.' }, { status: 400 });
      }
      if (machineIp.length > 253 || /\s/.test(machineIp) || !Number.isInteger(machinePort) || machinePort < 1 || machinePort > 65535) {
        return NextResponse.json({ success: false, error: 'Enter a valid device host and TCP port (1–65535).' }, { status: 400 });
      }

      const adminDb = getAdminDb();
      const isHosted = isHostedBiometricServer();
      if (!adminDb && isHosted) {
        throw new Error('Firestore is unavailable. Branch device settings were not saved.');
      }

      const current = await getResolvedSqlConfig(branchId);
      const updated = {
        ...current,
        branchId,
        machine: { ip: machineIp, port: machinePort },
        machineIp,
        machinePort,
        updatedAt: new Date().toISOString(),
      };

      if (adminDb) {
        await adminDb.collection('system_settings').doc(`biometric_config_${branchId}`).set(updated, { merge: true });
        await adminDb.collection('biometric_configs').doc(branchId).set(updated, { merge: true });
        await adminDb.collection('branches').doc(branchId).set({ biometricSqlConfig: updated }, { merge: true });
      } else {
        const configPath = getBiometricConfigPath();
        let currentConfig: any = {};
        if (fs.existsSync(configPath)) {
          currentConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        }
        fs.writeFileSync(configPath, JSON.stringify({
          ...currentConfig,
          branchId,
          machine: updated.machine,
          updatedAt: updated.updatedAt,
        }, null, 2), 'utf-8');
      }

      return NextResponse.json({ success: true, message: `Device settings saved for branch '${branchId}'.` });
    }

    // ─── ACTION: TEST SQL CONNECTION ──────────────────────────────
    if (action === 'test_sql_connection') {
      const sqlConfig = await getResolvedSqlConfig(body.branchId);
      const host = body.host || sqlConfig.host;
      const port = Number(body.port) || sqlConfig.port;
      const user = body.user || sqlConfig.user;
      const password = body.password || sqlConfig.password;
      const database = body.database || sqlConfig.database;
      const table = body.table || sqlConfig.table;
      if (host !== 'localhost' && !isPrivateIpv4(String(host || ''))) {
        return NextResponse.json({ success: false, error: 'Use localhost or a private IPv4 address for the MySQL server.' }, { status: 400 });
      }
      if (!host || !user || !database || !table) {
        return NextResponse.json({
          success: false,
          error: 'MySQL host, user, database, and table must be configured before testing.',
        }, { status: 400 });
      }

      let mysql: any = null;
      try {
        mysql = await import('mysql2/promise');
      } catch (_) {}

      if (!mysql) {
        return NextResponse.json({
          success: false,
          error: 'MySQL driver is not available in the current environment.',
        });
      }

      try {
        const connection = await mysql.createConnection({
          host,
          user,
          password: password || '',
          database,
          port,
          connectTimeout: 5000,
        });
        let rows: any;
        let columns: any;
        try {
          const tableIdentifier = quoteMysqlIdentifier(String(table));
          [rows] = await connection.execute(`SELECT * FROM ${tableIdentifier} LIMIT 5`);
          [columns] = await connection.execute(`SHOW COLUMNS FROM ${tableIdentifier}`);
        } finally {
          await connection.end();
        }

        const columnNames = Array.isArray(columns) ? columns.map((c: any) => c.Field) : [];

        return NextResponse.json({
          success: true,
          message: `Successfully connected to SQL database '${database}' on ${host}:${port}. Verified table '${table}'.`,
          columns: columnNames,
          sampleRows: rows,
          sampleCount: Array.isArray(rows) ? rows.length : 0,
        });
      } catch (err: unknown) {
        return NextResponse.json({
          success: false,
          error: `SQL Connection Failed: ${(err instanceof Error ? err.message : String(err))}`,
        }, { status: 400 });
      }
    }

    // ─── ACTION: DISCOVER THE LOCAL MYSQL ALREADY RUNNING ON THIS COMPUTER ──
    // The attendance software → phpMyAdmin link is local to that PC, so the operator
    // should not have to re-type it: the server probes standard local credentials and
    // reports the attendance database/table it finds.
    if (action === 'discover_sql_connection') {
      const requestedHost = String(body.host || '').trim() || '127.0.0.1';
      const requestedPort = Number(body.port) || 3306;
      if (requestedHost !== 'localhost' && !isPrivateIpv4(requestedHost)) {
        return NextResponse.json({ success: false, error: 'Auto-detect only runs against localhost or a private LAN address.' }, { status: 400 });
      }

      let mysql: any = null;
      try {
        mysql = await import('mysql2/promise');
      } catch (_) {}
      if (!mysql) {
        return NextResponse.json({ success: false, error: 'MySQL driver is not available in this environment.' });
      }

      const stored = await getResolvedSqlConfig(body.branchId);
      const attempts: Array<{ user: string; password: string }> = [];
      const pushAttempt = (user: string, password: string) => {
        if (!attempts.some(item => item.user === user && item.password === password)) attempts.push({ user, password });
      };
      if (stored?.user) pushAttempt(String(stored.user), String(stored.password || ''));
      if (body.user) pushAttempt(String(body.user), String(body.password || ''));
      pushAttempt('root', '');
      pushAttempt('root', 'root');
      pushAttempt('root', 'password');

      let connection: any = null;
      let connectedUser = '';
      let passwordRejected = false;
      let lastError = '';
      for (const attempt of attempts) {
        try {
          connection = await mysql.createConnection({
            host: requestedHost,
            port: requestedPort,
            user: attempt.user,
            password: attempt.password,
            connectTimeout: 2500,
          });
          connectedUser = attempt.user;
          break;
        } catch (err: unknown) {
          lastError = String((err instanceof Error ? err.message : String(err)) || '');
          if (/access denied/i.test(lastError)) passwordRejected = true;
        }
      }

      if (!connection) {
        const hostedHint = /EHOSTUNREACH|ETIMEDOUT|EADDRNOTAVAIL|ECONNREFUSED/i.test(lastError)
          ? ' No MySQL answered on this address. A hosted website cannot reach 127.0.0.1 on your PC — run the downloaded Local Sync Bridge on the attendance computer instead.'
          : '';
        return NextResponse.json({
          success: false,
          error: `${passwordRejected ? 'MySQL is running but rejected the known usernames/passwords. Open phpMyAdmin and enter the user it logged you in as.' : lastError || 'No local MySQL server could be reached.'}${hostedHint}`,
        });
      }

      try {
        const [databaseRows] = await connection.query('SHOW DATABASES');
        const systemSchemas = new Set(['information_schema', 'performance_schema', 'mysql', 'sys', 'phpmyadmin']);
        const databases = (Array.isArray(databaseRows) ? databaseRows : [])
          .map((row: any) => String(row.Database || row.database || ''))
          .filter((name: string) => name && !systemSchemas.has(name.toLowerCase()))
          .slice(0, 25);

        const tableScore = (name: string) => {
          const value = name.toLowerCase();
          if (/devicelogs|devicelog/i.test(value)) return 120;
          if (/attend/.test(value)) return 100;
          if (/punch/.test(value)) return 80;
          if (/glog/i.test(value)) return 75;
          if (/transaction|checkin|check_in/.test(value)) return 60;
          if (/log/.test(value)) return 40;
          if (/record|time/.test(value)) return 20;
          return 0;
        };

        const candidates: Array<Record<string, unknown>> = [];
        for (const database of databases) {
          let tableNames: string[] = [];
          try {
            const [tableRows] = await connection.query(`SHOW TABLES FROM ${quoteMysqlIdentifier(database)}`);
            tableNames = (Array.isArray(tableRows) ? tableRows : []).map((row: any) => String(Object.values(row)[0] ?? ''));
          } catch {
            continue;
          }
          const attendanceTables = tableNames
            .filter(name => tableScore(name) > 0)
            .sort((a, b) => tableScore(b) - tableScore(a));
          if (!attendanceTables.length) continue;

          const tableName = attendanceTables[0];
          let columns: string[] = [];
          try {
            const [columnRows] = await connection.query(
              `SHOW COLUMNS FROM ${quoteMysqlIdentifier(database)}.${quoteMysqlIdentifier(tableName)}`
            );
            columns = (Array.isArray(columnRows) ? columnRows : []).map((row: any) => String(row.Field ?? ''));
          } catch {}

          candidates.push({
            database,
            table: tableName,
            columns,
            employeeColumn: columns.find(c => /pin|emp|enroll|biometric|staff|user|card/i.test(c)) || '',
            dateColumn: columns.find(c => /^(log_?date|att_?date|punch_?date|date|attendance_?date)$/i.test(c)) || '',
            timeColumn: columns.find(c => /^(log_?time|att_?time|punch_?time|time|attendance_?time)$/i.test(c)) || '',
            otherTables: attendanceTables.slice(1, 4),
          });
          if (candidates.length >= 5) break;
        }

        const best = candidates[0];
        return NextResponse.json({
          success: Boolean(best),
          found: Boolean(best),
          connection: best
            ? { host: requestedHost, port: requestedPort, user: connectedUser, database: best.database, table: best.table }
            : null,
          candidates,
          message: best
            ? `Already running on this computer: MySQL at ${requestedHost}:${requestedPort}, database '${best.database}', table '${best.table}'${best.employeeColumn ? ` (employee column ${best.employeeColumn})` : ''}. Settings filled in — nothing else to configure.`
            : `MySQL answered at ${requestedHost}:${requestedPort}, but no attendance table was found. Check in phpMyAdmin which database your attendance software writes to.`,
          error: best ? undefined : 'No attendance table was found in the local MySQL databases.',
        });
      } catch (err: unknown) {
        return NextResponse.json({ success: false, error: `MySQL discovery failed: ${(err instanceof Error ? err.message : String(err))}` }, { status: 400 });
      } finally {
        try { await connection.end(); } catch {}
      }
    }

    // ─── ACTION: RESILIENT INDEPENDENT MULTI-SOURCE LIVE PULL ───────────────
    // Supports MySQL, local TCP/IP devices, ADMS cloud push, and the local vault.
    // Every method operates independently: if MySQL is absent or offline,
    // ADMS and Vault logs are retrieved seamlessly without error.
    if (action === 'live_pull_sql' || action === 'live_pull_universal' || action === 'live_pull_fkserver') {
      const { startDate, endDate, table, branchId } = body;
      // This endpoint is intentionally XAMPP/MySQL-focused. API uploads use
      // /api/biometric/sync and are not read back as another source here.
      const sourceMode = (body.sourceMode || 'sql') as string;
      const limit = Math.min(5000, Math.max(1, Math.trunc(Number(body.limit) || 2000)));
      const branchSqlConfig = await getResolvedSqlConfig(branchId);

      const allPunches: any[] = [];
      const punchIdSet = new Set<string>();
      let mysqlCount = 0;
      let deviceCount = 0;
      let admsCount = 0;
      let vaultCount = 0;
      const hostedRuntime = isHostedBiometricServer();
      let deviceStatus: 'connected' | 'offline' | 'unconfigured' | 'unavailable' = 'unconfigured';
      let deviceErrorMessage = '';
      let sqlStatus: 'connected' | 'offline' | 'unconfigured' | 'empty' | 'unavailable' = 'unconfigured';
      let sqlErrorMessage = '';

      // 1. Independent Method: Local / Remote MySQL Database
      const explicitSqlPull = sourceMode === 'sql' || action === 'live_pull_sql';
      const shouldPullSql = !hostedRuntime && (sourceMode === 'all' || explicitSqlPull);
      if (shouldPullSql) {
        const hasSqlHost = !!(branchSqlConfig.host && branchSqlConfig.user && branchSqlConfig.database);
        if (hasSqlHost) {
          try {
            const sqlPunches = await fetchMysqlPunches({
              startDate,
              endDate,
              table: table || branchSqlConfig.table,
              limit,
              config: {
                host: branchSqlConfig.host,
                port: branchSqlConfig.port,
                user: branchSqlConfig.user,
                password: branchSqlConfig.password,
                database: branchSqlConfig.database,
                table: table || branchSqlConfig.table,
              },
              columnMapping: branchSqlConfig.columnMapping,
            });

            if (Array.isArray(sqlPunches) && sqlPunches.length > 0) {
              sqlPunches.forEach((p) => {
                const bId = String(p.biometricId || p.employeeCode || '').trim();
                const key = `${bId}_${p.logDate}_${p.logTime}`;
                if (!punchIdSet.has(key)) {
                  punchIdSet.add(key);
                  allPunches.push({ ...p, source: p.source || 'MYSQL_DB' });
                  mysqlCount++;
                }
              });
              sqlStatus = 'connected';
            } else {
              sqlStatus = 'empty';
            }
          } catch (sqlErr: unknown) {
            console.warn('[SQL Webhook] MySQL pull skipped (running in independent fallback mode):', (sqlErr instanceof Error ? sqlErr.message : String(sqlErr)));
            sqlStatus = 'offline';
            sqlErrorMessage = (sqlErr instanceof Error ? sqlErr.message : String(sqlErr)) || 'MySQL unreachable';
          }
        } else {
          sqlStatus = 'unconfigured';
          sqlErrorMessage = 'MySQL host, user, and database must all be configured.';
        }
      } else if (hostedRuntime && (sourceMode === 'all' || explicitSqlPull)) {
        sqlStatus = 'unavailable';
      }

      // 2. Independent Method: Direct TCP/IP biometric terminal
      const explicitDevicePull = sourceMode === 'device' || action === 'live_pull_device';
      const shouldPullDevice = !hostedRuntime && (sourceMode === 'all' || explicitDevicePull);
      if (shouldPullDevice) {
        if (!branchSqlConfig.machineIp) {
          deviceStatus = 'unconfigured';
          deviceErrorMessage = 'No TCP/IP device address is configured for this branch.';
        } else {
          const isHosted = isHostedBiometricServer();
          if (isHosted) {
            deviceStatus = 'unavailable';
            deviceErrorMessage = 'Direct TCP/IP terminal pulls are unavailable on hosted web servers. Use the terminal\'s ADMS push or configure the attendance software API Integration to POST punches to /api/biometric/sync with the branch Bearer API key.';
          } else {
            try {
              const devicePunches = await fetchDirectMachinePunches({
                startDate,
                endDate,
                config: {
                  host: branchSqlConfig.machineIp,
                  port: branchSqlConfig.machinePort,
                },
              });

              devicePunches.forEach((p) => {
                const bId = String(p.biometricId || p.employeeCode || '').trim();
                const key = `${bId}_${p.logDate}_${p.logTime}`;
                if (!punchIdSet.has(key)) {
                  punchIdSet.add(key);
                  allPunches.push({ ...p, source: p.source || 'DIRECT_PULL' });
                  deviceCount++;
                }
              });
              deviceStatus = 'connected';
            } catch (deviceErr: unknown) {
              deviceStatus = 'offline';
              deviceErrorMessage = (deviceErr instanceof Error ? deviceErr.message : String(deviceErr)) || 'Could not connect to the configured biometric device.';
              console.warn('[SQL Webhook] Direct device pull failed:', deviceErrorMessage);
            }
          }
        }
      } else if (hostedRuntime && (sourceMode === 'all' || explicitDevicePull)) {
        deviceStatus = 'unavailable';
      }

      // 3. Independent Method: ADMS Cloud Protocol & Webhook Push (Firestore attendance_logs)
      if (sourceMode === 'all' || sourceMode === 'adms' || action === 'live_pull_adms') {
        const adminDb = getSafeAdminDb();
        if (adminDb) {
          try {
            let logQuery: any = adminDb.collection('attendance_logs');
            logQuery = logQuery.where('branchId', '==', branchId);
            if (startDate) {
              logQuery = logQuery.where('logDate', '>=', startDate);
            }
            if (endDate) {
              logQuery = logQuery.where('logDate', '<=', endDate);
            }

            const snap = await logQuery.limit(limit).get();
            snap.forEach((docSnap: any) => {
              const d = docSnap.data();
              const bId = String(d.pin || d.biometricId || d.employeeCode || d.userId || '').trim();
              const rawDate = d.logDate || (d.dateTime ? d.dateTime.split(' ')[0] : d.punchTime ? d.punchTime.substring(0, 10) : '');
              const rawTime = d.logTime || (d.dateTime ? d.dateTime.split(' ')[1] : d.punchTime && d.punchTime.includes('T') ? d.punchTime.split('T')[1].substring(0, 8) : '');
              const cleanDate = normalizePunchDate(rawDate);
              const cleanTime = normalizePunchTime(rawTime);

              if (bId && cleanDate && cleanTime) {
                const key = `${bId}_${cleanDate}_${cleanTime}`;
                if (!punchIdSet.has(key)) {
                  punchIdSet.add(key);
                  allPunches.push({
                    id: docSnap.id,
                    biometricId: bId,
                    employeeCode: bId,
                    staffName: d.staffName || d.name || d.metadata?.EmployeeName || '',
                    direction: d.status || d.direction || d.punchType || 'In',
                    logDate: cleanDate,
                    logTime: cleanTime,
                    deviceNo: d.deviceSerialNumber || d.deviceNo || d.deviceId || 'ADMS_CLOUD',
                    receivedAt: d.createdAt || d.receivedAt || new Date().toISOString(),
                    source: d.source || 'ADMS_CLOUD',
                  });
                  admsCount++;
                }
              }
            });
          } catch (admsErr: unknown) {
            console.warn('[SQL Webhook] Firestore ADMS logs notice:', (admsErr instanceof Error ? admsErr.message : String(admsErr)));
          }
        }
      }

      // 4. Independent Method: Local Vault Cache (Offline SQLite / JSON store)
      if (sourceMode === 'all' || sourceMode === 'vault' || action === 'live_pull_vault') {
        try {
          const cached = getLocalBiometricPunches(limit, { startDate, endDate })
            .filter((p) => (p as RawBiometricPunch & { branchId?: string }).branchId === branchId);
          if (Array.isArray(cached) && cached.length > 0) {
            cached.forEach((p) => {
              const bId = String(p.biometricId || p.employeeCode || '').trim();
              const key = `${bId}_${p.logDate}_${p.logTime}`;
              if (!punchIdSet.has(key)) {
                punchIdSet.add(key);
                allPunches.push({ ...p, source: p.source || 'LOCAL_VAULT' });
                vaultCount++;
              }
            });
          }
        } catch (vaultErr: unknown) {
          console.warn('[SQL Webhook] Vault pull notice:', (vaultErr instanceof Error ? vaultErr.message : String(vaultErr)));
        }
      }

      // 5. Independent Method: RealTime FK Server & Attendance API
      let fkServerCount = 0;
      let fkServerStatus: 'connected' | 'offline' | 'unconfigured' | 'empty' = 'unconfigured';
      let fkServerErrorMessage = '';

      const explicitFkPull = sourceMode === 'fkserver' || action === 'live_pull_fkserver';
      const shouldPullFkServer = (sourceMode === 'all' && branchSqlConfig.fkServer?.enabled) || explicitFkPull;

      if (shouldPullFkServer) {
        const fkUrl = String(branchSqlConfig.fkServer?.attendanceApiUrl || branchSqlConfig.fkServer?.baseUrl || '').trim();
        if (!fkUrl) {
          fkServerStatus = 'unconfigured';
          fkServerErrorMessage = 'RealTime FK Server URL is not configured.';
        } else {
          try {
            let fetchUrl = fkUrl;
            try {
              const urlObj = new URL(fkUrl);
              if (startDate) urlObj.searchParams.set('startDate', startDate);
              if (endDate) urlObj.searchParams.set('endDate', endDate);
              urlObj.searchParams.set('limit', String(limit));
              fetchUrl = urlObj.toString();
            } catch (_) {}

            const fkRes = await fetch(fetchUrl, {
              method: 'GET',
              headers: { 'Accept': 'application/json, text/plain, */*' },
              signal: AbortSignal.timeout(6000),
            });

            if (fkRes.ok) {
              const fkRawText = await fkRes.text();
              let parsedData: any = null;
              try { parsedData = JSON.parse(fkRawText); } catch (_) {}

              const candidateArray = Array.isArray(parsedData)
                ? parsedData
                : parsedData && typeof parsedData === 'object'
                  ? ['punches', 'records', 'logs', 'data', 'Punches', 'Records', 'Logs', 'Data', 'AttendanceLogs', 'devicelogs']
                      .map((k) => parsedData[k])
                      .find(Array.isArray)
                  : null;

              if (Array.isArray(candidateArray) && candidateArray.length > 0) {
                candidateArray.forEach((row: any) => {
                  if (!row || typeof row !== 'object') return;
                  const empCode = String(
                    row.EmployeeCode || row.employeeCode || row.EmpCode || row.UserId || row.BiometricID || row.PIN || row.badgenumber || ''
                  ).trim();
                  if (!empCode) return;

                  const rawDate = row.LogDate || row.logDate || row.PunchDate || row.AttDate || row.Date || (row.LogDateTime ? String(row.LogDateTime).split(' ')[0] : '');
                  const rawTime = row.LogTime || row.logTime || row.PunchTime || row.AttTime || row.Time || (row.LogDateTime ? String(row.LogDateTime).split(' ')[1] : '');
                  const normDate = normalizePunchDate(rawDate);
                  const normTime = normalizePunchTime(rawTime);

                  if (!normDate) return;
                  if (startDate && normDate < startDate) return;
                  if (endDate && normDate > endDate) return;

                  const key = `${empCode}_${normDate}_${normTime || '00:00:00'}`;
                  if (!punchIdSet.has(key)) {
                    punchIdSet.add(key);
                    allPunches.push({
                      id: `fk_${key}`,
                      biometricId: empCode,
                      employeeCode: empCode,
                      staffName: String(row.EmployeeName || row.staffName || row.UserName || row.Name || '').trim(),
                      logDate: normDate,
                      logTime: normTime || '00:00:00',
                      direction: String(row.Direction || row.direction || row.InOut || 'IN').toUpperCase(),
                      deviceNo: String(row.DeviceId || row.deviceId || row.MachineNo || 'FK_SERVER'),
                      source: 'REALTIME_FK_SERVER',
                      receivedAt: new Date().toISOString(),
                    });
                    fkServerCount++;
                  }
                });

                fkServerStatus = fkServerCount > 0 ? 'connected' : 'empty';
              } else {
                fkServerStatus = 'empty';
              }
            } else {
              fkServerStatus = 'offline';
              fkServerErrorMessage = `FK Server returned HTTP ${fkRes.status}`;
            }
          } catch (fkErr: unknown) {
            console.warn('[SQL Webhook] FK Server pull notice:', (fkErr instanceof Error ? fkErr.message : String(fkErr)));
            fkServerStatus = 'offline';
            fkServerErrorMessage = (fkErr instanceof Error ? fkErr.message : String(fkErr)) || 'FK Server connection failed';
          }
        }
      }

      const punches = allPunches;

      // Cross reference with Firestore employees
      const adminDb = getAdminDb();
      const employeeMap = new Map<string, any>();
      const employeesList: any[] = [];

      if (adminDb) {
        try {
          let empQuery: any = adminDb.collection('employees');
          if (branchId) empQuery = empQuery.where('branchId', '==', branchId);
          const empSnap = await empQuery.get();
          empSnap.forEach((doc: any) => {
            const emp = { id: doc.id, ...doc.data() };
            employeesList.push(emp);
            if (emp.biometricId) employeeMap.set(String(emp.biometricId).trim(), emp);
            if (emp.employeeId) employeeMap.set(String(emp.employeeId).trim(), emp);
          });
        } catch (_) {}
      }

      const unmappedProfilesMap = new Map<string, any>();
      const dataTable = punches.map((p) => {
        const bId = String(p.biometricId || p.employeeCode || '').trim();
        const matchedEmp = employeeMap.get(bId) || matchEmployee(bId, p.staffName, employeesList);

        if (!matchedEmp) {
          let entry = unmappedProfilesMap.get(bId);
          if (!entry) {
            const cleanName = normalizeName(p.staffName || '');
            const suggestion = cleanName
              ? employeesList.find((e) => normalizeName(e.name) === cleanName)
              : employeesList.find((e) => String(e.id) === bId || String(e.employeeId) === bId);

            entry = {
              biometricId: bId,
              employeeCode: p.employeeCode || bId,
              staffName: p.staffName,
              punchCount: 0,
              firstDate: p.logDate,
              lastDate: p.logDate,
              devices: new Set<string>(),
              suggestedEmployee: suggestion ? { id: suggestion.id, name: suggestion.name, designation: suggestion.designation } : undefined,
            };
            unmappedProfilesMap.set(bId, entry);
          }
          entry.punchCount++;
          if (p.logDate < entry.firstDate) entry.firstDate = p.logDate;
          if (p.logDate > entry.lastDate) entry.lastDate = p.logDate;
          if (p.deviceNo) entry.devices.add(String(p.deviceNo));
        }

        return {
          ...p,
          isMapped: !!matchedEmp,
          employeeId: matchedEmp?.id || null,
          matchedStaffName: matchedEmp?.name || undefined,
        };
      });

      const unmappedList = Array.from(unmappedProfilesMap.values()).map((item) => ({
        ...item,
        devices: Array.from(item.devices),
      }));

      const activeSources = [
        mysqlCount > 0 ? `Local MySQL (${mysqlCount})` : null,
        deviceCount > 0 ? `TCP/IP Device (${deviceCount})` : null,
        admsCount > 0 ? `ADMS Cloud Push (${admsCount})` : null,
        vaultCount > 0 ? `Local Vault Cache (${vaultCount})` : null,
        fkServerCount > 0 ? `RealTime FK Server (${fkServerCount})` : null,
      ].filter(Boolean);
      const warnings = [
        sqlErrorMessage ? `SQL: ${sqlErrorMessage}` : null,
        deviceErrorMessage ? `Device: ${deviceErrorMessage}` : null,
        fkServerErrorMessage ? `FK Server: ${fkServerErrorMessage}` : null,
      ].filter(Boolean);

      const sourceSummary = activeSources.length > 0
        ? activeSources.join(' + ')
        : 'Standby / No Punches Found';

      return NextResponse.json({
        success: true,
        punches,
        dataTable,
        unmappedList,
        totalCount: punches.length,
        mappedCount: dataTable.filter((r) => r.isMapped).length,
        unmappedCount: unmappedList.length,
        sourceSummary,
        diagnostics: {
          mysqlCount,
          deviceCount,
          admsCount,
          vaultCount,
          fkServerCount,
          sqlStatus,
          sqlErrorMessage,
          deviceStatus,
          deviceErrorMessage,
          fkServerStatus,
          fkServerErrorMessage,
          warnings,
          activeSources,
        },
        message: punches.length > 0
          ? `Successfully pulled ${punches.length} punches via ${sourceSummary}. Independent fallback operational.`
          : hostedRuntime && (sourceMode === 'all' || explicitSqlPull || explicitDevicePull)
            ? `No cloud-pushed punches found in this date range. Local XAMPP and TCP/IP pulls are unavailable from the hosted portal; run the Local Sync Bridge on the attendance computer or configure ADMS/API push.${warnings.length ? ` ${warnings.join(' ')}` : ''}`
            : `No biometric punches found in this date range across selected sources.${warnings.length ? ` ${warnings.join(' ')}` : ''}`,
      });
    }

    // ─── ACTION: MAP UNMAPPED BIOMETRIC ID TO EMPLOYEE ─────────────
    if (action === 'map_unmapped_biometric') {
      const { biometricId, employeeId, branchId } = body;
      if (!biometricId || !employeeId) {
        return NextResponse.json({ success: false, error: 'biometricId and employeeId are required.' }, { status: 400 });
      }

      const adminDb = getAdminDb();
      let updatedAttendanceLogs = 0;

      if (adminDb) {
        const employeeRef = adminDb.collection('employees').doc(employeeId);
        const employeeSnapshot = await employeeRef.get();
        if (!employeeSnapshot.exists || employeeSnapshot.data()?.branchId !== branchId) {
          return NextResponse.json({ success: false, error: 'Employee is not in the authorized branch.' }, { status: 403 });
        }

        await employeeRef.set(
          { biometricId: String(biometricId).trim() },
          { merge: true }
        );

        // 2. Batch update historical attendance logs
        try {
          const logsQuery = adminDb
            .collection('attendance_logs')
            .where('branchId', '==', branchId)
            .where('biometricId', '==', String(biometricId).trim());

          const snap = await logsQuery.get();
          if (!snap.empty) {
            const batch = adminDb.batch();
            snap.forEach((docSnap: any) => {
              batch.update(docSnap.ref, { employeeId });
              updatedAttendanceLogs++;
            });
            await batch.commit();
          }
        } catch (e: unknown) {
          console.warn('[Map Biometric ID] Attendance logs batch update notice:', (e instanceof Error ? e.message : String(e)));
        }
      }

      // 3. Update local biometric database
      saveBiometricMapping(String(biometricId).trim(), employeeId);

      // 4. Refresh the shared attendance matrix after mapping.
      if (branchId) {
        try {
          const now = new Date();
          await autoProcessAttendance(branchId, now.getMonth() + 1, now.getFullYear());
        } catch (error) {
          console.warn('[Map Biometric ID] Attendance matrix refresh skipped:', error);
        }
      }

      return NextResponse.json({
        success: true,
        message: `Successfully mapped Biometric ID ${biometricId} to staff member. Updated ${updatedAttendanceLogs} punch log records.`,
        biometricId,
        employeeId,
        updatedAttendanceLogs,
      });
    }

    // ─── ACTION: AUTO-MAP ALL UNMAPPED BIOMETRIC IDs ───────────────
    if (action === 'auto_map_all') {
      const { branchId } = body;
      const adminDb = getAdminDb();
      if (!adminDb) {
        return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 200 });
      }

      const empQuery: any = adminDb.collection('employees').where('branchId', '==', branchId);
      const empSnap = await empQuery.get();
      const employees: any[] = [];
      empSnap.forEach((d: any) => employees.push({ id: d.id, ...d.data() }));

      // Fetch unmapped attendance logs
      const logsSnap = await adminDb
        .collection('attendance_logs')
        .where('branchId', '==', branchId)
        .where('employeeId', '==', null)
        .limit(1000)
        .get();

      const unmappedLogs: any[] = [];
      logsSnap.forEach((d: any) => unmappedLogs.push({ id: d.id, ...d.data() }));

      let mappedCount = 0;
      const mappedDetails: any[] = [];

      for (const log of unmappedLogs) {
        const bId = String(log.biometricId || '').trim();
        if (!bId) continue;

        // Try exact ID match, employeeId match, or normalized name match
        const matched = employees.find(
          (e) =>
            String(e.biometricId).trim() === bId ||
            String(e.employeeId).trim() === bId ||
            String(e.id).trim() === bId ||
            (log.metadata?.EmployeeName && normalizeName(e.name) === normalizeName(log.metadata.EmployeeName))
        );

        if (matched) {
          await adminDb.collection('attendance_logs').doc(log.id).update({ employeeId: matched.id });
          if (!matched.biometricId) {
            await adminDb.collection('employees').doc(matched.id).update({ biometricId: bId });
            matched.biometricId = bId;
          }
          saveBiometricMapping(bId, matched.id);
          mappedCount++;
          mappedDetails.push({ biometricId: bId, staffName: matched.name, employeeId: matched.id });
        }
      }

      // Refresh the shared attendance matrix after mapping so the change is
      // visible immediately in Salary and Academics attendance views.
      try {
        const now = new Date();
        await autoProcessAttendance(branchId, now.getMonth() + 1, now.getFullYear());
      } catch (error) {
        console.warn('[Auto Map] Attendance matrix refresh skipped:', error);
      }

      return NextResponse.json({
        success: true,
        message: `Auto-mapped ${mappedCount} biometric log records and refreshed the attendance matrix.`,
        mappedCount,
        matrixRefreshed: true,
        mappings: mappedDetails,
      });
    }

    // ─── ACTION: UNMAP BIOMETRIC ID ───────────────────────────────
    if (action === 'unmap_biometric') {
      const { employeeId } = body;
      if (!employeeId) {
        return NextResponse.json({ success: false, error: 'employeeId is required.' }, { status: 400 });
      }

      const adminDb = getAdminDb();
      if (adminDb) {
        const employeeRef = adminDb.collection('employees').doc(employeeId);
        const employeeSnapshot = await employeeRef.get();
        if (!employeeSnapshot.exists || employeeSnapshot.data()?.branchId !== body.branchId) {
          return NextResponse.json({ success: false, error: 'Employee is not in the authorized branch.' }, { status: 403 });
        }
        await employeeRef.update({ biometricId: null });
      }

      return NextResponse.json({
        success: true,
        message: 'Biometric ID unmapped from employee.',
      });
    }

    // ─── ACTION: WEBHOOK INGESTION (PUSHDATA) ──────────────────────
    const requestUrl = new URL(req.url);
    const auth = await authenticateBiometricRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json(buildBiometricAuthError(auth), {
        status: auth.reason === 'ip_not_allowed' ? 403 : 401,
      });
    }
    const requestedBranchId = String(body?.branchId || requestUrl.searchParams.get('branchId') || '').trim();
    if (auth.branchId && requestedBranchId && auth.branchId !== requestedBranchId) {
      return NextResponse.json({ success: false, error: 'The API key is not authorized for the requested branch.' }, { status: 403 });
    }
    const branchIdForAuth = auth.branchId || requestedBranchId;
    if (!branchIdForAuth || branchIdForAuth === 'ALL' || branchIdForAuth === 'central') {
      return NextResponse.json({ success: false, error: 'A branch-scoped biometric API key is required.' }, { status: 403 });
    }

    let rawList: any[] = [];
    if (Array.isArray(body)) rawList = body;
    else if (Array.isArray(body.punches)) rawList = body.punches;
    else if (Array.isArray(body.records)) rawList = body.records;
    else if (Array.isArray(body.data)) rawList = body.data;
    else if (Array.isArray(body.dataTable)) rawList = body.dataTable;
    else rawList = [body];

    let saved = 0;
    const duplicates = 0;
    let invalid = 0;
    const processedDataTable: any[] = [];

    const adminDb = getAdminDb();
    const batch = adminDb ? adminDb.batch() : null;

    // Cache employee mappings
    const employeeMap = new Map<string, string>();
    if (adminDb) {
      try {
        const empSnap = await adminDb.collection('employees').get();
        empSnap.forEach((doc: any) => {
          const d = doc.data();
          if (d.biometricId) employeeMap.set(String(d.biometricId).trim(), doc.id);
          if (d.employeeId) employeeMap.set(String(d.employeeId).trim(), doc.id);
        });
      } catch (_) {}
    }

    for (const item of rawList) {
      const bId = String(
        item.biometricId ||
        item.BiometricID ||
        item.EmployeeCode ||
        item.EmpCode ||
        item.EnrollmentId ||
        item.UserId ||
        item.Badgenumber ||
        item.CardNo ||
        item.empId ||
        ''
      ).trim();

      const staffName = String(
        item.EmployeeName ||
        item.Name ||
        item.StaffName ||
        item.EmpName ||
        item.staffName ||
        ''
      ).trim();

      const dateStr = normalizePunchDate(String(item.logDate || item.LogDate || item.PunchDate || item.Date || item.AttDate || ''));
      const timeStr = normalizePunchTime(String(item.logTime || item.LogTime || item.PunchTime || item.Time || item.AttTime || ''));
      const direction = normalizePunchType(String(item.direction || item.Direction || item.PunchType || item.InOutMode || 'IN'));
      const deviceNo = String(item.deviceNo || item.DeviceNo || item.DeviceId || item.MachineNo || '1').trim();

      if (!bId || !dateStr || !timeStr) {
        invalid++;
        continue;
      }

      const punchId = `${bId}_${dateStr}_${timeStr}_${deviceNo}`;
      const matchedEmployeeId = employeeMap.get(bId) || null;

      // Save locally
      saveLocalBiometricPunch({
        id: punchId,
        branchId: branchIdForAuth,
        biometricId: bId,
        employeeCode: bId,
        staffName: staffName || undefined,
        employeeId: matchedEmployeeId || undefined,
        logDate: dateStr,
        logTime: timeStr,
        direction,
        deviceNo,
        source: 'SQL_WEBHOOK',
      });

      // Save to Firestore
      if (adminDb && batch) {
        const ref = adminDb.collection('attendance_logs').doc(punchId);
        batch.set(ref, {
          biometricId: bId,
          employeeCode: bId,
          employeeId: matchedEmployeeId,
          staffName: staffName || null,
          logDate: dateStr,
          logTime: timeStr,
          punchTime: `${dateStr}T${timeStr}`,
          direction,
          punchType: direction,
          deviceNo,
          deviceId: deviceNo,
          source: 'sql_webhook',
          syncedAt: new Date().toISOString(),
          metadata: item,
        }, { merge: true });
      }

      saved++;
      processedDataTable.push({
        id: punchId,
        biometricId: bId,
        employeeCode: bId,
        staffName,
        isMapped: !!matchedEmployeeId,
        employeeId: matchedEmployeeId,
        logDate: dateStr,
        logTime: timeStr,
        direction,
        deviceNo,
        status: 'Synchronized',
      });
    }

    if (adminDb && batch && saved > 0) {
      try {
        await batch.commit();
      } catch (commitErr: unknown) {
        console.warn('[SQL Webhook Batch Warning]:', (commitErr instanceof Error ? commitErr.message : String(commitErr)));
      }
    }

    return NextResponse.json({
      success: true,
      message: `Processed ${rawList.length} biometric records from SQL Webhook (${saved} saved, ${invalid} invalid skipped).`,
      saved,
      duplicates,
      invalid,
      dataTable: processedDataTable,
    });
  } catch (error: unknown) {
    console.error('SQL Webhook Ingest Error:', error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 200 });
  }
}
