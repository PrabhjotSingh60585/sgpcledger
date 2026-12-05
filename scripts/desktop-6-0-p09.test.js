const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const grid = fs.readFileSync(path.join(__dirname, '../src/app/dashboard/budgets/budget-builder-grid.tsx'), 'utf8');

test('P09 budget allocation matrix names its table and describes its financial columns', () => {
  assert.match(grid, /<Table aria-label=\{`Budget head matrix for \$\{budget\.budgetHead\}, FY \$\{budget\.financialYear\}`\}/);
  assert.match(grid, /<TableCaption className="sr-only">Budget head matrix for \{budget\.budgetHead\}, financial year \{budget\.financialYear\}\./);
  assert.match(grid, /Columns include historical values, quarterly allocations, calculated totals, proposed and approved amounts, and demand\./);
});

test('P09 budget matrix column headers remain explicitly associated with their columns', () => {
  const matrixStart = grid.indexOf('<Table aria-label={`Budget head matrix');
  const matrixEnd = grid.indexOf('<TableBody className="divide-y', matrixStart);
  assert.ok(matrixStart >= 0 && matrixEnd > matrixStart, 'budget matrix markup found');
  const headerMarkup = grid.slice(matrixStart, matrixEnd);
  assert.equal((headerMarkup.match(/<TableHead\b/g) || []).length, (headerMarkup.match(/<TableHead\b[^>]*scope="col"/g) || []).length);
});

test('P09 accessibility refinement preserves spreadsheet handlers and protected read-only checks', () => {
  assert.match(grid, /onChange=\{e => handleCellChange\(h\.headId, colKey, e\.target\.value\)\}/);
  assert.match(grid, /onKeyDown=\{e => handleSpreadsheetKeyDown\(e, displayedHeads, rowIndex, colKey\)\}/);
  assert.match(grid, /isReadOnly \|\| rowLocked \|\| isColumnLocked\(colKey\)/);
  assert.match(grid, /const fyTotal = q1q2q3 \+ q4/);
});
