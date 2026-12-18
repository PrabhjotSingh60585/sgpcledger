const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

require.extensions['.ts'] = function (module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      skipLibCheck: true,
    },
  });
  module._compile(outputText, filename);
};

// Simple @/ alias resolver for node --test
const Module = require('node:module');
const origResolve = Module._resolveFilename;
const ROOT = path.resolve(__dirname, '..');
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const mapped = path.join(ROOT, 'src', request.slice(2));
    return origResolve.call(this, mapped, parent, isMain, options);
  }
  return origResolve.call(this, request, parent, isMain, options);
};

const {
  ADMIN_ITG_REGISTER_CATALOG,
  assertAdminItgMutationAllowed,
  buildAdminInventoryGovernanceSummary,
  buildAdminTransportGovernanceSummary,
  buildAdminGrantGovernanceSummary,
} = require('../src/lib/admin-itg-governance-engine.ts');

const { proposeStoreItemMatches } = require('../src/lib/store-inventory.ts');
const { validateGrnLines, groupStockByUnit, computeClosingStockBalance } = require('../src/lib/inventory/inventory-v3-engine.ts');
const { calculateExactGrantBalances } = require('../src/lib/grant-financial-engine.ts');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('ITG01-ITG03: Institution scope, missing data distinct from zero, and ALL-scope mutation guard', () => {
  const branches = [
    { id: 'br-1', name: 'Institution 1' },
    { id: 'br-2', name: 'Institution 2' },
  ];
  const inv = buildAdminInventoryGovernanceSummary({ branches, storeItems: [], selectedBranchId: 'ALL' });
  assert.equal(inv.expectedCount, 2);
  assert.equal(inv.reportingCount, 0);
  assert.equal(inv.rows[0].readinessStatus, 'Unknown/Incomplete');
  assert.equal(inv.rows[1].readinessStatus, 'Unknown/Incomplete');

  const allGuard = assertAdminItgMutationAllowed({ selectedBranchId: 'ALL', amount: 1000 });
  assert.equal(allGuard.allowed, false);

  const unauthGuard = assertAdminItgMutationAllowed({
    selectedBranchId: 'br-2',
    authorizedBranchIds: ['br-1'],
    amount: 1000,
  });
  assert.equal(unauthGuard.allowed, false);
});

test('ITG04-ITG14: Inventory mixed units, GRN partial/over-receipt, fuzzy proposal non-auto-confirm, and 18 registers', () => {
  assert.equal(ADMIN_ITG_REGISTER_CATALOG.inventory.length, 18);

  const grouped = groupStockByUnit([
    { quantity: 10, unit: 'Litre' },
    { quantity: 5, unit: 'Kg' },
    { quantity: 15, unit: 'Litre' },
  ]);
  assert.equal(grouped.length, 2);
  assert.equal(grouped.find((g) => g.unit === 'Litre').totalQuantity, 25);
  assert.equal(grouped.find((g) => g.unit === 'Kg').totalQuantity, 5);

  const grnOk = validateGrnLines([
    { itemName: 'Paper Ream', orderedQty: 10, previouslyAcceptedQty: 2, receivedQty: 6, acceptedQty: 5, damagedQty: 1 },
  ]);
  assert.equal(grnOk.valid, true);
  assert.equal(grnOk.totalAccepted, 5);

  const grnOver = validateGrnLines([
    { itemName: 'Paper Ream', orderedQty: 10, previouslyAcceptedQty: 8, receivedQty: 5, acceptedQty: 4, damagedQty: 0 },
  ]);
  assert.equal(grnOver.valid, false);

  const closing = computeClosingStockBalance({ opening: 10, receipts: 5, issues: 3, returns: 1, adjustments: -1 });
  assert.equal(closing.valid, true);
  assert.equal(closing.closing, 12);

  const proposals = proposeStoreItemMatches(
    [{ id: 'st-1', name: 'A4 Printing Paper Ream', unit: 'Ream', quantity: 10 }],
    'A4 Printing Paper'
  );
  assert.equal(proposals.length, 1);
  assert.equal(proposals[0].matchType, 'fuzzy_proposal');
  assert.equal(proposals[0].autoConfirmable, false);
});

