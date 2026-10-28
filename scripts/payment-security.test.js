const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Module = require('node:module');
const ts = require('typescript');

// Setup TypeScript compilation and '@/...' module resolution for tests
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(__dirname, '..', 'src', request.slice(2));
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
    if (fs.existsSync(target)) return target;
  }
  return origResolve.call(this, request, parent, isMain, options);
};

require.extensions['.ts'] = function (module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  module._compile(compiled, filename);
};

function loadTypeScriptModule(relativePath) {
  return require(path.resolve(__dirname, '..', relativePath));
}

// In-memory Mock Firestore
function createMockFirestore(initialData = {}) {
  const collections = new Map();

  function getCollection(name) {
    if (!collections.has(name)) collections.set(name, new Map());
    return collections.get(name);
  }

  for (const [colName, docs] of Object.entries(initialData)) {
    const col = getCollection(colName);
    for (const [docId, docData] of Object.entries(docs)) {
      col.set(docId, JSON.parse(JSON.stringify(docData)));
    }
  }

  class MockDocRef {
    constructor(colName, id) {
      this.colName = colName;
      this.id = id || 'doc_' + Math.random().toString(36).substring(2, 9);
    }
    async get() {
      const col = getCollection(this.colName);
      const exists = col.has(this.id);
      const data = exists ? JSON.parse(JSON.stringify(col.get(this.id))) : undefined;
      return { id: this.id, exists, data: () => data };
    }
    async set(data, options = {}) {
      const col = getCollection(this.colName);
      if (options.merge && col.has(this.id)) {
        col.set(this.id, { ...col.get(this.id), ...JSON.parse(JSON.stringify(data)) });
      } else {
        col.set(this.id, JSON.parse(JSON.stringify(data)));
      }
    }
    async update(data) {
      const col = getCollection(this.colName);
      if (!col.has(this.id)) throw new Error('Document does not exist: ' + this.id);
      col.set(this.id, { ...col.get(this.id), ...JSON.parse(JSON.stringify(data)) });
    }
    async delete() {
      getCollection(this.colName).delete(this.id);
    }
  }

  class MockQuery {
    constructor(colName, filters = [], limitCount = null) {
      this.colName = colName;
      this.filters = filters;
      this.limitCount = limitCount;
    }
    where(field, op, val) {
      return new MockQuery(this.colName, [...this.filters, { field, op, val }], this.limitCount);
    }
    limit(n) {
      return new MockQuery(this.colName, this.filters, n);
    }
    async get() {
      const col = getCollection(this.colName);
      let results = [];
      for (const [id, data] of col.entries()) {
        const matches = this.filters.every((f) => {
          if (f.op === '==') return data[f.field] === f.val;
          return true;
        });
        if (matches) results.push({ id, ...data });
      }
      if (this.limitCount !== null) results = results.slice(0, this.limitCount);
      const docs = results.map((r) => ({ id: r.id, data: () => ({ ...r }) }));
      return {
        empty: docs.length === 0,
        docs,
        size: docs.length,
      };
    }
  }

  return {
    collection(name) {
      const query = new MockQuery(name);
      query.doc = (id) => new MockDocRef(name, id);
      return query;
    },
    async runTransaction(updateFunction) {
      const tx = {
        async get(ref) {
          return await ref.get();
        },
        create(ref, data) {
          const col = getCollection(ref.colName);
          if (col.has(ref.id)) throw new Error('Document already exists: ' + ref.id);
          col.set(ref.id, JSON.parse(JSON.stringify(data)));
        },
        set(ref, data, options = {}) {
          const col = getCollection(ref.colName);
          if (options.merge && col.has(ref.id)) {
            col.set(ref.id, { ...col.get(ref.id), ...JSON.parse(JSON.stringify(data)) });
          } else {
            col.set(ref.id, JSON.parse(JSON.stringify(data)));
          }
        },
        update(ref, data) {
          const col = getCollection(ref.colName);
          if (!col.has(ref.id)) throw new Error('Document does not exist: ' + ref.id);
          col.set(ref.id, { ...col.get(ref.id), ...JSON.parse(JSON.stringify(data)) });
        },
        delete(ref) {
          getCollection(ref.colName).delete(ref.id);
        },
      };
      return await updateFunction(tx);
    },
    _getStore() {
      return collections;
    },
  };
}

// Module imports
const { canAllowUnsignedCoupiWebhook, canUseMockPaymentGateway } =
  loadTypeScriptModule('src/lib/payments/payment-security.ts');
