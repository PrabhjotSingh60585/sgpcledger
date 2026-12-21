import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStockMovementIdempotencyKey,
  validateStockMovementIntegrity,
  canDeleteStore,
  evaluateThreeWayMatch,
  computeInventoryValuation,
  classifyProcurementDestination,
} from '../src/lib/inventory-lifecycle-engine.ts';
import { parseLocalAssistantIntent } from '../src/lib/ai/floating-assistant-commands.ts';

test('duplicate stock movement, negative stock, and cross-branch mutations are blocked', () => {
  const base = {
    branchId: 'BR-01',
    storeId: 'ST-01',
    itemId: 'ITM-01',
    sourceType: 'grn',
    sourceId: 'GRN-100',
    direction: 'in',
    quantity: 10,
    unitCost: 50,
    movementDate: '2026-12-21',
    itemBranchId: 'BR-01',
    storeBranchId: 'BR-01',
  };
  const key = buildStockMovementIdempotencyKey(base);
  const ok = validateStockMovementIntegrity(base, { currentBalance: 5, existingMovementKeys: new Set() });
  assert.equal(ok.valid, true);
  assert.equal(ok.projectedBalance, 15);

  const dup = validateStockMovementIntegrity(base, { currentBalance: 15, existingMovementKeys: new Set([key]) });
  assert.equal(dup.valid, false);
  assert.match(dup.error, /Duplicate/);

  const cross = validateStockMovementIntegrity({ ...base, itemBranchId: 'BR-02' }, { currentBalance: 5, existingMovementKeys: new Set() });
  assert.equal(cross.valid, false);
  assert.match(cross.error, /Cross-branch/);

  const neg = validateStockMovementIntegrity({ ...base, sourceId: 'ISS-1', direction: 'out', quantity: 20 }, { currentBalance: 5, existingMovementKeys: new Set() });
  assert.equal(neg.valid, false);
  assert.match(neg.error, /Insufficient stock/);
});

test('canDeleteStore blocks deletion when positive stock or ledger history exists', () => {
  assert.equal(canDeleteStore({ storeId: 'S1', itemsWithPositiveQty: 2, linkedLedgerEntries: 0 }).allowed, false);
  assert.equal(canDeleteStore({ storeId: 'S1', itemsWithPositiveQty: 0, linkedLedgerEntries: 5 }).allowed, false);
  assert.equal(canDeleteStore({ storeId: 'S1', itemsWithPositiveQty: 0, linkedLedgerEntries: 0 }).allowed, true);
});

test('evaluateThreeWayMatch prevents raw PO stock entry and catches short/rate discrepancies', () => {
  const unverified = evaluateThreeWayMatch({
    poNumber: 'PO-1', poQty: 10, poUnitRate: 100, grnVerified: false, grnReceivedQty: 10, grnAcceptedQty: 10,
  });
  assert.equal(unverified.stockPostingAllowed, false);

  const matched = evaluateThreeWayMatch({
    poNumber: 'PO-1', poQty: 10, poUnitRate: 100, grnVerified: true, grnReceivedQty: 10, grnAcceptedQty: 10, invoiceQty: 10, invoiceUnitRate: 100,
  });
  assert.equal(matched.matched, true);
  assert.equal(matched.postableQty, 10);

  const mismatch = evaluateThreeWayMatch({
    poNumber: 'PO-1', poQty: 10, poUnitRate: 100, grnVerified: true, grnReceivedQty: 8, grnAcceptedQty: 7, grnRejectedQty: 1, invoiceQty: 8, invoiceUnitRate: 120,
  });
  assert.equal(mismatch.matched, false);
  assert.equal(mismatch.shortQty, 2);
  assert.equal(mismatch.rateVariancePct, 20);
  assert.equal(mismatch.postableQty, 7);
});

test('FIFO and Weighted Average valuation calculate accurate historical cost', () => {
  const moves = [
    { date: '2026-04-01', direction: 'in', quantity: 10, unitCost: 100 },
    { date: '2026-04-05', direction: 'in', quantity: 10, unitCost: 200 },
    { date: '2026-04-10', direction: 'out', quantity: 12 },
  ];
  const fifo = computeInventoryValuation(moves, 'fifo');
  assert.equal(fifo.closingQty, 8);
  assert.equal(fifo.closingValue, 1600);
  assert.equal(fifo.cogs, 1400);

  const wavg = computeInventoryValuation(moves, 'weighted_average');
  assert.equal(wavg.closingQty, 8);
  assert.equal(wavg.closingValue, 1200);
  assert.equal(wavg.cogs, 1800);
});

test('fixed assets and consumable stock remain separated, and AI Inventory commands route properly', () => {
  assert.equal(classifyProcurementDestination({ unitCost: 25000 }), 'fixed_asset_register');
  assert.equal(classifyProcurementDestination({ unitCost: 500 }), 'consumable_stock_register');
  assert.equal(classifyProcurementDestination({ itemType: 'consumable', unitCost: 50000 }), 'consumable_stock_register');

  assert.equal(parseLocalAssistantIntent('Show low stock items', 'branch')?.route, '/dashboard/inventory?tab=pending');
  assert.equal(parseLocalAssistantIntent('Find pending GRNs', 'branch')?.route, '/dashboard/inventory?tab=pending');
  assert.equal(parseLocalAssistantIntent('Find unverified assets', 'admin')?.route, '/dashboard/inventory?tab=fixed_assets');
  assert.equal(parseLocalAssistantIntent('Generate stock valuation report', 'admin')?.route, '/dashboard/inventory?tab=valuation');
});
