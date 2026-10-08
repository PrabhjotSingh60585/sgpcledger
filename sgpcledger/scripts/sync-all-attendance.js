const mysql = require('mysql2/promise');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env.local') });

const { initializeApp, getApps, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

function formatPrivateKey(key) {
  if (!key) return undefined;
  let clean = key.trim();
  if ((clean.startsWith('"') && clean.endsWith('"')) || (clean.startsWith("'") && clean.endsWith("'"))) {
    clean = clean.slice(1, -1);
  }
  return clean.replace(/\\n/g, '\n');
}

const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = formatPrivateKey(process.env.FIREBASE_PRIVATE_KEY);

if (!getApps().length) {
  if (clientEmail && privateKey) {
    initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
      projectId
    });
  } else {
    initializeApp({ projectId });
  }
}

const db = getFirestore();

async function main() {
  console.log('=== STARTING COMPLETE ATTENDANCE & BIOMETRIC SYNC ===');
  
  // 1. Connect to MySQL
  console.log('1. Connecting to MySQL...');
  const conn = await mysql.createConnection({
    host: '127.0.0.1',
    user: 'root',
    password: '',
    database: 'sgpc ledger',
    port: 3306
  });

  const [rows] = await conn.execute(`
    SELECT * FROM AttendanceLogs 
    WHERE EmployeeCode IS NOT NULL AND TRIM(EmployeeCode) != '' AND TRIM(EmployeeCode) != 'null'
    ORDER BY LogDate ASC
  `);
  console.log(`Fetched ${rows.length} raw attendance punch rows from MySQL.`);
  await conn.end();

  // 2. Fetch Employees from Firestore to build biometric mapping
  console.log('2. Fetching employees from Firestore...');
  const empSnap = await db.collection('employees').get();
  const employeeMap = new Map(); // biometricId -> docId
  let defaultBranchId = 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2'; // Baba Ajapal Singh School Nabha

  empSnap.forEach(d => {
    const data = d.data();
    if (data.branchId) defaultBranchId = data.branchId;
    if (data.biometricId) {
      const bId = String(data.biometricId).trim();
      employeeMap.set(bId, d.id);
      // Also map with or without leading zeros
      employeeMap.set(bId.replace(/^0+/, ''), d.id);
      employeeMap.set(bId.padStart(8, '0'), d.id);
    }
  });
  console.log(`Mapped ${empSnap.size} employees in Firestore. Branch ID: ${defaultBranchId}`);

  // 3. Process & Deduplicate Punches
  const punches = [];
  const punchIds = new Set();

  for (const row of rows) {
    const rawEmp = String(row.EmployeeCode || '').trim();
    if (!rawEmp || rawEmp === 'null' || rawEmp === 'undefined') continue;

    let formattedLogDate = '';
    if (row.LogDate instanceof Date) {
      const dateOffset = new Date(row.LogDate.getTime() - row.LogDate.getTimezoneOffset() * 60000);
      formattedLogDate = dateOffset.toISOString().split('T')[0];
    } else if (typeof row.LogDate === 'string' && row.LogDate.trim() !== '') {
      formattedLogDate = row.LogDate.trim().split(' ')[0];
    } else if (row.LogDateTime) {
      if (row.LogDateTime instanceof Date) {
        const dateOffset = new Date(row.LogDateTime.getTime() - row.LogDateTime.getTimezoneOffset() * 60000);
        formattedLogDate = dateOffset.toISOString().split('T')[0];
      } else if (typeof row.LogDateTime === 'string') {
        formattedLogDate = row.LogDateTime.trim().split(' ')[0];
      }
    }
    if (formattedLogDate && formattedLogDate.length >= 10) {
      formattedLogDate = formattedLogDate.substring(0, 10);
    }

    let formattedLogTime = '';
    if (row.LogTime instanceof Date) {
      formattedLogTime = row.LogTime.toISOString().split('T')[1].substring(0, 8);
    } else if (typeof row.LogTime === 'string' && row.LogTime.trim() !== '') {
      const parts = row.LogTime.trim().split(' ');
      formattedLogTime = parts.length > 1 ? parts[parts.length - 1] : row.LogTime.trim();
    } else if (row.LogDateTime) {
      if (row.LogDateTime instanceof Date) {
        formattedLogTime = row.LogDateTime.toISOString().split('T')[1].substring(0, 8);
      } else if (typeof row.LogDateTime === 'string') {
        const parts = row.LogDateTime.trim().split(' ');
        if (parts.length > 1) {
          formattedLogTime = parts[parts.length - 1];
        }
      }
    }
    if (formattedLogTime && formattedLogTime.length >= 8) {
      formattedLogTime = formattedLogTime.substring(0, 8);
    }

    if (!formattedLogDate || !formattedLogTime) continue;

    const deviceNo = row.DeviceSerialNumber || row.DeviceId || 'RSS1800022061092';
    // Clean normalized biometricId (both full and trimmed)
    const biometricId = rawEmp;
    const cleanEmpId = rawEmp.replace(/^0+/, '');

    const rawString = `${defaultBranchId}_${biometricId}_${formattedLogDate}_${formattedLogTime}`;
    const hashId = crypto.createHash('sha256').update(rawString).digest('hex');

    if (!punchIds.has(hashId)) {
      punchIds.add(hashId);
      const matchedEmployeeId = employeeMap.get(biometricId) || employeeMap.get(cleanEmpId);

      punches.push({
        id: hashId,
        branchId: defaultBranchId,
        employeeId: matchedEmployeeId || null,
        biometricId: biometricId,
        cleanBiometricId: cleanEmpId,
        deviceId: deviceNo,
        deviceName: 'T304F+',
        punchTime: `${formattedLogDate} ${formattedLogTime}`,
        punchType: (row.Direction || 'In').toLowerCase().includes('out') ? 'Out' : 'In',
        syncStatus: 'success',
        source: 'MYSQL_DB',
        monthKey: formattedLogDate.substring(0, 7),
        createdAt: new Date().toISOString()
      });
    }
  }

  console.log(`Prepared ${punches.length} valid, unique attendance punches.`);

  // 4. Save to local_biometric_db.json
  const localDbFilePunches = punches.map(p => ({
    id: p.id,
    biometricId: p.biometricId,
    direction: p.punchType,
    logDate: p.punchTime.split(' ')[0],
    logTime: p.punchTime.split(' ')[1],
    deviceNo: p.deviceId,
    receivedAt: p.createdAt,
    source: 'MYSQL_DB'
  }));

  const localDbPaths = [
    path.join(__dirname, '..', 'local_biometric_db.json'),
    path.join(process.env.APPDATA || 'C:\\Users\\dell\\AppData\\Roaming', 'SGPC Ledger', 'local_biometric_db.json')
  ];

  for (const lp of localDbPaths) {
    try {
      const dir = path.dirname(lp);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(lp, JSON.stringify({ punches: localDbFilePunches }, null, 2), 'utf8');
      console.log(`Saved ${localDbFilePunches.length} punches to ${lp}`);
    } catch (e) {
      console.warn(`Could not write to ${lp}:`, e.message);
    }
  }

  // 5. Upload all punches to Firestore in batches of 400
  console.log(`5. Uploading ${punches.length} punches to Firestore attendance_logs...`);
  const batchSize = 400;
  let totalSaved = 0;

  for (let i = 0; i < punches.length; i += batchSize) {
    const chunk = punches.slice(i, i + batchSize);
    const batch = db.batch();

    for (const p of chunk) {
      const docRef = db.collection('attendance_logs').doc(p.id);
      batch.set(docRef, {
        id: p.id,
        branchId: p.branchId,
        employeeId: p.employeeId,
        biometricId: p.cleanBiometricId || p.biometricId,
        deviceId: p.deviceId,
        deviceName: p.deviceName,
        punchTime: p.punchTime,
        punchType: p.punchType,
        syncStatus: 'success',
        source: 'biometric_api',
        monthKey: p.monthKey,
        createdAt: p.createdAt
      }, { merge: true });
    }

    await batch.commit();
    totalSaved += chunk.length;
    process.stdout.write(`Uploaded ${totalSaved}/${punches.length} records...\r`);
  }
  console.log(`\nAll ${totalSaved} attendance records uploaded to Firestore successfully!`);

  // 6. Sync SMTP configuration into Firestore.
  // The app password is read from the environment and NEVER hardcoded - it must not
  // be committed to this repository or written into a script. If it is absent the
  // gateway document is left untouched so the existing stored value survives.
  const smtpUser = process.env.GMAIL_USER || process.env.SMTP_USER;
  const smtpPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;
  console.log(`6. Syncing Firestore email_gateway config${smtpUser ? ` for ${smtpUser}` : ''}...`);

  if (smtpUser && smtpPass) {
    const smtpDoc = {
      user: smtpUser,
      pass: smtpPass,
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT) || 587,
      fromEmail: process.env.SGPC_NOREPLY_EMAIL || smtpUser,
      fromName: process.env.SGPC_FROM_NAME || 'SGPC LEDGER',
      updatedAt: new Date().toISOString(),
      updatedBy: smtpUser,
    };
    await db.collection('system_settings').doc('email_gateway').set(smtpDoc, { merge: true });
    await db.collection('otps').doc('email_gateway').set(smtpDoc, { merge: true });
    console.log('Updated system_settings/email_gateway and otps/email_gateway successfully!');
  } else {
    console.warn(
      'GMAIL_USER / GMAIL_APP_PASSWORD not set in the environment - skipped the ' +
      'email_gateway config sync and left the stored credentials unchanged.'
    );
  }

  console.log('=== SYNC COMPLETED SUCCESSFULLY ===');
}

main().catch(err => {
  console.error('Fatal sync error:', err);
  process.exit(1);
});
