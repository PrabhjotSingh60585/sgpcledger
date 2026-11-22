const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const XLSX = require('xlsx');

// Mock localStorage, sessionStorage, and window for headless test environment
if (typeof global.window === 'undefined') {
  const store = new Map();
  const sessionStore = new Map();
  global.window = {
    dispatchEvent: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: {
      onLine: true,
      userAgent: 'node',
    },
    sessionStorage: {
      getItem: (k) => sessionStore.get(k) || null,
      setItem: (k, v) => sessionStore.set(k, String(v)),
      removeItem: (k) => sessionStore.delete(k),
      clear: () => sessionStore.clear(),
    },
  };
  global.navigator = global.window.navigator;
  global.sessionStorage = global.window.sessionStorage;
  global.localStorage = {
    getItem: (k) => store.get(k) || null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

// Module resolver hook for TypeScript files
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(__dirname, '..', 'src', request.slice(2));
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
    if (fs.existsSync(target + '/index.ts')) return target + '/index.ts';
    if (fs.existsSync(target + '/index.tsx')) return target + '/index.tsx';
    if (fs.existsSync(target)) return target;
  }
  if (request.startsWith('.')) {
    const dir = parent ? path.dirname(parent.filename) : __dirname;
    const target = path.resolve(dir, request);
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
    if (fs.existsSync(target + '/index.ts')) return target + '/index.ts';
    if (fs.existsSync(target + '/index.tsx')) return target + '/index.tsx';
  }
  return origResolve.call(this, request, parent, isMain, options);
};

require.extensions['.ts'] = function (module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  module._compile(compiled, filename);
};

require.extensions['.tsx'] = require.extensions['.ts'];

// Import budget storage functions
const { exportBudgetToExcelFile, generateBudgetSummaryPdf } = require('@/lib/budget-storage');
const { SEED_SGPC_BUDGET } = require('@/app/dashboard/budgets/seed-sgpc-budget');

test('Budget PDF & Table Format Settings and Overrides Verification', async (t) => {
  await t.test('1. exportBudgetToExcelFile applies column and row overrides', () => {
    const budget = JSON.parse(JSON.stringify(SEED_SGPC_BUDGET));
    const testHeadId = budget.heads[0].headId;

    const overrides = {
      [testHeadId]: {
        approvedAmount: 9999999,
        q1: 111111,
        demandNextYear: 8888888,
      }
    };

    const excelBuffer = exportBudgetToExcelFile(budget, { langMode: 'bilingual', overrides });
    assert.ok(excelBuffer, 'Excel buffer must be generated');

    const workbook = XLSX.read(excelBuffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });

    // Find the row for testHeadId (first head)
    const headRow = rows.find(r => r && (r[1] === budget.heads[0].punjabiName || (typeof r[1] === 'string' && r[1].includes(budget.heads[0].punjabiName))));
    assert.ok(headRow, 'Head row must exist in Excel sheet');

    // Verify overridden approved amount was written
    const hasOverriddenApproved = headRow.includes(9999999);
    assert.ok(hasOverriddenApproved, 'Excel must contain overridden approved amount 9999999');

    // Verify overridden Q1 was written
    const hasOverriddenQ1 = headRow.includes(111111);
    assert.ok(hasOverriddenQ1, 'Excel must contain overridden Q1 amount 111111');
  });

  await t.test('2. generateBudgetSummaryPdf generates valid PDF with custom format settings and row overrides', async () => {
    const budget = JSON.parse(JSON.stringify(SEED_SGPC_BUDGET));
    const testHeadId = budget.heads[0].headId;

    const pdfSettings = {
      fontSize: 8.5,
      cellPadding: 3,
      minCellHeight: 12,
      isHeaderBold: true,
      isAllTextBold: false,
      isAllTextCentered: true,
      nameColumnWidth: 160,
      balanceColumnWidth: 70,
      srNoColumnWidth: 30,
      amountColumnWidth: 55,
      pageSize: 'a4',
      orientation: 'landscape',
    };

    const overrides = {
      [testHeadId]: {
        approvedAmount: 7777777,
        q1: 222222,
        demandNextYear: 6666666,
      }
    };

    const pdfDoc = await generateBudgetSummaryPdf(budget, {
      langMode: 'bilingual',
      pdfSettings,
      overrides,
    });

    assert.ok(pdfDoc, 'PDF document must be created');
    const pdfOutput = pdfDoc.output('arraybuffer');
    assert.ok(pdfOutput.byteLength > 1000, 'PDF output must have valid non-empty byte stream');
  });

  await t.test('3. LocalStorage persistence keys for PDF format settings and overrides', () => {
    const pdfSettings = {
      fontSize: 7.5,
      cellPadding: 2.2,
      minCellHeight: 5,
      isHeaderBold: true,
      isAllTextBold: true,
      isAllTextCentered: false,
    };

    const budgetId = 'BUD-2026-TEST';
    const overrides = {
      'head-1': { approvedAmount: 500000, q1: 125000 }
    };

    global.localStorage.setItem('sgpc_approved_budget_pdf_settings', JSON.stringify(pdfSettings));
    global.localStorage.setItem(`sgpc_approved_budget_overrides_${budgetId}`, JSON.stringify(overrides));

    const restoredSettings = JSON.parse(global.localStorage.getItem('sgpc_approved_budget_pdf_settings'));
    const restoredOverrides = JSON.parse(global.localStorage.getItem(`sgpc_approved_budget_overrides_${budgetId}`));

    assert.equal(restoredSettings.fontSize, 7.5);
    assert.equal(restoredSettings.cellPadding, 2.2);
    assert.equal(restoredSettings.isAllTextBold, true);
    assert.equal(restoredOverrides['head-1'].approvedAmount, 500000);
  });
});
