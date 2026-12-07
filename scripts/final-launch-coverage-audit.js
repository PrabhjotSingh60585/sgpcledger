const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTsModule(relPath) {
  const fullPath = path.resolve(process.cwd(), relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    fileName: fullPath,
  });
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', transpiled.outputText);
  fn(require, mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

console.log('Running Final Launch Master Plan Coverage & Fidelity Audit...');

// 1. Verify all 116 /dashboard/**/page.tsx routes exist on disk
function countDashboardPages(dir) {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countDashboardPages(full);
    else if (entry.name === 'page.tsx') count++;
  }
  return count;
}
const pageCount = countDashboardPages(path.resolve(process.cwd(), 'src/app/dashboard'));
assert.equal(pageCount, 116, `Expected 116 dashboard page.tsx files, found ${pageCount}`);

// 2. Verify Academic Command Centre migrated away from rainbow gradient tab classes to 6.0 navy/gold tokens
const accSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/academics/academic-command-centre.tsx'), 'utf8');
assert.equal(accSrc.includes('data-[state=active]:bg-gradient-to-r'), false, 'Academic Command Centre tabs must use 6.0 tokens, not rainbow gradients');
assert.ok(accSrc.includes('data-[state=active]:bg-[#173B66]'), 'Academic Command Centre active tab must use #173B66 ribbon navy');
assert.ok(accSrc.includes('data-[state=active]:border-b-[#D4A843]'), 'Academic Command Centre active tab must use #D4A843 gold underline');

// 3. Verify A09 Continuous Audit deduplication & fingerprinting
const auditMod = loadTsModule('src/lib/desktop-audit-intelligence-5.ts');
const auditRes = auditMod.runContinuousAuditIntelligence({
  expenses: [
    { id: 'e1', vendorName: 'Vendor X', amount: 6000, status: 'Approved', date: '2026-12-01' },
    { id: 'e2', vendorName: 'Vendor X', amount: 6000, status: 'Approved', date: '2026-12-01' },
  ],
  accounts: [],
  bankTransactions: [],
});
assert.ok(auditRes.findings.length >= 1);
assert.ok(auditRes.findings.every((f) => Boolean(f.fingerprint && f.ruleCode && f.firstObservedAt)));

// 4. Verify A10 Cross-Module Record Lineage & cross-branch denial
const lineageMod = loadTsModule('src/lib/accounting/record-lineage.ts');
const trace = lineageMod.resolveRecordLineage({
  sourceModule: 'fee',
  record: { id: 'rcpt_1', branchId: 'nabha', amountPaid: 1600, status: 'Paid', utr: 'UTR123' },
  authorizedBranchId: 'nabha',
  journalEntries: [{ id: 'j_1', sourceId: 'rcpt_1', voucherNo: 'JV-01' }],
  bankTransactions: [{ id: 'b_1', utr: 'UTR123' }],
});
assert.equal(trace.isOrphaned, false);
assert.equal(trace.nodes.find((n) => n.stage === 'RECONCILIATION').status, 'VERIFIED');
assert.throws(() =>
  lineageMod.resolveRecordLineage({
    sourceModule: 'fee',
    record: { id: 'rcpt_2', branchId: 'other_branch', amountPaid: 500 },
    authorizedBranchId: 'nabha',
  })
);

console.log(`FINAL LAUNCH COVERAGE AUDIT PASSED (${pageCount} dashboard routes, 6.0 tokens, A09 dedupe, A10 lineage).`);
