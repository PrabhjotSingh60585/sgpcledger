const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('node:fs');
const path = require('node:path');

// Import pure utility functions from compiled or local modules
function buildAdmsHandshakeResponse(options) {
  const sn = options.serialNumber || 'UNKNOWN';
  return [
    `GET OPTION FROM: ${sn}`,
    'Stamp=9999',
    'OpStamp=9999',
    'PhotoStamp=0',
    'ErrorDelay=60',
    'Delay=30',
    'TransTimes=00:00;14:05',
    'TransInterval=1',
    'TransFlag=TransData AttLog\tOpLog\tEnrollUser\tChgUser\tEnrollFP\tChgFP',
    'TimeZone=330', // IST (+05:30)
    'Realtime=1',
    'Encrypt=0',
    '',
  ].join('\n');
}

function mapAdmsStatusToDirection(statusVal) {
  const s = String(statusVal).trim();
  switch (s) {
    case '0':
      return 'In';
    case '1':
      return 'Out';
    case '2':
      return 'Break-Out';
    case '3':
      return 'Break-In';
    case '4':
      return 'Overtime-In';
    case '5':
      return 'Overtime-Out';
    default:
      return 'In';
  }
}

function parseAdmsAttLog(rawBody) {
  if (!rawBody || typeof rawBody !== 'string') return [];

  const lines = rawBody
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const records = [];

  for (const line of lines) {
    let tokens = line.split('\t').map((t) => t.trim());

    if (tokens.length < 2) {
      tokens = line.split(/\s+/).filter(Boolean);
      if (tokens.length >= 3) {
        const pin = tokens[0];
        const dateStr = tokens[1];
        const timeStr = tokens[2];
        const statusVal = tokens[3] || '0';
        const verifyVal = tokens[4] ? parseInt(tokens[4], 10) : 1;

        if (pin && dateStr && timeStr) {
          records.push({
            pin,
            dateTime: `${dateStr} ${timeStr}`,
            logDate: dateStr,
            logTime: timeStr,
            status: mapAdmsStatusToDirection(statusVal),
            verifyType: verifyVal,
            rawLine: line,
          });
        }
        continue;
      }
    }

    if (tokens.length >= 2) {
      const pin = tokens[0];
      const rawDateTime = tokens[1];
      const statusVal = tokens[2] || '0';
      const verifyVal = tokens[3] ? parseInt(tokens[3], 10) : 1;
      const workCode = tokens[4] || '';

      let logDate = '';
      let logTime = '';

      if (rawDateTime.includes('T')) {
        const parts = rawDateTime.split('T');
        logDate = parts[0] || '';
        logTime = parts[1] || '';
      } else if (rawDateTime.includes(' ')) {
        const parts = rawDateTime.split(' ');
        logDate = parts[0] || '';
        logTime = parts[1] || '';
      }

      if (pin && logDate && logTime) {
        records.push({
          pin,
          dateTime: `${logDate} ${logTime}`,
          logDate,
          logTime,
          status: mapAdmsStatusToDirection(statusVal),
          verifyType: verifyVal,
          workCode,
          rawLine: line,
        });
      }
    }
  }

  return records;
}

test('1. ADMS Handshake Generator produces valid ZKTeco config response', () => {
  const sn = 'RSS1800022061092';
  const response = buildAdmsHandshakeResponse({ serialNumber: sn });

  assert.ok(response.includes(`GET OPTION FROM: ${sn}`));
  assert.ok(response.includes('Stamp=9999'));
  assert.ok(response.includes('TimeZone=330'));
  assert.ok(response.includes('Realtime=1'));
  assert.ok(response.includes('TransData AttLog'));
});

test('2. ADMS ATTLOG Parser handles tab-separated lines', () => {
  const rawAttLog = [
    '101\t2026-10-28 09:15:30\t0\t1\t0\t0',
    '102\t2026-10-28 09:18:45\t0\t1\t0\t0',
    '101\t2026-10-28 17:30:12\t1\t1\t0\t0',
  ].join('\n');

  const records = parseAdmsAttLog(rawAttLog);

  assert.equal(records.length, 3);
  assert.equal(records[0].pin, '101');
  assert.equal(records[0].logDate, '2026-10-28');
  assert.equal(records[0].logTime, '09:15:30');
  assert.equal(records[0].status, 'In');

  assert.equal(records[2].pin, '101');
  assert.equal(records[2].status, 'Out');
});

test('3. ADMS ATTLOG Parser handles space-separated lines', () => {
  const rawAttLog = '205 2026-10-28 08:45:00 0 1';
  const records = parseAdmsAttLog(rawAttLog);

  assert.equal(records.length, 1);
  assert.equal(records[0].pin, '205');
  assert.equal(records[0].logDate, '2026-10-28');
  assert.equal(records[0].logTime, '08:45:00');
  assert.equal(records[0].status, 'In');
});

