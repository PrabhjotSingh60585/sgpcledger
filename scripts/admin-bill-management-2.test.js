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

const {
  resolveThresholdEvaluationAmount,
  requiresFullExecutiveApproval,
  requiresCompetitiveQuotations,
  resolveCanonicalPayableAmount,
  validatePoSettlementInput,
} = loadTs('src/lib/bill-management-controls.ts');

test('BM-T04 & BM-T05: >= ₹5,000 approval boundary uses max(estimated, gross invoice) so underestimated POs cannot bypass full chain', () => {
  assert.equal(requiresFullExecutiveApproval(4999.99), false);
  assert.equal(requiresFullExecutiveApproval(5000), true);
  assert.equal(requiresFullExecutiveApproval(5000.01), true);

  // Estimate was ₹4,500, actual final invoice is ₹5,200 -> requires full chain
  const evaluated = resolveThresholdEvaluationAmount({
    items: [{ estimatedAmount: 4500 }],
    branchTaxDetails: { totalBillAmount: 5200 },
  });
  assert.equal(evaluated, 5200);
  assert.equal(requiresFullExecutiveApproval(evaluated), true);
});

test('BM-T06: > ₹25,000 competitive quotation boundary', () => {
  assert.equal(requiresCompetitiveQuotations(25000), false);
  assert.equal(requiresCompetitiveQuotations(25000.01), true);
});

test('BM-T22, BM-T23, BM-T24 & BM-T25: canonical payable amount and settlement validation reject fallback branch/accounts and mark cheques Issued', () => {
  assert.equal(
    resolveCanonicalPayableAmount({
      branchTaxDetails: { netPayableAmount: 11800, totalBillAmount: 12000 },
      purchaseDetails: { items: [{ quantity: 10, rate: 1000 }] },
    }),
    11800
  );
  assert.equal(
    resolveCanonicalPayableAmount({
      branchTaxDetails: { netPayableAmount: 0, totalBillAmount: 0 },
    }),
    0
  );

  assert.equal(validatePoSettlementInput({ branchId: 'main', mode: 'Bank', bankAccountId: 'b1', transactionRef: 'UTR1', payableAmount: 1000 }).ok, false);
  assert.equal(validatePoSettlementInput({ branchId: 'b1', mode: 'Bank', bankAccountId: '', transactionRef: 'UTR1', payableAmount: 1000 }).ok, false);
  assert.equal(validatePoSettlementInput({ branchId: 'b1', mode: 'Cash', transactionRef: 'REF1', payableAmount: 0 }).ok, false);

  const chequeCheck = validatePoSettlementInput({ branchId: 'b1', mode: 'Cheque', bankAccountId: 'b1', transactionRef: 'CHQ-101', payableAmount: 5000 });
  assert.equal(chequeCheck.ok, true);
  assert.equal(chequeCheck.evidenceType, 'cheque_issued');
});

test('BM-T01, BM-T15 & BM-T26: RecordPaymentDialog settles before Paid, cheque never passes cheque_cleared on issue, and security key mismatch redacts answer', () => {
  const paySrc = fs.readFileSync(path.join(__dirname, '..', 'src/app/dashboard/bill-management/record-payment-dialog.tsx'), 'utf8');
  assert.doesNotMatch(paySrc, /evidenceType:\s*['"]cheque_cleared['"]/);
  assert.doesNotMatch(paySrc, /acc-1020/);
  assert.doesNotMatch(paySrc, /branchId:\s*po\.branchId\s*\|\|\s*'main'/);
  const settleIdx = paySrc.indexOf('executeVerifiedSettlement(');
  const paidIdx = paySrc.indexOf("status: 'Paid'");
  assert.ok(settleIdx > 0 && paidIdx > settleIdx, 'Verified settlement must execute BEFORE marking PO Paid');

  const dossierSrc = fs.readFileSync(path.join(__dirname, '..', 'src/app/dashboard/bill-management/branch-dossier-review-dialog.tsx'), 'utf8');
  assert.doesNotMatch(dossierSrc, /formatSecurityKey\(po\.physicalVerificationKey\)/);
});
