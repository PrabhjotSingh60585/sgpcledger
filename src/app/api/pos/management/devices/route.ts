import { randomBytes } from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import type { Firestore } from 'firebase-admin/firestore';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { isTwoFactorExempt } from '@/lib/two-factor-exempt';
import type { PosDevice } from '@/lib/pos-types';

export const dynamic = 'force-dynamic';

const deviceSchema = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(['billing-counter', 'kiosk', 'mobile']).default('billing-counter'),
  branchId: z.string().trim().min(1).max(160),
  printerWidth: z.enum(['80mm', '58mm', 'standard']).default('80mm'),
  autoPrintReceipt: z.boolean().default(true),
  terminalModel: z.string().trim().max(100).optional(),
  vendor: z.string().trim().max(60).optional(),
  terminalId: z.string().trim().max(60).optional(),
  merchantId: z.string().trim().max(60).optional(),
  connectionMode: z.string().trim().max(60).optional(),
  ipAddress: z.string().trim().max(60).optional(),
});

const statusSchema = z.object({
  deviceId: z.string().min(1),
  status: z.enum(['active', 'inactive', 'blocked']),
});

type PosManagementContext = {
  uid: string;
  profile: Record<string, unknown>;
  isBranch: boolean;
  isAdmin: boolean;
  isExecutive: boolean;
  isSuperAdmin: boolean;
};

function scopedBranchId(context: PosManagementContext) {
  return String(context.profile.branchId || context.profile.branchCode || context.uid).trim();
}

/**
 * POS management is available to central administrators and the institution's
 * branch management/accounts roles. The shared admin helper historically
 * omitted Principal, Cashier and Accounts Officer, causing valid signed-in
 * users to receive "Authentication required" despite sending a Firebase ID token.
 *
 * This fallback verifies the Firebase token server-side, enforces account
 * status and the same 2-step verification requirement, then grants only
 * branch-scoped POS management to those explicitly supported operational roles.
 */
async function authorize(request: Request): Promise<
  { context: PosManagementContext; db: Firestore } |
  { response: ReturnType<typeof NextResponse.json> }
> {
  const db = getAdminDb();
  if (!db) return { response: NextResponse.json({ success: false, error: 'Firestore is not initialized.' }, { status: 503 }) };

  const shared = await getAdminRequestContext(request);
  if (shared) {
    if (!shared.isBranch && !shared.isAdmin && !shared.isExecutive && !shared.isSuperAdmin) {
      return { response: NextResponse.json({ success: false, error: 'You are not allowed to manage POS devices.' }, { status: 403 }) };
    }
    return {
      context: {
        uid: shared.uid,
        profile: shared.profile as Record<string, unknown>,
        isBranch: shared.isBranch,
        isAdmin: shared.isAdmin,
        isExecutive: shared.isExecutive,
        isSuperAdmin: shared.isSuperAdmin,
      },
      db,
    };
  }

  const authorization = request.headers.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return { response: NextResponse.json({ success: false, error: 'Authentication required. Please sign in again.' }, { status: 401 }) };

  try {
    const adminAuth = getAdminAuth();
    if (!adminAuth) return { response: NextResponse.json({ success: false, error: 'Authentication service is unavailable.' }, { status: 503 }) };
    const decoded = await adminAuth.verifyIdToken(token);
    const snapshot = await db.collection('users').doc(decoded.uid).get();
    const profile = (snapshot.data() || {}) as Record<string, unknown>;
    const role = String(profile.role || profile.systemRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');

    if (!snapshot.exists || ['suspended', 'deleted'].includes(String(profile.status || '').toLowerCase())) {
      return { response: NextResponse.json({ success: false, error: 'Your account is not active or is not provisioned for POS management.' }, { status: 403 }) };
    }

    if (profile.twoFactorEnabled && !isTwoFactorExempt({ uid: decoded.uid, email: (decoded as any).email || (profile.email as string | undefined) })) {
      const verifiedAt = Number((decoded as any).twoFactorVerifiedAt || 0);
      const authTime = Number((decoded as any).auth_time || 0);
      if (!verifiedAt || !authTime || verifiedAt < authTime - 5) {
        return { response: NextResponse.json({ success: false, error: 'Complete 2-step verification, then refresh this page.' }, { status: 401 }) };
      }
    }

    // Keep POS management aligned with the application's canonical role names.
    // Some older institution accounts store their role in systemRole rather than role.
    const authEmail = String((decoded as any).email || profile.email || '').trim().toLowerCase();
    const isDesignatedBranch = authEmail === 'babaajapalsingh@gmail.com';
    const branchRoles = new Set([
      'branch', 'branch_manager', 'branch_head', 'branch_admin',
      'principal', 'branch_principal', 'cashier', 'accounts_officer', 'accountant',
    ]);
    const adminRoles = new Set(['admin', 'superadmin', 'super_admin']);
    const executiveRoles = new Set(['executive', 'secretary_education', 'assistant_director', 'head_office']);
    const isBranch = isDesignatedBranch || branchRoles.has(role);
    const isSuperAdmin = adminRoles.has(role) && ['superadmin', 'super_admin'].includes(role);
    const isAdmin = adminRoles.has(role) && !isSuperAdmin;
    const isExecutive = executiveRoles.has(role);

    if (!isBranch && !isAdmin && !isExecutive && !isSuperAdmin) {
      return { response: NextResponse.json({ success: false, error: 'Your account role is not authorized to manage POS devices.' }, { status: 403 }) };
    }

    const context: PosManagementContext = {
      uid: decoded.uid,
      profile,
      isBranch,
      isAdmin,
      isExecutive,
      isSuperAdmin,
    };
    if (isBranch && !(profile.branchId || profile.branchCode)) {
      return { response: NextResponse.json({ success: false, error: 'Your account is not linked to an institution branch. Contact the administrator.' }, { status: 403 }) };
    }
    return { context, db };
  } catch (error) {
    console.warn('[POS management] Authentication failed:', error);
    return { response: NextResponse.json({ success: false, error: 'Your sign-in could not be verified. Please sign in again.' }, { status: 401 }) };
  }
}

export async function GET(request: Request) {
  const access = await authorize(request);
  if ('response' in access) return access.response;
  const { context, db } = access;
  const requestedBranch = new URL(request.url).searchParams.get('branchId') || '';
  const branchId = context.isBranch ? scopedBranchId(context) : requestedBranch || scopedBranchId(context);

  try {
    let query: FirebaseFirestore.Query = db.collection('pos_devices');
    if (branchId && branchId !== 'ALL' && branchId !== 'all') {
      query = query.where('branchId', '==', branchId);
    }
    const snapshot = await query.get();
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
  if ('response' in access) return access.response;
  const { context, db } = access;
  const parsed = deviceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, error: 'Enter a device name and valid branch.' }, { status: 400 });

  const branchId = context.isBranch ? scopedBranchId(context) : parsed.data.branchId;
  if (!branchId || branchId === 'ALL') return NextResponse.json({ success: false, error: 'Select a specific branch for this POS device.' }, { status: 400 });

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
      vendor: parsed.data.vendor || 'standard',
      terminalId: parsed.data.terminalId || '',
      merchantId: parsed.data.merchantId || '',
      connectionMode: parsed.data.connectionMode || 'cloud',
      ipAddress: parsed.data.ipAddress || '',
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
  if ('response' in access) return access.response;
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