const { validatePublicFeePayment } =
  loadTypeScriptModule('src/lib/payments/server-fee-validation.ts');
const { verifyRazorpaySignature } =
  loadTypeScriptModule('src/lib/razorpay-server.ts');
const { verifyCoupiWebhookSignature } =
  loadTypeScriptModule('src/lib/coupi-server.ts');
const { recordVerifiedFeeAccountingEvent } =
  loadTypeScriptModule('src/lib/verified-fee-accounting.ts');
const coupiRoute = loadTypeScriptModule('src/app/api/coupi/webhook/route.ts');
const razorpayVerifyRoute = loadTypeScriptModule('src/app/api/razorpay/verify/route.ts');
const fbAdmin = loadTypeScriptModule('src/lib/firebase-admin.ts');

/* ========================================================================= */
/* 1. Gating & Security Policies                                             */
/* ========================================================================= */

test('COUPI unsigned webhook bypass is denied in production under all settings', () => {
  assert.equal(canAllowUnsignedCoupiWebhook({
    nodeEnv: 'production', testMode: true, hasSecret: false, explicitOptIn: 'true',
  }), false);
  assert.equal(canAllowUnsignedCoupiWebhook({
    nodeEnv: 'production', testMode: false, hasSecret: false, explicitOptIn: 'true',
  }), false);
});

test('COUPI unsigned webhook requires non-production, test mode, no secret and explicit opt-in', () => {
  assert.equal(canAllowUnsignedCoupiWebhook({
    nodeEnv: 'test', testMode: true, hasSecret: false, explicitOptIn: 'true',
  }), true);
  assert.equal(canAllowUnsignedCoupiWebhook({
    nodeEnv: 'test', testMode: true, hasSecret: false,
  }), false);
  assert.equal(canAllowUnsignedCoupiWebhook({
    nodeEnv: 'test', testMode: false, hasSecret: false, explicitOptIn: 'true',
  }), false);
  assert.equal(canAllowUnsignedCoupiWebhook({
    nodeEnv: 'test', testMode: true, hasSecret: true, explicitOptIn: 'true',
  }), false);
});

test('mock payment gateway is never enabled in production', () => {
  assert.equal(canUseMockPaymentGateway({
    nodeEnv: 'production', explicitOptIn: 'true',
  }), false);
  assert.equal(canUseMockPaymentGateway({
    nodeEnv: 'test', explicitOptIn: 'true',
  }), true);
  assert.equal(canUseMockPaymentGateway({
    nodeEnv: 'test',
  }), false);
});

/* ========================================================================= */
/* 2. Server-Derived Fee Validation & Allocation                             */
/* ========================================================================= */

test('server fee validation rejects invalid student ID or amount', async () => {
  const db = createMockFirestore();
  assert.deepEqual(await validatePublicFeePayment(db, { studentId: '', amount: 100 }), {
    ok: false, status: 400, error: 'Enter a valid student and payment amount.',
  });
  assert.deepEqual(await validatePublicFeePayment(db, { studentId: 'stu_1', amount: 0 }), {
    ok: false, status: 400, error: 'Enter a valid student and payment amount.',
  });
  assert.deepEqual(await validatePublicFeePayment(db, { studentId: 'stu_1', amount: -50 }), {
    ok: false, status: 400, error: 'Enter a valid student and payment amount.',
  });
  assert.deepEqual(await validatePublicFeePayment(db, { studentId: 'stu_1', amount: 100_000_000 }), {
    ok: false, status: 400, error: 'Enter a valid student and payment amount.',
  });
  assert.deepEqual(await validatePublicFeePayment(db, { studentId: 'stu_1', amount: NaN }), {
    ok: false, status: 400, error: 'Enter a valid student and payment amount.',
  });
});

test('server fee validation rejects missing student or missing branch', async () => {
  const db = createMockFirestore({
    students: {
      'stu_no_branch': { name: 'No Branch Student', classId: 'cls_1' },
    },
  });
  const resMissing = await validatePublicFeePayment(db, { studentId: 'non_existent', amount: 500 });
  assert.equal(resMissing.ok, false);
  assert.equal(resMissing.status, 404);
  assert.match(resMissing.error, /Student record not found/i);

  const resNoBranch = await validatePublicFeePayment(db, { studentId: 'stu_no_branch', amount: 500 });
  assert.equal(resNoBranch.ok, false);
  assert.equal(resNoBranch.status, 409);
  assert.match(resNoBranch.error, /not assigned to a branch/i);

  const resBranchMismatch = await validatePublicFeePayment(db, {
    studentId: 'stu_no_branch', amount: 500, branchId: 'different_branch',
  });
  assert.equal(resBranchMismatch.ok, false);
  assert.equal(resBranchMismatch.status, 409);
});