test('ITG15-ITG24: Transport actual receipts vs demand, N/A on zero denominator, all-vehicle closing, and 13 registers', () => {
  assert.equal(ADMIN_ITG_REGISTER_CATALOG.transport.length, 13);

  const branches = [{ id: 'br-t1', name: 'Transport School' }];
  const summary = buildAdminTransportGovernanceSummary({
    branches,
    vehicles: [
      { id: 'v-1', branchId: 'br-t1', status: 'Active', closingStatus: 'Closed' },
      { id: 'v-2', branchId: 'br-t1', status: 'Active', closingStatus: 'Open' },
    ],
    students: [
      { id: 's-1', branchId: 'br-t1', transportEnrolled: true, transportFee: 1000 },
      { id: 's-2', branchId: 'br-t1', transportEnrolled: false, transportFee: 1000 },
    ],
    receipts: [
      { id: 'r-1', branchId: 'br-t1', feeHead: 'Transport Fee', amount: 1000, status: 'Paid' },
      { id: 'r-2', branchId: 'br-t1', feeHead: 'Transport Fee', amount: 500, status: 'Cancelled' },
    ],
    logbooks: [
      { id: 'l-1', branchId: 'br-t1', openingOdometer: 1000, closingOdometer: 1200, status: 'Open' },
    ],
    vehicleDocuments: [],
  });

  const row = summary.rows[0];
  assert.equal(row.allocatedStudents, 1);
  assert.equal(row.actualFeeReceived, 1000);
  assert.equal(row.netFeeDemand, 1000);
  assert.equal(row.collectionRatePercent, 100);
  assert.equal(row.allVehiclesClosed, false);
  assert.equal(row.unclosedLogbooksCount, 1);

  const zeroDenom = buildAdminTransportGovernanceSummary({
    branches,
    vehicles: [{ id: 'v-1', branchId: 'br-t1', status: 'Active' }],
  });
  assert.equal(zeroDenom.rows[0].collectionRatePercent, null);
  assert.equal(zeroDenom.rows[0].costPerKm, null);
});

test('ITG25-ITG33: Grant canonical matching, missing bank verification excluded, and synthetic 10L/6L/2L/1L acceptance', () => {
  const grant = {
    id: 'g-syn-1',
    branchId: 'br-g1',
    name: 'Science Lab Grant',
    type: 'Grant',
    sanctionedAmount: 1000000,
  };
  const advances = [
    {
      id: 'adv-verified',
      grantId: 'g-syn-1',
      amount: 600000,
      approvedAmount: 600000,
      status: 'Approved',
      bankVerificationStatus: 'Verified',
      isGrantAdvance: true,
    },
    {
      id: 'adv-missing-verify',
      grantId: 'g-syn-1',
      amount: 200000,
      approvedAmount: 200000,
      status: 'Approved',
      // missing bankVerificationStatus MUST NOT count as verified cash
      isGrantAdvance: true,
    },
  ];
  const pos = [
    { id: 'po-linked', grantId: 'g-syn-1', status: 'Approved', purchaseDetails: { totalBillAmount: 200000 } },
    { id: 'po-commit', grantId: 'g-syn-1', status: 'Approved', purchaseDetails: { totalBillAmount: 100000 } },
  ];
  const expenses = [
    { id: 'exp-1', grantId: 'g-syn-1', purchaseOrderId: 'po-linked', amount: 200000, billStatus: 'Passed Bill', paymentMode: 'Bank', status: 'Approved' },
  ];

  const breakdown = calculateExactGrantBalances(grant, [], expenses, pos, advances, [], []);
  assert.equal(breakdown.receivedAmount, 600000);
  assert.equal(breakdown.pendingVerificationReceipts, 200000);
  assert.equal(breakdown.actualExpenditure, 200000);
  assert.equal(breakdown.committedAmount, 100000);
  assert.equal(breakdown.unspentCashBalance, 400000);
  assert.equal(breakdown.availableUncommittedBalance, 300000);

  const adminGrantSummary = buildAdminGrantGovernanceSummary({
    branches: [{ id: 'br-g1', name: 'Grant School' }],
    grants: [grant],
    advances,
    purchaseOrders: pos,
    expenses: [
      ...expenses,
      // Name-only legacy record without canonical ID must go to legacy review, not certified total
      { id: 'exp-legacy', description: 'Science Lab Grant legacy item', amount: 50000, status: 'Approved' },
    ],
  });

  const gRow = adminGrantSummary.rows[0];
  assert.equal(gRow.verifiedReceivedAmount, 600000);
  assert.equal(gRow.postedEligibleUtilization, 200000);
  assert.equal(gRow.legacyUnresolvedCount, 1);
  assert.equal(gRow.legacyUnresolvedAmount, 50000);
});

