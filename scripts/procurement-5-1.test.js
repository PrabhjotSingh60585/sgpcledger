const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTsModule(relPath) {
  const fullPath = path.join(__dirname, '..', relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const smie = loadTsModule('src/lib/procurement/market-intelligence-engine.ts');
const fw = loadTsModule('src/lib/procurement/purchase-price-firewall.ts');

test('1. SMIE extracts product specs and computes median benchmark from >= 3 offers', () => {
  const spec = smie.parseProductSpecifications('A4 Copier Paper 75 GSM 500 Sheets Ream');
  assert.equal(spec.gsm, 75);
  assert.equal(spec.packCount, 500);
  assert.equal(spec.unit, 'Ream');
  assert.equal(spec.category, 'stationery');

  const res = smie.computeMarketBenchmark(spec, [
    { id: '1', sourceName: 'A', sellerName: 'S1', rawUnitPrice: 255, normalizedUnitPrice: 255, availability: 'In Stock', retrievedAt: '', matchedSpecs: '75 GSM', isCredible: true },
    { id: '2', sourceName: 'B', sellerName: 'S2', rawUnitPrice: 265, normalizedUnitPrice: 265, availability: 'In Stock', retrievedAt: '', matchedSpecs: '75 GSM', isCredible: true },
    { id: '3', sourceName: 'C', sellerName: 'S3', rawUnitPrice: 280, normalizedUnitPrice: 280, availability: 'In Stock', retrievedAt: '', matchedSpecs: '75 GSM', isCredible: true },
  ]);
  assert.equal(res.status, 'Verified');
  assert.equal(res.medianBenchmarkPrice, 265);
});

test('2. Purchase Price Firewall blocks > 20% overpricing and flags suspiciously low rates', () => {
  const blocked = fw.evaluatePurchasePriceFirewall({
    proposedUnitRate: 340,
    benchmarkUnitRate: 265,
    quantity: 100,
    category: 'stationery',
  });
  assert.equal(blocked.riskLevel, 'Critical');
  assert.equal(blocked.blocked, true);
  assert.equal(blocked.potentialExcessExpenditure, 7500);

  const low = fw.evaluatePurchasePriceFirewall({
    proposedUnitRate: 150,
    benchmarkUnitRate: 265,
    quantity: 10,
    category: 'stationery',
  });
  assert.equal(low.riskLevel, 'Suspiciously Low');
  assert.equal(low.requiresAuditorClearance, true);
});

test('3. 3-Way Match blocks payment on quantity mismatch', () => {
  const m = fw.evaluateThreeWayMatch({
    poQty: 100,
    poAmount: 26500,
    grnQty: 95,
    grnAmount: 25175,
    invoiceQty: 100,
    invoiceAmount: 26500,
  });
  assert.equal(m.matched, false);
  assert.equal(m.paymentBlocked, true);
  assert.equal(m.discrepancyAmount, 1325);
});

test('4. Procurement Risk Scanner detects split POs and duplicate invoices', () => {
  const alerts = fw.scanProcurementRisks({
    orders: [
      { id: 'PO-1', vendorId: 'V-1', amount: 9000, date: '2026-11-01' },
      { id: 'PO-2', vendorId: 'V-1', amount: 9000, date: '2026-11-02' },
      { id: 'PO-3', vendorId: 'V-1', amount: 9000, date: '2026-11-03' },
    ],
    bills: [
      { id: 'B-1', billNumber: 'INV-101', vendorId: 'V-1', amount: 9000 },
      { id: 'B-2', billNumber: 'INV-101', vendorId: 'V-1', amount: 9000 },
    ],
  });
  assert.equal(alerts.length, 2);
  assert.ok(alerts.some((a) => a.type === 'Split Purchase Order'));
  assert.ok(alerts.some((a) => a.type === 'Duplicate Invoice'));
});
