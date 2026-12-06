const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const modules = new Map();
function loadTypeScriptModule(relativePath) {
  const absolutePath = path.resolve(__dirname, '..', relativePath);
  if (modules.has(absolutePath)) return modules.get(absolutePath).exports;
  const compiled = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText.replace(/import\.meta\.url/g, JSON.stringify(require('node:url').pathToFileURL(absolutePath).href));
  const mod = { exports: {} };
  modules.set(absolutePath, mod);
  new Function('require', 'module', 'exports', '__dirname', '__filename', compiled)(
    (id) => {
      if (id.startsWith('@/') || id.startsWith('.')) {
        const target = id.startsWith('@/')
          ? path.resolve(__dirname, '..', 'src', id.slice(2))
          : path.resolve(path.dirname(absolutePath), id);
        for (const ext of ['.ts', '.tsx', '.js', '']) {
          const full = target + ext;
          if (fs.existsSync(full) && fs.statSync(full).isFile()) {
            return ext === '.ts' || ext === '.tsx' ? loadTypeScriptModule(path.relative(path.resolve(__dirname, '..'), full)) : require(full);
          }
        }
      }
      return require(id);
    },
    mod,
    mod.exports,
    path.dirname(absolutePath),
    absolutePath
  );
  return mod.exports;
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
  const importer = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/components/salary/offline-biometric-importer.tsx'),
    'utf8',
  );
  const hub = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/components/salary/unified-biometric-setup-hub.tsx'),
    'utf8',
  );
  assert.match(importer, /getBiometricRecordPeriods\(parseResult\.records\)/);
  assert.match(importer, /Select one of the discovered periods below/);
  assert.match(importer, /onAttendancePeriodChange\(p\.month,\s*p\.year\)|onAttendancePeriodChange\(/);
  assert.match(hub, /onAttendancePeriodChange=\{onAttendancePeriodChange\}/);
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
  const importer = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/components/salary/offline-biometric-importer.tsx'),
    'utf8',
  );
  const attendanceTab = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/dashboard/salary/attendance-tab.tsx'),
    'utf8',
  );
  assert.match(importer, /filterBiometricRecordsByPeriod\(parseResult\.records,\s*targetMonth,\s*targetYear\)/);
  assert.match(attendanceTab, /attendanceMonth=\{month\}/);
  assert.match(attendanceTab, /attendanceYear=\{year\}/);
  assert.match(attendanceTab, /onAttendancePeriodChange=\{onPeriodChange\}/);
  assert.match(attendanceTab, /onPeriodChange=\{handleAttendancePeriodChange\}/);
  assert.match(importer, /setUsbMatchDialogOpen\(true\)/);
  assert.match(importer, /updateEmployee\(emp\.id,\s*\{\s*biometricId:\s*m\.biometricId\s*\}\)/);
  assert.match(importer, /await saveBiometricData\(recordsToSave\)/);
  assert.match(importer, /No Punches Found/);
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
  assert.match(sidebar, /href: '\/dashboard\/attendance', label: isPunjabi \? 'ਹਾਜ਼ਰੀ ਡੈਸਕ' : 'Attendance Desk'.*duty: 'canManageAttendance'/);
  assert.match(sidebar, /itemsFor\(\[[\s\S]*?'\/dashboard\/attendance'/);
  assert.match(attendancePage, /import AttendanceTab from '@\/app\/dashboard\/salary\/attendance-tab'/);
});
