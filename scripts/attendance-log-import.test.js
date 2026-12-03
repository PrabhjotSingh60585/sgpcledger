const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { pathToFileURL } = require('node:url');
const ts = require('typescript');

function loadTypeScriptModule(relativePath) {
  const absolutePath = path.resolve(__dirname, '..', relativePath);
  const output = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText.replaceAll('import.meta.url', JSON.stringify(pathToFileURL(absolutePath).href));
  const moduleObject = { exports: {} };
  const localRequire = Module.createRequire(absolutePath);
  new Function('exports', 'require', 'module', '__filename', '__dirname', output)(
    moduleObject.exports,
    localRequire,
    moduleObject,
    absolutePath,
    path.dirname(absolutePath),
  );
  return moduleObject.exports;
}

const {
  filterBiometricRecordsByPeriod,
  getBiometricRecordPeriods,
  parseRawMachineLines,
  aggregatePunchesIntoRecords,
  remapBiometricRecordYear,
} = loadTypeScriptModule('src/lib/attendance-parser.ts');

test('Realtime and ZKTeco machine logs can import dates outside the currently selected month', () => {
  const fileText = [
    '058\t2026-10-28 09:00:00\t0\t1',
    '058\t2026-10-28 17:00:00\t1\t1',
  ].join('\n');

  assert.equal(parseRawMachineLines(fileText, 11, 2026).length, 0, 'Legacy month filtering remains the default.');
  const punches = parseRawMachineLines(fileText, 11, 2026, true);
  assert.equal(punches.length, 2);
  assert.equal(punches[0].employeeId, '058');
  assert.equal(punches[0].date, '2026-10-28');
  assert.equal(punches[0].time, '09:00:00');
});

test('machine-log aggregation maps biometric IDs to canonical attendance-matrix employee IDs', () => {
  const employees = [{ id: 'employee_1', name: 'Kamal Singh', biometricId: '058' }];
  const punches = parseRawMachineLines([
    '058\t2026-10-28 09:00:00\t0\t1',
    '058\t2026-10-28 17:00:00\t1\t1',
  ].join('\n'), 11, 2026, true);
  const records = aggregatePunchesIntoRecords(punches, employees, {
    month: 11,
    year: 2026,
    employees,
  });

  assert.equal(records.length, 1);
  assert.equal(records[0].employeeId, 'employee_1');
  assert.equal(records[0].name, 'Kamal Singh');
  assert.equal(records[0].date, '2026-10-28');
  assert.equal(records[0].status, 'P');
  assert.equal(records[0].inTime, '09:00:00');
  assert.equal(records[0].outTime, '17:00:00');
  assert.equal(records[0].sourceBiometricId, '058');
});

test('USB attendance records are restricted to the selected month and year', () => {
  const records = [
    { employeeId: 'employee_1', name: 'Kamal Singh', date: '2026-10-31' },
    { employeeId: 'employee_1', name: 'Kamal Singh', date: '2026-11-01' },
    { employeeId: 'employee_1', name: 'Kamal Singh', date: '2026-12-01' },
  ];

  assert.deepEqual(filterBiometricRecordsByPeriod(records, 11, 2026), [records[1]]);
  assert.deepEqual(getBiometricRecordPeriods(records), [
    { month: 10, year: 2026 },
    { month: 11, year: 2026 },
    { month: 12, year: 2026 },
  ]);
});

test('USB import can explicitly remap a misconfigured device-log year to the selected year', () => {
  const records = [
    { employeeId: 'employee_1', name: 'Kamal Singh', date: '1958-01-14', inTime: '09:00:00' },
    { employeeId: 'employee_1', name: 'Kamal Singh', date: '1958-02-01', inTime: '09:00:00' },
  ];

  const corrected = remapBiometricRecordYear(records, 1, 1958, 2026);
  assert.equal(corrected[0].date, '2026-01-14');
  assert.equal(corrected[1].date, '1958-02-01');
  assert.equal(records[0].date, '1958-01-14', 'Remapping does not mutate parsed source records.');
});

test('USB import offers periods found in a log when they do not match the selected attendance period', () => {
  const component = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/components/salary/offline-biometric-importer.tsx'),
    'utf8',
  );
  assert.match(component, /getBiometricRecordPeriods\(parseResult\.records\)/);
  assert.match(component, /none for \$\{targetMonth\}\/\$\{targetYear\}/);
  assert.match(component, /onAttendancePeriodChange\?\.\(period\.month,\s*period\.year\)/);
});

test('machine-log import preserves staff names and suggests a canonical employee match', () => {
  const employees = [{ id: 'employee_1', name: 'Kamal Singh', biometricId: '' }];
  const punches = parseRawMachineLines(
    '058\tKamal Singh\t2026-10-28 09:00:00\t0\t1',
    11,
    2026,
    true,
  );
  const records = aggregatePunchesIntoRecords(punches, employees, {
    month: 11,
    year: 2026,
    employees,
  });

  assert.equal(punches[0].staffName, 'Kamal Singh');
  assert.equal(records[0].employeeId, 'employee_1');
  assert.equal(records[0].name, 'Kamal Singh');
  assert.equal(records[0].sourceBiometricId, '058');
});

test('USB log import opens a staff-matching dialog before saving and reports parse failures explicitly', () => {
  const component = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/components/salary/offline-biometric-importer.tsx'),
    'utf8',
  );
  const attendanceTab = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/dashboard/salary/attendance-tab.tsx'),
    'utf8',
  );
  const spreadsheet = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/components/salary/attendance-spreadsheet-dialog.tsx'),
    'utf8',
  );
  assert.match(component, /parseUniversalAttendanceFile/);
  assert.match(component, /filterBiometricRecordsByPeriod\(parseResult\.records/);
  assert.match(spreadsheet, /onPeriodChange\?: \(month: number, year: number\) => void/);
  assert.match(component, /setUsbMatchDialogOpen\(true\)/);
  assert.match(component, /Match Biometric Terminal IDs to Staff/);
  assert.match(component, /matchEmployee\(/);
  assert.match(component, /await saveBiometricData\(recordsToSave\)/);
  assert.match(component, /No Punches Found/);
  assert.match(component, /Could not extract valid attendance records/);
});

test('attendance management is available as a dedicated Human Resources sidebar slide', () => {
  const sidebar = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/components/layout/sidebar.tsx'),
    'utf8',
  );
  const attendancePage = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/dashboard/attendance/page.tsx'),
    'utf8',
  );
  assert.match(sidebar, /href: '\/dashboard\/attendance',[^\n]*duty: 'canManageAttendance'/);
  assert.match(sidebar, /itemsFor\(\[[\s\S]*?'\/dashboard\/attendance'/);
  assert.match(attendancePage, /import AttendanceTab from '@\/app\/dashboard\/salary\/attendance-tab'/);
});
