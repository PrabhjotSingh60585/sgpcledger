import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { getAdminDb } from '@/lib/firebase-admin';
import { authenticatePosRequest, buildPosAuthError } from '@/lib/pos-auth';
import type { PosDevice, PosDeviceRegisterInput } from '@/lib/pos-types';
import type { Query, DocumentData } from 'firebase-admin/firestore';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const registerSchema = z.object({
  name: z.string().min(1, 'Device name is required.'),
  type: z.enum(['billing-counter', 'kiosk', 'mobile']).optional(),
  branchId: z.string().min(1, 'Branch ID is required.'),
  branchCode: z.string().optional(),
  ipWhitelist: z.array(z.string()).optional(),
  enforceIpWhitelist: z.boolean().optional(),
  status: z.enum(['active', 'inactive', 'blocked', 'pending']).optional(),
  notes: z.string().optional(),
});

function generateDeviceId(): string {
  return `pos_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function generateDeviceApiKey(): string {
  return `pos_live_${randomBytes(24).toString('base64url')}`;
}

function posAuthResponse(auth: { authenticated: boolean; error?: { status: number } }) {
  if (!auth.authenticated) {
    const err = buildPosAuthError(auth as any);
    return { response: NextResponse.json(err, { status: err.status }), handled: true };
  }
  return { handled: false };
}

/** GET /api/pos/devices — list POS devices (with optional branch filter) */
export async function GET(req: Request) {
  try {
    const auth = await authenticatePosRequest(req);
    const handled = posAuthResponse(auth);
    if (handled.handled) return handled.response!;

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json(
        { success: false, error: 'Firestore is not initialized.' },
        { status: 503 }
      );
    }

    const url = new URL(req.url);
    const branchId = url.searchParams.get('branchId') || auth.branchId || undefined;
    const status = url.searchParams.get('status') as PosDevice['status'] | undefined;

    let query: Query<DocumentData> = db.collection('pos_devices');
    if (branchId) query = query.where('branchId', '==', branchId);
    if (status) query = query.where('status', '==', status);

    const snapshot = await query.get();
    const devices: PosDevice[] = snapshot.docs.map((doc) => ({
      deviceId: doc.id,
      ...(doc.data() as Partial<PosDevice>),
    })) as PosDevice[];

    return NextResponse.json({
      success: true,
      devices,
      count: devices.length,
      authenticatedVia: auth.via,
      branchId: auth.branchId,
    });
  } catch (error: unknown) {
    console.error('POS devices list error:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to list POS devices.' },
      { status: 500 }
    );
  }
}

/** POST /api/pos/devices — register a new POS device */
export async function POST(req: Request) {
  try {
    const auth = await authenticatePosRequest(req);
    const handled = posAuthResponse(auth);
    if (handled.handled) return handled.response!;

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json(
        { success: false, error: 'Firestore is not initialized.' },
        { status: 503 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Partial<PosDeviceRegisterInput>;
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation failed.',
          issues: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { name, type, branchId, branchCode, ipWhitelist, enforceIpWhitelist, status, notes } = parsed.data;

    const deviceId = generateDeviceId();
    const apiKey = generateDeviceApiKey();

    const device: PosDevice = {
      deviceId,
      name: name!,
      type: type || 'billing-counter',
      branchId: branchId || auth.branchId,
      branchCode: branchCode ?? undefined,
      apiKey,
      ipWhitelist: ipWhitelist ?? [],
      enforceIpWhitelist: enforceIpWhitelist ?? false,
      status: status || 'active',
      registeredAt: new Date().toISOString(),
      registeredBy: auth.deviceId ?? 'system',
      notes: notes ?? undefined,
    };

    await db.collection('pos_devices').doc(deviceId).set(device);

    return NextResponse.json({
      success: true,
      device,
      message: 'POS device registered. Save the API key — it will not be shown again.',
      authenticatedVia: auth.via,
    }, { status: 201 });
  } catch (error: unknown) {
    console.error('POS device register error:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to register POS device.' },
      { status: 500 }
    );
  }
}