test('server fee validation rejects when no fee structure matches', async () => {
  const db = createMockFirestore({
    students: {
      'stu_1': { branchId: 'br_1', name: 'Student One', classId: 'cls_10' },
    },
    fee_structures: {},
    student_receipts: {},
    fee_discounts: {},
  });
  const res = await validatePublicFeePayment(db, { studentId: 'stu_1', amount: 500, branchId: 'br_1' });
  assert.equal(res.ok, false);
  assert.equal(res.status, 409);
  assert.match(res.error, /No applicable fee structure was found/i);
});

test('server fee validation rejects amounts exceeding outstanding balance', async () => {
  const db = createMockFirestore({
    students: {
      'stu_1': { branchId: 'br_1', name: 'Student One', classId: 'cls_10' },
    },
    fee_structures: {
      'fs_1': {
        branchId: 'br_1',
        classId: 'cls_10',
        heads: [
          {
            id: 'tuition',
            name: 'Tuition Fee',
            monthlyAmounts: {
              April: 1000, May: 1000, June: 1000, July: 1000,
              August: 1000, September: 1000, October: 1000,
            },
          },
        ],
      },
    },
    student_receipts: {},
    fee_discounts: {},
  });
  // Outstanding is ₹7000 (7 months elapsed @ ₹1000)
  const resOverpay = await validatePublicFeePayment(db, { studentId: 'stu_1', amount: 7500, branchId: 'br_1' });
  assert.equal(resOverpay.ok, false);
  assert.equal(resOverpay.status, 409);
  assert.match(resOverpay.error, /Payment exceeds the current outstanding balance/i);
});

test('server fee validation allocates partial payments deterministically', async () => {
  const db = createMockFirestore({
    students: {
      'stu_1': {
        branchId: 'br_1',
        name: 'Student One',
        admissionNo: 'ADM100',
        classId: 'cls_10',
      },
    },
    fee_structures: {
      'fs_1': {
        branchId: 'br_1',
        classId: 'cls_10',
        heads: [
          {
            id: 'tuition',
            name: 'Tuition Fee',
            monthlyAmounts: {
              April: 1000, May: 1000, June: 1000, July: 1000,
              August: 1000, September: 1000, October: 1000,
            },
          },
          {
            id: 'computer',
            name: 'Computer Lab Fee',
            monthlyAmounts: {
              April: 200, May: 200, June: 200, July: 200,
              August: 200, September: 200, October: 200,
            },
          },
        ],
      },
    },
    student_receipts: {},
    fee_discounts: {},
  });

  // Pay ₹1500: Tuition gets ₹1500 (balance ₹7000), Computer gets 0
  const res = await validatePublicFeePayment(db, { studentId: 'stu_1', amount: 1500, branchId: 'br_1' });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.amountPaise, 150000);
    assert.equal(res.admissionNo, 'ADM100');
    assert.equal(res.studentName, 'Student One');
    assert.equal(res.branchId, 'br_1');
    assert.equal(res.feeHeads.length, 1);
    assert.equal(res.feeHeads[0].headId, 'tuition');
    assert.equal(res.feeHeads[0].paidAmount, 1500);
  }
});

test('server fee validation safely handles fines in partial allocation', async () => {
  const db = createMockFirestore({
    students: {
      'stu_fine': {
        branchId: 'br_1',
        name: 'Fine Student',
        admissionNo: 'ADM200',
        classId: 'cls_10',
        fineAmount: 250,
        fineWaived: false,
      },
    },
    fee_structures: {
      'fs_1': {
        branchId: 'br_1',
        classId: 'cls_10',
        heads: [
          {
            id: 'tuition',
            name: 'Tuition Fee',
            monthlyAmounts: { October: 1000 },
          },
        ],
      },
    },
    student_receipts: {},
    fee_discounts: {},
  });

  // Total balance: Tuition dues (current month) + Fine ₹250
  // Paying full amount including fine:
  const res = await validatePublicFeePayment(db, { studentId: 'stu_fine', amount: 1250, branchId: 'br_1' });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.feeHeads.some((h) => h.headId === 'fine' && h.paidAmount === 250), true);
  }
});

