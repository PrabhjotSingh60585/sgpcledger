const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load() {
  const source = ts.transpileModule(fs.readFileSync('src/lib/hr/hr-record-integrity.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const mod = { exports: {} };
  vm.runInNewContext(source, { module: mod, exports: mod.exports, require: () => ({}), Intl });
  return mod.exports;
}

const engine = load();

const employees = [
  { id: 'emp_1001', name: 'Harjit Singh', branchId: 'branch_amritsar', status: 'Active' },
  { id: 'emp_1002', name: 'Simran Kaur', branchId: 'branch_patiala' },
  { id: 'emp_all', name: 'Misplaced Record', branchId: 'ALL' },
  { id: 'emp_nobranch', name: 'No Branch Record', branchId: '' },
];

const actor = { uid: 'uid_ops_admin', name: 'Operational Admin', role: 'admin' };
const now = '2026-12-09T09:30:00.000Z';

function dutyContext(overrides = {}) {
  return { id: 'doc_duty_1', actor, employees, now, ...overrides };
}

function dutyInput(overrides = {}) {
  return {
    employeeId: 'emp_1001',
    dutyTitle: 'Morning assembly gate protocol',
    description: 'Open the gate and record late arrivals.',
    department: 'Administration',
    frequency: 'daily',
    assignedDate: '2026-12-09',
    dueDate: '2026-12-31',
    assignedOfficerName: 'Principal',
    ...overrides,
  };
}

test('a valid duty carries the authenticated creator, not a hardcoded label', () => {
  const result = engine.buildDutyRecord(dutyInput(), dutyContext());
  assert.equal(result.ok, true);
  assert.equal(result.payload.createdBy, 'uid_ops_admin');
  assert.equal(result.payload.createdByName, 'Operational Admin');
  assert.equal(result.payload.assignedOfficerId, 'uid_ops_admin');
  assert.equal(result.payload.id, 'doc_duty_1');
  assert.equal(result.payload.branchId, 'branch_amritsar');
  assert.equal(result.payload.status, 'pending');
  assert.equal(result.payload.schemaVersion, engine.HR_RECORD_SCHEMA_VERSION);
});

test('a missing sign-in identity rejects the duty instead of writing admin', () => {
  const result = engine.buildDutyRecord(dutyInput(), dutyContext({ actor: { name: 'Someone' } }));
  assert.equal(result.ok, false);
  assert.equal(result.payload, null);
  assert.match(result.errors.join(' '), /signed-in user identity/);
});

test('a placeholder employee id is rejected', () => {
  const result = engine.buildDutyRecord(dutyInput({ employeeId: 'emp' }), dutyContext());
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /not a real employee id/);
});

test('an employee outside the directory is not used as a fallback', () => {
  const result = engine.buildDutyRecord(dutyInput({ employeeId: 'emp_9999' }), dutyContext());
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /not in the staff directory/);
});

test('branch ALL is refused as a storage branch', () => {
  const duty = engine.buildDutyRecord(dutyInput({ employeeId: 'emp_all' }), dutyContext());
  assert.equal(duty.ok, false);
  assert.match(duty.errors.join(' '), /branch ALL/);

  const task = engine.buildTaskRecord(
    { employeeId: 'emp_all', title: 'Audit files' },
    dutyContext({ id: 'doc_task_1' }),
  );
  assert.equal(task.ok, false);
  assert.match(task.errors.join(' '), /branch ALL/);
});

test('an employee with no branch is refused', () => {
  const result = engine.buildDutyRecord(dutyInput({ employeeId: 'emp_nobranch' }), dutyContext());
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /no branch/);
});

test('a task takes the employee branch, never the selected view', () => {
  const result = engine.buildTaskRecord(
    { employeeId: 'emp_1002', title: 'Prepare duty roster', priority: 'high', dueDate: '2026-12-20' },
    dutyContext({ id: 'doc_task_2' }),
  );
  assert.equal(result.ok, true);
  assert.equal(result.payload.branchId, 'branch_patiala');
  assert.equal(result.payload.status, 'todo');
  assert.equal(result.payload.progressPercent, 0);
  assert.equal(result.payload.createdBy, 'uid_ops_admin');
  assert.equal(result.payload.assignedEmployeeNames.join(''), 'Simran Kaur');
});

test('task validation refuses bad priority and malformed dates', () => {
  const badPriority = engine.buildTaskRecord(
    { employeeId: 'emp_1001', title: 'Audit', priority: 'whenever' },
    dutyContext({ id: 'doc_task_3' }),
  );
  assert.equal(badPriority.ok, false);
  assert.match(badPriority.errors.join(' '), /not a supported task priority/);

  const badDate = engine.buildTaskRecord(
    { employeeId: 'emp_1001', title: 'Audit', dueDate: '2026-02-30' },
    dutyContext({ id: 'doc_task_4' }),
  );
  assert.equal(badDate.ok, false);
  assert.match(badDate.errors.join(' '), /not a valid date/);
});

