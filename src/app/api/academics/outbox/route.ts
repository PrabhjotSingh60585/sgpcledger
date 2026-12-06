import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import {
  computeLeaveImpactPreview,
  createOutboxEventRecord,
  expandDateRangeKeys,
} from '@/lib/academics/academic-outbox-worker';
import {
  createDeterministicSubstitutionId,
  createSubstitutionLockId,
  toBranchDateKey,
} from '@/lib/academics/timetable-pro-engine';
import type {
  AcademicOutboxEvent,
  AcademicOutboxEventType,
  BellSchedulePlan,
  SchoolCalendarConfig,
  SubstitutionOverlayRecord,
} from '@/lib/academics/timetable-pro-types';
import type { Employee, LeaveRequest, TimetablePeriod, TeacherAvailability, TeacherSubjectMapping } from '@/lib/types';

export const dynamic = 'force-dynamic';

async function getOutboxContext(request: Request) {
  const standard = await getAdminRequestContext(request);
  if (standard) return standard;

  const authorization = request.headers.get('authorization');
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return null;

  try {
    const adminAuth = getAdminAuth();
    const db = getAdminDb();
    if (!adminAuth || !db) return null;
    const decoded = await adminAuth.verifyIdToken(token);
    const snap = await db.collection('users').doc(decoded.uid).get();
    const profile = snap.data() as any;
    if (!profile || profile.status === 'suspended' || profile.status === 'deleted') return null;
    return {
      uid: decoded.uid,
      profile,
      isSuperAdmin: false,
      isAdmin: false,
      isExecutive: false,
      isBranch: Boolean(profile.branchId),
      authEmail: decoded.email?.toLowerCase() || null,
    };
  } catch {
    return null;
  }
}

