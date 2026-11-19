const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../src/context/data-context.tsx'), 'utf8');

test('branch directory is not read before initialization during dashboard render', () => {
  const declaration = source.indexOf('  const safeNonAdminUsers =');
  assert.ok(declaration > 0);
  const provider = source.slice(source.indexOf('export function DataProvider'), declaration);
  const executableLines = provider.split('\n').filter(line => !line.trim().startsWith('//')).join('\n');
  assert.equal(executableLines.includes('safeNonAdminUsers'), false);
});

test('branch scope uses the initialized branches collection', () => {
  const root = source.indexOf('  const branchRootId =');
  const scope = source.indexOf('  const scopedBranchIds =');
  assert.ok(root > 0 && scope > root);
  assert.equal(source.slice(root, scope).includes('(branches || [])'), false);
  assert.ok(source.slice(scope, source.indexOf('  const { data: roles }', scope)).includes('(branches || [])'));
});
