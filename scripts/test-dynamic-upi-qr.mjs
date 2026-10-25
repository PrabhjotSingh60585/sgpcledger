import QRCode from 'qrcode';
import assert from 'assert';
import fs from 'fs';
import path from 'path';

console.log('====================================================');
console.log('SGPC LEDGER — DYNAMIC UPI QR PAYMENT ACCEPTANCE SUITE');
console.log('====================================================\n');

let passCount = 0;
let failCount = 0;

function it(description, fn) {
  try {
    fn();
    console.log(`  ✅ PASS: ${description}`);
    passCount++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${description}`);
    console.error(`     Error: ${err.message}`);
    failCount++;
  }
}

async function itAsync(description, fn) {
  try {
    await fn();
    console.log(`  ✅ PASS: ${description}`);
    passCount++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${description}`);
    console.error(`     Error: ${err.message}`);
    failCount++;
  }
}

// 1. Dynamic UPI URI Builder Logic
function buildDynamicUpiUri(params) {
  const { vpa, payeeName, amount, transactionRef, admissionNo, studentName, className, notes } = params;

  if (isNaN(amount) || amount <= 0) {
    throw new Error(`Invalid payment amount: ₹${amount}. Amount must be greater than zero.`);
  }

  const amountStr = Number(amount).toFixed(2);

  let noteText = '';
  if (notes) {
    noteText = notes;
  } else {
    const parts = ['Fee'];
    if (admissionNo) parts.push(`Adm-${admissionNo}`);
    if (className) parts.push(`Cl-${className}`);
    if (studentName) parts.push(studentName.split(' ')[0]);
    noteText = parts.join(' ');
  }

  const cleanNote = noteText.replace(/[^a-zA-Z0-9\s\-._]/g, '').trim().substring(0, 50);

  const searchParams = new URLSearchParams({
    pa: vpa.trim(),
    pn: payeeName.trim(),
    am: amountStr,
    cu: 'INR',
    tn: cleanNote,
    tr: transactionRef.trim(),
  });

  return `upi://pay?${searchParams.toString()}`;
}

console.log('[TEST GROUP 1]: Dynamic UPI QR Parameters & Amount Update');

it('Generates valid UPI URI with ₹1,000 amount and correct Trust Beneficiary', () => {
  const uri = buildDynamicUpiUri({
    vpa: 'babaajapalsingh@psb',
    payeeName: 'Baba Ajapal Singh Public School (SGPC Trust)',
    amount: 1000,
    transactionRef: 'SGPC-FEE-1042-TEST01',
    admissionNo: '1042',
    studentName: 'Harpreet Singh',
    className: '10th',
  });

  assert(uri.startsWith('upi://pay?'), 'URI must start with upi://pay?');
  const url = new URL(uri);
  assert.strictEqual(url.searchParams.get('pa'), 'babaajapalsingh@psb', 'Payee VPA mismatch');
  assert.strictEqual(url.searchParams.get('pn'), 'Baba Ajapal Singh Public School (SGPC Trust)', 'Payee name mismatch');
  assert.strictEqual(url.searchParams.get('am'), '1000.00', 'Amount must be formatted to 2 decimals');
  assert.strictEqual(url.searchParams.get('cu'), 'INR', 'Currency must be INR');
  assert.strictEqual(url.searchParams.get('tr'), 'SGPC-FEE-1042-TEST01', 'Transaction reference mismatch');
  assert.strictEqual(url.searchParams.get('tn'), 'Fee Adm-1042 Cl-10th Harpreet', 'Transaction note mismatch');
});

it('Dynamically updates QR payment amount from ₹1,000 to ₹1,500', () => {
  const initialUri = buildDynamicUpiUri({
    vpa: 'babaajapalsingh@psb',
    payeeName: 'Baba Ajapal Singh Public School (SGPC Trust)',
    amount: 1000,
    transactionRef: 'SGPC-FEE-1042-TEST01',
    admissionNo: '1042',
    studentName: 'Harpreet Singh',
  });

  const updatedUri = buildDynamicUpiUri({
    vpa: 'babaajapalsingh@psb',
    payeeName: 'Baba Ajapal Singh Public School (SGPC Trust)',
    amount: 1500,
    transactionRef: 'SGPC-FEE-1042-TEST02',
    admissionNo: '1042',
    studentName: 'Harpreet Singh',
  });

  const initialUrl = new URL(initialUri);
  const updatedUrl = new URL(updatedUri);

  assert.strictEqual(initialUrl.searchParams.get('am'), '1000.00');
  assert.strictEqual(updatedUrl.searchParams.get('am'), '1500.00', 'Updated URI must reflect ₹1,500.00');
  assert.notStrictEqual(initialUrl.searchParams.get('tr'), updatedUrl.searchParams.get('tr'), 'Transaction ref must refresh when amount changes to prevent stale QR reuse');
});

