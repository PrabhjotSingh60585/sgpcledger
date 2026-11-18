import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBridgeKit, safeBridgeSlug } from '../src/lib/biometric-bridge-kit.ts';

const baseInput = {
  serverUrl: 'https://www.sgpcledger.org',
  branchId: 'branch-amritsar',
  apiKey: 'a'.repeat(32),
  mysql: {
    host: '127.0.0.1',
    port: 3306,
    user: 'root',
    password: '',
    database: 'sgpc ledger',
    table: 'AttendanceLogs',
  },
  columnMapping: {
    biometricId: 'EmployeeCode',
    staffName: 'EmployeeName',
    logDate: 'LogDate',
    logTime: 'LogTime',
    direction: 'Direction',
    deviceNo: 'DeviceId',
  },
};

function decodeEmbeddedPhp(content) {
  const lines = content
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('>>"%B64%" echo '))
    .map((line) => line.replace('>>"%B64%" echo ', ''));
  return { chunks: lines, php: Buffer.from(lines.join(''), 'base64').toString('utf8') };
}

test('bridge kit is a single double-click Windows file', () => {
  const kit = buildBridgeKit(baseInput);
  assert.match(kit.filename, /^SGPC_Attendance_Bridge_branch-amritsar\.cmd$/);
  assert.match(kit.content, /certutil -f -decode/);
  assert.match(kit.content, /if exist "C:\\xampp\\php\\php.exe"/);
  assert.match(kit.content, /where php 2\^>nul/);
  assert.equal(kit.warnings.length, 0);
});

test('base64 chunks stay inside the Windows command-line limit', () => {
  const kit = buildBridgeKit(baseInput);
  const { chunks } = decodeEmbeddedPhp(kit.content);
  assert.ok(chunks.length > 0);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 8000, 'chunk exceeds the 8191 character cmd limit');
    assert.match(chunk, /^[A-Za-z0-9+/=]+$/);
  }
});

test('embedded bridge carries this branch, database, columns and key', () => {
  const kit = buildBridgeKit(baseInput);
  const { php } = decodeEmbeddedPhp(kit.content);
  assert.match(php, /^<\?php/);
  assert.match(php, /X-API-Key/);
  assert.match(php, /SGPC_LOCAL_BRIDGE/);

  const match = php.match(/base64_decode\('([A-Za-z0-9+/=]+)'\)/);
  assert.ok(match, 'bridge config must be embedded');
  const config = JSON.parse(Buffer.from(match[1], 'base64').toString('utf8'));
  assert.equal(config.serverUrl, 'https://www.sgpcledger.org/api/biometric/sync');
  assert.equal(config.branchId, 'branch-amritsar');
  assert.equal(config.apiKey, 'a'.repeat(32));
  assert.equal(config.mysql.database, 'sgpc ledger');
  assert.equal(config.mysql.table, 'AttendanceLogs');
  assert.equal(config.columns.biometricId, 'EmployeeCode');
});

test('identifier quoting stays valid PHP', () => {
  const kit = buildBridgeKit(baseInput);
  const { php } = decodeEmbeddedPhp(kit.content);
  assert.match(php, /return '`' \. \$clean \. '`';/);
  assert.doesNotMatch(php, /\\\\x60/);
});

test('missing answers are reported instead of producing a broken kit', () => {
  const kit = buildBridgeKit({
    ...baseInput,
    mysql: { ...baseInput.mysql, database: '', table: '' },
    columnMapping: {},
  });
  assert.ok(kit.warnings.some((warning) => /Database name/.test(warning)));
  assert.ok(kit.warnings.some((warning) => /Attendance table/.test(warning)));
  assert.ok(kit.warnings.some((warning) => /Employee ID column/.test(warning)));
});

test('branch slugs are filesystem safe', () => {
  assert.equal(safeBridgeSlug('branch/amritsar 02'), 'branch_amritsar_02');
  assert.equal(safeBridgeSlug(''), 'branch');
});
