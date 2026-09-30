import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { authenticateBiometricRequest } from '@/lib/biometric-auth';
import {
  normalizePunchDate,
  normalizePunchTime,
  normalizePunchType,
  monthKeyFromDate,
} from '@/lib/biometric-normalize';
import { autoProcessAttendance } from '@/lib/attendance-auto-process';
import { getLocalBiometricPunches, saveLocalBiometricPunch } from '@/lib/local-biometric-db';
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

function getResolvedSqlConfig() {
  let diskConfig: any = {};
  try {
    const configPath = getBiometricConfigPath();
    if (fs.existsSync(configPath)) {
      diskConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    }
  } catch (_) {}

  return {
    host: process.env.BIOMETRIC_MYSQL_HOST || process.env.MYSQL_HOST || diskConfig.mysql?.host || '127.0.0.1',
    user: process.env.BIOMETRIC_MYSQL_USER || process.env.MYSQL_USER || diskConfig.mysql?.user || 'root',
    password: process.env.BIOMETRIC_MYSQL_PASSWORD || process.env.MYSQL_PASSWORD || diskConfig.mysql?.password || '',
    database: process.env.BIOMETRIC_MYSQL_DATABASE || process.env.MYSQL_DATABASE || diskConfig.mysql?.database || 'Attendance_DB',
    port: Number(process.env.BIOMETRIC_MYSQL_PORT || process.env.MYSQL_PORT) || diskConfig.mysql?.port || 3306,
    table: process.env.BIOMETRIC_MYSQL_TABLE || process.env.MYSQL_TABLE || diskConfig.mysql?.table || 'AttendanceLogs',
    apiKey: process.env.BIOMETRIC_API_KEY || diskConfig.apiKey || 'SGPC_LOCAL_BIO_SECRET_2025',
    machineIp: process.env.BIOMETRIC_DEVICE_IP || diskConfig.machine?.ip || '192.168.1.201',
    machinePort: Number(process.env.BIOMETRIC_DEVICE_PORT) || diskConfig.machine?.port || 4370,
  };
}

