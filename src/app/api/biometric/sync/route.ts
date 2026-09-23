import { NextResponse } from 'next/server';

function isCloudEnvironment(): boolean {
  return !!(process.env.VERCEL || process.env.FIREBASE_APP_HOSTING || process.env.K_SERVICE);
}

export async function POST(req: Request) {
  try {
    // In cloud mode, this local-filesystem-based endpoint is not functional.
    // Redirect users to the Firestore-based cloud endpoint.
    if (isCloudEnvironment()) {
      return NextResponse.json({
        success: false,
        error: 'This endpoint is for local/host mode only.',
        message: 'For cloud deployments (Vercel), use the Firestore-based endpoint: /api/attendance/biometric/sync',
        cloudEndpoint: '/api/attendance/biometric/sync'
      }, { status: 400 });
    }

    // HOST MODE: Original local filesystem logic
    const fs = require('fs');
    const path = require('path');
    const { saveLocalPunches } = require('@/lib/local-biometric-db');

    const url = new URL(req.url);
    const apiKey = url.searchParams.get('apiKey');

    // 1. IP Whitelisting & API Key Validation
    const CONFIG_PATH = path.join(process.cwd(), 'biometric.config.json');
    if (!fs.existsSync(CONFIG_PATH)) {
        return NextResponse.json({ success: false, error: 'Configuration missing' }, { status: 500 });
    }

    const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
    
    if (!config.apiEnabled || apiKey !== config.apiKey) {
        return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const clientIp = req.headers.get('x-forwarded-for') || req.headers.get('remote-addr') || '127.0.0.1';
    const isIpAllowed = config.allowedIPs.some((prefix: string) => clientIp.startsWith(prefix));
    
    if (!isIpAllowed) {
        return NextResponse.json({ success: false, error: 'IP not whitelisted' }, { status: 403 });
    }

    // 2. Parse Incoming JSON Array from Realtime Software
    const body = await req.json();
    let records = [];

    if (Array.isArray(body)) {
        records = body;
    } else if (body.data && Array.isArray(body.data)) {
        records = body.data;
    } else {
        return NextResponse.json({ success: false, error: 'Invalid JSON format. Expected an array of logs.' }, { status: 400 });
    }

    // 3. Map to standard RawBiometricPunch format
    const punchesToSave = records.map((record: any) => {
        let logDate = record.LogDate || record.logDate;
        let logTime = record.LogTime || record.logTime;

        // Fallback to LogDateTime parsing if separate fields aren't provided
        if (!logDate && record.LogDateTime) {
            logDate = record.LogDateTime.split(' ')[0];
            logTime = record.LogDateTime.split(' ')[1];
        }

        return {
            biometricId: String(record.EmployeeCode || record.EmpCode || record.BiometricID || record.empId || ''),
            logDate: logDate || '',
            logTime: logTime || '',
            direction: record.Direction || record.direction || 'In',
            deviceNo: record.DeviceSerialNumber || record.DeviceipAddress || record.DeviceId || ''
        };
    }).filter((p: any) => p.biometricId && p.logDate && p.logTime);

    if (punchesToSave.length === 0) {
        return NextResponse.json({ success: true, message: 'No valid punches found in payload.', saved: 0 });
    }

    // 4. Save to Local JSON DB (Deduplication happens inside)
    const result = saveLocalPunches(punchesToSave);

    return NextResponse.json({
      success: true,
      message: `Successfully processed ${punchesToSave.length} records.`,
      saved: result.saved,
      duplicatesIgnored: result.duplicates
    });

  } catch (error: any) {
    console.error('Webhook sync error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