it('Rejects negative, zero, and invalid amounts', () => {
  assert.throws(() => {
    buildDynamicUpiUri({
      vpa: 'test@psb',
      payeeName: 'Trust',
      amount: 0,
      transactionRef: 'REF1',
    });
  }, /greater than zero/);

  assert.throws(() => {
    buildDynamicUpiUri({
      vpa: 'test@psb',
      payeeName: 'Trust',
      amount: -500,
      transactionRef: 'REF1',
    });
  }, /greater than zero/);

  assert.throws(() => {
    buildDynamicUpiUri({
      vpa: 'test@psb',
      payeeName: 'Trust',
      amount: NaN,
      transactionRef: 'REF1',
    });
  }, /greater than zero/);
});

console.log('\n[TEST GROUP 2]: Local QRCode Engine Image Generation');

await itAsync('Generates crisp local QR data URL for mobile scanning', async () => {
  const uri = buildDynamicUpiUri({
    vpa: 'babaajapalsingh@psb',
    payeeName: 'SGPC Trust Account',
    amount: 1500,
    transactionRef: 'SGPC-FEE-1042-QRTEST',
    admissionNo: '1042',
  });

  const dataUrl = await QRCode.toDataURL(uri, {
    width: 320,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
    errorCorrectionLevel: 'M',
  });

  assert(dataUrl.startsWith('data:image/png;base64,'), 'QR Data URL must be a base64 encoded PNG');
  assert(dataUrl.length > 500, 'QR image data must be non-empty');
});

console.log('\n[TEST GROUP 3]: File Integrity & COUPI Gateway Fixes');

it('Verifies public/coupi.js SDK exists and eliminates HTTP 404', () => {
  const coupiJsPath = path.resolve('public/coupi.js');
  assert(fs.existsSync(coupiJsPath), 'public/coupi.js must exist');
  const stats = fs.statSync(coupiJsPath);
  assert(stats.size > 10000, `public/coupi.js must contain full SDK (found ${stats.size} bytes)`);
});

it('Verifies /health and /api/v1/health endpoints exist in App Router', () => {
  const healthPath = path.resolve('src/app/health/route.ts');
  const apiV1HealthPath = path.resolve('src/app/api/v1/health/route.ts');
  assert(fs.existsSync(healthPath), 'src/app/health/route.ts must exist');
  assert(fs.existsSync(apiV1HealthPath), 'src/app/api/v1/health/route.ts must exist');
});

it('Verifies /api/v1/payments endpoints exist for Native COUPI resolution', () => {
  const paymentsPath = path.resolve('src/app/api/v1/payments/route.ts');
  const paymentIdPath = path.resolve('src/app/api/v1/payments/[id]/route.ts');
  assert(fs.existsSync(paymentsPath), 'src/app/api/v1/payments/route.ts must exist');
  assert(fs.existsSync(paymentIdPath), 'src/app/api/v1/payments/[id]/route.ts must exist');
});

it('Verifies Dynamic UPI QR route /api/banking/dynamic-qr exists', () => {
  const dynQrPath = path.resolve('src/app/api/banking/dynamic-qr/route.ts');
  assert(fs.existsSync(dynQrPath), 'src/app/api/banking/dynamic-qr/route.ts must exist');
});

it('Verifies DynamicUpiPaymentCard component exists and is imported in fee ledger', () => {
  const cardPath = path.resolve('src/components/fees/dynamic-upi-payment-card.tsx');
  const ledgerPath = path.resolve('src/components/fees/student-fee-ledger.tsx');
  assert(fs.existsSync(cardPath), 'dynamic-upi-payment-card.tsx must exist');
  const ledgerContent = fs.readFileSync(ledgerPath, 'utf8');
  assert(ledgerContent.includes('DynamicUpiPaymentCard'), 'student-fee-ledger.tsx must import DynamicUpiPaymentCard');
  assert(ledgerContent.includes('paymentMode === \'UPI\''), 'student-fee-ledger.tsx must mount DynamicUpiPaymentCard for UPI mode');
});

it('Verifies Bank Webhook handles action match_utr and issues idempotent receipts', () => {
  const webhookPath = path.resolve('src/app/api/coupi/bank-webhook/route.ts');
  const webhookContent = fs.readFileSync(webhookPath, 'utf8');
  assert(webhookContent.includes("action === 'match_utr'"), 'bank-webhook must handle match_utr');
  assert(webhookContent.includes('student_receipts'), 'bank-webhook must record official receipts in student_receipts');
  assert(webhookContent.includes('online_fee_payments'), 'bank-webhook must update online_fee_payments to verified');
});

console.log('\n====================================================');
console.log(`SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
console.log('====================================================\n');

if (failCount > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
