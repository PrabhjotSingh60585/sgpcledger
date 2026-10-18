import crypto from 'crypto';
import { getAdminDb } from '@/lib/firebase-admin';

export interface CoupiGatewayConfig {
  apiUrl: string;            // Payment Core API or checkout proxy base URL (e.g. https://pay.yourdomain.com or http://localhost:6100)
  checkoutUrl: string;       // Hosted Checkout Portal URL (e.g. https://pay.yourdomain.com or http://localhost:7000)
  merchantId: string;        // Public merchant ID UUID
  webhookSecret: string;     // Secret used to sign and verify HMAC-SHA256 webhooks
  enabled: boolean;          // Whether COUPI is enabled for collections
  testMode: boolean;         // Sandbox / test indicator
  paymentMethodLabel?: string;
  instituteName?: string;
  updatedAt?: string;
}

/**
 * Retrieves COUPI PG credentials for a specific branch or globally.
 * Precedence:
 * 1. Firestore `system_settings/coupi_config` (branch specific override or global)
 * 2. Environment variables:
 *    - COUPI_API_URL / NEXT_PUBLIC_COUPI_API_URL
 *    - COUPI_CHECKOUT_URL / NEXT_PUBLIC_COUPI_CHECKOUT_URL
 *    - COUPI_MERCHANT_ID / NEXT_PUBLIC_COUPI_MERCHANT_ID
 *    - COUPI_WEBHOOK_SECRET
 *    - COUPI_ENABLED
 */
export async function getCoupiCredentials(branchId?: string): Promise<CoupiGatewayConfig> {
  let apiUrl = (process.env.COUPI_API_URL || process.env.NEXT_PUBLIC_COUPI_API_URL || 'http://localhost:6100').replace(/\/+$/, '');
  let checkoutUrl = (process.env.COUPI_CHECKOUT_URL || process.env.NEXT_PUBLIC_COUPI_CHECKOUT_URL || 'http://localhost:7000').replace(/\/+$/, '');
  let merchantId = process.env.COUPI_MERCHANT_ID || process.env.NEXT_PUBLIC_COUPI_MERCHANT_ID || '';
  let webhookSecret = process.env.COUPI_WEBHOOK_SECRET || '';
  let enabled = process.env.COUPI_ENABLED === 'true';
  let testMode = process.env.COUPI_TEST_MODE !== 'false';
  let paymentMethodLabel = 'Zero-Fee Sovereign UPI (COUPI)';
  let instituteName = 'SGPC Institution';

  try {
    const db = getAdminDb();
    if (db) {
      const snap = await db.collection('system_settings').doc('coupi_config').get();
      if (snap.exists) {
        const data = snap.data() || {};
        const branchData = branchId && data.branches?.[branchId] ? data.branches[branchId] : null;

        if (branchData && branchData.enabled !== undefined) {
          apiUrl = (branchData.apiUrl || data.apiUrl || apiUrl).replace(/\/+$/, '');
          checkoutUrl = (branchData.checkoutUrl || data.checkoutUrl || checkoutUrl).replace(/\/+$/, '');
          merchantId = branchData.merchantId || data.merchantId || merchantId;
          webhookSecret = branchData.webhookSecret || data.webhookSecret || webhookSecret;
          enabled = branchData.enabled === true;
          testMode = branchData.testMode ?? data.testMode ?? testMode;
          paymentMethodLabel = branchData.paymentMethodLabel || data.paymentMethodLabel || paymentMethodLabel;
          instituteName = branchData.instituteName || data.instituteName || instituteName;
        } else if (data.apiUrl || data.merchantId) {
          apiUrl = (data.apiUrl || apiUrl).replace(/\/+$/, '');
          checkoutUrl = (data.checkoutUrl || checkoutUrl).replace(/\/+$/, '');
          merchantId = data.merchantId || merchantId;
          webhookSecret = data.webhookSecret || webhookSecret;
          enabled = data.enabled === true;
          testMode = data.testMode ?? testMode;
          paymentMethodLabel = data.paymentMethodLabel || paymentMethodLabel;
          instituteName = data.instituteName || instituteName;
        }
      }
    }
  } catch (error) {
    console.warn('[Coupi Server] Could not read coupi_config from Firestore, using environment variables:', error);
  }

  return {
    apiUrl: apiUrl.trim(),
    checkoutUrl: checkoutUrl.trim(),
    merchantId: merchantId.trim(),
    webhookSecret: webhookSecret.trim(),
    enabled: enabled && Boolean(apiUrl),
    testMode,
    paymentMethodLabel,
    instituteName,
  };
}

