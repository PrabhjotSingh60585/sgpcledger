const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const component = fs.readFileSync(path.join(root, 'src/components/accounting/acc5/three-way-reconciliation-5.tsx'), 'utf8');

test('P05 reconciliation inspector separates overview and source records accessibly', () => {
  assert.match(component, /<Tabs defaultValue="overview"/);
  assert.match(component, /<TabsTrigger value="overview">Overview<\/TabsTrigger>/);
  assert.match(component, /<TabsTrigger value="sources">Source records \(\{inspectedSources\.length\}\)<\/TabsTrigger>/);
  assert.match(component, /aria-label="Reconciliation overview"/);
  assert.match(component, /inspectingRecon\.tallyAmount/);
  assert.match(component, /inspectingRecon\.erpAmount/);
  assert.match(component, /inspectingRecon\.bankAmount/);
});

test('P05 inspector continues to show only resolved read-only records from loaded authorized collections', () => {
  assert.match(component, /inspectingRecon\.sourceIds\.tally\.flatMap/);
  assert.match(component, /inspectingRecon\.sourceIds\.erp\.flatMap/);
  assert.match(component, /inspectingRecon\.sourceIds\.bank\.flatMap/);
  assert.match(component, /currently loaded authorized data/);
  assert.match(component, /does not recalculate or change the result/);
  assert.doesNotMatch(component, /onSubmit=|\.update\(|\.set\(/);
});
