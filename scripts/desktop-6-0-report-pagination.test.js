const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dialog = fs.readFileSync(path.join(__dirname, '../src/app/dashboard/reports/universal-report-viewer-dialog.tsx'), 'utf8');

test('Report pagination exposes a named navigation landmark and announced page state', () => {
  assert.match(dialog, /<nav aria-label=\{`\$\{report\.title\} report pages`\}/);
  assert.match(dialog, /aria-live="polite" aria-atomic="true"[^>]*>\{activePage \+ 1\} of \{pageCount\}/);
  for (const label of ['First report page', 'Previous report page', 'Next report page', 'Last report page']) {
    assert.ok(dialog.includes(`aria-label="${label}"`), `missing accessible label: ${label}`);
  }
});

test('Report pagination retains the existing bounded page transitions', () => {
  assert.match(dialog, /disabled=\{!activePage\} onClick=\{\(\) => setPage\(0\)\}/);
  assert.match(dialog, /disabled=\{!activePage\} onClick=\{\(\) => setPage\(activePage - 1\)\}/);
  assert.match(dialog, /disabled=\{activePage === pageCount - 1\} onClick=\{\(\) => setPage\(activePage \+ 1\)\}/);
  assert.match(dialog, /disabled=\{activePage === pageCount - 1\} onClick=\{\(\) => setPage\(pageCount - 1\)\}/);
});