test('ITG34-ITG42: Approval threshold >= 5000, self-approval block, 49-institution scale, and Admin UI wiring', () => {
  const highVal = assertAdminItgMutationAllowed({
    selectedBranchId: 'br-1',
    actorUid: 'u-admin',
    requesterUid: 'u-branch',
    amount: 5000,
  });
  assert.equal(highVal.allowed, true);
  assert.equal(highVal.requiresSecretaryStage, true);

  const selfApprove = assertAdminItgMutationAllowed({
    selectedBranchId: 'br-1',
    actorUid: 'u-same',
    requesterUid: 'u-same',
    amount: 1000,
  });
  assert.equal(selfApprove.allowed, false);

  // 49-institution synthetic scale check
  const branches49 = Array.from({ length: 49 }, (_, i) => ({ id: `br-${i + 1}`, name: `SGPC School ${i + 1}` }));
  const scaleInv = buildAdminInventoryGovernanceSummary({ branches: branches49 });
  const scaleTrp = buildAdminTransportGovernanceSummary({ branches: branches49 });
  const scaleGrant = buildAdminGrantGovernanceSummary({ branches: branches49 });
  assert.equal(scaleInv.expectedCount, 49);
  assert.equal(scaleTrp.expectedCount, 49);
  assert.equal(scaleGrant.expectedCount, 49);

  // UI & Navigation checks (No Academics slide in Admin)
  const { ADMIN_SLIDES, getAdminSlide } = require('../src/lib/admin-slides.ts');
  const controlCentre = readRepoFile('src/components/dashboard/admin-itg-control-centres.tsx');
  const approvalsHub = readRepoFile('src/components/dashboard/admin-multi-branch-approvals.tsx');

  assert.equal(ADMIN_SLIDES.some(slide => /academics|examinations/i.test(slide.href)), false);
  assert.equal(getAdminSlide('/dashboard/grant').titleEn, 'Grant Control Centre');
  assert.match(controlCentre, /portal === 'auditor' \? <AdminItgControlCentres fixedDomain initialDomain=\{domain\} \/> : children/);
  for (const [route, domain] of [['inventory', 'inventory'], ['fleet', 'transport']]) {
    const slide = getAdminSlide('/dashboard/' + route);
    assert.equal(slide.group, 'Assets & Operations');
    assert.equal(slide.source, 'AdminItgControlCentres');
    assert.ok(readRepoFile('src/app/dashboard/' + route + '/page.tsx').includes('<AssetPortal domain="' + domain + '">'));
    const targets = slide.tabs.filter(tab => tab.href?.includes('register='));
    assert.ok(targets.length > 0);
    for (const target of targets) {
      const url = new URL(target.href, 'https://ledger.invalid');
      assert.equal(url.pathname, slide.href);
      assert.equal(url.searchParams.get('tab'), 'registers');
      const id = url.searchParams.get('register');
      assert.ok(ADMIN_ITG_REGISTER_CATALOG[domain].some(register => register.id === id));
      assert.ok(controlCentre.includes("case '" + id + "':"), id + ' must resolve to a source');
    }
  }
  assert.equal(approvalsHub.includes("'Inventory'"), true);
  assert.equal(approvalsHub.includes("'Transport'"), true);
  assert.equal(approvalsHub.includes("'Grant'"), true);
});
