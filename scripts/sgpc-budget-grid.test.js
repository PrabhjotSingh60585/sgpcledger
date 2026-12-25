const test = require('node:test');
const assert = require('node:assert/strict');

const {
  SGPC_GRID_CATEGORIES,
  SGPC_GRID_HEADS,
  SGPC_GRID_SUBHEADS,
  SGPC_GRID_NUMERIC_KEYS,
  computeSgpcGridReport,
  computeGroupSummary,
  addCustomHead,
  removeCustomHead,
  addCustomSubhead,
  removeCustomSubhead,
  createBlankSgpcBudgetGrid,
  getSgpcGridYearLabels,
  getSubheadsByCategorySortedForPrint,
  getHeadsByCategory,
} = require('../src/lib/sgpc-budget-grid-schema.ts');

test('exact SGPC Budget hierarchy: 3 categories, 28 heads, 77 subheads', () => {
  assert.equal(SGPC_GRID_CATEGORIES.length, 3);
  assert.equal(SGPC_GRID_HEADS.length, 28);
  assert.equal(SGPC_GRID_SUBHEADS.length, 77);

  assert.equal(getHeadsByCategory('INCOME').length, 5);
  assert.equal(getHeadsByCategory('PL').length, 4);
  assert.equal(getHeadsByCategory('EXPENSE').length, 19);

  const incSubs = getSubheadsByCategorySortedForPrint('INCOME');
  const plSubs = getSubheadsByCategorySortedForPrint('PL');
  const expSubs = getSubheadsByCategorySortedForPrint('EXPENSE');
  assert.equal(incSubs.length, 12);
  assert.equal(plSubs.length, 4);
  assert.equal(expSubs.length, 61);

  // Every printSNo must be contiguous 1..N within its category
  assert.deepEqual(incSubs.map((s) => s.printSNo), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.deepEqual(plSubs.map((s) => s.printSNo), Array.from({ length: 4 }, (_, i) => i + 1));
  assert.deepEqual(expSubs.map((s) => s.printSNo), Array.from({ length: 61 }, (_, i) => i + 1));

  // Every subhead must reference a valid head in the same category
  const headMap = new Map(SGPC_GRID_HEADS.map((h) => [h.id, h]));
  for (const sub of SGPC_GRID_SUBHEADS) {
    const head = headMap.get(sub.headId);
    assert.ok(head, `Missing head ${sub.headId} for subhead ${sub.id}`);
    assert.equal(head.category, sub.category);
  }
});

test('year labels match budget.sgpcaccounts.com convention dynamically', () => {
  const l2026 = getSgpcGridYearLabels(2026);
  assert.equal(l2026.y1, '2023-24');
  assert.equal(l2026.y2, '2024-25');
  assert.equal(l2026.prevQ4, '2025-26 (Q4)');
  assert.equal(l2026.y3, '2025-26');
  assert.equal(l2026.currentFY, '2026-27');
  assert.equal(l2026.demandFY, '2027-28');
  assert.equal(l2026.reportTitleFY, '2027-2028');
});

test('blank grid starts cleanly at zero and balances across all 11 numeric columns', () => {
  const blank = createBlankSgpcBudgetGrid(2026);
  const rep = computeSgpcGridReport(blank.entries);
  assert.equal(rep.isBalancedAllColumns, true);
  for (const key of SGPC_GRID_NUMERIC_KEYS) {
    assert.equal(rep.incomeGrandTotal[key], 0);
    assert.equal(rep.expenseGrandTotal[key], 0);
  }
});

test('exact balancing formulas match live FY 2026-27 Institute 89 totals & fix Head FY Total bug', () => {
  const grid = createBlankSgpcBudgetGrid(2026);

  // Representative aggregate entries matching live PrintBudgetReport totals exactly
  grid.entries.INC_01 = {
    y1: 7285966,
    y2: 8505824,
    prevQ4: 0,
    y3: 11420910,
    q1: 3864219,
    q2: 3652666,
    q3: 950005,
    q4: 4406527,
    approved: 13709000,
    demandNext: 15917800,
  };
  grid.entries.PL_04 = {
    y1: 0,
    y2: 0,
    prevQ4: 0,
    y3: 1961047,
    q1: 0,
    q2: 171567,
    q3: 0,
    q4: 0,
    approved: 0,
    demandNext: 0,
  };
  grid.entries.EXP_01 = {
    y1: 6477446,
    y2: 6771860,
    prevQ4: 0,
    y3: 11030281,
    q1: 1574207,
    q2: 4023837,
    q3: 0,
    q4: 2538300,
    approved: 13709000,
    demandNext: 15917800,
  };

  const rep = computeSgpcGridReport(grid.entries);
  assert.equal(rep.isBalancedAllColumns, true);

  // Exact Q2 deficit & after-P/L deficit check
  assert.equal(rep.deficit.q2, 371171);
  assert.equal(rep.deficitAfterPL.q2, 199604);
  assert.equal(rep.incomeGrandTotal.q2, 4023837);
  assert.equal(rep.expenseGrandTotal.q2, 4023837);

  // Exact 2025-26 surplus & grand total
  assert.equal(rep.surplus.y3, 2351676);
  assert.equal(rep.incomeGrandTotal.y3, 13381957);
  assert.equal(rep.expenseGrandTotal.y3, 13381957);

  // Exact Q1+Q2+Q3 rollup
  assert.equal(rep.incomeTotal.q123, 8466890);
  assert.equal(rep.plTotal.q123, 171567);
  assert.equal(rep.expenseTotal.q123, 5598044);
  assert.equal(rep.surplus.q123, 3040413);
  assert.equal(rep.incomeGrandTotal.q123, 8638457);

  // Exact 2026-27 Total & fixed head-level FY Total (never 0 like live site bug)
  assert.equal(rep.incomeTotal.fyTotal, 12873417);
  assert.equal(rep.expenseTotal.fyTotal, 8136344);
  assert.equal(rep.surplus.fyTotal, 4908640);
  assert.equal(rep.incomeGrandTotal.fyTotal, 13044984);
  assert.equal(rep.headTotals.INC_H1.fyTotal, 12873417);
  assert.equal(rep.headTotals.PL_H4.fyTotal, 171567);
  assert.equal(rep.headTotals.EXP_H1.fyTotal, 8136344);

  // Approved & Demand balance cleanly with 0 surplus/deficit
  assert.equal(rep.surplus.approved, 0);
  assert.equal(rep.deficit.approved, 0);
  assert.equal(rep.incomeGrandTotal.approved, 13709000);
  assert.equal(rep.surplus.demandNext, 0);
  assert.equal(rep.deficit.demandNext, 0);
  assert.equal(rep.incomeGrandTotal.demandNext, 15917800);
});

test('custom heads & subheads add/remove cleanly, protect built-ins, and compute Group Summary', () => {
  let state = createBlankSgpcBudgetGrid(2026);
  // Built-ins must never be deleted
  assert.equal(removeCustomHead(state, 'EXP_H1').customHeads, undefined);
  assert.equal(removeCustomSubhead(state, 'EXP_01').customSubheads, undefined);

  const addedHead = addCustomHead(state, {
    category: 'EXPENSE',
    titlePa: 'ਸੋਲਰ ਪੈਨਲ ਖਰਚ',
    titleEn: 'Solar Panel Maintenance',
  });
  state = addedHead.state;
  assert.equal(state.customHeads.length, 1);
  assert.equal(addedHead.head.isCustom, true);

  const addedSub = addCustomSubhead(state, {
    headId: addedHead.head.id,
    namePa: 'ਸੋਲਰ ਬੈਟਰੀ ਮੁਰੰਮਤ',
    nameEn: 'Solar Battery Repair',
  });
  state = addedSub.state;
  state.entries[addedSub.subhead.id] = {
    y1: 0,
    y2: 0,
    prevQ4: 0,
    y3: 50000,
    q1: 25000,
    q2: 25000,
    q3: 0,
    q4: 50000,
    approved: 120000,
    demandNext: 110000,
  };
  state.entries.INC_01 = {
    y1: 0,
    y2: 0,
    prevQ4: 0,
    y3: 80000,
    q1: 40000,
    q2: 40000,
    q3: 0,
    q4: 40000,
    approved: 150000,
    demandNext: 150000,
  };

  const rep = computeSgpcGridReport(state.entries, state.customHeads, state.customSubheads);
  assert.equal(rep.isBalancedAllColumns, true);
  assert.equal(rep.headTotals[addedHead.head.id].fyTotal, 100000);
  assert.equal(rep.expenseTotal.fyTotal, 100000);
  assert.equal(rep.incomeTotal.fyTotal, 120000);
  assert.equal(rep.surplus.fyTotal, 20000);

  const groups = computeGroupSummary(rep, state.customHeads, state.customSubheads);
  const expGroup = groups.find((g) => g.category.id === 'EXPENSE');
  const solarRow = expGroup.rows.find((r) => r.head.id === addedHead.head.id);
  assert.ok(solarRow);
  assert.equal(solarRow.subheadCount, 1);
  assert.equal(solarRow.sharePercent, 100);
  assert.equal(solarRow.varianceApproved, 20000);
  assert.equal(Math.round(solarRow.growthPercent), 10);

  // Removing custom head cleans up its custom subhead & entries
  const afterRemove = removeCustomHead(state, addedHead.head.id);
  assert.equal(afterRemove.customHeads.length, 0);
  assert.equal(afterRemove.customSubheads.length, 0);
  assert.equal(afterRemove.entries[addedSub.subhead.id], undefined);
});