test('a duty due before its assignment date is refused', () => {
  const result = engine.buildDutyRecord(
    dutyInput({ dueDate: '2026-12-01' }),
    dutyContext(),
  );
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /before the assignment date/);
});

test('a service entry is saved unverified with no certifying authority', () => {
  const result = engine.buildServiceEntryRecord(
    {
      employeeId: 'emp_1001',
      entryType: 'Promotion',
      entryDate: '2026-12-01',
      title: 'Promotion to Senior Lecturer',
      description: 'Approved by the Secretariat.',
      orderNumber: 'SGPC/EDU/2026/118',
    },
    dutyContext({ id: 'doc_sb_1' }),
  );
  assert.equal(result.ok, true);
  assert.equal(result.payload.verificationStatus, 'pending');
  assert.equal(result.payload.verifiedBy, null);
  assert.equal(result.payload.authorizedBy, '');
  assert.equal(result.payload.createdBy, 'uid_ops_admin');
  assert.equal(result.payload.orderNumber, 'SGPC/EDU/2026/118');
});

test('a negative revised basic pay is refused', () => {
  const result = engine.buildServiceEntryRecord(
    { employeeId: 'emp_1001', entryType: 'Annual Increment', entryDate: '2026-12-01', title: 'Increment', newBasicPay: '-500' },
    dutyContext({ id: 'doc_sb_2' }),
  );
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /basic pay/);
});

test('a service entry without an event date is refused', () => {
  const result = engine.buildServiceEntryRecord(
    { employeeId: 'emp_1001', entryType: 'Promotion', title: 'Promotion' },
    dutyContext({ id: 'doc_sb_3' }),
  );
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /date of the service event/);
});

test('an unverified service book cannot be certified', () => {
  const result = engine.evaluateServiceBookCertification([
    { verificationStatus: 'verified' },
    { verificationStatus: 'pending' },
  ]);
  assert.equal(result.certified, false);
  assert.equal(result.verified, 1);
  assert.equal(result.unverified, 1);
  assert.match(result.statement, /^Not certified/);
});

test('a fully verified service book is certified', () => {
  const result = engine.evaluateServiceBookCertification([
    { verificationStatus: 'verified' },
    { verificationStatus: 'verified' },
  ]);
  assert.equal(result.certified, true);
  assert.equal(result.unverified, 0);
  assert.match(result.statement, /^Certified/);
});

test('an empty service book is not certified', () => {
  const result = engine.evaluateServiceBookCertification([]);
  assert.equal(result.certified, false);
  assert.match(result.statement, /no service entries/);
  assert.equal(engine.evaluateServiceBookCertification(null).total, 0);
});

test('service entry labels never claim verification that is absent', () => {
  assert.equal(engine.serviceEntryVerificationLabel({}), 'Pending verification');
  assert.equal(engine.serviceEntryVerificationLabel({ verificationStatus: 'VERIFIED' }), 'Verified');
  assert.equal(engine.serviceEntryVerificationLabel({ verificationStatus: 'rejected' }), 'Rejected');
});

test('an employee with linked records cannot be permanently deleted', () => {
  const result = engine.evaluateEmployeeDeletion('emp_1001', {
    salaries: 84,
    leaveApplications: 32,
    serviceEntries: 12,
    documents: 9,
    advances: 1,
  });
  assert.equal(result.allowed, false);
  assert.equal(result.blockers.map((item) => item.key).join('|'), 'salaries|leaveApplications|advances|serviceEntries|documents');
  assert.match(result.message, /blocked/);
  assert.match(result.message, /separation and archive/);
});

test('an employee with no linked records can be deleted', () => {
  const result = engine.evaluateEmployeeDeletion('emp_1001', { salaries: 0, duties: 0 });
  assert.equal(result.allowed, true);
  assert.equal(result.blockers.length, 0);
  assert.match(result.message, /permitted/);
});

test('an unknown employee identity blocks deletion', () => {
  const result = engine.evaluateEmployeeDeletion('', {});
  assert.equal(result.allowed, false);
  assert.equal(result.blockers[0].key, 'identity');
});

test('the engine holds no I/O, no clock lookup and no secret', () => {
  const source = fs.readFileSync('src/lib/hr/hr-record-integrity.ts', 'utf8');
  assert.equal(/\bfetch\(|getAdminDb|process\.env|new Date\(/.test(source), false);
});
