import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const normalizeCode = (value: unknown) => String(value ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
const hashCode = (code: string) => createHash('sha256').update(normalizeCode(code)).digest('hex');
const clean = (value: unknown) => String(value ?? '').trim().toLowerCase();
const makeBranchCode = (branchCodeOrPrefix?: string) => {
  const cleanPrefix = String(branchCodeOrPrefix || 'STF').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'STF';
  const randomSuffix = randomBytes(3).toString('hex').toUpperCase(); // 6 random hex chars
  return `${cleanPrefix}${randomSuffix}`;
};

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
    const employeeIds: string[] = Array.isArray(body?.employeeIds)
      ? ([...new Set(body.employeeIds.map((id: unknown) => String(id ?? '').trim()).filter(Boolean))] as string[]).slice(0, 300)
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
        } catch (error: unknown) {
          if ((error as { code?: string })?.code !== 'auth/user-not-found') throw error;
        }
      }
    }

    const expiryDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30-day validity
    const results: Array<{
      employeeId: string;
      staffName: string;
      staffId: string;
      branchId: string;
      signupCode: string;
      generatedAt: string;
      expiresAt: string;
      status: string;
    }> = [];
    const generated = staffRecords.map(({ id, data }) => ({
      id,
      signupCode: makeBranchCode(data.branchCode || profile.branchCode || 'STF'),
      data,
    }));

    // All reads happen before writes in this transaction; concurrent requests cannot reuse stale staff state.
    await db.runTransaction(async (tx: any) => {
      results.length = 0;
      const freshSnaps = await Promise.all(employeeRefs.map((ref: any) => tx.get(ref)));
      if (freshSnaps.some((snap: any) => !snap.exists)) throw new Error('A staff record was removed. Refresh and retry.');

      const oldCodes = freshSnaps.map((snap: any) => String(snap.data()?.signupCode || '').trim().toUpperCase());
      const retiredRefs = oldCodes.map((code: string) => code ? db.collection('staffSignupCodeHistory').doc(hashCode(code)) : null).filter(Boolean);
      const newCodeRefs = generated.map(({ signupCode }) => db.collection('staffSignupCodeHistory').doc(hashCode(signupCode)));
      const allHistoryRefs = [...retiredRefs, ...newCodeRefs];
      const historySnaps = await Promise.all(allHistoryRefs.map((ref: any) => tx.get(ref)));
      const newCodeHistorySnaps = historySnaps.slice(retiredRefs.length);
      if (newCodeHistorySnaps.some((snap: any) => snap.exists)) {
        throw new Error('A signup code collision occurred. Please retry.');
      }

      const now = new Date().toISOString();
      for (let i = 0; i < freshSnaps.length; i++) {
        const snap = freshSnaps[i];
        const data = snap.data() || {};
        const id = snap.id;
        const oldCode = oldCodes[i];
        if (clean(data.status) === 'inactive') throw new Error('Inactive staff records must be reactivated before issuing signup codes.');
        if (isBranch) {
          const targetBranchKeys = [data.branchId, data.branchCode, data.branchOwnerId, data.createdBy].map(clean).filter(Boolean);
          if (!targetBranchKeys.some((key: string) => branchKeys.has(key))) {
            throw new Error('Branch administrators can only regenerate codes for staff in their own branch.');
          }
        }
        if (oldCode) {
          tx.set(db.collection('staffSignupCodeHistory').doc(hashCode(oldCode)), {
            codeHash: hashCode(oldCode),
            employeeId: id,
            staffId: data.employeeId || data.staffId || id,
            branchId: data.branchId || '',
            status: 'retired',
            retiredAt: now,
            retiredBy: caller.uid,
            reason: 'regenerated_by_admin',
          }, { merge: true });
        }
        const signupCode = generated[i].signupCode;
        tx.update(snap.ref, {
          signupCode,
          signupCodeConsumed: false,
          signupRedeemedAt: null,
          signupRedeemedBy: null,
          signupStatus: 'Active',
          signupCodeExpiresAt: expiryDate,
          signupCodeGeneratedAt: now,
          signupCodeGeneratedBy: caller.uid,
          userId: null,
          userEmail: null,
          hasUserAccount: false,
        });

        // Also track the new code in history as active
        tx.set(db.collection('staffSignupCodeHistory').doc(hashCode(signupCode)), {
          codeHash: hashCode(signupCode),
          employeeId: id,
          staffId: data.employeeId || data.staffId || id,
          branchId: data.branchId || '',
          status: 'active',
          generatedAt: now,
          generatedBy: caller.uid,
          expiresAt: expiryDate,
        }, { merge: true });

        results.push({
          employeeId: id,
          staffName: data.name || 'Unnamed Staff',
          staffId: data.employeeId || data.staffId || (data.srNo ? `#${data.srNo}` : id),
          branchId: data.branchId || profile.branchId || '',
          signupCode,
          generatedAt: now,
          expiresAt: expiryDate,
          status: 'Active',
        });
      }
    });

    void db.collection('audit_logs').add({
      userId: caller.uid,
      userEmail: profile.email || '',
      role,
      action: 'STAFF_SIGNUP_CODE_REGENERATED',
      resource: 'employees',
      resourceCount: results.length,
      success: true,
      details: {
        count: results.length,
        employeeIds: results.map((r) => r.employeeId),
        generatedAt: new Date().toISOString(),
        expiresAt: expiryDate,
      },
      timestamp: new Date(),
    }).catch(() => {});

    return NextResponse.json({ success: true, count: results.length, codes: results }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error: unknown) {
    console.error('[Staff Signup Code Regeneration] Failed:', error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Could not regenerate signup codes.' }, { status: 500 });
  }
}
