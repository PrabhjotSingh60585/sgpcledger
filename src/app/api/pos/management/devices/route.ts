import { randomBytes } from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type { PosDevice } from '@/lib/pos-types';

export const dynamic = 'force-dynamic';

const deviceSchema = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(['billing-counter', 'kiosk', 'mobile']).default('billing-counter'),
  branchId: z.string().trim().min(1).max(160),
  printerWidth: z.enum(['80mm', '58mm', 'standard']).default('80mm'),
  autoPrintReceipt: z.boolean().default(true),
  terminalModel: z.string().trim().max(100).optional(),
});

const statusSchema = z.object({
  deviceId: z.string().min(1),
  status: z.enum(['active', 'inactive', 'blocked']),
});

function scopedBranchId(context: NonNullable<Awaited<ReturnType<typeof getAdminRequestContext>>>) {
  return context.profile.branchId || context.profile.branchCode || context.uid;
}

async function authorize(request: Request) {
  const context = await getAdminRequestContext(request);
  if (!context) return { response: NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 }) };
  if (!context.isBranch && !context.isAdmin && !context.isExecutive && !context.isSuperAdmin) {
    return { response: NextResponse.json({ success: false, error: 'You are not allowed to manage POS devices.' }, { status: 403 }) };
  }
  const db = getAdminDb();
  if (!db) return { response: NextResponse.json({ success: false, error: 'Firestore is not initialized.' }, { status: 503 }) };
  return { context, db };
}

export async function GET(request: Request) {
  const access = await authorize(request);
  if (access.response) return access.response;
  const { context, db } = access;
  const requestedBranch = new URL(request.url).searchParams.get('branchId') || '';
  const branchId = context.isBranch ? scopedBranchId(context) : requestedBranch || scopedBranchId(context);
  if (!branchId) return NextResponse.json({ success: false, error: 'Select a branch to load POS devices.' }, { status: 400 });

  try {
    const snapshot = await db.collection('pos_devices').where('branchId', '==', branchId).get();
    const devices = snapshot.docs.map((doc) => {
      const { apiKey: _apiKey, ...device } = doc.data() as PosDevice;
      return { ...device, deviceId: doc.id };
    });
    return NextResponse.json({ success: true, devices, branchId }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[POS management] Device list failed:', error);
    return NextResponse.json({ success: false, error: 'Could not load POS devices.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const access = await authorize(request);
  if (access.response) return access.response;
  const { context, db } = access;
  const parsed = deviceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, error: 'Enter a device name and valid branch.' }, { status: 400 });

  const branchId = context.isBranch ? scopedBranchId(context) : parsed.data.branchId;
  if (!branchId) return NextResponse.json({ success: false, error: 'Your account is not linked to a branch.' }, { status: 400 });

  try {
    const deviceId = `pos_${randomBytes(9).toString('hex')}`;
    const apiKey = `pos_live_${randomBytes(32).toString('base64url')}`;
    const device: PosDevice = {
      deviceId,
      name: parsed.data.name,
      type: parsed.data.type,
      branchId,
      apiKey,
      status: 'active',
      printerWidth: parsed.data.printerWidth,
      autoPrintReceipt: parsed.data.autoPrintReceipt,
      terminalModel: parsed.data.terminalModel || '',
      registeredAt: new Date().toISOString(),
      registeredBy: context.uid,
      ipWhitelist: [],
      enforceIpWhitelist: false,
    };
    await db.collection('pos_devices').doc(deviceId).set(device);
    return NextResponse.json({ success: true, device, message: 'Device registered. Copy the API key now; it is shown only once.' }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[POS management] Device registration failed:', error);
    return NextResponse.json({ success: false, error: 'Could not register the POS device.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const access = await authorize(request);
  if (access.response) return access.response;
  const { context, db } = access;
  const parsed = statusSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, error: 'Choose a valid device and status.' }, { status: 400 });
  try {
    const ref = db.collection('pos_devices').doc(parsed.data.deviceId);
    const snapshot = await ref.get();
    if (!snapshot.exists) return NextResponse.json({ success: false, error: 'POS device not found.' }, { status: 404 });
    const device = snapshot.data() as PosDevice;
    if (context.isBranch && device.branchId !== scopedBranchId(context)) {
      return NextResponse.json({ success: false, error: 'Device belongs to a different branch.' }, { status: 403 });
    }
    await ref.update({ status: parsed.data.status, updatedAt: new Date().toISOString(), updatedBy: context.uid });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[POS management] Device update failed:', error);
    return NextResponse.json({ success: false, error: 'Could not update the POS device.' }, { status: 500 });
  }
}
