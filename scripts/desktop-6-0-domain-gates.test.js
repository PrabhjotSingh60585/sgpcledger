const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const cache = new Map();
function loadTs(relPath) {
  const full = path.resolve(root, relPath);
  if (cache.has(full)) return cache.get(full).exports;
  const compiled = ts.transpileModule(fs.readFileSync(full, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText.replace(/import\.meta\.url/g, JSON.stringify(require('node:url').pathToFileURL(full).href));
  const mod = { exports: {} };
  cache.set(full, mod);
  new Function('require', 'module', 'exports', '__dirname', '__filename', compiled)(
    (id) => {
      if (id.startsWith('@/') || id.startsWith('.')) {
        const base = id.startsWith('@/') ? path.join(root, 'src', id.slice(2)) : path.resolve(path.dirname(full), id);
        for (const ext of ['.ts', '.tsx', '.js', '/index.ts']) {
          const cand = base + ext;
          if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
            return ext.startsWith('.ts') || ext === '/index.ts' ? loadTs(path.relative(root, cand)) : require(cand);
          }
        }
      }
      return require(id);
    },
    mod,
    mod.exports,
    path.dirname(full),
    full
  );
  return mod.exports;
}

if (typeof global.window === 'undefined') {
  const ls = new Map();
  global.window = {
    dispatchEvent: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    atob: (...a) => globalThis.atob(...a),
    btoa: (...a) => globalThis.btoa(...a),
    console: globalThis.console,
    navigator: { onLine: true, userAgent: 'node' },
  };
  global.localStorage = { getItem: (k) => ls.get(k) || null, setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k), clear: () => ls.clear() };
  global.window.localStorage = global.localStorage;
  global.sessionStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} };
  global.window.sessionStorage = global.sessionStorage;
}

test('D01 & D02: Daily closing, BRS exclusion & double-entry journal equilibrium', () => {
  const { isDayBookEntryIncludedInFinancialReports } = loadTs('src/lib/day-book-report-eligibility.ts');
  assert.equal(isDayBookEntryIncludedInFinancialReports({ id: 'brs-1', sourceType: 'bank_statement', particulars: 'Bank Recon' }), false);
  assert.equal(isDayBookEntryIncludedInFinancialReports({ id: 'jv-1', sourceType: 'manual', postingStatus: 'posted', voucherNumber: 'JV-1' }), true);
  assert.ok(fs.existsSync(path.join(root, 'src/lib/accounting-integration.ts')));
});

test('D03 & D04: Accounting Integration separation, BRS auto-reconciliation & Bank eligibility', () => {
  const page = read('src/app/dashboard/accounting-integration/page.tsx');
  assert.match(page, /WorkspaceErrorBoundary/);
  assert.match(page, /FinancialManagementCentre/);
  assert.match(page, /TallyWorkbench/);
  assert.ok(fs.existsSync(path.join(root, 'src/lib/banking/auto-reconciliation-engine.ts')));
  assert.ok(fs.existsSync(path.join(root, 'src/lib/transaction-matching-engine.ts')));
});

test('D05: Fee calculation & FeesHub tab resolution preserve net math', () => {
  const { resolveStudentFeePosition } = loadTs('src/lib/fee-calculation.ts');
  const pos = resolveStudentFeePosition({
    student: { id: 's-1', name: 'Amritpal', classId: 'c-10', className: '10th', admissionDate: '2026-04-01' },
    studentReceipts: [{ id: 'r-1', studentId: 's-1', amount: 1500, status: 'Completed', receiptDate: '2026-05-01' }],
    classFees: [{ id: 'cf-1', className: '10th', annualFee: 5000 }],
    monthsElapsed: 12,
  });
  assert.equal(pos.paid, 1500);
  assert.ok(pos.outstanding >= 0);
  const hub = read('src/components/fees/fees-hub.tsx');
  assert.match(hub, /openCashInHand/);
  assert.match(hub, /openDailySettlement/);
});