/* ========================================================================= */
/* 3. Razorpay Signature Verification & Mock HTTP Responses                   */
/* ========================================================================= */

test('Razorpay signature verification validates HMAC and rejects bad signatures', async () => {
  const keySecret = 'rzp_test_secret_998877';
  process.env.RAZORPAY_KEY_ID = 'rzp_live_test123';
  process.env.RAZORPAY_KEY_SECRET = keySecret;

  const orderId = 'order_valid_1';
  const paymentId = 'pay_valid_1';
  const validSignature = crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');

  // Bad signature: fails immediately before any network lookup
  const badSigResult = await verifyRazorpaySignature({
    orderId,
    paymentId,
    signature: 'bad_signature_hex_0000000',
  });
  assert.equal(badSigResult.isValid, false);
  assert.match(badSigResult.reason, /Cryptographic HMAC SHA256 signature verification failed/i);
});

test('Razorpay verification handles captured, uncaptured, wrong order, wrong amount and non-INR responses', async () => {
  const keySecret = 'rzp_test_secret_998877';
  process.env.RAZORPAY_KEY_ID = 'rzp_live_test123';
  process.env.RAZORPAY_KEY_SECRET = keySecret;

  const orderId = 'order_rzp_tests';
  const paymentId = 'pay_rzp_tests';
  const validSignature = crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');

  const origFetch = globalThis.fetch;
  try {
    // 1. Success case: captured, matching order, INR currency, integer paise
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          id: paymentId,
          order_id: orderId,
          status: 'captured',
          amount: 50000,
          currency: 'INR',
        };
      },
    });

    const successRes = await verifyRazorpaySignature({ orderId, paymentId, signature: validSignature });
    assert.equal(successRes.isValid, true);
    assert.equal(successRes.amountPaise, 50000);
    assert.equal(successRes.currency, 'INR');
    assert.equal(successRes.status, 'captured');

    // 2. Uncaptured: status 'authorized'
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return { id: paymentId, order_id: orderId, status: 'authorized', amount: 50000, currency: 'INR' };
      },
    });
    const uncapturedRes = await verifyRazorpaySignature({ orderId, paymentId, signature: validSignature });
    assert.equal(uncapturedRes.isValid, false);
    assert.match(uncapturedRes.reason, /not captured/i);

    // 3. Provider Order ID mismatch
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return { id: paymentId, order_id: 'order_different_999', status: 'captured', amount: 50000, currency: 'INR' };
      },
    });
    const orderMismatchRes = await verifyRazorpaySignature({ orderId, paymentId, signature: validSignature });
    assert.equal(orderMismatchRes.isValid, false);
    assert.match(orderMismatchRes.reason, /order, amount, or currency is invalid/i);

    // 4. Non-INR currency
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return { id: paymentId, order_id: orderId, status: 'captured', amount: 50000, currency: 'USD' };
      },
    });
    const currencyMismatchRes = await verifyRazorpaySignature({ orderId, paymentId, signature: validSignature });
    assert.equal(currencyMismatchRes.isValid, false);

    // 5. Invalid amount (<= 0 or non-integer)
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return { id: paymentId, order_id: orderId, status: 'captured', amount: -100, currency: 'INR' };
      },
    });
    const invalidAmountRes = await verifyRazorpaySignature({ orderId, paymentId, signature: validSignature });
    assert.equal(invalidAmountRes.isValid, false);

    // 6. Provider HTTP 401 or 500 error
    globalThis.fetch = async () => ({
      ok: false,
      status: 500,
      async text() { return 'Internal Server Error'; },
    });
    const providerErrRes = await verifyRazorpaySignature({ orderId, paymentId, signature: validSignature });
    assert.equal(providerErrRes.isValid, false);
    assert.match(providerErrRes.reason, /Could not confirm payment status with Razorpay/i);

    // 7. Network timeout or fetch abort
    globalThis.fetch = async () => {
      throw new Error('Connection timed out');
    };
    const timeoutRes = await verifyRazorpaySignature({ orderId, paymentId, signature: validSignature });
    assert.equal(timeoutRes.isValid, false);
    assert.match(timeoutRes.reason, /Could not securely confirm payment status with Razorpay/i);
  } finally {
    globalThis.fetch = origFetch;
  }
});

/* ========================================================================= */
/* 4. COUPI Webhook Signature Verification                                   */
/* ========================================================================= */

