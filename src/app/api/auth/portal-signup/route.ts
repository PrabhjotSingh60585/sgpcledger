import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PORTALS = {
  executive: { label: 'Secretary Education', displayName: 'Secretary Education Officer' },
  assistant_director: { label: 'Assistant Director', displayName: 'Assistant Director Officer' },
  head_office: { label: 'Head Office', displayName: 'Head Office Officer' },
} as const;
type PortalRole = keyof typeof PORTALS;

function adminServices() {
  if (!getApps().length) {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    initializeApp({
      ...(projectId ? { projectId } : {}),
      ...(projectId && privateKey && clientEmail
        ? { credential: cert({ projectId, privateKey, clientEmail }) }
        : {}),
    });
  }
  return { auth: getAuth(), db: getFirestore() };
}

function validRole(value: unknown): value is PortalRole {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PORTALS, value);
}

async function portalAlreadyClaimed(role: PortalRole) {
  const { db } = adminServices();
  const slot = await db.collection('portal_signup_slots').doc(role).get();
  if (slot.exists) return true;
  const existing = await db.collection('users').where('role', '==', role).limit(1).get();
  if (!existing.empty) {
    await db.collection('portal_signup_slots').doc(role).create({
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
  let reservationId = randomUUID();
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
  } catch (error: any) {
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
    if (error?.message === 'PORTAL_ALREADY_CLAIMED') {
      return NextResponse.json({ error: 'Signup for this portal has already been used. Only one account is allowed.' }, { status: 409 });
    }
    if (error?.code === 'auth/email-already-exists') {
      return NextResponse.json({ error: 'This email is already registered. Use another email address.' }, { status: 409 });
    }
    console.error('[portal-signup] account creation failed', error);
    return NextResponse.json({ error: 'Signup failed. Please try again or contact the system administrator.' }, { status: 500 });
  }
}
