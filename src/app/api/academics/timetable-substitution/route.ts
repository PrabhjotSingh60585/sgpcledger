import { NextResponse } from 'next/server';
import { getAdminRequestContext, type AdminRequestContext } from '@/lib/api-auth';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import {
  canTransitionOverlayStatus,
  createDeterministicOccurrenceId,
  createDeterministicSubstitutionId,
  createSubstitutionLockId,
  intervalsOverlap,
  parseTimeToMinutes,
  toBranchDateKey,
} from '@/lib/academics/timetable-pro-engine';
import type {
  AcademicStage,
  SubstitutionOverlayRecord,
  SubstitutionOverlayStatus,
  SubstitutionTriggerSource,
} from '@/lib/academics/timetable-pro-types';
import type { DayOfWeek } from '@/lib/types';

export const dynamic = 'force-dynamic';

async function getSubstitutionContext(request: Request): Promise<AdminRequestContext | null> {
  const standardContext = await getAdminRequestContext(request);
  if (standardContext) return standardContext;

  const authorization = request.headers.get('authorization');
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return null;

  try {
    const adminAuth = getAdminAuth();
    const db = getAdminDb();
    if (!adminAuth || !db) return null;
    const decoded = await adminAuth.verifyIdToken(token);
    const snapshot = await db.collection('users').doc(decoded.uid).get();
    const profile = snapshot.data() as AdminRequestContext['profile'] | undefined;
    const roleLower = String(profile?.role || '').toLowerCase().replace(/[\s-]+/g, '_');
    const isPrincipal = roleLower === 'principal';
    const isBranchRole = ['branch', 'branch_manager', 'branch_head', 'branch_admin'].includes(roleLower);
    const hasTimetableDuty = profile?.assignedDuties?.canManageTimetable === true;

    if (!profile || (!isPrincipal && !isBranchRole && !hasTimetableDuty)) return null;
    if (profile.status === 'suspended' || profile.status === 'deleted' || !profile.branchId) return null;
    if (profile.twoFactorEnabled) {
      const verifiedAt = Number((decoded as any).twoFactorVerifiedAt || 0);
      const authTime = Number((decoded as any).auth_time || 0);
      if (!verifiedAt || !authTime || verifiedAt < authTime - 5) return null;
    }

    return {
      uid: decoded.uid,
      profile,
      isSuperAdmin: false,
      isAdmin: false,
      isExecutive: false,
      isBranch: true,
      authEmail: decoded.email?.toLowerCase() || null,
    };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const authContext = await getSubstitutionContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 503 });
    }

    const { searchParams } = new URL(request.url);
    const requestedBranchId = searchParams.get('branchId');
    const branchId = authContext.isBranch
      ? authContext.profile.branchId!
      : (requestedBranchId || 'main_branch');
    const dateParam = searchParams.get('date');

    let query: FirebaseFirestore.Query = db.collection('academic_substitutions').where('branchId', '==', branchId);
    if (dateParam) {
      query = query.where('date', '==', toBranchDateKey(dateParam));
    }

    const [overlaySnap, bellSnap, calSnap, verSnap, outboxSnap] = await Promise.all([
      query.get(),
      db.collection('academic_bell_plans').where('branchId', '==', branchId).get(),
      db.collection('academic_calendar_configs').where('branchId', '==', branchId).get(),
      db.collection('academic_timetable_versions').where('branchId', '==', branchId).get(),
      db.collection('academic_outbox_events').where('branchId', '==', branchId).get(),
    ]);

    return NextResponse.json({
      success: true,
      overlays: overlaySnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      bellPlans: bellSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      calendarConfigs: calSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      versions: verSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      outboxEvents: outboxSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to load substitution overlays' }, { status: 500 });
  }
}

type OverlayCommand =
  | 'create_or_reserve'
  | 'publish'
  | 'acknowledge'
  | 'start'
  | 'complete'
  | 'cancel'
  | 'reassign';