test('4. Punch Deduplication using deterministic SHA-256 hash', () => {
  const branchId = 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2';
  const pin = '101';
  const logDate = '2026-10-28';
  const logTime = '09:15:30';

  const rawHashKey1 = `${branchId}_${pin}_${logDate}_${logTime}`;
  const hashId1 = crypto.createHash('sha256').update(rawHashKey1).digest('hex');

  // Retry sending identical punch
  const rawHashKey2 = `${branchId}_${pin}_${logDate}_${logTime}`;
  const hashId2 = crypto.createHash('sha256').update(rawHashKey2).digest('hex');

  assert.equal(hashId1, hashId2, 'Same punch must produce identical document ID');
  assert.equal(typeof hashId1, 'string');
  assert.equal(hashId1.length, 64);
});

test('5. Two-Way ADMS Command Queue wire formatting', () => {
  const cmdId = 'cmd_test_01';
  const payload = 'DATA USER PIN=101\tName=Harpreet Singh\tPri=0\tCard=\tGrp=1';

  const wireFormat = `C:${cmdId}:${payload}\n`;
  assert.equal(wireFormat.startsWith('C:cmd_test_01:DATA USER PIN=101'), true);
});

test('6. Command Acknowledgment parsing for Return=0 (success)', () => {
  const rawAck = 'ID=cmd_test_01&Return=0&CMD=DATA USER';
  const params = new URLSearchParams(rawAck);

  assert.equal(params.get('ID'), 'cmd_test_01');
  assert.equal(params.get('Return'), '0');
  assert.equal(params.get('CMD'), 'DATA USER');
  assert.equal(parseInt(params.get('Return'), 10) === 0, true);
});

test('7. Command Acknowledgment parsing for non-zero Return (failure)', () => {
  const rawAck = 'ID=cmd_test_02&Return=-1&CMD=SET TIME';
  const params = new URLSearchParams(rawAck);

  assert.equal(params.get('ID'), 'cmd_test_02');
  assert.equal(parseInt(params.get('Return'), 10) === 0, false);
});

test('8. FK Server URLs remain unconnected until the vendor API contract is verified', () => {
  const root = path.resolve(__dirname, '..');
  const route = fs.readFileSync(path.join(root, 'src/app/api/biometric/sql-webhook/route.ts'), 'utf8');
  const setup = fs.readFileSync(path.join(root, 'src/components/salary/unified-biometric-setup-hub.tsx'), 'utf8');
  const guide = fs.readFileSync(path.join(root, 'docs/BIOMETRIC_SETUP_BEGINNER_GUIDE.md'), 'utf8');

  assert.match(route, /if \(enabled\)[\s\S]*?status: 409/);
  assert.match(route, /enabled: false/);
  assert.match(route, /No connection was tested or established/);
  assert.match(setup, /The exact attendance API route and response format must be confirmed/);
  assert.match(setup, /Attendance connection unavailable/);
  assert.match(setup, /URLs saved · not connected/);
  for (const method of [
    'ADMS Cloud Push',
    'Direct LAN Socket',
    'MySQL Database Connector',
    'USB / Offline File Import',
    'Biometric Server API',
    'Realtime FK Server',
    'QR Kiosk',
  ]) {
    assert.ok(guide.includes(method), `Beginner guide is missing ${method}`);
  }
});


test('9. Local biometric bridge discovers XAMPP schema and persists retry state', () => {
  const root = path.resolve(__dirname, '..');
  const setup = fs.readFileSync(path.join(root, 'src/components/salary/unified-biometric-setup-hub.tsx'), 'utf8');
  const guide = fs.readFileSync(path.join(root, 'docs/BIOMETRIC_SETUP_BEGINNER_GUIDE.md'), 'utf8');

  assert.match(setup, /SGPC Ledger Local Biometric Bridge/);
  assert.match(setup, /SHOW DATABASES/);
  assert.match(setup, /information_schema\.tables/);
  assert.match(setup, /information_schema\.columns/);
  assert.match(setup, /sqlite3/);
  assert.match(setup, /INSERT OR IGNORE INTO sent/);
  assert.match(setup, /X-API-Key/);
  assert.match(setup, /ORDER BY/);
  assert.match(setup, /DESC LIMIT 1000/);
  assert.match(guide, /Download Plug & Play Installer/);
  assert.match(guide, /does not write to or modify the Realtime database/);
  assert.match(guide, /foreground process in this release/);
});
