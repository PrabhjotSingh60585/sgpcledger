import assert from 'assert';

console.log('Testing Live Next.js Endpoints on http://localhost:3000...\n');

const BASE_URL = 'http://localhost:3000';

async function runLiveTests() {
  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  ✅ PASS: ${name}`);
      passed++;
    } catch (e) {
      console.error(`  ❌ FAIL: ${name} -> ${e.message}`);
      failed++;
    }
  }

  // 1. Health checks (Fixed COUPI gateway HTTP 404)
  await test('GET /health returns HTTP 200 with status UP', async () => {
    const res = await fetch(`${BASE_URL}/health`);
    assert.strictEqual(res.status, 200, `Expected 200, got ${res.status}`);
    const data = await res.json();
    assert.strictEqual(data.status, 'UP');
    assert.strictEqual(data.healthy, true);
  });

  await test('GET /api/v1/health returns HTTP 200 with status UP', async () => {
    const res = await fetch(`${BASE_URL}/api/v1/health`);
    assert.strictEqual(res.status, 200, `Expected 200, got ${res.status}`);
    const data = await res.json();
    assert.strictEqual(data.status, 'UP');
    assert.strictEqual(data.healthy, true);
  });

  // 2. COUPI SDK script
  await test('GET /coupi.js returns HTTP 200 JavaScript SDK without 404', async () => {
    const res = await fetch(`${BASE_URL}/coupi.js`);
    assert.strictEqual(res.status, 200, `Expected 200, got ${res.status}`);
    const text = await res.text();
    assert(text.includes('coupi') || text.includes('CoupiCheckout'), 'coupi.js must contain SDK');
  });

  // 3. Dynamic UPI QR API - Validation
  await test('POST /api/banking/dynamic-qr rejects invalid / zero amounts with HTTP 400', async () => {
    const res = await fetch(`${BASE_URL}/api/banking/dynamic-qr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 0, studentName: 'Test Student' }),
    });
    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert.strictEqual(data.success, false);
    assert(data.error.includes('positive number'));
  });

  // 4. Dynamic UPI QR API - Generation with ₹1,000
  let session1 = null;
  await test('POST /api/banking/dynamic-qr generates QR code for ₹1,000 with Trust Beneficiary', async () => {
    const res = await fetch(`${BASE_URL}/api/banking/dynamic-qr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: 'std_live_1042',
        studentName: 'Harpreet Singh',
        admissionNo: '1042',
        className: '10th',
        amount: 1000,
        feeHeads: [{ id: 'tuition', name: 'Tuition Fee', dueAmount: 1000, paidAmount: 1000 }],
      }),
    });
    assert.strictEqual(res.status, 201, `Expected 201, got ${res.status}`);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.amount, '1000.00');
    assert.strictEqual(data.payableAmount, 1000);
    assert(data.vpa.length > 0, 'VPA must not be empty');
    assert(data.payeeName.length > 0, 'Payee name must not be empty');
    assert(data.upiIntentUri.includes('am=1000.00'), 'UPI URI must encode ₹1000.00');
    assert(data.upiIntentUri.includes('pa='), 'UPI URI must contain pa=');
    assert(data.upiIntentUri.includes('cu=INR'), 'UPI URI must contain cu=INR');
    assert(data.qrDataUrl.startsWith('data:image/png;base64,'), 'QR data URL must be valid base64 PNG');
    session1 = data;
  });

  // 5. Dynamic UPI QR API - Amount change from ₹1,000 to ₹1,500
  let session2 = null;
  await test('POST /api/banking/dynamic-qr dynamically updates amount from ₹1,000 to ₹1,500 and supersedes previous session', async () => {
    assert(session1, 'Session 1 must exist');
    const res = await fetch(`${BASE_URL}/api/banking/dynamic-qr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: 'std_live_1042',
        studentName: 'Harpreet Singh',
        admissionNo: '1042',
        className: '10th',
        amount: 1500, // Amount changed to 1500
        oldPaymentId: session1.paymentId, // Stale QR code prevention
        feeHeads: [
          { id: 'tuition', name: 'Tuition Fee', dueAmount: 1000, paidAmount: 1000 },
          { id: 'exam', name: 'Examination Fee', dueAmount: 500, paidAmount: 500 },
        ],
      }),
    });
    assert.strictEqual(res.status, 201);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.amount, '1500.00');
    assert.strictEqual(data.payableAmount, 1500);
    assert(data.upiIntentUri.includes('am=1500.00'), 'UPI URI must reflect ₹1500.00');
    assert.notStrictEqual(data.orderId, session1.orderId, 'New order ID must be generated');
    assert.notStrictEqual(data.paymentId, session1.paymentId, 'New payment session must be generated');
    session2 = data;
  });

  // 6. Dynamic UPI QR Status Query
  await test('GET /api/banking/dynamic-qr returns authoritative session status', async () => {
    assert(session2, 'Session 2 must exist');
    const res = await fetch(`${BASE_URL}/api/banking/dynamic-qr?paymentId=${session2.paymentId}`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.paymentId, session2.paymentId);
    assert.strictEqual(data.status, 'pending');
    assert.strictEqual(data.isVerified, false);
  });

  // 7. Check stale session 1 is superseded
  await test('Verified stale session 1 was invalidated/superseded after amount change', async () => {
    assert(session1, 'Session 1 must exist');
    const res = await fetch(`${BASE_URL}/api/banking/dynamic-qr?paymentId=${session1.paymentId}`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.status, 'superseded');
  });

  // 8. Bank Webhook UTR Match & Verification
  let verifiedReceipt = null;
  await test('POST /api/coupi/bank-webhook with match_utr verifies payment and issues official receipt', async () => {
    assert(session2, 'Session 2 must exist');
    const testUtr = `429182${Math.floor(100000 + Math.random() * 900000)}`;
    const res = await fetch(`${BASE_URL}/api/coupi/bank-webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'match_utr',
        utrNumber: testUtr,
        amount: 1500,
        paymentId: session2.paymentId,
        studentId: 'std_live_1042',
        studentName: 'Harpreet Singh',
        admissionNo: '1042',
      }),
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.matched, true);
    assert.strictEqual(data.utr, testUtr);
    assert.strictEqual(data.amount, 1500);
    assert(data.receiptNo.startsWith('SGPC-') || data.receiptNo.startsWith('CPI-'), 'Receipt number must be formatted');
    assert(data.receiptId.length > 0, 'Receipt ID must be returned');
    verifiedReceipt = data;
  });

  // 9. Idempotency test: duplicate matching must return existing receipt without creating duplicates
  await test('POST /api/coupi/bank-webhook idempotency: duplicate verification returns same receipt', async () => {
    assert(verifiedReceipt, 'Verified receipt must exist');
    const res = await fetch(`${BASE_URL}/api/coupi/bank-webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'match_utr',
        utrNumber: verifiedReceipt.utr,
        amount: 1500,
        paymentId: session2.paymentId,
        studentId: 'std_live_1042',
        studentName: 'Harpreet Singh',
      }),
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.matched, true);
    assert.strictEqual(data.receiptId, verifiedReceipt.receiptId, 'Duplicate call must return exact same receipt ID');
    assert.strictEqual(data.receiptNo, verifiedReceipt.receiptNo, 'Duplicate call must return exact same receipt No');
  });

  // 10. Query payment status after verification
  await test('GET /api/banking/dynamic-qr reflects verified status and receipt info', async () => {
    assert(session2, 'Session 2 must exist');
    const res = await fetch(`${BASE_URL}/api/banking/dynamic-qr?paymentId=${session2.paymentId}`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.status, 'verified');
    assert.strictEqual(data.isVerified, true);
    assert.strictEqual(data.receiptNo, verifiedReceipt.receiptNo);
    assert.strictEqual(data.utrNumber, verifiedReceipt.utr);
  });

  console.log(`\nAll Live Tests Complete: ${passed} Passed, ${failed} Failed\n`);
  if (failed > 0) process.exit(1);
}

runLiveTests().catch(e => {
  console.error('Test execution failed:', e);
  process.exit(1);
});