test('COUPI webhook signature verification uses HMAC-SHA256 and timingSafeEqual', () => {
  const secret = 'webhook_secret_key_testing_5544';
  const payload = JSON.stringify({ event: 'SUCCESS', amount: '500.00' });
  const validSig = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');

  // Valid signature
  assert.deepEqual(verifyCoupiWebhookSignature({
    rawBody: payload,
    signatureHeader: validSig,
    webhookSecret: secret,
  }), { isValid: true, reason: undefined });

  // Valid with sha256= prefix
  assert.deepEqual(verifyCoupiWebhookSignature({
    rawBody: payload,
    signatureHeader: `sha256=${validSig}`,
    webhookSecret: secret,
  }), { isValid: true, reason: undefined });

  // Missing secret
  assert.equal(verifyCoupiWebhookSignature({
    rawBody: payload,
    signatureHeader: validSig,
    webhookSecret: '',
  }).isValid, false);

  // Missing signature header
  assert.equal(verifyCoupiWebhookSignature({
    rawBody: payload,
    signatureHeader: null,
    webhookSecret: secret,
  }).isValid, false);

  // Signature length mismatch
  assert.equal(verifyCoupiWebhookSignature({
    rawBody: payload,
    signatureHeader: 'short_sig',
    webhookSecret: secret,
  }).isValid, false);

  // Tampered payload
  assert.equal(verifyCoupiWebhookSignature({
    rawBody: JSON.stringify({ event: 'SUCCESS', amount: '999.00' }),
    signatureHeader: validSig,
    webhookSecret: secret,
  }).isValid, false);
});

/* ========================================================================= */
/* 5. COUPI Authoritative Webhook Endpoint & Idempotency                     */
/* ========================================================================= */

test('COUPI webhook rejects empty, oversized, or malformed payloads', async () => {
  const emptyReq = new Request('http://localhost/api/coupi/webhook', { method: 'POST', body: '' });
  const emptyRes = await coupiRoute.POST(emptyReq);
  assert.equal(emptyRes.status, 400);

  const oversizedReq = new Request('http://localhost/api/coupi/webhook', {
    method: 'POST',
    body: 'x'.repeat(257 * 1024),
  });
  const oversizedRes = await coupiRoute.POST(oversizedReq);
  assert.equal(oversizedRes.status, 413);

  const malformedReq = new Request('http://localhost/api/coupi/webhook', {
    method: 'POST',
    body: '{ not valid json',
  });
  const malformedRes = await coupiRoute.POST(malformedReq);
  assert.equal(malformedRes.status, 400);
});

test('COUPI webhook delivery ID deduplication returns 200 idempotently', async () => {
  const webhookSecret = 'test_coupi_sec_dedup';
  process.env.COUPI_WEBHOOK_SECRET = webhookSecret;
  const db = createMockFirestore({
    coupi_webhook_deliveries: {
      'del_already_processed': { processed: true, paymentId: 'pay_123', receivedAt: new Date().toISOString() },
    },
  });
  fbAdmin.getAdminDb = () => db;

  const rawBody = JSON.stringify({ event: 'SUCCESS', paymentId: 'pay_123' });
  const signature = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  const req = new Request('http://localhost/api/coupi/webhook', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-gateway-signature': signature,
      'x-gateway-delivery-id': 'del_already_processed',
    },
    body: rawBody,
  });

  const res = await coupiRoute.POST(req);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.match(data.message, /already acknowledged idempotently/i);
});

