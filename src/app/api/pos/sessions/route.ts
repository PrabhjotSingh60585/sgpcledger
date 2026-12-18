import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { authenticatePosRequest, buildPosAuthError } from '@/lib/pos-auth';
import type { PosSession, PosSessionOpenInput, PosSessionCloseInput } from '@/lib/pos-types';
import type { Query, DocumentData } from 'firebase-admin/firestore';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const openSchema = z.object({
  deviceId: z.string().min(1, 'Device ID is required.'),
  branchId: z.string().min(1, 'Branch ID is required.'),
  openedBy: z.string().min(1, 'Opened by is required.'),
  openedByName: z.string().optional(),
  notes: z.string().optional(),
});

const closeSchema = z.object({
  sessionId: z.string().min(1, 'Session ID is required.'),
  closedBy: z.string().optional(),
  notes: z.string().optional(),
});

function generateSessionId(): string {
  return `pos_session_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function posAuthResponse(auth: { authenticated: boolean; error?: { status: number } }) {
  if (!auth.authenticated) {
    const err = buildPosAuthError(auth as any);
    return { response: NextResponse.json(err, { status: err.status }), handled: true };
  }
  return { handled: false };
}

/** GET /api/pos/sessions — list POS sessions */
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
    const status = url.searchParams.get('status') as PosSession['status'] | undefined;
    const deviceId = url.searchParams.get('deviceId') || undefined;

    let query: Query<DocumentData> = db.collection('pos_sessions');
    if (branchId) query = query.where('branchId', '==', branchId);
    if (status) query = query.where('status', '==', status);
    if (deviceId) query = query.where('deviceId', '==', deviceId);

    const snapshot = await query.orderBy('openedAt', 'desc').get();
    const sessions: PosSession[] = snapshot.docs.map((doc) => ({
      sessionId: doc.id,
      ...(doc.data() as Partial<PosSession>),
    })) as PosSession[];

    return NextResponse.json({
      success: true,
      sessions,
      count: sessions.length,
      authenticatedVia: auth.via,
      branchId: auth.branchId,
    });
  } catch (error: unknown) {
    console.error('POS sessions list error:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to list POS sessions.' },
      { status: 500 }
    );
  }
}

/** POST /api/pos/sessions — open a new POS session */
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

    const body = (await req.json().catch(() => ({}))) as Partial<PosSessionOpenInput>;
    const parsed = openSchema.safeParse(body);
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

    const { deviceId, branchId, openedBy, openedByName, notes } = parsed.data;

    // Verify the device exists and is active
    const deviceDoc = await db.collection('pos_devices').doc(deviceId).get();
    if (!deviceDoc.exists) {
      return NextResponse.json(
        { success: false, error: 'POS device not found.' },
        { status: 404 }
      );
    }

    const device = deviceDoc.data() as any;
    if (device.status !== 'active') {
      return NextResponse.json(
        { success: false, error: 'POS device is not active.' },
        { status: 400 }
      );
    }

    // Check for an existing open session for this device
    const openSessionQuery: any = await db
      .collection('pos_sessions')
      .where('deviceId', '==', deviceId)
      .where('status', '==', 'open')
      .limit(1)
      .get();
    if (!openSessionQuery.empty) {
      return NextResponse.json(
        { success: false, error: 'Device already has an open session.' },
        { status: 409 }
      );
    }

    const sessionId = generateSessionId();
    const session: PosSession = {
      sessionId,
      deviceId,
      deviceName: device.name,
      branchId: branchId || auth.branchId || device.branchId,
      status: 'open',
      openedAt: new Date().toISOString(),
      openedBy: openedBy!,
      openedByName: openedByName || openedBy,
      totalAmount: 0,
      transactionCount: 0,
      notes: notes ?? undefined,
    };

    await db.collection('pos_sessions').doc(sessionId).set(session);

    return NextResponse.json({
      success: true,
      session,
      message: 'POS session opened.',
      authenticatedVia: auth.via,
    }, { status: 201 });
  } catch (error: unknown) {
    console.error('POS session open error:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to open POS session.' },
      { status: 500 }
    );
  }
}

/** PATCH /api/pos/sessions — close a POS session */
export async function PATCH(req: Request) {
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

    const body = (await req.json().catch(() => ({}))) as Partial<PosSessionCloseInput>;
    const parsed = closeSchema.safeParse(body);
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

    const { sessionId, closedBy, notes } = parsed.data;

    const sessionDoc = await db.collection('pos_sessions').doc(sessionId).get();
    if (!sessionDoc.exists) {
      return NextResponse.json(
        { success: false, error: 'POS session not found.' },
        { status: 404 }
      );
    }

    const session = sessionDoc.data() as any;
    if (session.status !== 'open') {
      return NextResponse.json(
        { success: false, error: 'Session is not open.' },
        { status: 400 }
      );
    }

    if (auth.branchId && session.branchId && session.branchId !== auth.branchId) {
      return NextResponse.json(
        { success: false, error: 'Session belongs to a different branch.' },
        { status: 403 }
      );
    }

    await db.collection('pos_sessions').doc(sessionId).update({
      status: 'closed',
      closedAt: new Date().toISOString(),
      closedBy: closedBy ?? auth.deviceId ?? 'system',
      notes: notes !== undefined ? notes : session.notes,
    });

    const updatedDoc = await db.collection('pos_sessions').doc(sessionId).get();
    const updated: PosSession = {
      sessionId: updatedDoc.id,
      ...(updatedDoc.data() as Partial<PosSession>),
    } as PosSession;

    return NextResponse.json({
      success: true,
      session: updated,
      message: 'POS session closed.',
      authenticatedVia: auth.via,
    });
  } catch (error: unknown) {
    console.error('POS session close error:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to close POS session.' },
      { status: 500 }
    );
  }
}