async function processSingleOutboxEvent(
  db: FirebaseFirestore.Firestore,
  event: AcademicOutboxEvent
): Promise<{ processedOverlays: number; cancelledOverlays: number }> {
  const branchId = event.branchId;
  const nowIso = new Date().toISOString();

  if (event.eventType === 'LEAVE_CANCELLED' || event.eventType === 'LEAVE_REJECTED') {
    const leaveId = String(event.entityId || event.payload?.leaveId || '');
    const snap = await db
      .collection('academic_substitutions')
      .where('branchId', '==', branchId)
      .where('leaveRequestId', '==', leaveId)
      .get();

    let cancelled = 0;
    const batch = db.batch();
    for (const d of snap.docs) {
      const ov = d.data() as SubstitutionOverlayRecord;
      if (ov.status === 'CANCELLED' || ov.status === 'COMPLETED') continue;
      batch.set(
        d.ref,
        {
          status: 'CANCELLED',
          reason: `${event.eventType}: original teacher rejoined / leave cancelled`,
          lockKey: null,
          revision: (ov.revision || 1) + 1,
          updatedAt: nowIso,
        },
        { merge: true }
      );
      if (ov.lockKey) {
        batch.delete(db.collection('academic_substitution_locks').doc(ov.lockKey));
      }
      cancelled++;
    }
    await batch.commit();
    return { processedOverlays: 0, cancelledOverlays: cancelled };
  }

  if (
    event.eventType === 'LEAVE_SUBMITTED' ||
    event.eventType === 'LEAVE_APPROVED' ||
    event.eventType === 'LEAVE_CHANGED'
  ) {
    const leaveReq = event.payload?.leaveRequest as LeaveRequest | undefined;
    if (!leaveReq || !leaveReq.employeeId || !leaveReq.startDate) {
      return { processedOverlays: 0, cancelledOverlays: 0 };
    }

    const [periodsSnap, overlaysSnap, empSnap, mapSnap, availSnap, bellSnap, calSnap] = await Promise.all([
      db.collection('academic_timetables').where('branchId', '==', branchId).get(),
      db.collection('academic_substitutions').where('branchId', '==', branchId).get(),
      db.collection('employees').where('branchId', '==', branchId).get(),
      db.collection('academic_teacher_subjects').where('branchId', '==', branchId).get(),
      db.collection('academic_teacher_availability').where('branchId', '==', branchId).get(),
      db.collection('academic_bell_plans').where('branchId', '==', branchId).get(),
      db.collection('academic_calendar_configs').where('branchId', '==', branchId).get(),
    ]);

    const periods = periodsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as TimetablePeriod));
    const existingOverlays = overlaysSnap.docs.map((d) => ({ id: d.id, ...d.data() } as SubstitutionOverlayRecord));
    const employees = empSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Employee));
    const mappings = mapSnap.docs.map((d) => ({ id: d.id, ...d.data() } as TeacherSubjectMapping));
    const availabilities = availSnap.docs.map((d) => ({ id: d.id, ...d.data() } as TeacherAvailability));
    const bellPlan = bellSnap.docs[0]?.data() as BellSchedulePlan | undefined;
    const calendarConfig = calSnap.docs[0]?.data() as SchoolCalendarConfig | undefined;

    const targetStatus =
      event.eventType === 'LEAVE_SUBMITTED'
        ? 'PROPOSED'
        : calendarConfig?.autoPublishApprovedLeaveCoverage
          ? 'PUBLISHED'
          : 'RESERVED';

    const preview = computeLeaveImpactPreview({
      branchId,
      leaveRequest: leaveReq,
      periods,
      existingOverlays,
      employees,
      mappings,
      availabilities,
      bellPlan,
      calendarConfig,
      targetStatus,
    });

    let written = 0;
    const batch = db.batch();
    for (const dp of preview.perDatePlans) {
      for (const ov of dp.proposedOverlays) {
        const ref = db.collection('academic_substitutions').doc(ov.id || createDeterministicSubstitutionId(branchId, dp.date, ov.periodId));
        batch.set(ref, ov, { merge: false });
        if (ov.lockKey && ov.substituteTeacherId) {
          const lockRef = db.collection('academic_substitution_locks').doc(
            ov.lockKey || createSubstitutionLockId(branchId, dp.date, ov.substituteTeacherId, `p${ov.periodNumber}`)
          );
          batch.set(lockRef, {
            overlayId: ov.id,
            branchId,
            date: dp.date,
            substituteTeacherId: ov.substituteTeacherId,
            periodNumber: ov.periodNumber,
            startMin: ov.startMin,
            endMin: ov.endMin,
            updatedAt: nowIso,
          });
        }
        written++;
      }
    }
    await batch.commit();
    return { processedOverlays: written, cancelledOverlays: 0 };
  }

  return { processedOverlays: 0, cancelledOverlays: 0 };
}

