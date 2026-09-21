import fs from 'fs';
import path from 'path';

export type RawBiometricPunch = {
  biometricId: string;
  direction?: string;
  logDate: string; // YYYY-MM-DD
  logTime: string; // HH:mm:ss
  deviceNo?: string;
  deviceName?: string;
};

// Node-ADODB only works on Windows
const isWindows = process.platform === 'win32';
let ADODB: any = null;
if (isWindows) {
  try {
    ADODB = require('node-adodb');
  } catch (e) {
    console.warn("node-adodb not found or failed to load");
  }
}

export async function getLocalPunches(): Promise<RawBiometricPunch[]> {
  if (!isWindows || !ADODB) {
    console.error("MS Access integration is only supported on Windows with node-adodb installed.");
    return [];
  }

  try {
    const configPath = path.join(process.cwd(), 'biometric.config.json');
    if (!fs.existsSync(configPath)) {
      console.error("biometric.config.json not found.");
      return [];
    }

    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    const mdbPath = config.msAccessDbPath;

    if (!mdbPath || !fs.existsSync(mdbPath)) {
      console.error(`MS Access DB not found at: ${mdbPath}`);
      return [];
    }

    // Connect to MS Access Database
    const connectionString = `Provider=Microsoft.Jet.OLEDB.4.0;Data Source=${mdbPath};`;
    const connection = ADODB.open(connectionString);
    
    // Query the AttendanceLogs table (based on Realtime Desktop software standard)
    const logs = await connection.query('SELECT * FROM AttendanceLogs');

    // Map the database rows to our standard format
    const formattedPunches: RawBiometricPunch[] = logs.map((row: any) => {
      
      // Handle Date formatting if LogDate is returned as a Date object by ADODB
      let formattedLogDate = '';
      if (row.LogDate instanceof Date) {
        formattedLogDate = row.LogDate.toISOString().split('T')[0];
      } else if (typeof row.LogDate === 'string') {
        // e.g. "2026-09-21 00:00:00" -> "2026-09-21"
        formattedLogDate = row.LogDate.split(' ')[0];
      }

      // Handle Time formatting
      let formattedLogTime = '';
      if (row.LogTime instanceof Date) {
        formattedLogTime = row.LogTime.toISOString().split('T')[1].substring(0, 8);
      } else if (typeof row.LogTime === 'string') {
        formattedLogTime = row.LogTime;
      }

      return {
        biometricId: String(row.EmployeeCode || ''),
        direction: row.Direction || 'In',
        logDate: formattedLogDate,
        logTime: formattedLogTime,
        deviceNo: row.DeviceId || row.DeviceSerialNumber || '',
      };
    });

    return formattedPunches.filter(p => p.biometricId && p.logDate);
  } catch (error) {
    console.error('Failed to read from MS Access database:', error);
    return [];
  }
}
