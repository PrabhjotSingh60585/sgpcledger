import { NextResponse } from 'next/server';
import mysql from 'mysql2/promise';
// @ts-ignore
import ZKLib from 'node-zklib';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { type, ip, port, mysqlHost, mysqlUser, mysqlPassword, mysqlDatabase, mysqlPort } = body;

    if (type === 'tcp') {
      if (!ip) {
        return NextResponse.json({ success: false, error: 'IP Address is required for TCP test.' }, { status: 400 });
      }
      
      const zkInstance = new ZKLib({
          ip,
          port: port || 4370,
          timeout: 5000,
          inport: 5200 
      });
      
      try {
        await zkInstance.createSocket();
        // Just connecting and disconnecting to verify it's reachable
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

    if (type === 'webhook') {
      const authorization = req.headers.get('authorization');
      const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';

      if (!token) {
        return NextResponse.json({ success: false, error: 'Missing API Key in Authorization header.' }, { status: 401 });
      }

      try {
        const { getAdminDb } = await import('@/lib/firebase-admin');
        const db = getAdminDb();
        
        const apiKeysSnapshot = await db.collection('api_keys')
          .where('key', '==', token)
          .where('status', '==', 'active')
          .limit(1)
          .get();

        if (apiKeysSnapshot.empty) {
          return NextResponse.json({ success: false, error: 'Invalid API Key' }, { status: 401 });
        }

        return NextResponse.json({ success: true, message: 'API Key is valid and endpoint is ready!' });
      } catch (err: any) {
        return NextResponse.json({ success: false, error: `Validation failed: ${err.message}` }, { status: 400 });
      }
    }

    return NextResponse.json({ success: false, error: 'Invalid test type.' }, { status: 400 });

  } catch (error: any) {
    console.error('API Test Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
