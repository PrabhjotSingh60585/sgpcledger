const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const ts = require('typescript');
const Module = require('module');

// TypeScript loader for CommonJS test runner
if (!require.extensions['.ts']) {
  require.extensions['.ts'] = function (module, filename) {
    const source = fs.readFileSync(filename, 'utf8');
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    });
    module._compile(compiled.outputText, filename);
  };
}

const originalResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const candidate = path.resolve(process.cwd(), 'src', request.slice(2));
    for (const ext of ['', '.ts', '.tsx', '.js', '.jsx']) {
      if (fs.existsSync(candidate + ext)) {
        return candidate + ext;
      }
    }
  }
  return originalResolveFilename.call(this, request, parent, isMain, options);
};

const { safeFormatDate, safeParseDate } = require('../src/lib/safe-date.ts');

test('1. safeFormatDate handles valid ISO dates, Date instances, and timestamps', () => {
  assert.equal(safeFormatDate('2026-11-01', 'dd MMM yyyy'), '01 Nov 2026');
  assert.equal(safeFormatDate('2026-11-01T10:00:00Z', 'dd MMM'), '01 Nov');
  assert.equal(safeFormatDate(new Date(2026, 10, 1), 'yyyy-MM-dd'), '2026-11-01');
  assert.equal(safeFormatDate({ seconds: 1761993600, nanoseconds: 0 }, 'yyyy'), '2025');
});

test('2. safeFormatDate never throws RangeError on invalid time values', () => {
  // All these inputs would throw RangeError: Invalid time value in raw date-fns format(new Date(...))
  assert.equal(safeFormatDate(null, 'dd MMM'), 'N/A');
  assert.equal(safeFormatDate(undefined, 'dd MMM'), 'N/A');
  assert.equal(safeFormatDate('', 'dd MMM'), 'N/A');
  assert.equal(safeFormatDate('   ', 'dd MMM'), 'N/A');
  assert.equal(safeFormatDate('invalid-time-value', 'dd MMM'), 'N/A');
  assert.equal(safeFormatDate('null', 'dd MMM'), 'N/A');
  assert.equal(safeFormatDate('undefined', 'dd MMM'), 'N/A');
  assert.equal(safeFormatDate({}, 'dd MMM'), 'N/A');
  assert.equal(safeFormatDate(new Date('invalid'), 'dd MMM'), 'N/A');
  assert.equal(safeFormatDate(NaN, 'dd MMM'), 'N/A');
  assert.equal(safeFormatDate('', 'dd MMM', ''), '');
});

test('3. safeParseDate returns valid Date or null', () => {
  assert.notEqual(safeParseDate('2026-11-01'), null);
  assert.equal(safeParseDate('invalid-string'), null);
  assert.equal(safeParseDate(null), null);
  assert.equal(safeParseDate(undefined), null);
  assert.equal(safeParseDate(''), null);
  assert.notEqual(safeParseDate({ seconds: 1761993600 }), null);
});

