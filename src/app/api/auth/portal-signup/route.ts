import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { initFirebaseAdmin } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PORTALS = {
  executive: { label: 'Secretary Education', displayName: 'Secretary Education Officer' },
  assistant_director: { label: 'Assistant Director', displayName: 'Assistant Director Officer' },
  head_office: { label: 'Head Office', displayName: 'Head Office Officer' },
} as const;
type PortalRole = keyof typeof PORTALS;

function adminServices() {
  const admin = initFirebaseAdmin();
  if (!admin) throw new Error('Firebase Admin is not configured.');
  return admin;
}

function validRole(value: unknown): value is PortalRole {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PORTALS, value);
}

async function portalAlreadyClaimed(role: PortalRole) {
  const { auth, db } = adminServices();
  const slotRef = db.collection('portal_signup_slots').doc(role);
  const slot = await slotRef.get();

  if (slot.exists) {
    const data = slot.data() || {};
    // A crashed deployment/request can leave a reservation behind without creating
    // an Auth user. Recover only these incomplete reservations; never reopen a
    // slot that already has a UID or is marked claimed.
    if (data.status === 'creating' && !data.uid && data.reservationId) {
      let authUserExists = false;
      if (typeof data.email === 'string' && data.email.includes('@')) {
        try {
          await auth.getUserByEmail(data.email);
          authUserExists = true;
        } catch (error: unknown) {
          if ((error as { code?: string })?.code !== 'auth/user-not-found') throw error;
        }
      }
      if (authUserExists) {
        await slotRef.set({
          status: 'claimed',
          recoveryRequired: true,
          recoveredAt: FieldValue.serverTimestamp(),
        }, { merge: true });
        return true;
      }
      await db.runTransaction(async transaction => {
        const latest = await transaction.get(slotRef);
        const latestData = latest.data() || {};
        if (latest.exists &&
            latestData.status === 'creating' &&
            !latestData.uid &&
            latestData.reservationId === data.reservationId) {
          transaction.delete(slotRef);
        }
      });
    } else {
      return true;
    }
  }

  const existing = await db.collection('users').where('role', '==', role).limit(1).get();
  if (!existing.empty) {
    await slotRef.create({
      role, status: 'claimed', uid: existing.docs[0].id, claimedAt: FieldValue.serverTimestamp(),
      migratedFromExistingAccount: true,
    }).catch(() => undefined);
    return true;
  }
  return false;
}

export async function GET(request: NextRequest) {
  const role = request.nextUrl.searchParams.get('role');
  if (!validRole(role)) return NextResponse.json({ available: false }, { status: 400 });
  try {
    const claimed = await portalAlreadyClaimed(role);
    return NextResponse.json({ available: !claimed, portal: PORTALS[role].label }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error) {
    console.error('[portal-signup] availability check failed', error);
    return NextResponse.json({ available: false, error: 'Signup availability could not be verified.' }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const reservationId = randomUUID();
  let reservedRole: PortalRole | null = null;
  let createdUid: string | null = null;
  try {
    const body = await request.json();
    const role = body?.role;
    const displayName = typeof body?.displayName === 'string' ? body.displayName.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!validRole(role)) return NextResponse.json({ error: 'Invalid portal.' }, { status: 400 });
    if (displayName.length < 2 || displayName.length > 100) return NextResponse.json({ error: 'Enter your full name.' }, { status: 400 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
    if (password.length < 10) return NextResponse.json({ error: 'Password must contain at least 10 characters.' }, { status: 400 });

    const { auth, db } = adminServices();
    const slotRef = db.collection('portal_signup_slots').doc(role);

    // Backfill the permanent one-account lock if a legacy account already exists.
    if (await portalAlreadyClaimed(role)) {
      return NextResponse.json({ error: 'Signup for this portal has already been used. Only one account is allowed.' }, { status: 409 });
    }

    // Atomic reservation: only one request can claim each portal.
    await db.runTransaction(async transaction => {
      const slot = await transaction.get(slotRef);
      if (slot.exists) throw new Error('PORTAL_ALREADY_CLAIMED');
      transaction.create(slotRef, {
        role, status: 'creating', reservationId, email, createdAt: FieldValue.serverTimestamp(),
      });
    });
    reservedRole = role;

    const user = await auth.createUser({ email, password, displayName, disabled: false, emailVerified: false });
    createdUid = user.uid;
    const now = new Date().toISOString();
    await db.collection('users').doc(user.uid).set({
      uid: user.uid,
      email,
      displayName,
      name: displayName,
      role,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      signupMethod: 'one_time_portal_signup',
      mustChangePassword: false,
      isTemporaryPassword: false,
    });

    await slotRef.set({
      role, status: 'claimed', uid: user.uid, email, displayName,
      reservationId, claimedAt: FieldValue.serverTimestamp(),
    });
    return NextResponse.json({ success: true, message: 'Account created. Please sign in with your new credentials.' }, { status: 201 });
  } catch (error: unknown) {
    if (reservedRole) {
      const { auth, db } = adminServices();
      const slotRef = db.collection('portal_signup_slots').doc(reservedRole);
      if (createdUid) {
        // Do not reopen the slot after a user exists; it must be recovered by an administrator.
        await slotRef.set({ status: 'claimed', uid: createdUid, reservationId, claimedAt: FieldValue.serverTimestamp() }, { merge: true }).catch(() => undefined);
      } else {
        await db.runTransaction(async transaction => {
          const slot = await transaction.get(slotRef);
          if (slot.exists && slot.data()?.reservationId === reservationId) transaction.delete(slotRef);
        }).catch(() => undefined);
      }
    }
    if ((error as { message?: string; code?: string })?.message === 'PORTAL_ALREADY_CLAIMED') {
      return NextResponse.json({ error: 'Signup for this portal has already been used. Only one account is allowed.' }, { status: 409 });
    }
    if ((error as { message?: string; code?: string })?.code === 'auth/email-already-exists') {
      return NextResponse.json({ error: 'This email is already registered. Use another email address.' }, { status: 409 });
    }
    console.error('[portal-signup] account creation failed', error);
    return NextResponse.json({ error: 'Signup failed. Please try again or contact the system administrator.' }, { status: 500 });
  }
}