/**
 * Initializes a new COUPI PG payment session.
 * Always computes amount from integer paise to avoid IEEE-754 floating point imprecision.
 */
export async function createCoupiPaymentSession(params: {
  orderId: string;
  amountInPaise: number;
  branchId?: string;
  studentId?: string;
  customer?: { fullName?: string; email?: string; phoneNumber?: string };
  returnUrl?: string;
  metadata?: Record<string, any>;
  idempotencyKey?: string;
}) {
  const config = await getCoupiCredentials(params.branchId);
  if (!config.enabled) {
    throw new Error('COUPI Payment Gateway is currently disabled for this institution or branch.');
  }

  // Convert paise to exact 2-decimal rupee string required by COUPI Core API
  const amountRupees = (params.amountInPaise / 100).toFixed(2);

  const url = `${config.apiUrl}/api/v1/payments`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (config.merchantId) {
    headers['X-Merchant-Id'] = config.merchantId;
  }
  if (params.idempotencyKey) {
    headers['Idempotency-Key'] = params.idempotencyKey;
  }

  const payload = {
    orderId: params.orderId,
    amount: amountRupees,
    currency: 'INR',
    returnUrl: params.returnUrl,
    customer: params.customer,
    metadata: {
      ...(params.metadata || {}),
      branchId: params.branchId || '',
      studentId: params.studentId || '',
      gateway: 'coupi',
    },
  };

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('[Coupi Payment Error]:', errorText);
    throw new Error(`COUPI Gateway Error [HTTP ${response.status}]: ${errorText}`);
  }

  const data = await response.json();
  return {
    paymentId: data.paymentId || data.id,
    orderId: data.orderId || params.orderId,
    amount: data.amount || amountRupees,
    amountPaise: data.amountPaise ? Number(data.amountPaise) : params.amountInPaise,
    currency: data.currency || 'INR',
    status: data.status || 'CREATED',
    checkoutUrl: data.checkoutUrl,
    portalUrl: config.checkoutUrl,
    merchantId: config.merchantId,
  };
}

/**
 * Queries payment status directly from COUPI PG core API.
 */
export async function getCoupiPaymentStatus(paymentId: string, branchId?: string) {
  const config = await getCoupiCredentials(branchId);
  const url = `${config.apiUrl}/api/v1/payments/${paymentId}`;
  
  const headers: Record<string, string> = {};
  if (config.merchantId) {
    headers['X-Merchant-Id'] = config.merchantId;
  }

  const response = await fetch(url, { headers });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`COUPI Get Payment Error [HTTP ${response.status}]: ${errorText}`);
  }

  return await response.json();
}

/**
 * Cryptographically verifies COUPI HMAC-SHA256 webhook signature.
 * Enforces raw unparsed body bytes and timingSafeEqual to prevent side-channel timing attacks.
 */
export function verifyCoupiWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
  webhookSecret: string;
}): { isValid: boolean; reason?: string } {
  const { rawBody, signatureHeader, webhookSecret } = params;

  if (!webhookSecret) {
    return { isValid: false, reason: 'COUPI Webhook secret is not configured on server.' };
  }
  if (!signatureHeader) {
    return { isValid: false, reason: 'Missing X-Gateway-Signature header.' };
  }

  const cleanSig = signatureHeader.startsWith('sha256=')
    ? signatureHeader.slice(7)
    : signatureHeader;

  const expectedHmacHex = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody, 'utf8')
    .digest('hex');

  const actualBuffer = Buffer.from(cleanSig, 'hex');
  const expectedBuffer = Buffer.from(expectedHmacHex, 'hex');

  if (actualBuffer.length !== expectedBuffer.length) {
    return { isValid: false, reason: 'Signature buffer length mismatch.' };
  }

  const isValid = crypto.timingSafeEqual(actualBuffer, expectedBuffer);
  return {
    isValid,
    reason: isValid ? undefined : 'HMAC-SHA256 signature mismatch.',
  };
}
