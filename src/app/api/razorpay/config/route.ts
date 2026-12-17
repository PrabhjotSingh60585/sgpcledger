import { NextResponse } from 'next/server';
import { getRazorpayCredentials } from '@/lib/razorpay-server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';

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
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to fetch Razorpay config' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const authContext = await getAdminRequestContext(request);
    if (!authContext) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    if (!authContext.isBranch) {
      return NextResponse.json({ success: false, error: 'Only the assigned branch account can configure its own Razorpay settings.' }, { status: 403 });
    }

    const body = await request.json();
    const { keyId, keySecret, branchId, enabled = true, testMode, instituteName } = body;
    const requestedBranchId = String(branchId || '').trim();
    const assignedBranchId = String(authContext.profile.branchId || authContext.profile.branchCode || authContext.uid).trim();
    if (!requestedBranchId || requestedBranchId !== assignedBranchId) {
      return NextResponse.json({ success: false, error: 'You can configure payment settings only for your assigned branch.' }, { status: 403 });
    }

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
      branches[requestedBranchId] = {
        keyId: cleanKeyId,
        ...(cleanKeySecret ? { keySecret: cleanKeySecret } : (branches[requestedBranchId]?.keySecret ? { keySecret: branches[requestedBranchId].keySecret } : {})),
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
    }

    return NextResponse.json({
      success: true,
      message: 'Razorpay configuration saved successfully.',
    });
  } catch (error: unknown) {
    console.error('Error saving Razorpay config:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to save Razorpay config' },
      { status: 500 }
    );
  }
}
