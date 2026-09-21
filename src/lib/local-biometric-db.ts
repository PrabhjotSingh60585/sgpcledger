import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';

export type RawBiometricPunch = {
  biometricId: string;
  direction?: string;
  logDate: string; // YYYY-MM-DD
  logTime: string; // HH:mm:ss
  deviceNo?: string;
  deviceName?: string;
};

export async function getLocalPunches(): Promise<RawBiometricPunch[]> {
  try {
    const configPath = path.join(process.cwd(), 'biometric.config.json');
    if (!fs.existsSync(configPath)) {
      console.error("biometric.config.json not found.");
      return [];
    }

    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    const mysqlConfig = config.mysql;

    if (!mysqlConfig || !mysqlConfig.host || !mysqlConfig.database) {
      console.error("MySQL configuration missing in biometric.config.json");
      return [];
    }

    // Connect to MySQL
    const connection = await mysql.createConnection({
      host: mysqlConfig.host,
      user: mysqlConfig.user,
      password: mysqlConfig.password || '',
      database: mysqlConfig.database,
      port: mysqlConfig.port || 3306,
    });
    
    // Query the AttendanceLogs table (based on Realtime Desktop software standard)
    const [rows]: any = await connection.execute('SELECT * FROM AttendanceLogs');

    await connection.end();

    // Map the database rows to our standard format
    const formattedPunches: RawBiometricPunch[] = rows.map((row: any) => {
      
      // Handle Date formatting
      let formattedLogDate = '';
      if (row.LogDate instanceof Date) {
        // Adjust for timezone offset to get the correct YYYY-MM-DD
        const dateOffset = new Date(row.LogDate.getTime() - (row.LogDate.getTimezoneOffset() * 60000));
        formattedLogDate = dateOffset.toISOString().split('T')[0];
      } else if (typeof row.LogDate === 'string') {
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
    console.error('Failed to read from MySQL database:', error);
    return [];
  }
}
