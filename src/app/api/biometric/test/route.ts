import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

function isCloudEnvironment(): boolean {
  return !!(process.env.VERCEL || process.env.FIREBASE_APP_HOSTING || process.env.K_SERVICE);
}

export async function GET() {
  try {
    if (isCloudEnvironment()) {
      let firebaseStatus = 'Unknown';
      let firebaseDetails = '';

      try {
        const db = getAdminDb();
        const testSnapshot = await db.collection('api_keys').limit(1).get();
        firebaseStatus = 'Connected';
        firebaseDetails = `Firestore is reachable. Found ${testSnapshot.size} API key document(s).`;
      } catch (e: any) {
        firebaseStatus = 'Connection Failed';
        firebaseDetails = e.message || 'Could not connect to Firestore.';
      }

      return NextResponse.json({
        success: true,
        mode: 'cloud',
        data: {
          firebase: { status: firebaseStatus, details: firebaseDetails },
          mysql: { status: 'Not Available', details: 'MySQL direct connections are not supported in cloud/serverless deployments.' },
          zklib: { status: 'Not Available', details: 'ZKLib direct IP connections are not supported in cloud/serverless deployments. Use Attendance.in webhook push instead.' }
        }
      });
    }

    const fs = require('fs');
    const path = require('path');

    const configPath = path.join(process.cwd(), 'biometric.config.json');
    if (!fs.existsSync(configPath)) {
      return NextResponse.json({ success: false, error: 'Configuration file not found.' });
    }
    
    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    
    let mysqlStatus = 'Not Configured';
    let zklibStatus = 'Not Configured';
    let mysqlDetails = '';
    let zklibDetails = '';

    if (config.mysql?.host) {
      try {
        const mysql = require('mysql2/promise');
        const connection = await mysql.createConnection({
          host: config.mysql.host,
          user: config.mysql.user,
          password: config.mysql.password || '',
          database: config.mysql.database,
          port: config.mysql.port || 3306,
          connectTimeout: 5000
        });
        const tableName = config.mysql.table || 'AttendanceLogs';
        try {
          await connection.execute(`SELECT 1 FROM \`${tableName}\` LIMIT 1`);
          mysqlStatus = 'Connected';
          mysqlDetails = `Successfully connected to MySQL and verified ${tableName} table.`;
        } catch (e: any) {
          mysqlStatus = 'Table Missing';
          mysqlDetails = `Connected to DB, but ${tableName} table is missing or inaccessible. (${e.message})`;
        }
        await connection.end();
      } catch (err: any) {
        mysqlStatus = 'Connection Failed';
        mysqlDetails = err.message;
      }
    }

    if (config.machine?.ip) {
      try {
        // @ts-ignore
        const ZKLib = require('node-zklib');
        const zkInstance = new ZKLib({
          ip: config.machine.ip,
          port: config.machine.port || 4370,
          timeout: 3000,
          inport: 5200 
        });
        await zkInstance.createSocket();
        zklibStatus = 'Connected';
        zklibDetails = `Successfully connected to machine at ${config.machine.ip}`;
        await zkInstance.disconnect();
      } catch (e: any) {
        zklibStatus = 'Connection Failed';
        zklibDetails = `Could not connect to machine at ${config.machine.ip}.`;
      }
    }

    return NextResponse.json({
      success: true,
      mode: 'host',
      data: {
        mysql: { status: mysqlStatus, details: mysqlDetails },
        zklib: { status: zklibStatus, details: zklibDetails }
      }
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

    if (type === 'tcp') {
      if (!ip) {
        return NextResponse.json({ success: false, error: 'IP Address is required for TCP test.' }, { status: 400 });
      }
      try {
        // @ts-ignore
        const ZKLib = require('node-zklib');
        const zkInstance = new ZKLib({
          ip,
          port: port || 4370,
          timeout: 5000,
          inport: 5200 
        });
        await zkInstance.createSocket();
        await zkInstance.disconnect();
        return NextResponse.json({ success: true, message: 'Successfully connected to biometric machine.' });
      } catch (err: any) {
        return NextResponse.json({ success: false, error: `Connection failed: ${err.message || 'Machine unreachable'}` }, { status: 400 });
      }
    }

    if (type === 'mysql') {
      if (!mysqlHost || !mysqlUser || !mysqlDatabase) {
        return NextResponse.json({ success: false, error: 'Host, User, and Database are required for MySQL test.' }, { status: 400 });
      }
      try {
        const mysql = require('mysql2/promise');
        const connection = await mysql.createConnection({
          host: mysqlHost,
          user: mysqlUser,
          password: mysqlPassword || '',
          database: mysqlDatabase,
          port: mysqlPort || 3306,
          connectTimeout: 5000
        });
        await connection.ping();
        await connection.end();
        return NextResponse.json({ success: true, message: 'Successfully connected to MySQL database.' });
      } catch (err: any) {
        return NextResponse.json({ success: false, error: `Connection failed: ${err.message}` }, { status: 400 });
      }
    }

    // Default authorization test
    const authorization = req.headers.get('authorization');
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';

    if (!token) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Missing API Key' }, { status: 401 });
    }

    const db = getAdminDb();
    const apiKeysSnapshot = await db.collection('api_keys')
      .where('key', '==', token)
      .where('status', '==', 'active')
      .limit(1)
      .get();

    if (apiKeysSnapshot.empty) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Invalid API Key' }, { status: 401 });
    }

    return NextResponse.json({ success: true, message: 'Test connection successful and API Key is valid!' }, { status: 200 });
  } catch (error: any) {
    console.error('Test API Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
