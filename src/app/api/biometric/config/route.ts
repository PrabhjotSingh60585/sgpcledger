import { NextResponse } from 'next/server';

function isCloudEnvironment(): boolean {
  return !!(process.env.VERCEL || process.env.FIREBASE_APP_HOSTING || process.env.K_SERVICE);
}

export async function POST(req: Request) {
  try {
    // In cloud mode, we cannot write to the filesystem
    if (isCloudEnvironment()) {
      return NextResponse.json({
        success: false,
        error: 'Configuration cannot be saved in cloud mode. Local machine/MySQL settings are only available in the desktop (host) application.',
        mode: 'cloud'
      }, { status: 400 });
    }

    // HOST MODE: Original local filesystem logic
    const fs = require('fs');
    const path = require('path');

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
    // In cloud mode, return a default config indicating cloud mode
    if (isCloudEnvironment()) {
      return NextResponse.json({
        success: true,
        mode: 'cloud',
        message: 'Local machine configuration is not available in cloud mode. Use the Firestore-based API at /api/attendance/biometric/sync.',
        data: {
          machine: { ip: '', port: 4370 },
          mysql: { host: '', user: '', password: '', database: '', port: 3306, table: 'AttendanceLogs' }
        }
      });
    }

    // HOST MODE: Original local filesystem logic
    const fs = require('fs');
    const path = require('path');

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