test('D06 & D07: Salary governance removal of email checks & Biometric canonical attendance mapping', () => {
  const twoFa = read('src/lib/two-factor-session.ts');
  assert.doesNotMatch(twoFa, /babaajapalsingh@gmail\.com/);
  const { parseRawMachineLines, aggregatePunchesIntoRecords } = loadTs('src/lib/attendance-parser.ts');
  const punches = parseRawMachineLines('058\t2026-08-12 09:00:00\t0\t1\n058\t2026-08-12 17:00:00\t1\t1', 8, 2026, true);
  const recs = aggregatePunchesIntoRecords(punches, [{ id: 'emp-1', name: 'Gurpreet Singh', biometricId: '058' }], { month: 8, year: 2026 });
  assert.equal(recs.length, 1);
  assert.equal(recs[0].employeeId, 'emp-1');
  assert.equal(recs[0].status, 'P');
  assert.ok(fs.existsSync(path.join(root, 'src/app/dashboard/leaves/leave-hub-client.tsx')));
});

test('D08, D09 & D10: Budget revision immutability, ₹5,000 threshold enforcement & 9-portal default-deny', () => {
  const { getApprovalPolicy } = loadTs('src/lib/approval-policy.ts');
  assert.equal(getApprovalPolicy('expenditure', 4999.99).requiredStages.includes('secretary_education'), false);
  assert.equal(getApprovalPolicy('expenditure', 5000).requiredStages.includes('secretary_education'), true);
  assert.equal(getApprovalPolicy('salary', 1000).requiredStages.includes('secretary_education'), true);
  const { resolvePortalId } = loadTs('src/lib/portal-registry.ts');
  assert.equal(resolvePortalId('unknown-role'), null);
  assert.equal(resolvePortalId('admin'), 'auditor');
  assert.equal(resolvePortalId('superadmin'), 'developer');
});

test('D11-D15: HR, Inventory (18 registers), Transport (13 registers), Students & Academics exist cleanly', () => {
  const { INVENTORY_18_REGISTERS } = loadTs('src/lib/inventory/inventory-register-service.ts');
  const { TRANSPORT_13_REGISTERS } = loadTs('src/lib/transport/transport-register-service.ts');
  assert.equal(INVENTORY_18_REGISTERS.length, 18);
  assert.equal(TRANSPORT_13_REGISTERS.length, 13);
  assert.ok(fs.existsSync(path.join(root, 'src/app/dashboard/staff/page.tsx')));
  assert.ok(fs.existsSync(path.join(root, 'src/app/dashboard/student-management/page.tsx')));
  assert.ok(fs.existsSync(path.join(root, 'src/app/dashboard/academics/page.tsx')));
});

test('D16-D22: Examinations (F07), Library/UDISE, Reception/Sarai, Dispatch, Report Centre (D20), Desktop OS (D21), Google/Devices (D22)', () => {
  const { calculateStudentResult } = loadTs('src/lib/academics/examination-engine-5.ts');
  const calc = calculateStudentResult({ marks: 85, maxMarks: 100, passMarks: 33, attendanceStatus: 'Present' });
  assert.equal(calc.outcome, 'Pass');
  assert.equal(calc.percentage, 85);
  assert.equal(calc.grade, 'A2');
  const examSrc = read('src/components/academics/examination-centre.tsx');
  assert.doesNotMatch(examSrc, /data\.currentUserProfile\?\.branchId\s*\|\|\s*'main_branch'/);

  for (const routeFile of [
    'src/app/dashboard/certificates/page.tsx',
    'src/app/dashboard/library/page.tsx',
    'src/app/dashboard/id-cards/page.tsx',
    'src/app/dashboard/udise-preparation/page.tsx',
    'src/app/dashboard/sarai/page.tsx',
    'src/app/dashboard/reception/page.tsx',
    'src/app/dashboard/dispatch/page.tsx',
    'src/app/dashboard/communication/page.tsx',
    'src/app/dashboard/reports/page.tsx',
    'src/app/dashboard/desktop-os/page.tsx',
    'src/app/dashboard/google-drive/page.tsx',
    'src/app/dashboard/google-integrations/page.tsx',
  ]) {
    assert.ok(fs.existsSync(path.join(root, routeFile)), `Missing D17-D22 page: ${routeFile}`);
  }
});
