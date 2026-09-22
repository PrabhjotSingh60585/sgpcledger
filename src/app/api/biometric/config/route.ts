import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { ip, port, mysqlHost, mysqlUser, mysqlPassword, mysqlDatabase, mysqlPort, mysqlTable } = body;

    const CONFIG_PATH = path.join(process.cwd(), 'biometric.config.json');
    
    // Default to what we have if the file exists
    let existingConfig: any = {};
    if (fs.existsSync(CONFIG_PATH)) {
        try {
            existingConfig = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
        } catch(e) {}
    }

    const newConfig = {
      ...existingConfig,
      machine: {
        ip: ip || existingConfig?.machine?.ip || '',
        port: port || existingConfig?.machine?.port || 4370
      },
      mysql: {
        host: mysqlHost || existingConfig?.mysql?.host || '',
        user: mysqlUser || existingConfig?.mysql?.user || '',
        password: mysqlPassword !== undefined ? mysqlPassword : (existingConfig?.mysql?.password || ''),
        database: mysqlDatabase || existingConfig?.mysql?.database || '',
        port: mysqlPort || existingConfig?.mysql?.port || 3306,
        table: mysqlTable || existingConfig?.mysql?.table || 'AttendanceLogs'
      }
    };

    fs.writeFileSync(CONFIG_PATH, JSON.stringify(newConfig, null, 2), 'utf-8');

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Failed to save biometric config:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function GET() {
  try {
    const CONFIG_PATH = path.join(process.cwd(), 'biometric.config.json');
    if (fs.existsSync(CONFIG_PATH)) {
      const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
      return NextResponse.json({ success: true, data: config });
    }
    return NextResponse.json({ success: true, data: { machine: { ip: '', port: 4370 }, mysql: { host: '', user: '', password: '', database: '', port: 3306, table: 'AttendanceLogs' } } });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
