import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getRequestPrincipal } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || 'main_branch';
    const db = getAdminDb();

    if (!db) {
      return NextResponse.json({ success: true, configured: false, enabled: false, testMode: true });
    }

    const docSnap = await db.collection('branch_payment_gateways').doc(`${branchId}_cashfree`).get();
    if (!docSnap.exists) {
      // Also check fallback in system_settings/cashfree_{branchId}
      const sysSnap = await db.collection('system_settings').doc(`cashfree_${branchId}`).get();
      if (sysSnap.exists) {
        const d = sysSnap.data() || {};
        return NextResponse.json({
          success: true,
          configured: Boolean(d.appId),
          appId: d.appId || '',
          apiVersion: d.apiVersion || '2023-08-01',
          testMode: d.environment !== 'PRODUCTION',
          enabled: d.enabled !== false,
        });
      }
      return NextResponse.json({ success: true, configured: false, enabled: false, testMode: true });
    }

    const data = docSnap.data() || {};
    return NextResponse.json({
      success: true,
      configured: Boolean(data.appId),
      appId: data.appId || '',
      apiVersion: data.apiVersion || '2023-08-01',
      testMode: data.environment !== 'PRODUCTION',
      enabled: data.enabled !== false,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const principal = await getRequestPrincipal(request);
    if (!principal) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { branchId, appId, secretKey, apiVersion, testMode, enabled, instituteName } = body;

    if (!branchId || !appId) {
      return NextResponse.json({ success: false, error: 'Branch ID and Cashfree App ID are required.' }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 500 });
    }

    const docRef = db.collection('branch_payment_gateways').doc(`${branchId}_cashfree`);
    const existing = await docRef.get();
    const existingData = existing.exists ? existing.data() || {} : {};

    const updatedData: Record<string, any> = {
      branchId,
      gateway: 'cashfree',
      appId: String(appId).trim(),
      apiVersion: apiVersion || '2023-08-01',
      environment: testMode ? 'SANDBOX' : 'PRODUCTION',
      enabled: enabled !== false,
      instituteName: instituteName || 'SGPC Institution',
      updatedAt: new Date().toISOString(),
      updatedBy: (principal as any).email || principal.uid,
    };

    if (secretKey && String(secretKey).trim().length > 0) {
      updatedData.secretKey = String(secretKey).trim();
    } else if (existingData.secretKey) {
      updatedData.secretKey = existingData.secretKey;
    }

    await docRef.set(updatedData, { merge: true });

    return NextResponse.json({
      success: true,
      message: 'Cashfree payment gateway configuration saved successfully.',
      configured: true,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
