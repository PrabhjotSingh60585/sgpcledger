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
  fn(
    (id) => {
      if (id.startsWith('@/')) {
        const target = path.join(__dirname, '..', 'src', id.slice(2)) + '.ts';
        return loadTsModule(path.relative(path.join(__dirname, '..'), target));
      }
      return require(id);
    },
    mod,
    mod.exports,
    fullPath,
    path.dirname(fullPath)
  );
  return mod.exports;
}

const reg = loadTsModule('src/lib/reporting/report-linkage-registry.ts');

test('1. Every report sourceRoute resolves to an existing dashboard directory', () => {
  const dashRoot = path.join(__dirname, '..', 'src', 'app', 'dashboard');
  const reports = Object.values(reg.REPORT_LINKAGE_REGISTRY);
  assert.ok(reports.length > 0);
  for (const r of reports) {
    if (r.sourceRoute === '/dashboard') continue;
    const seg = r.sourceRoute.replace('/dashboard/', '').split('/')[0];
    assert.ok(fs.existsSync(path.join(dashRoot, seg)), `Missing route dir for ${r.id}: ${r.sourceRoute}`);
  }
});

test('2. The 10 unverified reports remain disabled and active reports require module-scoped permissions', () => {
  const disabledIds = [
    'exec_institutional_performance',
    'exec_fee_recovery_comparison',
    'exec_branch_salary_expenditure',
    'exec_budget_utilization_ranking',
    'exec_sgpc_compliance_scorecard',
    'acad_learning_outcomes',
    'acad_question_bank_coverage',
    'purchase_ocr_discrepancy',
    'salary_unmapped_biometric',
    'sec_permission_violations',
  ];
  for (const id of disabledIds) {
    const r = reg.getReportLinkage(id);
    if (r) {
      assert.equal(r.status, 'disabled', `${id} must remain disabled until verified`);
    }
  }

  for (const active of reg.getActiveReportLinkages()) {
    assert.ok(active.requiredPermissions.includes('reports.view'));
    assert.ok(active.requiredPermissions.includes(`${active.moduleId}.view`));
  }
});