export async function POST(request: Request) {
  try {
    const authContext = await getSubstitutionContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 503 });
    }

    const body = await request.json();
    const command = body?.command as OverlayCommand;
    if (!command) {
      return NextResponse.json({ success: false, error: 'command is required' }, { status: 400 });
    }

    const branchId = authContext.isBranch
      ? authContext.profile.branchId!
      : String(body.branchId || 'main_branch').trim();

    if (authContext.isBranch && body.branchId && String(body.branchId).trim() !== branchId) {
      return NextResponse.json({ success: false, error: 'Cross-branch modification denied' }, { status: 403 });
    }

    const dateKey = toBranchDateKey(body.date || new Date());
    const periodId = String(body.periodId || '').trim();
    if (!periodId) {
      return NextResponse.json({ success: false, error: 'periodId is required' }, { status: 400 });
    }

    const overlayId = String(body.overlayId || createDeterministicSubstitutionId(branchId, dateKey, periodId));
    const occurrenceId = String(body.occurrenceId || createDeterministicOccurrenceId(branchId, dateKey, periodId));
    const idempotencyKey = body.idempotencyKey ? String(body.idempotencyKey).trim() : '';

    const result = await db.runTransaction(async (tx) => {
      if (idempotencyKey) {
        const idemRef = db.collection('academic_idempotency').doc(`${branchId}_${idempotencyKey}`);
        const idemSnap = await tx.get(idemRef);
        if (idemSnap.exists) {
          return { replayed: true, overlay: idemSnap.data()?.overlay };
        }
      }

      const overlayRef = db.collection('academic_substitutions').doc(overlayId);
      const overlaySnap = await tx.get(overlayRef);
      const existing = overlaySnap.exists ? (overlaySnap.data() as SubstitutionOverlayRecord) : undefined;

      if (existing && String(existing.branchId || '') !== branchId) {
        throw new Error('CROSS_BRANCH_DENIED');
      }

      if (typeof body.expectedRevision === 'number' && existing && existing.revision !== body.expectedRevision) {
        throw new Error(`REVISION_CONFLICT: expected ${body.expectedRevision}, got ${existing.revision}`);
      }

      const nowIso = new Date().toISOString();
      const startTime = String(body.startTime || existing?.startTime || '08:30');
      const endTime = String(body.endTime || existing?.endTime || '09:15');
      const startMin = typeof body.startMin === 'number' ? body.startMin : parseTimeToMinutes(startTime);
      const endMin = typeof body.endMin === 'number' ? body.endMin : parseTimeToMinutes(endTime);
      const periodNumber = Number(body.periodNumber ?? existing?.periodNumber ?? 1);

      const targetStatusMap: Record<OverlayCommand, SubstitutionOverlayStatus> = {
        create_or_reserve: (body.status as SubstitutionOverlayStatus) || 'RESERVED',
        publish: 'PUBLISHED',
        acknowledge: 'ACKNOWLEDGED',
        start: 'IN_PROGRESS',
        complete: 'COMPLETED',
        cancel: 'CANCELLED',
        reassign: (body.status as SubstitutionOverlayStatus) || 'PUBLISHED',
      };
      const nextStatus = targetStatusMap[command];

      if (existing && !canTransitionOverlayStatus(existing.status, nextStatus)) {
        throw new Error(`INVALID_TRANSITION: ${existing.status} -> ${nextStatus}`);
      }

      const subTeacherId = String(body.substituteTeacherId ?? existing?.substituteTeacherId ?? '').trim();
      const subTeacherName = String(body.substituteTeacherName ?? existing?.substituteTeacherName ?? '').trim();

      // Release old lock if cancelling or reassigning to a different substitute
      if (existing?.lockKey && (command === 'cancel' || (command === 'reassign' && existing.substituteTeacherId !== subTeacherId))) {
        const oldLockRef = db.collection('academic_substitution_locks').doc(existing.lockKey);
        tx.delete(oldLockRef);
      }

      let newLockKey: string | undefined = existing?.lockKey;
      const occupiesTeacherSlot =
        subTeacherId &&
        ['PROPOSED', 'RESERVED', 'AWAITING_APPROVAL', 'PUBLISHED', 'ACKNOWLEDGED', 'IN_PROGRESS'].includes(nextStatus);

      if (occupiesTeacherSlot) {
        newLockKey = createSubstitutionLockId(branchId, dateKey, subTeacherId, `p${periodNumber}`);
        const lockRef = db.collection('academic_substitution_locks').doc(newLockKey);
        const lockSnap = await tx.get(lockRef);
        if (lockSnap.exists && lockSnap.data()?.overlayId !== overlayId) {
          throw new Error(`TEACHER_SLOT_LOCKED: ${subTeacherName || subTeacherId} already reserved for this period on ${dateKey}`);
        }

        // Also check overlapping intervals for this substitute teacher on the same date
        const sameTeacherDateQuery = db
          .collection('academic_substitutions')
          .where('branchId', '==', branchId)
          .where('date', '==', dateKey)
          .where('substituteTeacherId', '==', subTeacherId);
        const sameTeacherSnap = await tx.get(sameTeacherDateQuery);
        for (const docSnap of sameTeacherSnap.docs) {
          if (docSnap.id === overlayId) continue;
          const other = docSnap.data() as SubstitutionOverlayRecord;
          if (other.status === 'CANCELLED' || other.status === 'SUPERSEDED') continue;
          if (intervalsOverlap(startMin, endMin, other.startMin, other.endMin)) {
            throw new Error(
              `TEACHER_INTERVAL_CONFLICT: ${subTeacherName || subTeacherId} already covers ${other.className} (${other.startTime}-${other.endTime}) on ${dateKey}`
            );
          }
        }

        tx.set(lockRef, {
          overlayId,
          branchId,
          date: dateKey,
          substituteTeacherId: subTeacherId,
          periodNumber,
          startMin,
          endMin,
          updatedAt: nowIso,
        });
      }

      const nextRecord: SubstitutionOverlayRecord = {
        id: overlayId,
        occurrenceId,
        periodId,
        branchId,
        date: dateKey,
        day: (body.day || existing?.day || 'Monday') as DayOfWeek,
        periodNumber,
        startTime,
        endTime,
        startMin,
        endMin,
        className: String(body.className ?? existing?.className ?? ''),
        section: body.section ?? existing?.section,
        stage: (body.stage ?? existing?.stage) as AcademicStage | undefined,
        subject: String(body.subject ?? existing?.subject ?? ''),
        coveredSubject: body.coveredSubject ?? existing?.coveredSubject,
        roomNumber: body.roomNumber ?? existing?.roomNumber,
        originalTeacherId: String(body.originalTeacherId ?? existing?.originalTeacherId ?? ''),
        originalTeacherName: String(body.originalTeacherName ?? existing?.originalTeacherName ?? ''),
        substituteTeacherId: command === 'cancel' ? existing?.substituteTeacherId : (subTeacherId || undefined),
        substituteTeacherName: command === 'cancel' ? existing?.substituteTeacherName : (subTeacherName || undefined),
        status: nextStatus,
        triggerSource: (body.triggerSource ?? existing?.triggerSource ?? 'MANUAL_COORDINATOR') as SubstitutionTriggerSource,
        leaveRequestId: body.leaveRequestId ?? existing?.leaveRequestId,
        reason: String(body.reason ?? existing?.reason ?? 'Coordinator substitution'),
        unresolvedReason: nextStatus === 'UNRESOLVED' ? String(body.unresolvedReason || 'No eligible substitute available') : undefined,
        exclusionSummary: body.exclusionSummary ?? existing?.exclusionSummary,
        revision: (existing?.revision || 0) + 1,
        idempotencyKey: idempotencyKey || existing?.idempotencyKey,
        lockKey: command === 'cancel' ? undefined : newLockKey,
        deliveryVerified: command === 'complete' ? true : existing?.deliveryVerified,
        deliveryVerifiedAt: command === 'complete' ? nowIso : existing?.deliveryVerifiedAt,
        deliveryVerifiedBy: command === 'complete' ? authContext.uid : existing?.deliveryVerifiedBy,
        hrPayrollReviewed: existing?.hrPayrollReviewed ?? false,
        createdBy: existing?.createdBy || authContext.uid,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      tx.set(overlayRef, nextRecord, { merge: false });
      if (idempotencyKey) {
        const idemRef = db.collection('academic_idempotency').doc(`${branchId}_${idempotencyKey}`);
        tx.set(idemRef, { overlay: nextRecord, createdAt: nowIso });
      }
      return { replayed: false, overlay: nextRecord };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    const msg = String(err?.message || 'Substitution transaction failed');
    const status = msg.startsWith('CROSS_BRANCH')
      ? 403
      : msg.startsWith('TEACHER_') || msg.startsWith('REVISION_CONFLICT') || msg.startsWith('INVALID_TRANSITION')
        ? 409
        : 500;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}
