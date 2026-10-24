import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const hashCode = (code: string) => createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
const clean = (value: unknown) => String(value ?? '').trim().toLowerCase();
const makeCode = () => `STF${randomBytes(6).toString('hex').toUpperCase()}`;

export async function POST(req: Request) {
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
    if (!token) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });

    const auth = getAdminAuth();
    const db = getAdminDb();
    if (!auth || !db) return NextResponse.json({ success: false, error: 'Authentication or database service unavailable.' }, { status: 503 });

    const caller = await auth.verifyIdToken(token);
    const callerDoc = await db.collection('users').doc(caller.uid).get();
    const profile = callerDoc.exists ? callerDoc.data() || {} : {};
    const role = clean(profile.role || profile.systemRole);
    const privilegedRoles = new Set([
      'developer', 'superadmin', 'super-admin', 'admin', 'auditor',
      'executive', 'secretary_education', 'assistant_director', 'head_office',
      'hr', 'payroll_officer', 'branch', 'branch_manager',
    ]);
    if (!callerDoc.exists || !privilegedRoles.has(role) || ['deleted', 'suspended'].includes(clean(profile.status))) {
      return NextResponse.json({ success: false, error: 'You are not authorized to generate staff signup codes.' }, { status: 403 });
    }

    const body = await req.json();
    const employeeIds = Array.isArray(body?.employeeIds)
      ? [...new Set(body.employeeIds.map((id: unknown) => String(id ?? '').trim()).filter(Boolean))].slice(0, 300)
      : [];
    if (!employeeIds.length) return NextResponse.json({ success: false, error: 'Select at least one staff record.' }, { status: 400 });

    const isBranch = role === 'branch' || role === 'branch_manager';
    const branchKeys = new Set([
      caller.uid, profile.uid, profile.branchId, profile.branchCode, profile.email,
    ].map(clean).filter(Boolean));
    const employeeRefs = employeeIds.map((id: string) => db.collection('employees').doc(id));
    const snapshots = await Promise.all(employeeRefs.map((ref: any) => ref.get()));
    if (snapshots.some((snap: any) => !snap.exists)) {
      return NextResponse.json({ success: false, error: 'One or more staff records no longer exist. Refresh and retry.' }, { status: 404 });
    }

    const staffRecords = snapshots.map((snap: any) => ({ ref: snap.ref, data: snap.data() || {}, id: snap.id }));
    if (isBranch && staffRecords.some(({ data }: any) => {
      const targetBranchKeys = [data.branchId, data.branchCode, data.branchOwnerId, data.createdBy].map(clean).filter(Boolean);
      return !targetBranchKeys.some((key: string) => branchKeys.has(key));
    })) {
      return NextResponse.json({ success: false, error: 'Branch administrators can only regenerate codes for staff in their own branch.' }, { status: 403 });
    }

    for (const { data } of staffRecords) {
      if (clean(data.status) === 'inactive') {
        return NextResponse.json({ success: false, error: 'Inactive staff records must be reactivated before issuing signup codes.' }, { status: 409 });
      }
      if (data.userId) {
        try {
          const linkedUser = await auth.getUser(String(data.userId));
          if (linkedUser && !linkedUser.disabled) {
            return NextResponse.json({ success: false, error: 'At least one selected staff member already has an active account. Regenerate codes only for staff who still need to register or whose old account was deleted.' }, { status: 409 });
          }
        } catch (error: any) {
          if (error?.code !== 'auth/user-not-found') throw error;
        }
      }
    }

    const results: Array<{ employeeId: string; signupCode: string }> = [];
    // Process in one transaction so old codes are permanently retired as each new code is assigned.
    await db.runTransaction(async (tx: any) => {
      const historyRefs = staffRecords
        .map(({ data }: any) => String(data.signupCode || '').trim().toUpperCase())
        .filter(Boolean)
        .map((oldCode: string) => db.collection('staffSignupCodeHistory').doc(hashCode(oldCode)));
      const historySnaps = await Promise.all(historyRefs.map((ref: any) => tx.get(ref)));
      const now = new Date().toISOString();

      for (let i = 0; i < staffRecords.length; i++) {
        const { ref, data, id } = staffRecords[i];
        const oldCode = String(data.signupCode || '').trim().toUpperCase();
        if (oldCode) {
          const historyRef = db.collection('staffSignupCodeHistory').doc(hashCode(oldCode));
          tx.set(historyRef, {
            codeHash: hashCode(oldCode),
            employeeId: id,
            status: 'retired',
            retiredAt: now,
            retiredBy: caller.uid,
            reason: 'regenerated',
          }, { merge: true });
        }

        const newCode = makeCode();
        const newCodeHash = hashCode(newCode);
        // Fail closed if a generated code is already present in the permanent retired-code ledger.
        const retiredSnap = await tx.get(db.collection('staffSignupCodeHistory').doc(newCodeHash));
        if (retiredSnap.exists) throw new Error('A signup code collision occurred. Please retry.');
        tx.update(ref, {
          signupCode: newCode,
          signupCodeConsumed: false,
          signupRedeemedAt: null,
          signupRedeemedBy: null,
          signupStatus: 'Not Registered',
          signupCodeGeneratedAt: now,
          signupCodeGeneratedBy: caller.uid,
        });
        results.push({ employeeId: id, signupCode: newCode });
      }
    });

    return NextResponse.json({ success: true, count: results.length, codes: results }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error: any) {
    console.error('[Staff Signup Code Regeneration] Failed:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Could not regenerate signup codes.' }, { status: 500 });
  }
}
