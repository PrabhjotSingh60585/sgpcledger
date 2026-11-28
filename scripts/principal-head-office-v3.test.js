const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTsModule(relPath) {
  const fullPath = path.join(__dirname, '..', relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const principalSvc = loadTsModule('src/lib/principal-governance-service.ts');
const deptSvc = loadTsModule('src/lib/head-office-department-service.ts');
const fileSvc = loadTsModule('src/lib/office-file-workflow-service.ts');

test('1. Approval threshold boundaries at ₹4,999, ₹5,000, and ₹5,001', () => {
  assert.equal(principalSvc.requiresSecretaryApproval(4999), false);
  assert.equal(principalSvc.requiresSecretaryApproval(5000), true);
  assert.equal(principalSvc.requiresSecretaryApproval(5001), true);
  assert.match(principalSvc.getApprovalThresholdDescription(), /5,000 and above requires Secretary Education/i);
});

test('2. Principal branch isolation and mandatory rejection/return reason', () => {
  const filtered = principalSvc.filterPrincipalBranchRequests(
    [
      { id: '1', branchId: 'BR-A' },
      { id: '2', branchId: 'BR-B' },
    ],
    'BR-A'
  );
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, '1');

  assert.equal(principalSvc.validatePrincipalDecisionReason('Rejected', '').valid, false);
  assert.equal(principalSvc.validatePrincipalDecisionReason('Sent Back', '   ').valid, false);
  assert.equal(principalSvc.validatePrincipalDecisionReason('Rejected', 'Missing quotations').valid, true);
  assert.equal(principalSvc.validatePrincipalDecisionReason('Approved', '').valid, true);
});

test('3. Head Office department isolation and granular permissions', () => {
  const assigned = ['amla_establishment'];
  assert.equal(deptSvc.hasDepartmentPermission(assigned, 'amla_establishment', 'scrutinise'), true);
  assert.equal(deptSvc.hasDepartmentPermission(assigned, 'amla_establishment', 'approve'), false);
  assert.equal(deptSvc.hasDepartmentPermission(assigned, 'accounts', 'view'), false);

  const sections = deptSvc.getAllowedSidebarSections(assigned);
  assert.equal(sections.has('establishment'), true);
  assert.equal(sections.has('finance'), false);
});

test('4. Digital Office File Management and immutable chronological noting sheet', () => {
  const fileNo = fileSvc.generateOfficeFileNumber(2026, 142);
  assert.equal(fileNo, 'SGPC/EDU/2026/0142');

  let file = {
    fileId: 'F-1',
    fileNumber: fileNo,
    subject: 'Staff qualification verification',
    branchId: 'BR-A',
    institutionName: 'Baba Ajapal Singh Khalsa Public School',
    assignedDepartment: 'amla_establishment',
    receivedDate: '2026-11-27',
    priority: 'Normal',
    status: 'Under scrutiny',
    attachmentsCount: 5,
    notes: [],
    movementHistory: [],
  };

  file = fileSvc.appendOfficeNote(file, {
    authorName: 'Dealing Assistant',
    authorDesignation: 'Clerk',
    departmentId: 'amla_establishment',
    content: 'Documents received for scrutiny.',
    signed: true,
  });
  file = fileSvc.appendOfficeNote(file, {
    authorName: 'Dept In-charge',
    authorDesignation: 'Superintendent',
    departmentId: 'amla_establishment',
    content: 'Verified.',
    signed: true,
  });

  assert.equal(file.notes.length, 2);
  assert.equal(file.notes[0].noteNumber, 1);
  assert.equal(file.notes[1].noteNumber, 2);

  file = fileSvc.forwardOfficeFile(file, 'accounts', 'Dept In-charge', 'For financial check');
  assert.equal(file.assignedDepartment, 'accounts');
  assert.equal(file.movementHistory.length, 1);
});
