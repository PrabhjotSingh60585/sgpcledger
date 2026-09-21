import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export type RawBiometricPunch = {
  id: string; // SHA256 deterministic ID
  biometricId: string;
  direction?: string;
  logDate: string; // YYYY-MM-DD
  logTime: string; // HH:mm:ss
  deviceNo?: string;
  deviceName?: string;
  receivedAt: string; // ISO
};

const DB_FILE_PATH = path.join(process.cwd(), 'local_biometric_db.json');

// Ensure the database file exists
function initDb() {
  if (!fs.existsSync(DB_FILE_PATH)) {
    fs.writeFileSync(DB_FILE_PATH, JSON.stringify({ punches: [] }, null, 2), 'utf-8');
  }
}

export function getLocalPunches(): RawBiometricPunch[] {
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

export function saveLocalPunches(newPunches: Omit<RawBiometricPunch, 'id' | 'receivedAt'>[]): { saved: number, duplicates: number } {
  try {
    initDb();
    const existingPunches = getLocalPunches();
    const existingIds = new Set(existingPunches.map(p => p.id));
    
    let saved = 0;
    let duplicates = 0;

    for (const punch of newPunches) {
      // Deterministic Deduplication Key: BiometricID + LogDate + LogTime + DeviceNo
      const rawString = `${punch.biometricId}_${punch.logDate}_${punch.logTime}_${punch.deviceNo || ''}`;
      const hashId = crypto.createHash('sha256').update(rawString).digest('hex');

      if (!existingIds.has(hashId)) {
        existingPunches.push({
          ...punch,
          id: hashId,
          receivedAt: new Date().toISOString()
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