export async function GET(request: Request) {
  try {
    const authContext = await getOutboxContext(request);
    if (!authContext) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 503 });

    const { searchParams } = new URL(request.url);
    const branchId = authContext.isBranch
      ? authContext.profile.branchId!
      : (searchParams.get('branchId') || 'main_branch');

    const snap = await db.collection('academic_outbox_events').where('branchId', '==', branchId).get();
    const events = snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as AcademicOutboxEvent))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 100);

    return NextResponse.json({ success: true, events });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to read outbox' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const authContext = await getOutboxContext(request);
    if (!authContext) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 503 });

    const body = await request.json();
    const action = String(body?.action || 'emit_and_process');
    const branchId = authContext.isBranch
      ? authContext.profile.branchId!
      : String(body?.branchId || 'main_branch').trim();

    if (action === 'preview_leave') {
      const leaveReq = body?.leaveRequest as LeaveRequest | undefined;
      if (!leaveReq) return NextResponse.json({ success: false, error: 'leaveRequest required' }, { status: 400 });

      const [periodsSnap, overlaysSnap, empSnap, mapSnap, availSnap, bellSnap, calSnap] = await Promise.all([
        db.collection('academic_timetables').where('branchId', '==', branchId).get(),
        db.collection('academic_substitutions').where('branchId', '==', branchId).get(),
        db.collection('employees').where('branchId', '==', branchId).get(),
        db.collection('academic_teacher_subjects').where('branchId', '==', branchId).get(),
        db.collection('academic_teacher_availability').where('branchId', '==', branchId).get(),
        db.collection('academic_bell_plans').where('branchId', '==', branchId).get(),
        db.collection('academic_calendar_configs').where('branchId', '==', branchId).get(),
      ]);

      const preview = computeLeaveImpactPreview({
        branchId,
        leaveRequest: leaveReq,
        periods: periodsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as TimetablePeriod)),
        existingOverlays: overlaysSnap.docs.map((d) => ({ id: d.id, ...d.data() } as SubstitutionOverlayRecord)),
        employees: empSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Employee)),
        mappings: mapSnap.docs.map((d) => ({ id: d.id, ...d.data() } as TeacherSubjectMapping)),
        availabilities: availSnap.docs.map((d) => ({ id: d.id, ...d.data() } as TeacherAvailability)),
        bellPlan: bellSnap.docs[0]?.data() as BellSchedulePlan | undefined,
        calendarConfig: calSnap.docs[0]?.data() as SchoolCalendarConfig | undefined,
      });

      return NextResponse.json({ success: true, preview });
    }

    if (action === 'replay_pending') {
      const snap = await db
        .collection('academic_outbox_events')
        .where('branchId', '==', branchId)
        .get();
      const pending = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as AcademicOutboxEvent))
        .filter((e) => e.status === 'PENDING' || e.status === 'FAILED')
        .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));

      let processedCount = 0;
      for (const evt of pending) {
        try {
          await processSingleOutboxEvent(db, evt);
          await db.collection('academic_outbox_events').doc(evt.id).set(
            { status: 'COMPLETED', updatedAt: new Date().toISOString() },
            { merge: true }
          );
          processedCount++;
        } catch (err: any) {
          await db.collection('academic_outbox_events').doc(evt.id).set(
            {
              status: 'FAILED',
              attempts: (evt.attempts || 0) + 1,
              lastError: err?.message || 'Replay failed',
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          );
        }
      }
      return NextResponse.json({ success: true, replayed: processedCount, totalPending: pending.length });
    }

    // Default: emit_and_process
    const eventType = body?.eventType as AcademicOutboxEventType;
    const entityId = String(body?.entityId || '').trim();
    if (!eventType || !entityId) {
      return NextResponse.json({ success: false, error: 'eventType and entityId are required' }, { status: 400 });
    }

    const leaveReq = body?.leaveRequest as LeaveRequest | undefined;
    const targetDates: string[] = Array.isArray(body?.targetDates)
      ? body.targetDates
      : leaveReq?.startDate
        ? expandDateRangeKeys(leaveReq.startDate, leaveReq.endDate)
        : [toBranchDateKey(new Date())];

    const evt = createOutboxEventRecord({
      branchId,
      eventType,
      entityId,
      targetDates,
      payload: {
        leaveRequest: leaveReq,
        leaveId: entityId,
        triggeredBy: authContext.uid,
      },
    });

    const evtRef = db.collection('academic_outbox_events').doc(evt.id);
    await evtRef.set({ ...evt, status: 'PROCESSING', leaseOwner: authContext.uid });

    try {
      const summary = await processSingleOutboxEvent(db, evt);
      await evtRef.set({ status: 'COMPLETED', updatedAt: new Date().toISOString() }, { merge: true });
      return NextResponse.json({ success: true, eventId: evt.id, ...summary });
    } catch (procErr: any) {
      await evtRef.set(
        {
          status: 'FAILED',
          attempts: 1,
          lastError: procErr?.message || 'Outbox processing error',
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      return NextResponse.json({ success: false, error: procErr?.message || 'Outbox failed', eventId: evt.id }, { status: 500 });
    }
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Outbox API error' }, { status: 500 });
  }
}
