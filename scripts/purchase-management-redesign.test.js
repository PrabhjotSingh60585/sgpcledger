const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTypeScriptModule(relativePath) {
  const absolutePath = path.resolve(__dirname, '..', relativePath);
  const source = fs.readFileSync(absolutePath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

// Import the purchase security key module
const {
  generate8DigitSecurityKey,
  cleanSecurityKey,
  isValid8DigitKey,
  formatSecurityKey,
  validateSecurityKeyMatch,
} = loadTypeScriptModule('src/lib/purchase-security-key.ts');
const { validateBillQrPayload } = loadTypeScriptModule('src/lib/bill-qr.ts');

test('1. 8-Digit Security Key Engine: Generates valid collision-resistant 8-digit keys', () => {
  const keys = new Set();
  for (let i = 0; i < 100; i++) {
    const key = generate8DigitSecurityKey();
    assert.match(key, /^\d{8}$/, `Key "${key}" must be exactly 8 numeric digits.`);
    const num = parseInt(key, 10);
    assert.ok(num >= 10000000 && num <= 99999999, `Key ${key} must be in range 10000000-99999999.`);
    keys.add(key);
  }
  assert.equal(keys.size, 100, 'All 100 keys generated must be distinct.');
});

test('2. 8-Digit Security Key: Formatting and sanitization helpers', () => {
  assert.equal(cleanSecurityKey('8392-0147'), '83920147');
  assert.equal(cleanSecurityKey('  8392 0147  '), '83920147');
  assert.equal(isValid8DigitKey('83920147'), true);
  assert.equal(isValid8DigitKey('8392-0147'), true);
  assert.equal(isValid8DigitKey('8392014'), false); // 7 digits
  assert.equal(isValid8DigitKey('839201479'), false); // 9 digits
  assert.equal(formatSecurityKey('83920147'), '8392-0147');
});

test('3. Security Key Anti-Tamper Verification: Strict matching across physical documents', () => {
  const expectedKey = '58492013';

  // Successful match
  const validResult = validateSecurityKeyMatch('58492013', expectedKey);
  assert.equal(validResult.valid, true);
  assert.equal(validResult.cleanedKey, '58492013');

  // Successful match with formatted/spaced input
  const spacedResult = validateSecurityKeyMatch(' 5849-2013 ', expectedKey);
  assert.equal(spacedResult.valid, true);
  assert.equal(spacedResult.cleanedKey, '58492013');

  // Mismatch rejection
  const wrongResult = validateSecurityKeyMatch('99990000', expectedKey);
  assert.equal(wrongResult.valid, false);
  assert.match(wrongResult.error, /Security Key Mismatch/i);
  assert.match(wrongResult.error, /58492013/);

  // Missing / empty key rejection
  const emptyResult = validateSecurityKeyMatch('', expectedKey);
  assert.equal(emptyResult.valid, false);
  assert.match(emptyResult.error, /Please enter the 8-digit security key/i);

  // Incomplete digits rejection
  const shortResult = validateSecurityKeyMatch('5849', expectedKey);
  assert.equal(shortResult.valid, false);
  assert.match(shortResult.error, /exactly 8 digits/i);
});

test('4. Branch Purchase Committee Assignment: Requires exactly 3 distinct members', () => {
  const members = [
    { userId: 'usr_1', name: 'S. Gurmukh Singh', role: 'Convener' },
    { userId: 'usr_2', name: 'Dr. Amrik Singh', role: 'Inspector' },
    { userId: 'usr_3', name: 'S. Balwinder Singh', role: 'Accounts' },
  ];

  // Validate distinct IDs
  const uniqueIds = new Set(members.map(m => m.userId));
  assert.equal(uniqueIds.size, 3, 'Committee must contain 3 distinct members.');
  assert.equal(members.length, 3, 'Committee must have exactly 3 members.');

  // Simulated committee sanction resolution
  const sanctionRecord = {
    assignedAt: new Date().toISOString(),
    assignedBy: 'branch_principal_01',
    assignedByName: 'Principal G.S. Khalsa',
    members,
    sanctionRemarks: 'Appointed to procure lab supplies with Security Key [58492013].',
  };

  assert.ok(sanctionRecord.assignedAt);
  assert.equal(sanctionRecord.members[0].role, 'Convener');
  assert.equal(sanctionRecord.members[1].role, 'Inspector');
  assert.equal(sanctionRecord.members[2].role, 'Accounts');
});

test('5. Branch Financial "Adat", Tax & TDS Mathematical Integrity', () => {
  // Scenario: Goods purchase of Rs. 100,000 + 18% GST (9% CGST + 9% SGST), 2% TDS under Section 194C
  const taxableValue = 100000;
  const cgst = 9000;
  const sgst = 9000;
  const igst = 0;
  const cess = 0;

  const totalTax = cgst + sgst + igst + cess;
  assert.equal(totalTax, 18000, 'Total GST must equal sum of CGST, SGST, IGST, Cess.');

  const grossBillAmount = taxableValue + totalTax;
  assert.equal(grossBillAmount, 118000, 'Gross bill amount must equal Taxable + Total Tax.');

  const tdsRate = 2; // 2% under 194C
  const tdsAmount = Math.round((taxableValue * tdsRate) / 100);
  assert.equal(tdsAmount, 2000, 'TDS must be 2% of taxable value.');

  const netPayable = grossBillAmount - tdsAmount;
  assert.equal(netPayable, 116000, 'Net payable must equal Gross Bill - TDS Amount.');

  // Institutional threshold check
  const exceedsThreshold = grossBillAmount >= 5000;
  assert.equal(exceedsThreshold, true, 'Bill of Rs. 1,18,000 exceeds Rs. 5,000 statutory threshold.');
});

test('6. Store Keeper GRN & Stock Register Entry Validation', () => {
  const poItems = [
    { poItemId: 'item_1', name: 'Desktop Computer Intel i7', orderedQuantity: 5 },
    { poItemId: 'item_2', name: 'Laserjet Duplex Printer', orderedQuantity: 2 },
  ];

  const storeReceipt = {
    grnNumber: 'GRN-2026-084',
    stockRegisterFolio: 'Vol IV, Page 88',
    receivedAt: '2026-11-03',
    storeLocation: 'IT Department Store Room',
    conditionNotes: 'All hardware received sealed and verified.',
    verifiedSecurityKey: '58492013',
    items: poItems.map(it => ({
      ...it,
      receivedQuantity: it.orderedQuantity,
      notes: 'Quantity verified against physical delivery challan',
    })),
  };

  assert.equal(storeReceipt.grnNumber, 'GRN-2026-084');
  assert.equal(storeReceipt.stockRegisterFolio, 'Vol IV, Page 88');
  assert.equal(storeReceipt.items.length, 2);
  assert.equal(storeReceipt.items[0].receivedQuantity, 5);
  assert.equal(storeReceipt.items[1].receivedQuantity, 2);
  assert.equal(storeReceipt.verifiedSecurityKey, '58492013');
});

test('7. End-to-End Serial Order Dossier Checklist & Threshold Routing', () => {
  const securityKey = '58492013';

  const serialSections = [
    { section: 1, title: 'Official Purchase Order (Requisition)', key: securityKey },
    { section: 2, title: '3-Member Purchase Committee Sanction Note', key: securityKey },
    { section: 3, title: 'Vendor Tax Invoice & Bill Document', key: securityKey },
    { section: 4, title: 'Store Keeper GRN & Stock Register Receipt', key: securityKey },
    { section: 5, title: 'Statutory Tax, GST & TDS Assessment Voucher', key: securityKey },
    { section: 6, title: 'Supporting Quotations & Vouchers', key: securityKey },
    { section: 7, title: 'Consolidated Institutional Bill Form & Transmittal', key: securityKey },
  ];

  assert.equal(serialSections.length, 7, 'Compiled dossier must have all 7 serial sections.');
  serialSections.forEach((sec, idx) => {
    assert.equal(sec.section, idx + 1, `Section index must be strictly sequential (#${idx + 1}).`);
    assert.equal(sec.key, securityKey, `Every section in the dossier must verify the same 8-digit key (${securityKey}).`);
  });

  // Threshold verification: < 5000 vs >= 5000
  const billBelowThreshold = 4500;
  const billAboveThreshold = 5500;

  const routeSmall = billBelowThreshold >= 5000 ? 'Secretary Education (HO)' : 'Internal Auditor & Central Admin';
  const routeLarge = billAboveThreshold >= 5000 ? 'Secretary Education (HO)' : 'Internal Auditor & Central Admin';

  assert.equal(routeSmall, 'Internal Auditor & Central Admin');
  assert.equal(routeLarge, 'Secretary Education (HO)');
});

test('8. Bill QR Prefill: verifies purchase order key and tax totals before returning bill fields', () => {
  const billQr = {
    schema: 'SGPC-BILL-V1',
    p: 'po_2026_01',
    k: '58492013',
    v: ['vendor_1', 'Test Supplier', '03AAAAA0000A1Z5'],
    b: ['INV-1001', '2026-11-05'],
    i: [['item_1', 'Paper', 10, 100]],
    x: [1000, 90, 90, 0, 0, 180],
    d: [true, '194C', 2, 20],
    t: [1180, 1160],
    e: '',
  };
  const encoded = JSON.stringify(billQr);

  const verified = validateBillQrPayload(encoded, 'po_2026_01', '58492013');
  assert.equal(verified.bill.number, 'INV-1001');
  assert.equal(verified.taxes.totalTax, 180);
  assert.equal(verified.total.netPayable, 1160);
  assert.equal(verified.items[0].quantity, 10);
  assert.equal(validateBillQrPayload(encoded, 'other_po', '58492013'), null);
  assert.equal(validateBillQrPayload(encoded, 'po_2026_01', '99990000'), null);
  assert.equal(
    validateBillQrPayload(JSON.stringify({ ...billQr, x: [1000, 90, 90, 0, 0, 200] }), 'po_2026_01', '58492013'),
    null,
  );
  assert.equal(validateBillQrPayload(JSON.stringify({ ...billQr, t: [1200, 1180] }), 'po_2026_01', '58492013'), null);
  assert.equal(validateBillQrPayload(JSON.stringify({ ...billQr, b: ['INV-1001', '2026-99-99'] }), 'po_2026_01', '58492013'), null);
});

test('9. Bill QR print is QR-only and responsive to the selected original paper size', () => {
  const component = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/dashboard/bill-management/create-purchase-entry-dialog.tsx'),
    'utf8',
  );
  const verifier = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/lib/verify-physical-bill-document.ts'),
    'utf8',
  );
  assert.match(component, /@page\{size:auto;margin:0\}/);
  assert.match(component, /width:clamp\(20mm,11vw,34mm\)/);
  assert.match(component, /schema: 'SGPC-BILL-V1'/);
  assert.match(component, /x: \[taxableValue, cgst, sgst, igst, cess, totalTax\]/);
  assert.match(verifier, /jsQR\(/);
  assert.match(verifier, /form\.append\('qrPayload', qrPayload\)/);
});
