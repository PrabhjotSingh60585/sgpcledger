import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { authenticatePosRequest, buildPosAuthError } from '@/lib/pos-auth';
import type { PosDevice } from '@/lib/pos-types';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  type: z.enum(['billing-counter', 'kiosk', 'mobile']).optional(),
  branchId: z.string().min(1).optional(),
  branchCode: z.string().optional(),
  apiKey: z.string().min(1).optional(),
  ipWhitelist: z.array(z.string()).optional(),
  enforceIpWhitelist: z.boolean().optional(),
  status: z.enum(['active', 'inactive', 'blocked', 'pending']).optional(),
  notes: z.string().optional(),
});

function posAuthResponse(auth: { authenticated: boolean; error?: { status: number } }) {
  if (!auth.authenticated) {
    const err = buildPosAuthError(auth as any);
    return { response: NextResponse.json(err, { status: err.status }), handled: true };
  }
  return { handled: false };
}

/** GET /api/pos/devices/[deviceId] — get a single POS device */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ deviceId: string }> }
) {
  try {
    const { deviceId } = await params;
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

    const deviceDoc = await db.collection('pos_devices').doc(deviceId).get();
    if (!deviceDoc.exists) {
      return NextResponse.json(
        { success: false, error: 'POS device not found.' },
        { status: 404 }
      );
    }

    const device: PosDevice = {
      deviceId: deviceDoc.id,
      ...(deviceDoc.data() as Partial<PosDevice>),
    } as PosDevice;

    if (auth.branchId && device.branchId && device.branchId !== auth.branchId) {
      return NextResponse.json(
        { success: false, error: 'Device belongs to a different branch.' },
        { status: 403 }
      );
    }

    return NextResponse.json({
      success: true,
      device,
      authenticatedVia: auth.via,
    });
  } catch (error: unknown) {
    console.error('POS device get error:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to get POS device.' },
      { status: 500 }
    );
  }
}

/** PUT /api/pos/devices/[deviceId] — update a POS device */
export async function PUT(
  req: Request,
  { params }: { params: Promise<{ deviceId: string }> }
) {
  try {
    const { deviceId } = await params;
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

    const deviceDoc = await db.collection('pos_devices').doc(deviceId).get();
    if (!deviceDoc.exists) {
      return NextResponse.json(
        { success: false, error: 'POS device not found.' },
        { status: 404 }
      );
    }

    const existing: PosDevice = {
      deviceId: deviceDoc.id,
      ...(deviceDoc.data() as Partial<PosDevice>),
    } as PosDevice;

    if (auth.branchId && existing.branchId && existing.branchId !== auth.branchId) {
      return NextResponse.json(
        { success: false, error: 'Device belongs to a different branch.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as any;
    const parsed = updateSchema.safeParse(body);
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

    const updateData: Partial<PosDevice> = { ...parsed.data };
    if (updateData.branchId === undefined) updateData.branchId = existing.branchId;

    await db.collection('pos_devices').doc(deviceId).update(updateData);

    const updatedDoc = await db.collection('pos_devices').doc(deviceId).get();
    const updated: PosDevice = {
      deviceId: updatedDoc.id,
      ...(updatedDoc.data() as Partial<PosDevice>),
    } as PosDevice;

    return NextResponse.json({
      success: true,
      device: updated,
      message: 'POS device updated.',
      authenticatedVia: auth.via,
    });
  } catch (error: unknown) {
    console.error('POS device update error:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to update POS device.' },
      { status: 500 }
    );
  }
}

/** DELETE /api/pos/devices/[deviceId] — block (soft-delete) a POS device */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ deviceId: string }> }
) {
  try {
    const { deviceId } = await params;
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

    const deviceDoc = await db.collection('pos_devices').doc(deviceId).get();
    if (!deviceDoc.exists) {
      return NextResponse.json(
        { success: false, error: 'POS device not found.' },
        { status: 404 }
      );
    }

    const existing: PosDevice = {
      deviceId: deviceDoc.id,
      ...(deviceDoc.data() as Partial<PosDevice>),
    } as PosDevice;

    if (auth.branchId && existing.branchId && existing.branchId !== auth.branchId) {
      return NextResponse.json(
        { success: false, error: 'Device belongs to a different branch.' },
        { status: 403 }
      );
    }

    await db.collection('pos_devices').doc(deviceId).update({
      status: 'blocked',
      blockedAt: new Date().toISOString(),
      blockedBy: auth.deviceId ?? 'system',
    });

    return NextResponse.json({
      success: true,
      message: 'POS device blocked (soft-deleted).',
      authenticatedVia: auth.via,
    });
  } catch (error: unknown) {
    console.error('POS device delete error:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to delete POS device.' },
      { status: 500 }
    );
  }
}
