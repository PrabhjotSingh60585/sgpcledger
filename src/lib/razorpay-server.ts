import crypto from 'crypto';
import { getAdminDb } from '@/lib/firebase-admin';
import { canUseMockPaymentGateway } from '@/lib/payments/payment-security';

export interface RazorpayCredentials {
  keyId: string;
  keySecret: string;
  enabled: boolean;
  testMode: boolean;
  instituteName?: string;
}

/**
 * Retrieves Razorpay credentials for a specific branch or globally.
 * Precedence:
 * 1. Firestore `system_settings/razorpay_config` (branch specific or global)
 * 2. Environment variables `RAZORPAY_KEY_ID` / `NEXT_PUBLIC_RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`
 */
export async function getRazorpayCredentials(branchId?: string): Promise<RazorpayCredentials> {
  let keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '';
  let keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  let enabled = true;
  let testMode = true;
  let instituteName = 'SGPC Institution';

  try {
    const db = getAdminDb();
    if (db) {
      const snap = await db.collection('system_settings').doc('razorpay_config').get();
      if (snap.exists) {
        const data = snap.data() || {};
        const branchData = branchId && data.branches?.[branchId] ? data.branches[branchId] : null;

        if (branchData && branchData.keyId) {
          keyId = branchData.keyId;
          keySecret = branchData.keySecret || keySecret;
          enabled = branchData.enabled !== false;
          testMode = branchData.testMode ?? data.testMode ?? testMode;
          instituteName = branchData.instituteName || data.globalName || instituteName;
        } else if (data.keyId) {
          keyId = data.keyId;
          keySecret = data.keySecret || keySecret;
          enabled = data.enabled !== false;
          testMode = data.testMode ?? testMode;
          instituteName = data.globalName || instituteName;
        }
      }
    }
  } catch (error) {
    console.warn('Could not read razorpay_config from Firestore, using environment variables:', error);
  }

  // Derive test mode if key starts with rzp_test_
  if (keyId.startsWith('rzp_test_')) {
    testMode = true;
  } else if (keyId.startsWith('rzp_live_')) {
    testMode = false;
  }

  return {
    keyId: keyId.trim(),
    keySecret: keySecret.trim(),
    enabled: enabled && Boolean(keyId),
    testMode,
    instituteName,
  };
}

/**
 * Creates an order directly via Razorpay REST API
 */
export async function createRazorpayOrder(params: {
  amountInPaise: number;
  receiptId: string;
  notes?: Record<string, string>;
  branchId?: string;
}): Promise<{ orderId: string; amount: number; currency: string; keyId: string }> {
  const creds = await getRazorpayCredentials(params.branchId);

  if (!creds.keyId || !creds.keySecret) {
    // Mock orders are strictly opt-in for non-production integration tests.
    // Production must fail closed rather than creating an order that can be
    // falsely verified without a provider-issued signature.
    const allowMockGateway = canUseMockPaymentGateway({
      nodeEnv: process.env.NODE_ENV,
      explicitOptIn: process.env.PAYMENT_ALLOW_MOCK_GATEWAY,
    });
    if (!allowMockGateway) {
      throw new Error('Razorpay is not configured. Configure server-side key ID and secret before accepting payments.');
    }
    return {
      orderId: `order_mock_${Date.now()}`,
      amount: params.amountInPaise,
      currency: 'INR',
      keyId: creds.keyId || 'rzp_test_mock_sandbox',
    };
  }

  const authString = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${authString}`,
    },
    body: JSON.stringify({
      amount: params.amountInPaise,
      currency: 'INR',
      receipt: params.receiptId.slice(-40), // Razorpay max length 40
      notes: params.notes || {},
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Razorpay Order API error:', errorText);
    throw new Error(`Razorpay API Error: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  return {
    orderId: data.id,
    amount: data.amount,
    currency: data.currency,
    keyId: creds.keyId,
  };
}

/**
 * Verifies Razorpay payment signature
 */
export async function verifyRazorpaySignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  branchId?: string;
}): Promise<{
  isValid: boolean;
  reason?: string;
  amountPaise?: number;
  currency?: string;
  status?: string;
  providerOrderId?: string;
}> {
  const creds = await getRazorpayCredentials(params.branchId);

  // A mock signature is never accepted in production and requires explicit
  // opt-in outside production for local automated integration tests only.
  if (!creds.keySecret) {
    const allowMockGateway = canUseMockPaymentGateway({
      nodeEnv: process.env.NODE_ENV,
      explicitOptIn: process.env.PAYMENT_ALLOW_MOCK_GATEWAY,
    });
    if (allowMockGateway && params.orderId.startsWith('order_mock_')) {
      return { isValid: true, amountPaise: undefined, currency: 'INR', status: 'mock', providerOrderId: params.orderId };
    }
    return { isValid: false, reason: 'Razorpay Key Secret is not configured on server.' };
  }

  const expectedSignature = crypto
    .createHmac('sha256', creds.keySecret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest('hex');

  const isValid = Boolean(params.signature) && expectedSignature === params.signature;
  if (!isValid) {
    return { isValid: false, reason: 'Cryptographic HMAC SHA256 signature verification failed.' };
  }

  // Checkout HMAC proves the order/payment pair, but does not prove capture or
  // the paid amount. Query Razorpay from the server before creating an official receipt.
  try {
    const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
    const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(params.paymentId)}`, {
      method: 'GET',
      headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });
    if (!response.ok) {
      return { isValid: false, reason: 'Could not confirm payment status with Razorpay.' };
    }
    const payment = await response.json();
    const providerOrderId = String(payment.order_id || '');
    const status = String(payment.status || '').toLowerCase();
    const amountPaise = Number(payment.amount);
    const currency = String(payment.currency || '').toUpperCase();
    if (
      providerOrderId !== params.orderId ||
      status !== 'captured' ||
      !Number.isSafeInteger(amountPaise) ||
      amountPaise <= 0 ||
      currency !== 'INR'
    ) {
      return { isValid: false, reason: 'Razorpay payment is not captured or its order, amount, or currency is invalid.' };
    }
    return { isValid: true, amountPaise, currency, status, providerOrderId };
  } catch (error) {
    console.error('[Razorpay payment status lookup failed]', error);
    return { isValid: false, reason: 'Could not securely confirm payment status with Razorpay.' };
  }
}
