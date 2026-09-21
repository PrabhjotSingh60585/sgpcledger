import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';

// @ts-ignore
import ZKLib from 'node-zklib';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const configPath = path.join(process.cwd(), 'biometric.config.json');
    if (!fs.existsSync(configPath)) {
      return NextResponse.json({ success: false, error: 'Configuration file not found.' });
    }
    
    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    
    let mysqlStatus = 'Not Configured';
    let zklibStatus = 'Not Configured';
    let mysqlDetails = '';
    let zklibDetails = '';

    // Test MySQL
    if (config.mysql && config.mysql.host && config.mysql.database) {
      try {
        const connection = await mysql.createConnection({
          host: config.mysql.host,
          user: config.mysql.user,
          password: config.mysql.password || '',
          database: config.mysql.database,
          port: config.mysql.port || 3306,
          connectTimeout: 3000,
        });
        
        // Try to query the configured table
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
      } catch (e: any) {
        mysqlStatus = 'Connection Failed';
        mysqlDetails = e.message || 'Could not connect to MySQL server.';
      }
    }

    // Test ZKLib (Direct IP)
    if (config.machine && config.machine.ip) {
      try {
        const zkInstance = new ZKLib({
            ip: config.machine.ip,
            port: config.machine.port || 4370,
            timeout: 3000,
            inport: 5200 
        });
        
        await zkInstance.createSocket();
        // Just checking if we can connect
        zklibStatus = 'Connected';
        zklibDetails = `Successfully connected to machine at ${config.machine.ip}`;
        await zkInstance.disconnect();
      } catch (e: any) {
        zklibStatus = 'Connection Failed';
        zklibDetails = `Could not connect to machine at ${config.machine.ip}. Ensure it is on the same network.`;
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        mysql: { status: mysqlStatus, details: mysqlDetails },
        zklib: { status: zklibStatus, details: zklibDetails }
      }
    });

  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
