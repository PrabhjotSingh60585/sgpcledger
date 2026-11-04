import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { authorizeBiometricSetupRequest } from '@/lib/biometric-setup-auth';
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
    } catch (e: any) {
      firebaseStatus = 'Connection Failed';
      firebaseDetails = e.message || 'Could not connect to Firestore.';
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
        const mysql = require('mysql2/promise');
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
        } catch (tableErr: any) {
          mysqlStatus = 'Table Missing';
          mysqlDetails = `Connected to MySQL DB '${mysqlDatabase}', but table '${mysqlTable}' was not found: ${tableErr.message}`;
        }
        await connection.end();
      } catch (err: any) {
        mysqlStatus = 'Connection Failed';
        mysqlDetails = `Could not connect to MySQL at ${mysqlHost}:${mysqlPort} - ${err.message}`;
      }
    }

    // Check ZKLib Machine
    let zklibStatus = 'Not Configured';
    let zklibDetails = 'No biometric machine IP configured. Set BIOMETRIC_DEVICE_IP in environment variables or push via webhook.';

    const isCloud = !!(process.env.VERCEL || process.env.FIREBASE_APP_HOSTING || process.env.K_SERVICE);

    if (machineIp && isPrivateIp(machineIp)) {
      if (isCloud && isPrivateIp(machineIp)) {
        zklibStatus = 'Webhook Push Mode (Recommended)';
        zklibDetails = `Device IP (${machineIp}) is on a local private LAN. On hosted cloud (Vercel), configure your biometric software to push punches to /api/biometric/sync?apiKey=YOUR_KEY.`;
      } else {
        try {
          // @ts-ignore
          const ZKLib = require('node-zklib');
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
        } catch (e: any) {
          zklibStatus = 'Connection Failed';
          zklibDetails = `Could not connect to biometric machine at ${machineIp}:${machinePort} (${e.message || 'Offline or unreachable'}).`;
        }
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
  } catch (error: any) {
    console.error('API Test Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { type, ip, port, mysqlHost, mysqlUser, mysqlPassword, mysqlDatabase, mysqlPort } = body;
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
      if (isCloud && isPrivateIp(ip)) {
        return NextResponse.json({
          success: true,
          message: `IP ${ip} is a private local network address. In hosted cloud (Vercel), please use the Webhook Sync endpoint (/api/biometric/sync?apiKey=...) from your local desktop software to push punches to cloud.`,
        });
      }

      try {
        // @ts-ignore
        const ZKLib = require('node-zklib');
        const zkInstance = new ZKLib({
          ip,
          port: port || 4370,
          timeout: 5000,
          inport: 5200,
        });
        await zkInstance.createSocket();
        await zkInstance.disconnect();
        return NextResponse.json({ success: true, message: `Successfully connected to biometric machine at ${ip}:${port || 4370}.` });
      } catch (err: any) {
        return NextResponse.json({ success: false, error: `Connection failed: ${err.message || 'Machine unreachable'}` }, { status: 400 });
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
        const mysql = require('mysql2/promise');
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
      } catch (err: any) {
        return NextResponse.json({ success: false, error: `Connection failed: ${err.message}` }, { status: 400 });
      }
    }

    // Default authorization test - uses the same shared resolver as the sync
    // endpoints so ?apiKey=, x-api-key and Bearer all work identically.
    return NextResponse.json({
      success: true,
      message: 'Biometric setup authorization verified.',
      branchId: authorization.branchId,
    }, { status: 200 });
  } catch (error: any) {
    console.error('Test API Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