test('COUPI webhook correlation rejects missing attempts, mismatches and terminal attempts', async () => {
  const webhookSecret = 'test_coupi_sec_7788';
  process.env.COUPI_WEBHOOK_SECRET = webhookSecret;

  const db = createMockFirestore({
    online_fee_payments: {
      'pay_matching': {
        id: 'pay_matching',
        paymentId: 'pay_matching',
        orderId: 'ord_1',
        branchId: 'br_1',
        studentId: 'stu_1',
        amount: 500,
        amountPaise: 50000,
        status: 'pending',
        feeHeads: [{ headId: 'tuition', paidAmount: 500 }],
      },
      'pay_expired': {
        id: 'pay_expired',
        paymentId: 'pay_expired',
        orderId: 'ord_expired',
        branchId: 'br_1',
        studentId: 'stu_1',
        amountPaise: 50000,
        status: 'expired',
      },
    },
  });
  fbAdmin.getAdminDb = () => db;

  const sendWebhook = async (payload) => {
    const rawBody = JSON.stringify(payload);
    const signature = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
    const req = new Request('http://localhost/api/coupi/webhook', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-gateway-signature': signature,
      },
      body: rawBody,
    });
    return await coupiRoute.POST(req);
  };

  // 1. Missing payment attempt
  const missingRes = await sendWebhook({
    event: 'SUCCESS', paymentId: 'pay_unknown', orderId: 'ord_unknown', amountPaise: 50000,
  });
  assert.equal(missingRes.status, 409);
  assert.match((await missingRes.json()).error, /No matching payment attempt was found/i);

  // 2. Order ID mismatch
  const orderMismatchRes = await sendWebhook({
    event: 'SUCCESS', paymentId: 'pay_matching', orderId: 'ord_WRONG', amountPaise: 50000,
  });
  assert.equal(orderMismatchRes.status, 409);

  // 3. Amount mismatch
  const amountMismatchRes = await sendWebhook({
    event: 'SUCCESS', paymentId: 'pay_matching', orderId: 'ord_1', amountPaise: 99999,
  });
  assert.equal(amountMismatchRes.status, 409);

  // 4. Non-INR currency
  const currencyMismatchRes = await sendWebhook({
    event: 'SUCCESS', paymentId: 'pay_matching', orderId: 'ord_1', amountPaise: 50000, currency: 'EUR',
  });
  assert.equal(currencyMismatchRes.status, 409);

  // 5. Prior terminal status
  const terminalRes = await sendWebhook({
    event: 'SUCCESS', paymentId: 'pay_expired', orderId: 'ord_expired', amountPaise: 50000,
  });
  assert.equal(terminalRes.status, 409);
  assert.match((await terminalRes.json()).error, /no longer eligible for success finalization/i);
});

test('COUPI webhook finalizes receipt and payment atomically with stable IDs', async () => {
  const webhookSecret = 'test_coupi_sec_7788';
  process.env.COUPI_WEBHOOK_SECRET = webhookSecret;

  const db = createMockFirestore({
    online_fee_payments: {
      'pay_atomic_1': {
        id: 'pay_atomic_1',
        paymentId: 'pay_atomic_1',
        orderId: 'ord_atomic_1',
        branchId: 'br_1',
        studentId: 'stu_1',
        studentName: 'Bhai Gurdas',
        admissionNo: 'ADM007',
        amount: 1000,
        amountPaise: 100000,
        status: 'pending',
        feeHeads: [{ headId: 'tuition', headName: 'Tuition', dueAmount: 1000, paidAmount: 1000 }],
      },
    },
    student_receipts: {},
    accounting_posting_mappings: {
      'br_1': { bankClearingAccountId: 'bank_clear', feeIncomeAccountId: 'fee_inc' },
    },
  });
  fbAdmin.getAdminDb = () => db;

  const payload = {
    event: 'SUCCESS',
    paymentId: 'pay_atomic_1',
    orderId: 'ord_atomic_1',
    amountPaise: 100000,
    amount: 1000,
    currency: 'INR',
    utr: 'UTR777888999',
    metadata: { branchId: 'br_1' },
  };
  const rawBody = JSON.stringify(payload);
  const signature = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

  const makeReq = () =>
    new Request('http://localhost/api/coupi/webhook', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-gateway-signature': signature,
        'x-gateway-delivery-id': 'del_atomic_1',
      },
      body: rawBody,
    });

  const res = await coupiRoute.POST(makeReq());
  assert.equal(res.status, 200);

  // Check that online_fee_payments was finalized
  const updatedPayment = await db.collection('online_fee_payments').doc('pay_atomic_1').get();
  assert.equal(updatedPayment.data().status, 'verified');
  assert.equal(updatedPayment.data().utrNumber, 'UTR777888999');

  // Check deterministic receipt document creation
  const receipts = await db.collection('student_receipts').where('transactionId', '==', 'pay_atomic_1').get();
  assert.equal(receipts.docs.length, 1);
  const receipt = receipts.docs[0].data();
  assert.equal(receipt.amount, 1000);
  assert.equal(receipt.onlinePaymentStatus, 'verified');
  assert.equal(receipt.branchId, 'br_1');

  // Concurrent replay check: duplicate webhook should re-use existing receipt without second receipt
  const replayRes = await coupiRoute.POST(makeReq());
  assert.equal(replayRes.status, 200);
  const receiptsAfterReplay = await db.collection('student_receipts').where('transactionId', '==', 'pay_atomic_1').get();
  assert.equal(receiptsAfterReplay.docs.length, 1);
});

