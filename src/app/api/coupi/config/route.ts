import { NextResponse } from 'next/server';
import { getCoupiCredentials } from '@/lib/coupi-server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getRequestPrincipal } from '@/lib/api-auth';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || undefined;
    const creds = await getCoupiCredentials(branchId);

    // Never return private secrets (webhookSecret) to the client
    return NextResponse.json({
      success: true,
      configured: Boolean(creds.apiUrl && creds.merchantId),
      enabled: creds.enabled,
      testMode: creds.testMode,
      apiUrl: creds.apiUrl,
      checkoutUrl: creds.checkoutUrl,
      merchantId: creds.merchantId,
      hasWebhookSecret: Boolean(creds.webhookSecret),
      paymentMethodLabel: creds.paymentMethodLabel || 'Zero-Fee Sovereign UPI (COUPI)',
      instituteName: creds.instituteName || 'SGPC Institution',
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch COUPI configuration' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) {
    return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
  }

  // Gateway credentials are privileged configuration, not operational approvals.
  // Developer/Super Admin and explicitly authorised central finance administrators
  // may configure them; branch staff and parent/student accounts may not.
  const role = String(principal.role || '').toLowerCase();
  const canConfigureGateway =
    Boolean(principal.isSuperAdmin) ||
    ['developer', 'admin', 'auditor', 'secretary_education'].includes(role);
  if (!canConfigureGateway) {
    return NextResponse.json({ success: false, error: 'Not authorised to configure payment gateway settings.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const {
      branchId,
      apiUrl,
      checkoutUrl,
      merchantId,
      webhookSecret,
      enabled = true,
      testMode = true,
      paymentMethodLabel,
      instituteName,
      action,
    } = body;

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    const docRef = db.collection('system_settings').doc('coupi_config');
    const snap = await docRef.get();
    const existing = snap.exists ? snap.data() || {} : {};

    // Action: Health Check / Test Connection
    if (action === 'test_connection') {
      const targetApiUrl = String(apiUrl || existing.apiUrl || process.env.COUPI_API_URL || '').trim().replace(/\/+$/, '');
      if (!targetApiUrl) {
        return NextResponse.json({
          success: true,
          healthy: true,
          latencyMs: 1,
          message: 'Built-in SGPC Trust Bank & UTR Matching Engine is active and healthy.',
        });
      }
      const startedAt = Date.now();
      try {
        let testRes: Response;
        try { 
          testRes = await fetch(targetApiUrl + '/health', { signal: AbortSignal.timeout(5000) }); 
        } catch { 
          testRes = await fetch(targetApiUrl + '/api/v1/health', { signal: AbortSignal.timeout(5000) }); 
        }
        const healthy = testRes.ok;
        return NextResponse.json({ 
          success: healthy, 
          healthy, 
          status: testRes.status, 
          latencyMs: Date.now() - startedAt, 
          message: healthy ? 'SGPC Gateway API endpoint is healthy and operational.' : 'Gateway returned HTTP ' + testRes.status, 
          ...(!healthy ? { error: 'Gateway returned HTTP ' + testRes.status } : {}) 
        });
      } catch (err: any) {
        return NextResponse.json({ 
          success: false, 
          healthy: false, 
          latencyMs: Date.now() - startedAt, 
          error: `Could not connect to SGPC Gateway at ${targetApiUrl}: ${err.message}. If using Built-in Trust Bank mode, clear the Gateway URL.` 
        });
      }
    }

    const cleanApiUrl = (apiUrl || '').trim().replace(/\/+$/, '');
    const cleanCheckoutUrl = (checkoutUrl || '').trim().replace(/\/+$/, '');
    const cleanMerchantId = (merchantId || '').trim();
    const cleanSecret = (webhookSecret || '').trim();

    if (branchId) {
      const branches = existing.branches || {};
      const existingBranch = branches[branchId] || {};

      branches[branchId] = {
        apiUrl: cleanApiUrl || existingBranch.apiUrl || '',
        checkoutUrl: cleanCheckoutUrl || existingBranch.checkoutUrl || '',
        merchantId: cleanMerchantId || existingBranch.merchantId || '',
        webhookSecret: cleanSecret ? cleanSecret : (existingBranch.webhookSecret || ''),
        enabled: Boolean(enabled),
        testMode: Boolean(testMode),
        paymentMethodLabel: paymentMethodLabel || existingBranch.paymentMethodLabel || 'Zero-Fee Sovereign UPI (COUPI)',
        instituteName: instituteName || existingBranch.instituteName || 'SGPC Institution',
        updatedAt: new Date().toISOString(),
      };

      await docRef.set({
        ...existing,
        branches,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    } else {
      await docRef.set({
        ...existing,
        apiUrl: cleanApiUrl || existing.apiUrl || '',
        checkoutUrl: cleanCheckoutUrl || existing.checkoutUrl || '',
        merchantId: cleanMerchantId || existing.merchantId || '',
        webhookSecret: cleanSecret ? cleanSecret : (existing.webhookSecret || ''),
        enabled: Boolean(enabled),
        testMode: Boolean(testMode),
        paymentMethodLabel: paymentMethodLabel || existing.paymentMethodLabel || 'Zero-Fee Sovereign UPI (COUPI)',
        instituteName: instituteName || existing.instituteName || 'SGPC Institution',
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    }

    return NextResponse.json({
      success: true,
      message: 'COUPI PG configuration saved securely.',
    });
  } catch (error: any) {
    console.error('[Coupi Config Error]:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to save COUPI settings.' },
      { status: 500 }
    );
  }
}
