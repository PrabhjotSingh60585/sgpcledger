import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

// @ts-ignore
import ZKLib from 'node-zklib';

export type RawBiometricPunch = {
  id: string; // SHA256 deterministic ID
  biometricId: string;
  direction?: string;
  logDate: string; // YYYY-MM-DD
  logTime: string; // HH:mm:ss
  deviceNo?: string;
  deviceName?: string;
  receivedAt: string; // ISO
  source: 'API_PUSH' | 'DIRECT_PULL';
};

const DB_FILE_PATH = path.join(process.cwd(), 'local_biometric_db.json');

// Ensure the local JSON database file exists for API Webhook storage
function initDb() {
  if (!fs.existsSync(DB_FILE_PATH)) {
    fs.writeFileSync(DB_FILE_PATH, JSON.stringify({ punches: [] }, null, 2), 'utf-8');
  }
}

// -------------------------------------------------------------
// WEBHOOK (API PUSH) LOGIC
// -------------------------------------------------------------
export function saveLocalPunches(newPunches: Omit<RawBiometricPunch, 'id' | 'receivedAt' | 'source'>[]): { saved: number, duplicates: number } {
  try {
    initDb();
    const existingPunches = getLocalJsonPunches();
    const existingIds = new Set(existingPunches.map(p => p.id));
    
    let saved = 0;
    let duplicates = 0;

    for (const punch of newPunches) {
      // Deterministic Deduplication Key
      const rawString = `${punch.biometricId}_${punch.logDate}_${punch.logTime}_${punch.deviceNo || ''}`;
      const hashId = crypto.createHash('sha256').update(rawString).digest('hex');

      if (!existingIds.has(hashId)) {
        existingPunches.push({
          ...punch,
          id: hashId,
          receivedAt: new Date().toISOString(),
          source: 'API_PUSH'
        });
        existingIds.add(hashId);
        saved++;
      } else {
        duplicates++;
      }
    }

    if (saved > 0) {
      fs.writeFileSync(DB_FILE_PATH, JSON.stringify({ punches: existingPunches }, null, 2), 'utf-8');
    }

    return { saved, duplicates };
  } catch (error) {
    console.error('Failed to write to local biometric db:', error);
    throw new Error('Failed to save biometric logs locally');
  }
}

function getLocalJsonPunches(): RawBiometricPunch[] {
  try {
    initDb();
    const data = fs.readFileSync(DB_FILE_PATH, 'utf-8');
    const parsed = JSON.parse(data);
    return parsed.punches || [];
  } catch (error) {
    console.error('Failed to read local biometric db:', error);
    return [];
  }
}

// -------------------------------------------------------------
// DIRECT IP CONNECTION LOGIC
// -------------------------------------------------------------
async function fetchDirectMachinePunches(): Promise<RawBiometricPunch[]> {
  try {
    const configPath = path.join(process.cwd(), 'biometric.config.json');
    if (!fs.existsSync(configPath)) return [];
    
    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    const machineConfig = config.machine;

    if (!machineConfig || !machineConfig.ip) return [];

    console.log(`[ZKLib] Attempting direct pull from Biometric Machine at ${machineConfig.ip}:${machineConfig.port || 4370}...`);
    
    const zkInstance = new ZKLib({
        ip: machineConfig.ip,
        port: machineConfig.port || 4370,
        timeout: 5000,
        inport: 5200 
    });
    
    await zkInstance.createSocket();
    const logs = await zkInstance.getAttendances();
    await zkInstance.disconnect();

    if (!logs || !logs.data) return [];

    const pulls: RawBiometricPunch[] = [];

    logs.data.forEach((record: any) => {
      if (record.recordTime) {
          const rt = new Date(record.recordTime);
          if (!isNaN(rt.getTime())) {
              const logDate = `${rt.getFullYear()}-${String(rt.getMonth() + 1).padStart(2, '0')}-${String(rt.getDate()).padStart(2, '0')}`;
              const logTime = `${String(rt.getHours()).padStart(2, '0')}:${String(rt.getMinutes()).padStart(2, '0')}:${String(rt.getSeconds()).padStart(2, '0')}`;
              
              const rawString = `${record.deviceUserId}_${logDate}_${logTime}_${machineConfig.ip}`;
              const hashId = crypto.createHash('sha256').update(rawString).digest('hex');

              pulls.push({
                id: hashId,
                biometricId: String(record.deviceUserId || ''),
                direction: 'In',
                logDate: logDate,
                logTime: logTime,
                deviceNo: machineConfig.ip,
                receivedAt: new Date().toISOString(),
                source: 'DIRECT_PULL'
              });
          }
      }
    });

    return pulls;
  } catch (error: any) {
    console.error('[ZKLib] Failed to pull directly from Biometric Machine:', error.message || error);
    return [];
  }
}

// -------------------------------------------------------------
// HYBRID DUAL-INTEGRATION AGGREGATOR
// -------------------------------------------------------------
export async function getLocalPunches(): Promise<RawBiometricPunch[]> {
  // 1. Get all pushed logs from the local JSON DB
  const pushedLogs = getLocalJsonPunches();
  const existingIds = new Set(pushedLogs.map(p => p.id));

  // 2. Try to pull directly from the machine (Silent fail if offline)
  const pulledLogs = await fetchDirectMachinePunches();

  // 3. Merge seamlessly, rejecting duplicates
  let newPullsToSave = 0;
  for (const punch of pulledLogs) {
    if (!existingIds.has(punch.id)) {
      pushedLogs.push(punch);
      existingIds.add(punch.id);
      newPullsToSave++;
    }
  }

  // 4. Save newly discovered pulls back to the local DB to cache them forever
  if (newPullsToSave > 0) {
    try {
      fs.writeFileSync(DB_FILE_PATH, JSON.stringify({ punches: pushedLogs }, null, 2), 'utf-8');
    } catch(e) {}
  }

  return pushedLogs.filter(p => p.biometricId && p.logDate);
}