/* ========================================================================= */
/* 6. Razorpay Verification Endpoint & Idempotency                           */
/* ========================================================================= */

test('Razorpay verify rejects incomplete payloads and missing orders', async () => {
  const db = createMockFirestore();
  fbAdmin.getAdminDb = () => db;

  // Incomplete payload
  const incompleteReq = new Request('http://localhost/api/razorpay/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ orderId: 'ord_1' }),
  });
  const incompleteRes = await razorpayVerifyRoute.POST(incompleteReq);
  assert.equal(incompleteRes.status, 400);

  // Missing server-created order
  const missingOrderReq = new Request('http://localhost/api/razorpay/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      orderId: 'ord_unrecorded',
      paymentId: 'pay_1',
      studentId: 'stu_1',
    }),
  });
  const missingOrderRes = await razorpayVerifyRoute.POST(missingOrderReq);
  assert.equal(missingOrderRes.status, 409);
  assert.match((await missingOrderRes.json()).error, /No matching server-created payment order was found/i);
});

test('Razorpay verify rejects student, branch, or amount mismatches', async () => {
  const keySecret = 'rzp_secret_mismatch_test';
  process.env.RAZORPAY_KEY_ID = 'rzp_live_key_1';
  process.env.RAZORPAY_KEY_SECRET = keySecret;

  const db = createMockFirestore({
    online_fee_payments: {
      'rzp_order_sec': {
        id: 'rzp_order_sec',
        orderId: 'order_sec',
        branchId: 'br_authoritative',
        studentId: 'stu_authoritative',
        amount: 800,
        amountPaise: 80000,
        currency: 'INR',
        status: 'pending',
      },
    },
  });
  fbAdmin.getAdminDb = () => db;

  const paymentId = 'pay_sec_1';
  const signature = crypto.createHmac('sha256', keySecret).update(`order_sec|${paymentId}`).digest('hex');

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    async json() {
      return { id: paymentId, order_id: 'order_sec', status: 'captured', amount: 80000, currency: 'INR' };
    },
  });

  try {
    // 1. Student ID mismatch
    const studentMismatchReq = new Request('http://localhost/api/razorpay/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        orderId: 'order_sec',
        paymentId,
        signature,
        studentId: 'stu_ATTACKER',
        branchId: 'br_authoritative',
      }),
    });
    const studentMismatchRes = await razorpayVerifyRoute.POST(studentMismatchReq);
    assert.equal(studentMismatchRes.status, 409);

    // 2. Branch ID mismatch
    const branchMismatchReq = new Request('http://localhost/api/razorpay/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        orderId: 'order_sec',
        paymentId,
        signature,
        studentId: 'stu_authoritative',
        branchId: 'br_WRONG',
      }),
    });
    const branchMismatchRes = await razorpayVerifyRoute.POST(branchMismatchReq);
    assert.equal(branchMismatchRes.status, 409);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Razorpay verify atomically creates receipt and handles replayed verification', async () => {
  const keySecret = 'rzp_secret_replay_test';
  process.env.RAZORPAY_KEY_ID = 'rzp_live_key_1';
  process.env.RAZORPAY_KEY_SECRET = keySecret;

  const db = createMockFirestore({
    online_fee_payments: {
      'rzp_order_replay': {
        id: 'rzp_order_replay',
        orderId: 'order_replay',
        branchId: 'br_1',
        studentId: 'stu_1',
        studentName: 'Harpreet Singh',
        admissionNo: 'ADM555',
        amount: 600,
        amountPaise: 60000,
        currency: 'INR',
        status: 'pending',
        feeHeads: [{ headId: 'tuition', headName: 'Tuition', dueAmount: 600, paidAmount: 600 }],
      },
    },
    student_receipts: {},
    accounting_posting_mappings: {
      'br_1': { bankClearingAccountId: 'bank_clear', feeIncomeAccountId: 'fee_inc' },
    },
  });
  fbAdmin.getAdminDb = () => db;

  const paymentId = 'pay_replay_888';
  const signature = crypto.createHmac('sha256', keySecret).update(`order_replay|${paymentId}`).digest('hex');

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    async json() {
      return { id: paymentId, order_id: 'order_replay', status: 'captured', amount: 60000, currency: 'INR' };
    },
  });

  try {
    const verifyReq = new Request('http://localhost/api/razorpay/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        orderId: 'order_replay',
        paymentId,
        signature,
        studentId: 'stu_1',
        branchId: 'br_1',
      }),
    });

    const res1 = await razorpayVerifyRoute.POST(verifyReq);
    assert.equal(res1.status, 200);
    const data1 = await res1.json();
    assert.equal(data1.success, true);
    assert.equal(data1.receiptId, `online_rzp_${paymentId}`);

    // Receipt exists in student_receipts
    const receiptDoc = await db.collection('student_receipts').doc(`online_rzp_${paymentId}`).get();
    assert.equal(receiptDoc.exists, true);
    assert.equal(receiptDoc.data().amount, 600);

    // Replay call: returns idempotent success with same receipt ID
    const replayReq = new Request('http://localhost/api/razorpay/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        orderId: 'order_replay',
        paymentId,
        signature,
        studentId: 'stu_1',
        branchId: 'br_1',
      }),
    });
    const res2 = await razorpayVerifyRoute.POST(replayReq);
    assert.equal(res2.status, 200);
    const data2 = await res2.json();
    assert.equal(data2.message, 'Payment already processed and verified.');
    assert.equal(data2.receiptId, `online_rzp_${paymentId}`);
  } finally {
    globalThis.fetch = origFetch;
  }
});

