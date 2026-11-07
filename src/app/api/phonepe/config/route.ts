import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getPhonePeCredentials } from '@/lib/phonepe-server';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const branchId = searchParams.get('branchId') || undefined;
  const config = await getPhonePeCredentials(branchId);
  return NextResponse.json({ success: true, configured: Boolean(config.clientId && config.clientSecret), enabled: config.enabled, testMode: config.testMode, hasClientSecret: Boolean(config.clientSecret), hasWebhookCredentials: Boolean(config.webhookUsername && config.webhookPassword), clientId: config.clientId, clientVersion: config.clientVersion, instituteName: config.instituteName });
}

export async function POST(request: Request) {
  try {
    const context = await getAdminRequestContext(request);
    if (!context) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    if (!context.isBranch) return NextResponse.json({ success: false, error: 'Only a branch account can configure its own PhonePe gateway.' }, { status: 403 });
    const body = await request.json();
    const assignedBranchId = String(context.profile.branchId || context.profile.branchCode || context.uid).trim();
    const branchId = String(body.branchId || '').trim();
    if (!branchId || branchId !== assignedBranchId) return NextResponse.json({ success: false, error: 'You can only configure the PhonePe gateway for your assigned branch.' }, { status: 403 });
    const clientId = String(body.clientId || '').trim();
    const clientSecret = String(body.clientSecret || '').trim();
    const webhookUsername = String(body.webhookUsername || '').trim();
    const webhookPassword = String(body.webhookPassword || '').trim();
    const clientVersion = Number(body.clientVersion || 1);
    if (!clientId || !Number.isInteger(clientVersion) || clientVersion < 1) return NextResponse.json({ success: false, error: 'Enter a valid PhonePe Client ID and client version.' }, { status: 400 });
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database service is unavailable.' }, { status: 503 });
    const ref = db.collection('system_settings').doc('phonepe_pg_config');
    const snap = await ref.get();
    const existing = snap.exists ? snap.data() || {} : {};
    const previous = existing.branches?.[branchId] || {};
    if (!clientSecret && !previous.clientSecret) return NextResponse.json({ success: false, error: 'Enter the PhonePe Client Secret to finish setup.' }, { status: 400 });
    await ref.set({ ...existing, branches: { ...(existing.branches || {}), [branchId]: {
      ...previous, clientId, ...(clientSecret ? { clientSecret } : {}), clientVersion,
      ...(webhookUsername ? { webhookUsername } : {}), ...(webhookPassword ? { webhookPassword } : {}),
      enabled: body.enabled !== false, testMode: body.testMode !== false,
      instituteName: String(body.instituteName || context.profile.branchName || 'SGPC Institution').trim(), updatedAt: new Date().toISOString(),
    } }, updatedAt: new Date().toISOString() }, { merge: true });
    return NextResponse.json({ success: true, message: 'PhonePe configuration saved securely for this branch.' });
  } catch (error: any) {
    console.error('[phonepe-config] Save failed:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Could not save PhonePe settings.' }, { status: 500 });
  }
}
