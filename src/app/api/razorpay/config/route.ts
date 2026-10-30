import { NextResponse } from 'next/server';
import { getRazorpayCredentials } from '@/lib/razorpay-server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getRequestPrincipal } from '@/lib/api-auth';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || undefined;
    const creds = await getRazorpayCredentials(branchId);

    return NextResponse.json({
      success: true,
      configured: Boolean(creds.keyId),
      keyId: creds.keyId,
      enabled: creds.enabled,
      testMode: creds.testMode,
      instituteName: creds.instituteName,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch Razorpay config' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const principal = await getRequestPrincipal(request);
    if (!principal) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    if (!principal.isSuperAdmin && !principal.isAdmin) {
      return NextResponse.json({ success: false, error: 'Only Central Admin can configure Razorpay. Branch users can update only their UPI ID in Fee Hub.' }, { status: 403 });
    }

    const body = await request.json();
    const { keyId, keySecret, branchId, enabled = true, testMode, instituteName } = body;

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json(
        { success: false, error: 'Database service is currently unavailable.' },
        { status: 503 }
      );
    }
    const docRef = db.collection('system_settings').doc('razorpay_config');
    const snap = await docRef.get();
    const existing = snap.exists ? snap.data() || {} : {};

    const cleanKeyId = (keyId || '').trim();
    const cleanKeySecret = (keySecret || '').trim();

    if (branchId) {
      const branches = existing.branches || {};
      branches[branchId] = {
        keyId: cleanKeyId,
        ...(cleanKeySecret ? { keySecret: cleanKeySecret } : (branches[branchId]?.keySecret ? { keySecret: branches[branchId].keySecret } : {})),
        enabled: Boolean(enabled),
        testMode: testMode ?? cleanKeyId.startsWith('rzp_test_'),
        instituteName: instituteName || existing.globalName || 'SGPC Institution',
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
        keyId: cleanKeyId,
        ...(cleanKeySecret ? { keySecret: cleanKeySecret } : (existing.keySecret ? { keySecret: existing.keySecret } : {})),
        enabled: Boolean(enabled),
        testMode: testMode ?? cleanKeyId.startsWith('rzp_test_'),
        globalName: instituteName || existing.globalName || 'SGPC Institution',
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    }

    return NextResponse.json({
      success: true,
      message: 'Razorpay configuration saved successfully.',
    });
  } catch (error: any) {
    console.error('Error saving Razorpay config:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to save Razorpay config' },
      { status: 500 }
    );
  }
}