export async function GET(req: Request) {
  try {
    const sqlConfig = getResolvedSqlConfig();
    const { searchParams } = new URL(req.url);
    const limit = Math.min(500, Math.max(10, Number(searchParams.get('limit')) || 100));

    let liveRows: any[] = [];
    let dataSource = 'firestore_and_local_cache';
    let sqlError: string | null = null;

    // 1. Try pulling directly from SQL database if available
    if (sqlConfig.host && sqlConfig.user && sqlConfig.database) {
      try {
        let mysql: any = null;
        try {
          mysql = require('mysql2/promise');
        } catch (_) {}

        if (mysql) {
          const conn = await mysql.createConnection({
            host: sqlConfig.host,
            user: sqlConfig.user,
            password: sqlConfig.password || '',
            database: sqlConfig.database,
            port: sqlConfig.port,
            connectTimeout: 4000,
          });

          const [rows]: any = await conn.execute(
            `SELECT * FROM \`${sqlConfig.table}\` ORDER BY id DESC LIMIT ${limit}`
          );
          await conn.end();

          if (Array.isArray(rows) && rows.length > 0) {
            dataSource = 'live_sql_database';
            liveRows = rows.map((r: any, idx: number) => {
              const bId = String(r.EnrollmentId || r.BiometricID || r.UserId || r.EmployeeCode || r.EmpCode || r.biometricId || '');
              const logDate = normalizePunchDate(String(r.LogDate || r.PunchDate || r.Date || ''));
              const logTime = normalizePunchTime(String(r.LogTime || r.PunchTime || r.Time || ''));
              return {
                id: r.id || `sql_${idx}_${bId}`,
                biometricId: bId,
                employeeCode: String(r.EmployeeCode || r.EmpCode || bId),
                staffName: String(r.EmployeeName || r.Name || r.StaffName || ''),
                logDate,
                logTime,
                direction: normalizePunchType(String(r.Direction || r.PunchType || r.Type || 'IN')),
                deviceNo: String(r.DeviceNo || r.MachineNo || r.TerminalId || '1'),
                source: 'SQL Database',
                status: 'Live',
                raw: r,
              };
            });
          }
        }
      } catch (err: any) {
        sqlError = err.message;
      }
    }

    // 2. Fallback to Firestore and local biometric db cache
    if (liveRows.length === 0) {
      const cachedLogs = getLocalBiometricPunches(limit);
      liveRows = cachedLogs.map((p, idx) => ({
        id: p.id || `cache_${idx}`,
        biometricId: p.biometricId,
        employeeCode: p.biometricId,
        staffName: '',
        logDate: p.logDate,
        logTime: p.logTime,
        direction: p.direction || 'IN',
        deviceNo: p.deviceNo || '1',
        source: p.source || 'Local Cache',
        status: 'Synchronized',
      }));

      // Merge with Firestore if available
      try {
        const adminDb = getAdminDb();
        if (adminDb && liveRows.length < limit) {
          const snap = await adminDb
            .collection('attendance_logs')
            .orderBy('createdAt', 'desc')
            .limit(limit)
            .get();

          const firestoreLogs = snap.docs.map((docSnap: any) => {
            const data = docSnap.data();
            return {
              id: docSnap.id,
              biometricId: data.biometricId || '',
              employeeCode: data.employeeCode || data.biometricId || '',
              staffName: data.staffName || '',
              logDate: data.logDate || '',
              logTime: data.logTime || '',
              direction: data.direction || 'IN',
              deviceNo: data.deviceNo || '1',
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

    // Generate external SQL sync powershell / python snippet
    const webhookEndpoint = `${req.headers.get('origin') || 'https://sgpcledger.vercel.app'}/api/biometric/sql-webhook`;

    const samplePowerShellScript = `# SGPC Biometric SQL Auto-Sync Agent (PowerShell)
$ApiKey = "${sqlConfig.apiKey}"
$WebhookUrl = "${webhookEndpoint}"

# Query attendance records from local SQL Server / MySQL
$SqlPunches = @(
  # Example payload format pulled from SQL table
  @{ EmployeeCode = "1042"; LogDate = (Get-Date -Format "yyyy-MM-dd"); LogTime = "09:05:22"; Direction = "IN"; DeviceNo = "1" }
)

$Body = @{
  action = "webhook_push"
  apiKey = $ApiKey
  punches = $SqlPunches
} | ConvertTo-Json

Invoke-RestMethod -Uri $WebhookUrl -Method Post -Body $Body -ContentType "application/json" -Headers @{ "x-api-key" = $ApiKey }
`;

    return NextResponse.json({
      success: true,
      dataSource,
      sqlError,
      sqlConfig: {
        host: sqlConfig.host,
        port: sqlConfig.port,
        database: sqlConfig.database,
        table: sqlConfig.table,
        user: sqlConfig.user,
        apiKey: sqlConfig.apiKey ? `${sqlConfig.apiKey.substring(0, 4)}***` : 'None',
      },
      webhookEndpoint,
      sampleScript: samplePowerShellScript,
      totalRecords: liveRows.length,
      dataTable: liveRows,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ success: false, error: 'Valid JSON payload required.' }, { status: 400 });
    }

    const { action = 'webhook_push' } = body;

    // ACTION: SAVE SQL CONFIGURATION
    if (action === 'save_sql_config') {
      const { host, port, user, password, database, table, apiKey, machineIp, machinePort } = body;
      const configPath = getBiometricConfigPath();
      let currentConfig: any = {};

      if (fs.existsSync(configPath)) {
        try {
          currentConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        } catch (_) {}
      }

      const updated = {
        ...currentConfig,
        apiKey: apiKey || currentConfig.apiKey || 'SGPC_LOCAL_BIO_SECRET_2025',
        machine: {
          ip: machineIp || currentConfig.machine?.ip || '192.168.1.201',
          port: Number(machinePort) || currentConfig.machine?.port || 4370,
        },
        mysql: {
          host: host || currentConfig.mysql?.host || '127.0.0.1',
          port: Number(port) || currentConfig.mysql?.port || 3306,
          user: user || currentConfig.mysql?.user || 'root',
          password: password !== undefined ? password : currentConfig.mysql?.password || '',
          database: database || currentConfig.mysql?.database || 'AttendanceLogs',
          table: table || currentConfig.mysql?.table || 'AttendanceLogs',
        },
        updatedAt: new Date().toISOString(),
      };

      try {
        fs.writeFileSync(configPath, JSON.stringify(updated, null, 2), 'utf-8');
      } catch (_) {}

      // Persist to Firestore
      try {
        const adminDb = getAdminDb();
        if (adminDb) {
          await adminDb.collection('system_settings').doc('biometric_config').set(updated, { merge: true });
        }
      } catch (_) {}

      return NextResponse.json({
        success: true,
        message: 'Biometric SQL configuration saved and synchronized successfully.',
        data: updated,
      });
    }

    // ACTION: TEST SQL CONNECTION
    if (action === 'test_sql_connection') {
      const sqlConfig = getResolvedSqlConfig();
      const host = body.host || sqlConfig.host;
      const port = Number(body.port) || sqlConfig.port;
      const user = body.user || sqlConfig.user;
      const password = body.password !== undefined ? body.password : sqlConfig.password;
      const database = body.database || sqlConfig.database;
      const table = body.table || sqlConfig.table;

      let mysql: any = null;
      try {
        mysql = require('mysql2/promise');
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

        const [rows]: any = await connection.execute(`SELECT * FROM \`${table}\` LIMIT 5`);
        await connection.end();

        return NextResponse.json({
          success: true,
          message: `Successfully connected to SQL database '${database}' on ${host}:${port}. Verified table '${table}'.`,
          sampleRows: rows,
          sampleCount: Array.isArray(rows) ? rows.length : 0,
        });
      } catch (err: any) {
        return NextResponse.json({
          success: false,
          error: `SQL Connection Failed: ${err.message}`,
        }, { status: 400 });
      }
    }

    // ACTION: WEBHOOK INGESTION (PUSHDATA FROM SQL AGENT OR TRIGGER)
    // Authenticate API Key
    const sqlConfig = getResolvedSqlConfig();
    const providedApiKey =
      req.headers.get('x-api-key') ||
      req.headers.get('authorization')?.replace('Bearer ', '') ||
      body.apiKey ||
      new URL(req.url).searchParams.get('apiKey');

    if (!providedApiKey || providedApiKey !== sqlConfig.apiKey) {
      // Check Firestore api_keys as fallback
      let authorized = false;
      try {
        const adminDb = getAdminDb();
        if (adminDb && providedApiKey) {
          const keySnap = await adminDb.collection('api_keys').doc(providedApiKey).get();
          if (keySnap.exists && keySnap.data()?.active !== false) authorized = true;
        }
      } catch (_) {}

      if (!authorized) {
        return NextResponse.json({
          success: false,
          error: 'Unauthorized: Invalid or missing Biometric Webhook API Key.',
        }, { status: 401 });
      }
    }

    // Normalize incoming punches array
    let rawList: any[] = [];
    if (Array.isArray(body)) rawList = body;
    else if (Array.isArray(body.punches)) rawList = body.punches;
    else if (Array.isArray(body.records)) rawList = body.records;
    else if (Array.isArray(body.data)) rawList = body.data;
    else if (Array.isArray(body.dataTable)) rawList = body.dataTable;
    else rawList = [body];

    let saved = 0;
    let duplicates = 0;
    let invalid = 0;
    const processedDataTable: any[] = [];

    const adminDb = getAdminDb();
    const batch = adminDb ? adminDb.batch() : null;

    for (const item of rawList) {
      const bId = String(
        item.biometricId ||
        item.BiometricID ||
        item.EmployeeCode ||
        item.EmpCode ||
        item.EnrollmentId ||
        item.UserId ||
        item.empId ||
        ''
      ).trim();

      const dateStr = normalizePunchDate(String(item.logDate || item.LogDate || item.PunchDate || item.Date || ''));
      const timeStr = normalizePunchTime(String(item.logTime || item.LogTime || item.PunchTime || item.Time || ''));
      const direction = normalizePunchType(String(item.direction || item.Direction || item.PunchType || 'IN'));
      const deviceNo = String(item.deviceNo || item.DeviceNo || item.MachineNo || '1').trim();

      if (!bId || !dateStr || !timeStr) {
        invalid++;
        continue;
      }

      const punchId = `${bId}_${dateStr}_${timeStr}_${deviceNo}`;

      // Save locally
      saveLocalBiometricPunch({
        id: punchId,
        biometricId: bId,
        logDate: dateStr,
        logTime: timeStr,
        direction,
        deviceNo,
        source: 'SQL Webhook',
      });

      // Save to Firestore batch
      if (adminDb && batch) {
        const ref = adminDb.collection('attendance_logs').doc(punchId);
        batch.set(ref, {
          biometricId: bId,
          employeeCode: bId,
          logDate: dateStr,
          logTime: timeStr,
          direction,
          deviceNo,
          source: 'sql_webhook',
          syncedAt: new Date().toISOString(),
        }, { merge: true });
      }

      saved++;
      processedDataTable.push({
        id: punchId,
        biometricId: bId,
        employeeCode: bId,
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
      } catch (commitErr: any) {
        console.warn('[SQL Webhook Batch Warning]:', commitErr.message);
      }
    }

    // Trigger auto-process for current month
    try {
      const currentMonth = new Date().toISOString().substring(0, 7);
      await autoProcessAttendance(currentMonth);
    } catch (_) {}

    return NextResponse.json({
      success: true,
      message: `Processed ${rawList.length} biometric records from SQL Webhook.`,
      saved,
      duplicates,
      invalid,
      dataTable: processedDataTable,
    });
  } catch (error: any) {
    console.error('SQL Webhook Ingest Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
