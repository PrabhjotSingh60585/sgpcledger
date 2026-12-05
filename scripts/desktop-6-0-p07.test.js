const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const workspace = fs.readFileSync(path.join(root, 'src/app/dashboard/accounts/tally-integration/page.tsx'), 'utf8');
const mapping = fs.readFileSync(path.join(root, 'src/components/accounting/coa-generator-desk.tsx'), 'utf8');

test('P07 Tally workspace tabs remain one row and expose named navigation lists', () => {
  assert.match(workspace, /aria-label=\{legacy \? 'Open V3 Workbench' : 'Open Accounting Import & Posting'\}/);
  assert.match(workspace, /<TabsList aria-label="Tally integration workspaces"[^>]*flex-nowrap[^>]*overflow-x-auto/);
  assert.match(mapping, /<TabsList aria-label="Tally mapping and chart of accounts workspaces"[^>]*flex-nowrap[^>]*overflow-x-auto/);
});

test('P07 ledger mapping matrix exposes table headers and row-specific accessible actions', () => {
  assert.match(mapping, /aria-label="Approved Punjabi budget head to Tally ledger mappings"/);
  assert.match(mapping, /<caption className="sr-only">Mapping status and Tally ledger assignments/);
  assert.equal((mapping.match(/<th scope="col"/g) || []).length, 6);
  assert.match(mapping, /aria-label=\{`Choose a Tally ledger for \$\{head\.headCode\} \$\{head\.punjabiName\}`\}/);
  assert.match(mapping, /aria-label=\{`Confirm Tally mapping for \$\{head\.headCode\} \$\{head\.punjabiName\}`\}/);
  assert.match(mapping, /aria-label=\{`Generate a Tally ledger for missing budget head \$\{head\.headCode\} \$\{head\.punjabiName\}`\}/);
});

test('P07 preserves existing Tally mapping persistence and bulk confirmation handlers', () => {
  assert.match(mapping, /const handleUpdateHeadMapping = \(headCode: string, tallyLedgerName: string, group\?: string\)/);
  assert.match(mapping, /const handleConfirmAllAvailable = \(\)/);
  assert.match(mapping, /saveTallyAccountMappings\(newMappings\)/);
  assert.match(mapping, /onClick=\{handleConfirmAllAvailable\}/);
  assert.match(mapping, /onValueChange=\{\(val\) => \{/);
});
