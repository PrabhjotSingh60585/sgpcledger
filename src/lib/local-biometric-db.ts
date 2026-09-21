import fs from 'fs';
import path from 'path';

// @ts-ignore
import ZKLib from 'node-zklib';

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
    const machineConfig = config.machine;

    if (!machineConfig || !machineConfig.ip) {
      console.error("Biometric Machine IP configuration missing in biometric.config.json");
      return [];
    }

    // Connect directly to the Biometric Machine over the Local Network
    const zkInstance = new ZKLib({
        ip: machineConfig.ip,
        port: machineConfig.port || 4370,
        timeout: 10000,
        inport: 5200 // Default UDP/TCP fallback port
    });

    console.log(`Attempting to connect to Biometric Machine at ${machineConfig.ip}:${machineConfig.port || 4370}...`);
    
    await zkInstance.createSocket();
    
    // Fetch all attendance logs currently stored in the machine
    const logs = await zkInstance.getAttendances();
    
    // Format is typically: { data: [ { deviceUserId: '1', recordTime: '2023-01-01 08:00:00' } ] }
    if (!logs || !logs.data) {
        await zkInstance.disconnect();
        return [];
    }

    // Map the raw machine logs to our standard format
    const formattedPunches: RawBiometricPunch[] = logs.data.map((record: any) => {
      let formattedLogDate = '';
      let formattedLogTime = '';
      
      if (record.recordTime) {
          // Typically looks like '2023-01-01 08:30:00' or JS Date object
          const rt = new Date(record.recordTime);
          
          if (!isNaN(rt.getTime())) {
              formattedLogDate = `${rt.getFullYear()}-${String(rt.getMonth() + 1).padStart(2, '0')}-${String(rt.getDate()).padStart(2, '0')}`;
              formattedLogTime = `${String(rt.getHours()).padStart(2, '0')}:${String(rt.getMinutes()).padStart(2, '0')}:${String(rt.getSeconds()).padStart(2, '0')}`;
          }
      }

      return {
        biometricId: String(record.deviceUserId || ''),
        direction: 'In', // ZKLib raw logs sometimes don't specify direction cleanly, default to 'In' and let dashboard sort min/max time
        logDate: formattedLogDate,
        logTime: formattedLogTime,
        deviceNo: machineConfig.ip,
      };
    });

    await zkInstance.disconnect();

    return formattedPunches.filter(p => p.biometricId && p.logDate);
  } catch (error: any) {
    console.error('Failed to communicate with Biometric Machine over network:', error.message || error);
    return [];
  }
}
