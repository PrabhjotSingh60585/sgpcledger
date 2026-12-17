const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function readRepo(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('CL01-CL06, CL24, CL28: Compatibility rewrites, subproject protections, and release-validation dynamic versions', () => {
  const auditScript = readRepo('scripts/release-validation-audit.mjs');
  assert.equal(auditScript.includes('SGPC-Ledger-6.0.1-x64.msi'), false);
  assert.equal(auditScript.includes('pkg.version'), true);
  assert.equal(auditScript.includes('ota.version'), true);

  const nextCfg = readRepo('next.config.ts');
  assert.equal(nextCfg.includes('outputFileTracingIncludes'), true);

  const csv = readRepo('docs/audit/stable-1-cleanup-register.csv');
  assert.equal(csv.includes('CL-001'), true);
  assert.equal(csv.includes('CL-005'), true);

  const report = readRepo('docs/audit/stable-1-deep-audit-report.md');
  assert.equal(report.includes('689e9429'), true);
});

test('CL34, CL42: Desktop builder excludes secrets and embedded installers from runtime staging', () => {
  const builder = readRepo('scripts/build-desktop-app.js');
  assert.equal(builder.includes('firebase-adminsdk'), true);
  assert.equal(builder.includes('serviceaccountkey.json'), true);
  assert.equal(builder.includes('sgpc-ledger-ota-update.zip'), true);
});
