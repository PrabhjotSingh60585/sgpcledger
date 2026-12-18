import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { authenticatePosRequest, buildPosAuthError } from '@/lib/pos-auth';
import type { PosTransaction, PosTransactionInput } from '@/lib/pos-types';
import type { Query, DocumentData } from 'firebase-admin/firestore';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const transactionSchema = z.object({
  sessionId: z.string().min(1, 'Session ID is required.'),
  deviceId: z.string().min(1, 'Device ID is required.'),
  branchId: z.string().min(1, 'Branch ID is required.'),
  type: z.enum(['sale', 'return', 'void']),
  amount: z.number().positive('Amount must be positive.'),
  paymentMethod: z.enum(['cash', 'card', 'upi', 'cheque', 'online']),
  reference: z.string().optional(),
  customerName: z.string().optional(),
  processedBy: z.string().min(1, 'Processed by is required.'),
  processedByName: z.string().optional(),
  notes: z.string().optional(),
});

function generateTransactionId(): string {
  return `pos_txn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function posAuthResponse(auth: { authenticated: boolean; error?: { status: number } }) {
  if (!auth.authenticated) {
    const err = buildPosAuthError(auth as any);
    return { response: NextResponse.json(err, { status: err.status }), handled: true };
  }
  return { handled: false };
}

/** GET /api/pos/transactions — list POS transactions */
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
    const sessionId = url.searchParams.get('sessionId') || undefined;
    const deviceId = url.searchParams.get('deviceId') || undefined;
    const type = url.searchParams.get('type') as PosTransaction['type'] | undefined;

    let query: Query<DocumentData> = db.collection('pos_transactions');
    if (branchId) query = query.where('branchId', '==', branchId);
    if (sessionId) query = query.where('sessionId', '==', sessionId);
    if (deviceId) query = query.where('deviceId', '==', deviceId);
    if (type) query = query.where('type', '==', type);

    const snapshot = await query.orderBy('createdAt', 'desc').get();
    const transactions: PosTransaction[] = snapshot.docs.map((doc) => ({
      transactionId: doc.id,
      ...(doc.data() as Partial<PosTransaction>),
    })) as PosTransaction[];

    return NextResponse.json({
      success: true,
      transactions,
      count: transactions.length,
      authenticatedVia: auth.via,
      branchId: auth.branchId,
    });
  } catch (error: unknown) {
    console.error('POS transactions list error:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to list POS transactions.' },
      { status: 500 }
    );
  }
}

/** POST /api/pos/transactions — record a POS transaction */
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

    const body = (await req.json().catch(() => ({}))) as Partial<PosTransactionInput>;
    const parsed = transactionSchema.safeParse(body);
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

    const {
      sessionId,
      deviceId,
      branchId,
      type,
      amount,
      paymentMethod,
      reference,
      customerName,
      processedBy,
      processedByName,
      notes,
    } = parsed.data;

    // Verify the session exists and is open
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
        { success: false, error: 'POS session is not open.' },
        { status: 400 }
      );
    }

    // Branch scoping
    if (auth.branchId && session.branchId && session.branchId !== auth.branchId) {
      return NextResponse.json(
        { success: false, error: 'Session belongs to a different branch.' },
        { status: 403 }
      );
    }

    const transactionId = generateTransactionId();
    const transaction: PosTransaction = {
      transactionId,
      sessionId,
      deviceId,
      branchId: branchId || auth.branchId || session.branchId,
      type,
      amount,
      paymentMethod,
      reference: reference ?? undefined,
      customerName: customerName ?? undefined,
      processedBy: processedBy!,
      processedByName: processedByName ?? undefined,
      createdAt: new Date().toISOString(),
      notes: notes ?? undefined,
    };

    await db.collection('pos_transactions').doc(transactionId).set(transaction);

    // Update session totals
    const newTotal = (session.totalAmount || 0) + amount;
    const newCount = (session.transactionCount || 0) + 1;
    await db.collection('pos_sessions').doc(sessionId).update({
      totalAmount: newTotal,
      transactionCount: newCount,
    });

    return NextResponse.json({
      success: true,
      transaction,
      message: 'POS transaction recorded.',
      authenticatedVia: auth.via,
    }, { status: 201 });
  } catch (error: unknown) {
    console.error('POS transaction record error:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to record POS transaction.' },
      { status: 500 }
    );
  }
}
