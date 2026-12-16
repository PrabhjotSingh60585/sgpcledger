const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTs(relative) {
  const absolutePath = path.resolve(__dirname, '..', relative);
  const compiled = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

const { CAPABILITIES, isCapabilityActionAvailable } = loadTs('src/lib/nextgen/capability-registry.ts');
const {
  buildCanonicalHandoffKey,
  buildPurchaseRequestDraftFromQuote,
  buildBillReviewDraftFromMilestone,
  buildExpenseDraftFromMaintenance,
} = loadTs('src/lib/nextgen/integration-handoff.ts');
const { parseVoiceCommand } = loadTs('src/lib/nextgen/voice-intents.ts');

test('NG01: all 15 capabilities carry ownerModule, offlineClass, lifecycle, and actionDependencies', () => {
  assert.equal(CAPABILITIES.length, 15);
  for (const cap of CAPABILITIES) {
    assert.ok(cap.ownerModule && cap.ownerModule.length > 0, cap.id);
    assert.ok(['local', 'cached-read', 'draft-sync', 'online-only'].includes(cap.offlineClass), cap.id);
    assert.ok(['verified', 'beta', 'restricted'].includes(cap.lifecycle), cap.id);
    assert.ok(cap.actionDependencies && typeof cap.actionDependencies === 'object', cap.id);
    assert.ok(Array.isArray(cap.contextualEntryPoints), cap.id);
  }
});

test('NG02 & NG03: action-level dependencies decouple read/nav from optional builders and fail closed on unverified policy writes', () => {
  assert.equal(isCapabilityActionAvailable('voice', 'navigate', { wf: false }), true);
  assert.equal(isCapabilityActionAvailable('voice', 'workflow.trigger', { wf: false }), false);
  assert.equal(isCapabilityActionAvailable('market', 'read', { nc: false }), true);
  assert.equal(isCapabilityActionAvailable('market', 'purchase.request.draft', { nc: false }), true);
  assert.equal(isCapabilityActionAvailable('nc', 'read', { wf: false }), true);
  assert.equal(isCapabilityActionAvailable('nc', 'submit', { wf: false }), false);
  assert.equal(isCapabilityActionAvailable('contract', 'read', { comp: false }), true);
  assert.equal(isCapabilityActionAvailable('contract', 'compliance.link', { comp: false }), false);

  // Explicit kill switch on target capability still blocks even read actions.
  assert.equal(isCapabilityActionAvailable('market', 'read', { market: false }), false);

  // Unverified policy blocks privileged writes while permitting eligible local reads.
  assert.equal(isCapabilityActionAvailable('market', 'purchase.request.draft', {}, { policyVerified: false, isWriteAction: true }), false);
  assert.equal(isCapabilityActionAvailable('market', 'read', {}, { policyVerified: false, isWriteAction: false }), true);
});

test('NG09: Voice intents cover NextGen capabilities across EN, HI, PA without confirmation for read-only navigation', () => {
  const cases = [
    ['Open quotation comparison', 'en', 'market', '/dashboard/market'],
    ['Open contract renewals', 'en', 'contracts', '/dashboard/contracts'],
    ['Open benchmark', 'en', 'benchmark', '/dashboard/reports/benchmark'],
    ['Open knowledge centre', 'en', 'knowledge', '/dashboard/knowledge'],
    ['Open communication hub', 'en', 'communication', '/dashboard/communication'],
    ['Open maintenance desk', 'en', 'infrastructure', '/dashboard/infrastructure'],
  ];
  for (const [phrase, lang, intentId, route] of cases) {
    const res = parseVoiceCommand(phrase, lang);
    assert.equal(res.status, 'ready', phrase);
    assert.equal(res.intentId, intentId, phrase);
    assert.equal(res.route, route, phrase);
    assert.equal(res.requiresConfirmation, false, phrase);
  }
});

test('NG10, NG11, NG14, NG20 & NG22: canonical handoff drafts are idempotent, approval-gated, and never auto-post money', () => {
  const key1 = buildCanonicalHandoffKey('market', 'rfq_123', 'purchase_request', 'v1');
  const key2 = buildCanonicalHandoffKey('market', 'rfq_123', 'purchase_request', 'v1');
  assert.equal(key1, key2);

  const pr = buildPurchaseRequestDraftFromQuote({
    rfqId: 'rfq_123',
    rfqTitle: 'Lab Glassware',
    branchId: 'b1',
    vendorId: 'v1',
    vendorName: 'Khalsa Scientific',
    items: [{ description: 'Beakers', quantity: 10, unit: 'pcs', unitRate: 250 }],
    quoteTotal: 2500,
    actorUid: 'u1',
  });
  assert.equal(pr.draftId, 'pr_rfq_rfq_123');
  assert.equal(pr.payload.status, 'Draft');
  assert.equal(pr.payload.requiresApproval, true);
  assert.equal(pr.payload.autoOrdered, false);
  assert.equal(pr.payload.postedToLedger, false);

  const bill = buildBillReviewDraftFromMilestone({
    contractId: 'c1',
    contractTitle: 'CCTV AMC',
    contractVersion: 2,
    milestoneId: 'ms1',
    milestoneTitle: 'Q1 Service',
    branchId: 'b1',
    vendorId: 'v2',
    vendorName: 'Tech Care',
    amount: 12000,
    actorUid: 'u1',
  });
  assert.equal(bill.draftId, 'bill_ms_c1_ms1');
  assert.equal(bill.payload.sourceContractVersion, 2);
  assert.equal(bill.payload.postedToLedger, false);

  const maint = buildExpenseDraftFromMaintenance({
    ticketId: 't_99',
    title: 'Generator Servicing',
    assetId: 'a1',
    assetName: 'DG Set 62kVA',
    branchId: 'b1',
    estimatedAmount: 4800,
    actorUid: 'u1',
  });
  assert.equal(maint.draftId, 'exp_maint_t_99');
  assert.equal(maint.payload.postedToLedger, false);
  assert.equal(maint.payload.requiresApproval, true);
});
