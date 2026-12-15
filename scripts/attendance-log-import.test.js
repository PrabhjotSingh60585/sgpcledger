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

const { attendancePunchIssue, makePunchReviewRemarks, unresolvedPunch, recoverSyncedPunches } = loadTypeScriptModule('src/lib/attendance-punch-review.ts');
test('missing-punch attendance requires explicit verification; generic override cannot bypass payroll gate', () => {
  const record = { employeeId:'e1', name:'Sample', date:'2026-11-04', status:'P', inTime:'08:49', outTime:'', remarks:'Attendance Matrix manual override' };
  assert.match(unresolvedPunch(record), /Missing departure/);
  assert.throws(() => makePunchReviewRemarks(record,'u1','short'), /reason/);
  const reviewed = {...record, remarks:makePunchReviewRemarks(record,'u1','Verified signed muster register','2026-12-15T00:00:00.000Z')};
  assert.equal(unresolvedPunch(reviewed), null);
  assert.equal(reviewed.outTime,'');
  assert.ok(unresolvedPunch({...reviewed,date:'2026-11-05'}));
  assert.ok(unresolvedPunch({...reviewed,inTime:'09:12'}));
  assert.equal(unresolvedPunch({...record,status:'HD'}), null);
  assert.ok(unresolvedPunch({...record,status:'HD',inTime:''}));
  assert.equal(unresolvedPunch({...record,status:'LWP'}), null);
  assert.ok(attendancePunchIssue({...record,outTime:'08:49'}));
});
test('sync restores only distinct observed machine punches without inventing time', () => {
  const record = { employeeId:'e1', name:'Sample', date:'2026-11-04', status:'P', inTime:'08:49', outTime:'' };
  assert.equal(recoverSyncedPunches(record,['08:49:00','08:49:00']),record);
  assert.equal(recoverSyncedPunches(record,['09:12','15:05']),record);
  const fixed=recoverSyncedPunches(record,['08:49:00','15:04:00']);
  assert.equal(fixed.outTime,'15:04');
  assert.equal(record.outTime,'');
  assert.equal(unresolvedPunch(fixed),null);
});
