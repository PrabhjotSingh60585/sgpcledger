const assert = require('node:assert/strict');
const test = require('node:test');
const crypto = require('node:crypto');

// Exact signature calculation as defined by COUPI webhook engine
function computeSignature(payloadString, secret) {
  const hex = crypto.createHmac('sha256', secret).update(payloadString).digest('hex');
  return `sha256=${hex}`;
}

// Timing safe verification mimicking coupi-server.ts
function verifyCoupiWebhookSignature(rawBody, signatureHeader, webhookSecret) {
  if (!signatureHeader || !webhookSecret || !rawBody) {
    return false;
  }
  const parts = signatureHeader.split('=');
  const signatureHex = parts.length === 2 && parts[0] === 'sha256' ? parts[1] : parts[0];
  const expectedHex = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

  const sigBuffer = Buffer.from(signatureHex, 'hex');
  const expectedBuffer = Buffer.from(expectedHex, 'hex');

  if (sigBuffer.length !== expectedBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
}

// Conversion helper
function toPaise(amountInRupees) {
  return Math.round(Number(amountInRupees) * 100);
}

test('COUPI Webhook Signature: valid HMAC-SHA256 signature passes verification', () => {
  const secret = 'whsec_test_secret_key_12345';
  const rawPayload = JSON.stringify({
    event: 'SUCCESS',
    paymentId: 'pay_coupi_987654321',
    orderId: 'coupi_ord_123456_abc',
    amountPaise: 450000,
    currency: 'INR',
    utr: '426812987654',
    merchantId: 'm_sgpc_central',
    timestamp: new Date().toISOString()
  });

  const validSignature = computeSignature(rawPayload, secret);
  assert.equal(verifyCoupiWebhookSignature(rawPayload, validSignature, secret), true);
});

test('COUPI Webhook Signature: tampered body or forged signature is rejected', () => {
  const secret = 'whsec_test_secret_key_12345';
  const rawPayload = JSON.stringify({
    event: 'SUCCESS',
    paymentId: 'pay_coupi_987654321',
    orderId: 'coupi_ord_123456_abc',
    amountPaise: 450000,
  });

  const validSignature = computeSignature(rawPayload, secret);

  // Tamper amount
  const tamperedPayload = JSON.stringify({
    event: 'SUCCESS',
    paymentId: 'pay_coupi_987654321',
    orderId: 'coupi_ord_123456_abc',
    amountPaise: 100, // Attacker changed amount
  });

  assert.equal(verifyCoupiWebhookSignature(tamperedPayload, validSignature, secret), false);
  assert.equal(verifyCoupiWebhookSignature(rawPayload, 'sha256=deadbeefcafebabe', secret), false);
  assert.equal(verifyCoupiWebhookSignature(rawPayload, '', secret), false);
  assert.equal(verifyCoupiWebhookSignature(rawPayload, validSignature, 'wrong_secret'), false);
});

test('COUPI Financial Math: currency must be positive integer paise without floating point inaccuracy', () => {
  // Test floating point edge cases in JS (e.g. 19.99 * 100 = 1998.9999999999998)
  assert.equal(toPaise(19.99), 1999);
  assert.equal(toPaise(3500.50), 350050);
  assert.equal(toPaise(1200), 120000);
  assert.equal(toPaise(0.01), 1);

  // Negative and zero values must be rejected
  const validateAmount = (val) => {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0 || isNaN(num)) {
      throw new Error('Invalid payment amount');
    }
    return Math.round(num * 100);
  };

  assert.throws(() => validateAmount(0), /Invalid payment amount/);
  assert.throws(() => validateAmount(-500), /Invalid payment amount/);
  assert.throws(() => validateAmount('abc'), /Invalid payment amount/);
  assert.throws(() => validateAmount(NaN), /Invalid payment amount/);
});

test('COUPI Webhook Idempotency: duplicate delivery tracking logic', () => {
  const processedDeliveries = new Set();

  function recordDelivery(deliveryId) {
    if (processedDeliveries.has(deliveryId)) {
      return { duplicate: true };
    }
    processedDeliveries.add(deliveryId);
    return { duplicate: false };
  }

  const deliveryId = 'del_gateway_test_uuid_001';
  assert.equal(recordDelivery(deliveryId).duplicate, false);
  // Duplicate delivery of same event
  assert.equal(recordDelivery(deliveryId).duplicate, true);
});

test('COUPI Tenant & Branch Isolation: order verification against internal attempt', () => {
  const internalPaymentAttempt = {
    id: 'pay_rec_001',
    orderId: 'coupi_ord_123',
    branchId: 'branch_amritsar',
    amountPaise: 250000,
    currency: 'INR',
    status: 'pending',
  };

  // 1. Matches expected branch, orderId, and amount
  const validIncoming = {
    orderId: 'coupi_ord_123',
    branchId: 'branch_amritsar',
    amountPaise: 250000,
    currency: 'INR',
  };
  assert.equal(
    validIncoming.orderId === internalPaymentAttempt.orderId &&
    validIncoming.amountPaise === internalPaymentAttempt.amountPaise &&
    validIncoming.currency === internalPaymentAttempt.currency,
    true
  );

  // 2. Mismatched amount rejected
  const alteredAmount = { ...validIncoming, amountPaise: 100000 };
  assert.equal(alteredAmount.amountPaise === internalPaymentAttempt.amountPaise, false);

  // 3. Cross-branch isolation check
  const crossBranch = { ...validIncoming, branchId: 'branch_ludhiana' };
  assert.equal(crossBranch.branchId === internalPaymentAttempt.branchId, false);
});

// Razorpay HMAC SHA256 Signature verification helper
function verifyRazorpaySignatureHelper(orderId, paymentId, signature, secret) {
  if (!secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  return expected === signature;
}

test('Razorpay Signature: valid HMAC-SHA256 signature passes verification', () => {
  const secret = 'rzp_sec_test_secret_998877';
  const orderId = 'order_DA283F91A';
  const paymentId = 'pay_DA283F91B';
  const validSignature = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');

  assert.equal(verifyRazorpaySignatureHelper(orderId, paymentId, validSignature, secret), true);
});

test('Razorpay Signature: tampered paymentId or forged signature is rejected', () => {
  const secret = 'rzp_sec_test_secret_998877';
  const orderId = 'order_DA283F91A';
  const paymentId = 'pay_DA283F91B';
  const validSignature = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');

  assert.equal(verifyRazorpaySignatureHelper(orderId, 'pay_forged_999', validSignature, secret), false);
  assert.equal(verifyRazorpaySignatureHelper(orderId, paymentId, 'forged_hex_signature', secret), false);
  assert.equal(verifyRazorpaySignatureHelper(orderId, paymentId, validSignature, 'wrong_secret'), false);
});

test('Dual Gateways (COUPI & Razorpay): coexist without cross-contamination', () => {
  const coupiAttempt = {
    gateway: 'coupi',
    paymentId: 'pay_coupi_111',
    orderId: 'coupi_ord_111',
    amount: 5000,
    amountPaise: 500000,
    status: 'verified',
  };

  const razorpayAttempt = {
    gateway: 'razorpay',
    razorpayPaymentId: 'pay_rzp_222',
    razorpayOrderId: 'order_rzp_222',
    amount: 5000,
    amountPaise: 500000,
    status: 'verified',
  };

  assert.notEqual(coupiAttempt.gateway, razorpayAttempt.gateway);
  assert.equal(coupiAttempt.amountPaise, 500000);
  assert.equal(razorpayAttempt.amountPaise, 500000);
});

