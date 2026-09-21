import { NextResponse } from 'next/server';
import { saveLocalPunches, RawBiometricPunch } from '@/lib/local-biometric-db';
import fs from 'fs';
import path from 'path';

// Load config
const CONFIG_PATH = path.join(process.cwd(), 'biometric.config.json');
let config = {
  apiEnabled: false,
  apiKey: '',
  allowedIPs: [] as string[]
};

try {
  if (fs.existsSync(CONFIG_PATH)) {
    config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
  }
} catch (error) {
  console.error("Failed to load biometric config", error);
}

// Security: IP Whitelisting
function isAllowedIP(ip: string | null): boolean {
  if (!ip) return false;
  return config.allowedIPs.some(allowed => ip.startsWith(allowed) || ip === allowed);
}

export async function POST(req: Request) {
  try {
    if (!config.apiEnabled) {
      return NextResponse.json({ success: false, error: 'Local Biometric Sync API is disabled.' }, { status: 403 });
    }

    // 1. IP Validation
    const clientIp = req.headers.get('x-forwarded-for') || req.headers.get('remote-addr') || req.headers.get('host');
    if (clientIp && !isAllowedIP(clientIp) && !clientIp.includes('localhost')) {
      return NextResponse.json({ success: false, error: 'Access denied. IP not whitelisted.' }, { status: 403 });
    }

    // 2. Authentication
    const searchParams = new URL(req.url).searchParams;
    const authHeader = req.headers.get('authorization') || '';
    const apiKey = searchParams.get('apiKey') || authHeader.replace('Bearer ', '').trim();

    if (config.apiKey && apiKey !== config.apiKey) {
      return NextResponse.json({ success: false, error: 'Unauthorized. Invalid API Key.' }, { status: 401 });
    }

    // 3. Payload Parsing
    const body = await req.json();
    const payload = Array.isArray(body) ? body : [body];

    if (payload.length === 0) {
      return NextResponse.json({ success: false, error: 'Empty payload' }, { status: 400 });
    }

    // 4. Map & Deduplicate
    const newPunches: Omit<RawBiometricPunch, 'id' | 'receivedAt'>[] = [];

    for (const item of payload) {
      // Handle the default parameter names configured in Realtime's ERP_Third_PartyApi
      const biometricId = item.BiometricID || item.EmpCode || item.employeeId || item.id;
      const logDate = item.LogDate || item.date;
      const logTime = item.LogTime || item.time;
      
      if (!biometricId || !logDate || !logTime) {
        console.warn('Skipping invalid punch payload:', item);
        continue;
      }

      newPunches.push({
        biometricId: String(biometricId),
        direction: item.Direction || item.direction,
        logDate: String(logDate),
        logTime: String(logTime),
        deviceNo: String(item.DeviceNo || item.deviceId || '1'),
        deviceName: String(item.DeviceName || item.deviceName || 'Local Machine')
      });
    }

    if (newPunches.length === 0) {
      return NextResponse.json({ success: false, error: 'No valid biometric logs found in payload.' }, { status: 400 });
    }

    // 5. Save to local DB
    const result = saveLocalPunches(newPunches);

    return NextResponse.json({
      success: true,
      message: `Successfully processed ${payload.length} punches.`,
      saved: result.saved,
      duplicatesIgnored: result.duplicates
    });

  } catch (error: any) {
    console.error('Biometric Sync Error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Internal Server Error' }, { status: 500 });
  }
}
