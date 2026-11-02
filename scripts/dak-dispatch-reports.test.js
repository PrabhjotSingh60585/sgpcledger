const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('Dak & Dispatch Redesign and Report Centre Additions Verification', async (t) => {
  const dispatchClientCode = fs.readFileSync(path.resolve(__dirname, '../src/app/dashboard/dispatch/dispatch-client.tsx'), 'utf8');
  const dispatchPageCode = fs.readFileSync(path.resolve(__dirname, '../src/app/dashboard/dispatch/page.tsx'), 'utf8');
  const reportsPageCode = fs.readFileSync(path.resolve(__dirname, '../src/app/dashboard/reports/page.tsx'), 'utf8');
  const budgetStorageCode = fs.readFileSync(path.resolve(__dirname, '../src/lib/budget-storage.ts'), 'utf8');

  await t.test('1. Dak & Dispatch removed duplicate features from communication hub', () => {
    assert.ok(!dispatchClientCode.includes("import { SurveysClient }"), 'Must not import SurveysClient');
    assert.ok(!dispatchClientCode.includes("import { FeedbackGrievanceClient }"), 'Must not import FeedbackGrievanceClient');
    assert.ok(!dispatchClientCode.includes("value=\"surveys\""), 'Must not contain surveys tab');
    assert.ok(!dispatchClientCode.includes("value=\"feedback\""), 'Must not contain feedback tab');
    assert.ok(!dispatchClientCode.includes("value=\"sms\""), 'Must not contain sms tab');
    assert.ok(!dispatchClientCode.includes("value=\"my-requests\""), 'Must not contain my-requests tab');
  });

  await t.test('2. Dak & Dispatch contains dedicated official registry tabs', () => {
    assert.ok(dispatchClientCode.includes("value=\"inbox\""), 'Must have Inward Dak (inbox) tab');
    assert.ok(dispatchClientCode.includes("value=\"register\""), 'Must have Outward Dispatch (register) tab');
    assert.ok(dispatchClientCode.includes("value=\"diary_register\""), 'Must have Dak Diary Register tab');
    assert.ok(dispatchClientCode.includes("value=\"editor\""), 'Must have Letter Wizard tab');
    assert.ok(dispatchClientCode.includes("value=\"letterheads\""), 'Must have Letterheads tab');
    assert.ok(dispatchClientCode.includes("value=\"resolutions\""), 'Must have Circulars/Resolutions tab');
    assert.ok(dispatchClientCode.includes("UploadReceiptDialog"), 'Must integrate Inward Dak receipt upload dialog');
    assert.ok(dispatchClientCode.includes("CreateOutwardDispatchDialog"), 'Must integrate Outward dispatch dialog');
  });

  await t.test('3. Dedicated /dashboard/dispatch route renders DispatchClient directly', () => {
    assert.ok(dispatchPageCode.includes("<DispatchClient"), 'Route must render DispatchClient directly');
    assert.ok(!dispatchPageCode.includes("<CommunicationHub"), 'Route must not wrap CommunicationHub');
  });

  await t.test('4. Report Centre includes comprehensive new institutional reports', () => {
    assert.ok(reportsPageCode.includes("Bank Reconciliation Statement (BRS)"), 'Must include BRS report');
    assert.ok(reportsPageCode.includes("Inward & Outward Dak Diary Register"), 'Must include Dak Diary Register report');
    assert.ok(reportsPageCode.includes("SGPC Comparative Budget Proforma (੬੧ ਮੱਦਾਂ)"), 'Must include SGPC Budget Proforma');
    assert.ok(reportsPageCode.includes("Permission Orders & Staff Duty Rosters"), 'Must include Duty Rosters report');
    assert.ok(reportsPageCode.includes("Student Admissions & Enrollment Matrix"), 'Must include Admissions report');
    assert.ok(reportsPageCode.includes("Fixed Assets Registry & Depreciation Schedule"), 'Must include Fixed Assets report');
    assert.ok(reportsPageCode.includes("Central Warehouse Stock Movement & GRN Ledger"), 'Must include Stock Movement report');
    assert.ok(reportsPageCode.includes("Transport Route & Bus Fee Register"), 'Must include Transport register');
    assert.ok(reportsPageCode.includes("Fee Concession & Scholarship Audit"), 'Must include Concession audit');
    assert.ok(reportsPageCode.includes("Tally ERP & Ledger Sync Report"), 'Must include Tally sync report');
  });

  await t.test('5. Gurmukhi auto-heal rules cover official Punjabi proforma spellings', () => {
    assert.ok(budgetStorageCode.includes("[/[ਵਵੱ]ੰਡੀ ਸਹਾਇਤਾ/g, 'ਵਿੱਤੀ ਸਹਾਇਤਾ']"), 'Auto-heal must fix ਵੰਡੀ ਸਹਾਇਤਾ');
    assert.ok(budgetStorageCode.includes("[/ਯੂਨੀਫਾਰਮੋ/g, 'ਸ਼੍ਰੋਮਣੀ']"), 'Auto-heal must fix ਯੂਨੀਫਾਰਮੋ');
    assert.ok(budgetStorageCode.includes("[/ਪ੍ਰਵਾਨਗਿਤ/g, 'ਪ੍ਰਵਾਨਿਤ']"), 'Auto-heal must fix ਪ੍ਰਵਾਨਗਿਤ');
    assert.ok(budgetStorageCode.includes("normalizeBudgetDocument(SEED_SGPC_BUDGET)"), 'getLocalBudgets must normalize seeded/cached budgets');
  });
});
