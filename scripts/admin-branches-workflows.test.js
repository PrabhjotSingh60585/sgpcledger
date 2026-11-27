/**
 * SGPC Ledger — Admin Branches & Approval Workflow Fetching Tests
 * Run with: node --test scripts/admin-branches-workflows.test.js
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

function loadTs(relPath, cache = new Map()) {
  const fullPath = path.join(ROOT, relPath);
  if (cache.has(fullPath)) return cache.get(fullPath);

  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: fullPath,
  }).outputText;

  const mod = { exports: {} };
  cache.set(fullPath, mod.exports);
  const customRequire = (specifier) => {
    if (specifier.startsWith('@/')) {
      const targetRel = `src/${specifier.slice(2)}.ts`;
      return loadTs(targetRel, cache);
    }
    if (specifier.startsWith('.')) {
      const resolved = path.resolve(path.dirname(fullPath), specifier);
      const tsCandidate = resolved.endsWith('.ts') ? resolved : `${resolved}.ts`;
      if (fs.existsSync(tsCandidate)) {
        return loadTs(path.relative(ROOT, tsCandidate), cache);
      }
    }
    return require(specifier);
  };

  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  cache.set(fullPath, mod.exports);
  return mod.exports;
}

const {
  mergeAdminBranches,
  mergeApprovalRequests,
  mergeWorkflowDefinitions,
  mapWorkflowSubmissionToApprovalRequest,
} = loadTs('src/lib/admin-branches-workflows.ts');

const { resolveInstitutionDirectory } = loadTs('src/lib/internal-audit-engine.ts');

test('mergeAdminBranches combines branches docs and branch users without duplicating aliases', () => {
  const merged = mergeAdminBranches(
    [
      {
        id: 'branch-amritsar',
        branchId: 'branch-amritsar',
        branchCode: 'ASR-01',
        branchName: 'Sri Guru Ramdas Khalsa School, Amritsar',
        branchType: 'School/College',
        status: 'active',
      },
    ],
    [
      {
        uid: 'branch-amritsar',
        email: 'asr01@sgpc.org',
        role: 'branch',
        branchId: 'branch-amritsar',
        branchCode: 'ASR-01',
      },
      {
        uid: 'branch-patiala-uid',
        email: 'patiala@sgpc.org',
        role: 'branch_manager',
        branchId: 'branch-patiala-uid',
        branchName: 'Khalsa Public School, Patiala',
        status: 'active',
      },
      {
        uid: 'staff-1',
        email: 'teacher@sgpc.org',
        role: 'user',
        branchId: 'branch-amritsar',
      },
      {
        uid: 'deleted-branch',
        email: 'old@sgpc.org',
        role: 'branch',
        status: 'deleted',
      },
    ]
  );

  assert.strictEqual(merged.length, 2);
  const patiala = merged.find((b) => b.id === 'branch-patiala-uid');
  const amritsar = merged.find((b) => b.id === 'branch-amritsar');
  assert.ok(amritsar);
  assert.strictEqual(amritsar.contactEmail, 'asr01@sgpc.org');
  assert.ok(patiala);
  assert.strictEqual(patiala.branchName, 'Khalsa Public School, Patiala');
});

test('mergeApprovalRequests merges live requests, fallback requests, and workflow submissions cleanly', () => {
  const live = [
    {
      id: 'req-1',
      branchId: 'branch-1',
      module: 'Expenditure',
      referenceId: 'exp-1',
      referenceTitle: 'Generator Diesel Live',
      amount: 12000,
      requestedBy: 'u1',
      requestedByName: 'Clerk',
      currentStepIndex: 1,
      approvalStage: 'admin',
      status: 'Pending',
      history: [],
      createdAt: '2026-11-20T00:00:00.000Z',
      updatedAt: '2026-11-20T00:00:00.000Z',
    },
  ];
  const fallback = [
    {
      id: 'req-1',
      branchId: 'branch-1',
      module: 'Expenditure',
      referenceId: 'exp-1',
      referenceTitle: 'Generator Diesel Stale',
      amount: 12000,
      requestedBy: 'u1',
      requestedByName: 'Clerk',
      currentStepIndex: 0,
      approvalStage: 'principal',
      status: 'Pending',
      history: [],
      createdAt: '2026-11-20T00:00:00.000Z',
      updatedAt: '2026-11-20T00:00:00.000Z',
    },
    {
      id: 'req-2',
      branchId: 'branch-2',
      module: 'Salary',
      referenceId: 'sal-2',
      referenceTitle: 'Nov Payroll Batch',
      amount: 85000,
      requestedBy: 'u2',
      requestedByName: 'Accountant',
      currentStepIndex: 1,
      approvalStage: 'admin',
      status: 'Pending',
      history: [],
      createdAt: '2026-11-21T00:00:00.000Z',
      updatedAt: '2026-11-21T00:00:00.000Z',
    },
  ];
  const submissions = [
    {
      submissionId: 'sub-3',
      branchId: 'branch-2',
      module: 'procurement',
      title: 'Lab Microscope Order',
      amount: 24000,
      staffUid: 'u3',
      staffName: 'Lab Asst',
      status: 'pending_auditor',
      createdAt: '2026-11-22T00:00:00.000Z',
    },
    {
      submissionId: 'exp-1',
      branchId: 'branch-1',
      module: 'Expenditure',
      title: 'Duplicate Submission',
      amount: 12000,
      status: 'pending_auditor',
    },
  ];

  const merged = mergeApprovalRequests(live, fallback, submissions);
  assert.strictEqual(merged.length, 3);
  assert.strictEqual(merged.find((r) => r.id === 'req-1').referenceTitle, 'Generator Diesel Live');
  assert.ok(merged.find((r) => r.id === 'req-2'));
  const sub = merged.find((r) => r.id === 'sub-3');
  assert.ok(sub);
  assert.strictEqual(sub.module, 'Procurement');
  assert.strictEqual(sub.approvalStage, 'admin');
  assert.strictEqual(sub.status, 'Pending');
  assert.strictEqual(sub.isWorkflowSubmission, true);
});

test('mergeWorkflowDefinitions prefers live definitions over fallback definitions', () => {
  const merged = mergeWorkflowDefinitions(
    [{ id: 'wf-1', branchId: 'central', module: 'Advance', title: 'Live Policy', minAmount: 0, steps: [], isActive: true, createdAt: '2026-11-01' }],
    [
      { id: 'wf-1', branchId: 'central', module: 'Advance', title: 'Stale Policy', minAmount: 0, steps: [], isActive: true, createdAt: '2026-11-01' },
      { id: 'wf-2', branchId: 'central', module: 'Salary', title: 'Payroll Chain', minAmount: 0, steps: [], isActive: true, createdAt: '2026-11-02' },
    ]
  );
  assert.strictEqual(merged.length, 2);
  assert.strictEqual(merged.find((w) => w.id === 'wf-1').title, 'Live Policy');
  assert.strictEqual(merged.find((w) => w.id === 'wf-2').title, 'Payroll Chain');
});

test('resolveInstitutionDirectory includes branches from allUsers even if branches collection is empty', () => {
  const institutions = resolveInstitutionDirectory([], [
    {
      uid: 'branch-moga-1',
      email: 'moga@sgpc.org',
      role: 'branch',
      branchName: 'Bhupindra Khalsa Senior Secondary School, Moga',
      branchCode: 'MOGA-01',
    },
  ]);

  assert.ok(institutions.some((i) => i.branchId === 'branch-moga-1'));
});
