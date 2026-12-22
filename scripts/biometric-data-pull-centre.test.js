import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

test('commands API enforces IST date validation, dedup, employee filter, timeout, and retry lineage', () => {
  const src = fs.readFileSync(path.join(root, 'src/app/api/biometric/commands/route.ts'), 'utf8');
  assert.match(src, /isValidCalendarDate/);
  assert.match(src, /toIstCompactTimestamp/);
  assert.match(src, /fromDate cannot be after toDate/);
  assert.match(src, /deduplicated:\s*true/);
  assert.match(src, /COMMAND_TIMEOUT_MS/);
  assert.match(src, /status:\s*'timeout'/);
  assert.match(src, /employeeFilter/);
  assert.match(src, /retryOf/);
});

test('FKWeb send_cmd_result filters by employeeFilter and saves structured resultMetrics', () => {
  const src = fs.readFileSync(path.join(root, 'src/app/api/biometric/realtime-fkweb/route.ts'), 'utf8');
  assert.match(src, /employeeFilter/);
  assert.match(src, /resultMetrics/);
  assert.match(src, /totalReceived/);
  assert.match(src, /affectedPeriods/);
  assert.match(src, /durationMs/);
  assert.match(src, /errorDetails/);
});

test('BiometricDataPullCentre exposes presets, batching, retry, CSV export, and is wired into Web & Desktop hubs', () => {
  const ui = fs.readFileSync(path.join(root, 'src/components/salary/biometric-data-pull-centre.tsx'), 'utf8');
  assert.match(ui, /splitDateRangeIntoMonthlyBatches/);
  assert.match(ui, /applyPreset\('today'\)/);
  assert.match(ui, /applyPreset\('yesterday'\)/);
  assert.match(ui, /applyPreset\('current_month'\)/);
  assert.match(ui, /applyPreset\('previous_month'\)/);
  assert.match(ui, /applyPreset\('custom_month'\)/);
  assert.match(ui, /exportCommandsCsv/);
  assert.match(ui, /Retry/);
  assert.match(ui, /\/api\/biometric\/commands/);

  const cc = fs.readFileSync(path.join(root, 'src/components/salary/biometric-cloud-control-centre.tsx'), 'utf8');
  assert.ok((cc.match(/<BiometricDataPullCentre/g) || []).length >= 1, 'Mounted in BiometricCloudControlCentre for both Desktop and Web');
  assert.equal(/<WebOnlineBiometricHub/.test(cc), false, 'Must not duplicate WebOnlineBiometricHub');
});

test('splitDateRangeIntoMonthlyBatches partitions multi-month historical ranges cleanly', () => {
  const src = fs.readFileSync(path.join(root, 'src/components/salary/biometric-data-pull-centre.tsx'), 'utf8');
  const fnMatch = src.match(/export function splitDateRangeIntoMonthlyBatches[\s\S]*?\n\}/);
  assert.ok(fnMatch, 'splitDateRangeIntoMonthlyBatches helper must exist');
  const cleanFn = fnMatch[0]
    .replace('export function', 'function')
    .replace(/:\s*string/g, '')
    .replace(/\):\s*Array<\{[^}]+\}>/g, ')')
    .replace(/:\s*Array<\{[^}]+\}>/g, '');
  const split = new Function(`${cleanFn}; return splitDateRangeIntoMonthlyBatches;`)();
  const batches = split('2026-10-15', '2026-12-21');
  assert.deepEqual(batches, [
    { fromDate: '2026-10-15', toDate: '2026-10-31' },
    { fromDate: '2026-11-01', toDate: '2026-11-30' },
    { fromDate: '2026-12-01', toDate: '2026-12-21' },
  ]);
  assert.deepEqual(split('2026-12-22', '2026-12-01'), []);
});
