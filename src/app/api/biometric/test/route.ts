import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { authorizeBiometricSetupRequest } from '@/lib/biometric-setup-auth';
import { authenticateBiometricRequest, buildBiometricAuthError } from '@/lib/biometric-auth';
import { isIP } from 'node:net';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

function isPrivateIp(ip: string): boolean {
  if (isIP(ip) !== 4) return false;
  return (
    ip.startsWith('192.168.') ||
    ip.startsWith('10.') ||
    ip.startsWith('127.') ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(ip)
  );
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const authorization = await authorizeBiometricSetupRequest(req, searchParams.get('branchId'));
    if (!authorization.authorized) return authorization.response;

    let firebaseStatus = 'Unknown';
    let firebaseDetails = '';

    try {
      const db = getAdminDb();
      if (db) {
        const testSnapshot = await db.collection('attendance_logs').limit(1).get();
        firebaseStatus = 'Connected';
        firebaseDetails = `Firestore is active and accessible. Sample logs query succeeded (${testSnapshot.size} records found).`;
      } else {
        firebaseStatus = 'Not Initialized';
        firebaseDetails = 'Firebase Admin DB could not be initialized.';
      }
    } catch (e: unknown) {
      firebaseStatus = 'Connection Failed';
      firebaseDetails = (e instanceof Error ? e.message : String(e)) || 'Could not connect to Firestore.';
    }

    // Resolve configuration
    let machineIp = process.env.BIOMETRIC_DEVICE_IP || process.env.BIOMETRIC_MACHINE_IP || '';
    let machinePort = Number(process.env.BIOMETRIC_DEVICE_PORT || process.env.BIOMETRIC_MACHINE_PORT) || 4370;
    let mysqlHost = process.env.BIOMETRIC_MYSQL_HOST || process.env.MYSQL_HOST || '';
    let mysqlUser = process.env.BIOMETRIC_MYSQL_USER || process.env.MYSQL_USER || '';
    let mysqlPassword = process.env.BIOMETRIC_MYSQL_PASSWORD || process.env.MYSQL_PASSWORD || '';
    let mysqlDatabase = process.env.BIOMETRIC_MYSQL_DATABASE || process.env.MYSQL_DATABASE || '';
    let mysqlPort = Number(process.env.BIOMETRIC_MYSQL_PORT || process.env.MYSQL_PORT) || 3306;
    let mysqlTable = process.env.BIOMETRIC_MYSQL_TABLE || process.env.MYSQL_TABLE || 'AttendanceLogs';

    try {
      const configPath = path.join(process.cwd(), 'biometric.config.json');
      if (fs.existsSync(configPath)) {
        const diskConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (!machineIp && diskConfig.machine?.ip) machineIp = diskConfig.machine.ip;
        if (diskConfig.machine?.port) machinePort = diskConfig.machine.port;
        if (!mysqlHost && diskConfig.mysql?.host) mysqlHost = diskConfig.mysql.host;
        if (!mysqlUser && diskConfig.mysql?.user) mysqlUser = diskConfig.mysql.user;
        if (!mysqlPassword && diskConfig.mysql?.password) mysqlPassword = diskConfig.mysql.password;
        if (!mysqlDatabase && diskConfig.mysql?.database) mysqlDatabase = diskConfig.mysql.database;
        if (diskConfig.mysql?.port) mysqlPort = diskConfig.mysql.port;
        if (!mysqlTable && diskConfig.mysql?.table) mysqlTable = diskConfig.mysql.table;
      }
    } catch (_) {}

    // Check MySQL
    let mysqlStatus = 'Not Configured';
    let mysqlDetails = 'No MySQL database configured. Set MYSQL_HOST in environment variables if using MySQL sync.';

    if (mysqlHost && mysqlUser && mysqlDatabase && (mysqlHost === 'localhost' || isPrivateIp(mysqlHost))) {
      try {
        const mysql = await import('mysql2/promise');
        const connection = await mysql.createConnection({
          host: mysqlHost,
          user: mysqlUser,
          password: mysqlPassword || '',
          database: mysqlDatabase,
          port: mysqlPort || 3306,
          connectTimeout: 5000,
        });

        try {
          await connection.execute(`SELECT 1 FROM \`${mysqlTable}\` LIMIT 1`);
          mysqlStatus = 'Connected';
          mysqlDetails = `Successfully connected to MySQL at ${mysqlHost} and verified table '${mysqlTable}'.`;
        } catch (tableErr: unknown) {
          mysqlStatus = 'Table Missing';
          mysqlDetails = `Connected to MySQL DB '${mysqlDatabase}', but table '${mysqlTable}' was not found: ${(tableErr instanceof Error ? tableErr.message : String(tableErr))}`;
        }
        await connection.end();
      } catch (err: unknown) {
        mysqlStatus = 'Connection Failed';
        mysqlDetails = `Could not connect to MySQL at ${mysqlHost}:${mysqlPort} - ${(err instanceof Error ? err.message : String(err))}`;
      }
    }

    // Check ZKLib Machine
    let zklibStatus = 'Not Configured';
    let zklibDetails = 'No biometric machine IP configured. Set BIOMETRIC_DEVICE_IP in environment variables or push via webhook.';

    const isCloud = !!(process.env.VERCEL || process.env.FIREBASE_APP_HOSTING || process.env.K_SERVICE);

    if (machineIp) {
      if (isCloud) {
        zklibStatus = 'Unavailable on Hosted Web';
        zklibDetails = 'Hosted web servers cannot probe biometric terminals directly. Use ADMS push or configure the attendance software API Integration to POST punches to /api/biometric/sync with the branch Bearer API key.';
      } else if (isPrivateIp(machineIp)) {
        try {
            const zkMod: any = await import('node-zklib');
        const ZKLib = zkMod.default ?? zkMod;
          const zkInstance = new ZKLib({
            ip: machineIp,
            port: machinePort || 4370,
            timeout: 4000,
            inport: 5200,
          });
          await zkInstance.createSocket();
          zklibStatus = 'Connected';
          zklibDetails = `Successfully connected to biometric machine at ${machineIp}:${machinePort}`;
          await zkInstance.disconnect();
        } catch (e: unknown) {
          zklibStatus = 'Connection Failed';
          zklibDetails = `Could not connect to biometric machine at ${machineIp}:${machinePort} (${(e instanceof Error ? e.message : String(e)) || 'Offline or unreachable'}).`;
        }
      } else {
        zklibStatus = 'Unavailable';
        zklibDetails = 'Direct device tests require a private IPv4 address on the local network.';
      }
    }

    return NextResponse.json({
      success: true,
      mode: isCloud ? 'cloud' : 'host',
      data: {
        firebase: { status: firebaseStatus, details: firebaseDetails },
        mysql: { status: mysqlStatus, details: mysqlDetails },
        zklib: { status: zklibStatus, details: zklibDetails },
      },
    });
  } catch (error: unknown) {
    console.error('API Test Error:', error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { type, ip, port, mysqlHost, mysqlUser, mysqlPassword, mysqlDatabase, mysqlPort } = body;

    if (type === 'webhook') {
      // This is an operator diagnostics request, not a device webhook.
      // Verify the branch key and branch binding without treating the
      // browser/server test-origin IP as a biometric device IP.
      const auth = await authenticateBiometricRequest(req, { enforceIpWhitelist: false });
      if (!auth.authenticated) {
        return NextResponse.json(buildBiometricAuthError(auth), {
          status: auth.reason === 'ip_not_allowed' ? 403 : 401,
        });
      }

      return NextResponse.json({
        success: true,
        message: 'Webhook API key and branch access verified.',
        branchId: auth.branchId,
        authenticatedVia: auth.via,
      });
    }

    const authorization = await authorizeBiometricSetupRequest(req, body.branchId);
    if (!authorization.authorized) return authorization.response;

    if (type === 'tcp') {
      if (typeof ip !== 'string' || !isPrivateIp(ip)) {
        return NextResponse.json({ success: false, error: 'Use a private IPv4 address for a local biometric device.' }, { status: 400 });
      }
      if (port !== undefined && (!Number.isInteger(Number(port)) || Number(port) < 1 || Number(port) > 65535)) {
        return NextResponse.json({ success: false, error: 'Port must be between 1 and 65535.' }, { status: 400 });
      }

      const isCloud = !!(process.env.VERCEL || process.env.FIREBASE_APP_HOSTING || process.env.K_SERVICE);
      if (isCloud) {
        return NextResponse.json({
          success: false,
          error: 'Direct TCP/IP tests are unavailable on hosted web servers. Use ADMS push or configure the attendance software API Integration to POST punches to /api/biometric/sync with the branch Bearer API key.',
        }, { status: 400 });
      }

      try {
        const zkMod: any = await import('node-zklib');
        const ZKLib = zkMod.default ?? zkMod;
        const zkInstance = new ZKLib({
          ip,
          port: port || 4370,
          timeout: 5000,
          inport: 5200,
        });
        await zkInstance.createSocket();
        await zkInstance.disconnect();
        return NextResponse.json({ success: true, message: `Successfully connected to biometric machine at ${ip}:${port || 4370}.` });
      } catch (err: unknown) {
        return NextResponse.json({ success: false, error: `Connection failed: ${(err instanceof Error ? err.message : String(err)) || 'Machine unreachable'}` }, { status: 400 });
      }
    }

    if (type === 'mysql') {
      if (!mysqlHost || !mysqlUser || !mysqlDatabase) {
        return NextResponse.json({ success: false, error: 'Host, User, and Database are required for MySQL test.' }, { status: 400 });
      }
      if (typeof mysqlHost !== 'string' || (mysqlHost !== 'localhost' && !isPrivateIp(mysqlHost))) {
        return NextResponse.json({ success: false, error: 'Use localhost or a private IPv4 address for the MySQL server.' }, { status: 400 });
      }
      try {
        const mysql = await import('mysql2/promise');
        const connection = await mysql.createConnection({
          host: mysqlHost,
          user: mysqlUser,
          password: mysqlPassword || '',
          database: mysqlDatabase,
          port: mysqlPort || 3306,
          connectTimeout: 5000,
        });
        await connection.ping();
        await connection.end();
        return NextResponse.json({ success: true, message: `Successfully connected to MySQL database '${mysqlDatabase}' at ${mysqlHost}!` });
      } catch (err: unknown) {
        return NextResponse.json({ success: false, error: `Connection failed: ${(err instanceof Error ? err.message : String(err))}` }, { status: 400 });
      }
    }

    // Default authorization test for signed-in setup users.
    return NextResponse.json({
      success: true,
      message: 'Biometric setup authorization verified.',
      branchId: authorization.branchId,
    }, { status: 200 });
  } catch (error: unknown) {
    console.error('Test API Error:', error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}
