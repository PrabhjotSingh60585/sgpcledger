import { NextResponse } from 'next/server';
import { getLocalPunches } from '@/lib/local-biometric-db';
import type { BiometricRecord } from '@/lib/types';
import fs from 'fs';
import path from 'path';

export async function GET(req: Request) {
  try {
    // Optional check to see if API is enabled
    const CONFIG_PATH = path.join(process.cwd(), 'biometric.config.json');
    if (fs.existsSync(CONFIG_PATH)) {
      const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
      if (!config.apiEnabled) {
        return NextResponse.json({ success: false, error: 'API Disabled', data: [] });
      }
    }

    const { searchParams } = new URL(req.url);
    const raw = searchParams.get('raw') === 'true';

    const rawPunches = await getLocalPunches();

    if (raw) {
      return NextResponse.json({
        success: true,
        data: rawPunches
      });
    }

    // Aggregate into daily BiometricRecords per employee
    // Key format: "employeeId_date"
    const map = new Map<string, BiometricRecord>();

    for (const punch of rawPunches) {
      const empId = punch.biometricId;
      const date = punch.logDate;
      const key = `${empId}_${date}`;

      if (!map.has(key)) {
        map.set(key, {
          employeeId: empId,
          name: 'Unknown', // This will be hydrated by the frontend based on actual employee data
          date: date,
          inTime: punch.logTime,
          outTime: punch.logTime, // Initialize outTime same as inTime
          durationMinutes: 0
        });
      } else {
        const record = map.get(key)!;
        
        // Compare times to find min (inTime) and max (outTime)
        // Assume logTime is HH:mm:ss format
        if (punch.logTime < record.inTime!) {
          record.inTime = punch.logTime;
        }
        if (punch.logTime > record.outTime!) {
          record.outTime = punch.logTime;
        }
        
        // Calculate duration if outTime is different from inTime
        if (record.inTime !== record.outTime) {
          const inParts = record.inTime!.split(':').map(Number);
          const outParts = record.outTime!.split(':').map(Number);
          
          const inMins = (inParts[0] * 60) + (inParts[1] || 0);
          const outMins = (outParts[0] * 60) + (outParts[1] || 0);
          
          record.durationMinutes = outMins - inMins;
        }
      }
    }

    const records = Array.from(map.values());

    return NextResponse.json({
      success: true,
      data: records
    });
  } catch (error: any) {
    console.error('Failed to get biometric logs:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
