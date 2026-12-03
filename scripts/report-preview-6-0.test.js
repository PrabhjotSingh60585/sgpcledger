const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');
const test = require('node:test');
const XLSX = require('xlsx');
const { PDFDocument, StandardFonts, degrees } = require('pdf-lib');
const { createPreviewSheets, findPreviewCells, parsePreviewAddress, previewAxis, previewColumnName } = require('../src/components/system/spreadsheet-preview-data.ts');
const { labelPdfCopy } = require('../src/components/system/pdf-copy-label.ts');
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier === './spreadsheet-preview-data' ? `${specifier}.ts` : specifier, context);
  },
});
const { prepareSpreadsheetPrint } = require('../src/components/system/spreadsheet-preview-print.ts');
hooks.deregister();

function workbookFixture(rowCount) {
  const rows = Array.from({ length: rowCount }, (_, index) => [`Ledger ${index + 1}`, index === 1 ? -12.34 : 12.34]);
  rows.at(-1)[104] = 'ਆਖਰੀ ਰਿਕਾਰਡ';
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Ledger');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['ਆਖਰੀ ਰਿਕਾਰਡ']]), 'Reconciliation');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([]), 'Empty');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

for (const rowCount of [501, 10_000]) {
  test(`XLSX preview can reach and search all ${rowCount} rows, 105 columns and three worksheets`, () => {
    const workbook = XLSX.read(workbookFixture(rowCount), { type: 'buffer', dense: true });
    const sheets = createPreviewSheets(workbook, XLSX.utils);
    assert.deepEqual(sheets.map(({ name }) => name), ['Ledger', 'Reconciliation', 'Empty']);
    assert.equal(sheets[2].range, null);
    assert.deepEqual(sheets[0].range, { s: { r: 0, c: 0 }, e: { r: rowCount - 1, c: 104 } });
    const lastAddress = `${previewColumnName(104)}${rowCount}`;
    const point = parsePreviewAddress(lastAddress);
    assert.deepEqual(point, { r: rowCount - 1, c: 104 });
    assert.equal(sheets[0].readCell(point.r, 0), `Ledger ${rowCount}`);
    assert.equal(sheets[0].readCell(point.r, point.c), 'ਆਖਰੀ ਰਿਕਾਰਡ');
    assert.equal(sheets[0].readCell(1, 1), '-12.34');
    assert.deepEqual([...findPreviewCells(sheets, 'ਆਖਰੀ ਰਿਕਾਰਡ')].filter(Boolean), [
      { sheetIndex: 0, r: rowCount - 1, c: 104 }, { sheetIndex: 1, r: 0, c: 0 },
    ]);
    const visibleRows = previewAxis(rowCount * 28 - 560, 560, rowCount, 28);
    const visibleColumns = previewAxis(105 * 156 - 936, 936, 105, 156);
    assert.equal(visibleRows.at(-1), rowCount - 1);
    assert.equal(visibleColumns.at(-1), 104);
    assert.ok(visibleRows.length * visibleColumns.length < 250);
  });
}

test('Workbook print preparation reads past the viewport across worksheets and column groups', async () => {
  const workbook = XLSX.read(workbookFixture(501), { type: 'buffer', dense: true });
  const sheets = createPreviewSheets(workbook, XLSX.utils);
  const visibleText = new Set();
  const printPages = [];
  const textCanvas = {
    measureText: (text) => ({ width: text.length * 6 }),
    fillRect() {},
    strokeRect() {},
    fillText(text) { visibleText.add(text); },
  };
  const actualDocument = global.document;
  const actualWindow = global.window;
  global.window = { setTimeout };
  global.document = { createElement(tag) {
    if (tag === 'canvas') return { getContext: () => textCanvas, toBlob: (callback) => callback(new Blob()) };
    if (tag === 'img') return {
      set src(url) { this.url = url; queueMicrotask(() => this.onload?.()); },
      get src() { return this.url; },
    };
    return { append(image) { this.image = image; } };
  } };
  let progress = 0;
  try {
    await prepareSpreadsheetPrint(sheets, new AbortController().signal, { append: (page) => printPages.push(page) },
      (page) => { progress = page; });
    for (const expected of ['Ledger 501', 'DA', 'ਆਖਰੀ ਰਿਕਾਰਡ', 'Reconciliation', 'Empty worksheet']) {
      assert.ok(visibleText.has(expected), `print pages include ${expected}`);
    }
    assert.equal(printPages.length, progress);
    assert.ok(progress > 3);
  } finally {
    for (const page of printPages) URL.revokeObjectURL(page.image.src);
    global.document = actualDocument;
    global.window = actualWindow;
  }
});

test('Edited copies and extracts mark every actual PDF page and preserve source page data', async () => {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.setTitle('Ledger source');
  for (const [index, value] of ['Opening 1250.25', 'Closing 1100.95'].entries()) {
    const page = pdf.addPage([500, 600]);
    page.setCropBox(10, 25, 460, 550);
    if (index === 1) page.setRotation(degrees(90));
    page.drawText(value, { x: 40, y: 130, font });
  }
  const original = await pdf.save();
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  for (const label of ['Edited copy', 'Page extract']) {
    const stamped = await labelPdfCopy(original, label);
    assert.notDeepEqual(stamped, original);
    const reopened = await PDFDocument.load(stamped);
    assert.equal(reopened.getPageCount(), 2);
    assert.equal(reopened.getTitle(), `${label} - Ledger source`);
    assert.equal(reopened.getPage(1).getRotation().angle, 90);
    assert.deepEqual(reopened.getPage(1).getCropBox(), { x: 10, y: 25, width: 460, height: 550 });
    const loading = getDocument({ data: stamped.slice(), useSystemFonts: true });
    const readable = await loading.promise;
    try {
      for (const [index, expected] of ['Opening 1250.25', 'Closing 1100.95'].entries()) {
        const page = await readable.getPage(index + 1);
        const text = (await page.getTextContent()).items.map(({ str }) => str).join(' ');
        assert.ok(text.includes(expected));
        assert.ok(text.includes(`${label.toUpperCase()} - ORIGINAL VERIFICATION DOES NOT APPLY`));
      }
    } finally { await loading.destroy(); }
  }
  assert.equal((await PDFDocument.load(original)).getTitle(), 'Ledger source');
});