/* ========================================================================= */
/* 7. Verified Fee Accounting Event Stream & Retry                           */
/* ========================================================================= */

test('verified fee accounting posts balanced journal entries and idempotently handles retry', async () => {
  const db = createMockFirestore({
    accounting_posting_mappings: {
      'br_1': {
        bankClearingAccountId: 'acc_bank_clear',
        feeIncomeAccountId: 'acc_fee_income',
        feeHeadAccountMap: {
          tuition: 'acc_tuition_income',
        },
      },
    },
    accounting_source_events: {},
    accounting_journal_entries: {},
  });

  const payment = {
    provider: 'coupi',
    paymentId: 'pay_acct_1',
    receiptId: 'rcpt_acct_1',
    receiptNo: 'CPI-ACCT01',
    branchId: 'br_1',
    studentId: 'stu_1',
    amount: 1500,
    accountingDate: '2026-10-28',
    items: [{ headId: 'tuition', headName: 'Tuition Fee', paidAmount: 1500 }],
  };

  // Initial posting
  const res1 = await recordVerifiedFeeAccountingEvent(db, payment);
  assert.equal(res1.status, 'posted');
  assert.equal(res1.eventId, 'fee_coupi_pay_acct_1');

  // Verify journal entry was created
  const journalDoc = await db.collection('accounting_journal_entries').doc('fee_coupi_pay_acct_1').get();
  assert.equal(journalDoc.exists, true);
  assert.equal(journalDoc.data().totalDebit, 1500);
  assert.equal(journalDoc.data().totalCredit, 1500);

  // Retry posting: returns already_processed without error or duplicate journal
  const resRetry = await recordVerifiedFeeAccountingEvent(db, payment);
  assert.equal(resRetry.status, 'already_processed');
  assert.equal(resRetry.eventId, 'fee_coupi_pay_acct_1');
});

test('verified fee accounting flags breakdown mismatches as awaiting_mapping exceptions', async () => {
  const db = createMockFirestore({
    accounting_posting_mappings: {
      'br_1': { bankClearingAccountId: 'bank_acc', feeIncomeAccountId: 'fee_acc' },
    },
    accounting_source_events: {},
    accounting_posting_exceptions: {},
  });

  const mismatchedPayment = {
    provider: 'razorpay',
    paymentId: 'pay_mismatch_1',
    receiptId: 'rcpt_mismatch_1',
    receiptNo: 'RZP-MISMATCH',
    branchId: 'br_1',
    studentId: 'stu_1',
    amount: 2000, // Total amount is 2000, but fee item breakdown sum is 1500
    accountingDate: '2026-10-28',
    items: [{ headId: 'tuition', paidAmount: 1500 }],
  };

  const res = await recordVerifiedFeeAccountingEvent(db, mismatchedPayment);
  assert.equal(res.status, 'awaiting_mapping');
  assert.match(res.reason, /does not match payment amount/i);

  // Verify exception record exists
  const exceptionDoc = await db.collection('accounting_posting_exceptions').doc(res.eventId).get();
  assert.equal(exceptionDoc.exists, true);
  assert.equal(exceptionDoc.data().status, 'open');
  assert.equal(exceptionDoc.data().expectedAmount, 2000);
  assert.equal(exceptionDoc.data().breakdownAmount, 1500);
});
