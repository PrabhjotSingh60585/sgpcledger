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

const guard = loadTsModule('src/lib/inventory-transaction-guard.ts');
const v3 = loadTsModule('src/lib/inventory/inventory-v3-engine.ts');
const regs = loadTsModule('src/lib/inventory/inventory-register-service.ts');

test('1. Inventory Transaction Guard fails closed on empty registries and validates maintenance challans', () => {
  assert.throws(
    () =>
      guard.validateInventoryTransactionLink(
        { sourceType: 'purchase_order', sourceId: 'PO-1', sourceRef: 'PO-1' },
        { purchaseOrders: [] }
      ),
    /not found/i
  );

  assert.throws(
    () =>
      guard.validateInventoryTransactionLink(
        { sourceType: 'maintenance_challan', sourceId: 'CH-1', sourceRef: 'CH-1' },
        { maintenanceChallans: [] }
      ),
    /Maintenance Challan/i
  );
});

test('2. Mixed-unit stock grouping keeps units separate', () => {
  const grouped = v3.groupStockByUnit([
    { quantity: 10, unit: 'Kg' },
    { quantity: 5, unit: 'Kg' },
    { quantity: 20, unit: 'Pcs' },
  ]);
  assert.equal(grouped.length, 2);
  assert.equal(grouped.find((g) => g.unit === 'Kg').totalQuantity, 15);
  assert.equal(grouped.find((g) => g.unit === 'Pcs').totalQuantity, 20);
});

test('3. GRN validation blocks over-receipt and negative stock balance', () => {
  const grnFail = v3.validateGrnLines([
    { itemName: 'Desks', orderedQty: 20, previouslyAcceptedQty: 15, receivedQty: 10, acceptedQty: 8, damagedQty: 0 },
  ]);
  assert.equal(grnFail.valid, false);

  const negStock = v3.computeClosingStockBalance({
    opening: 10,
    receipts: 5,
    issues: 20,
    returns: 0,
    adjustments: 0,
  });
  assert.equal(negStock.valid, false);
});

test('4. Period-based depreciation, reorder point, and 18 registers', () => {
  const dep = v3.calculatePeriodDepreciationSchedule({
    method: 'straight_line',
    acquisitionCost: 100000,
    residualValue: 10000,
    usefulLifeYears: 5,
    startFinancialYearStart: 2026,
  });
  assert.equal(dep.schedule.length, 5);
  assert.equal(dep.schedule[0].financialYear, '2026-27');
  assert.equal(dep.schedule[0].depreciationAmount, 18000);
  assert.equal(dep.netBookValue, 10000);

  const reorder = v3.calculateReorderPoint({
    averageDailyConsumption: 5,
    leadTimeDays: 7,
    safetyStock: 15,
    currentAvailableStock: 30,
  });
  assert.equal(reorder.reorderPoint, 50);
  assert.equal(reorder.reorderRequired, true);

  assert.equal(regs.INVENTORY_18_REGISTERS.length, 18);
});
