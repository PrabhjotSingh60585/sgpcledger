import { resolvePortalId } from '@/lib/portal-registry';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

const STUDENTS = 'students';
const USERS = 'users';
const AUDIT = 'audit_logs';
const MAX_STUDENTS = 1000;

type Db = FirebaseFirestore.Firestore;

const err = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });
const ok = (payload: Record<string, unknown>) => NextResponse.json({ success: true, ...payload });

async function deliver(
  db: Db,
  targetUid: string,
  holiday: { date: string; name: string; description?: string; category?: string }
): Promise<boolean> {
  if (!targetUid) return false;
  try {
    const id = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await db.collection(USERS).doc(targetUid).collection('notifications').doc(id).set({
      id,
      userId: targetUid,
      title: `Holiday Notice · ${holiday.date}`,
      message: `${holiday.name}${holiday.description ? ` — ${holiday.description}` : ''}. The institution will remain closed on ${holiday.date} as per the holiday calendar.`,
      type: 'info',
      module: 'academics',
      meta: {
        kind: 'holiday_notice',
        holidayDate: holiday.date,
        holidayName: holiday.name,
        holidayCategory: holiday.category || 'institutional',
      },
      createdAt: new Date().toISOString(),
      read: false,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * POST /api/academics/holiday-notify
 * Sends an in-app holiday notice to every student (and linked parent) account of
 * a branch so families see the holiday calendar on their student portal.
 *
 * Body: { date, name, description?, category?, branchId? }
 */
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (principal && (principal.isAdmin || resolvePortalId(principal.role, principal.profile?.role) === 'auditor')) {
    return Response.json({ error: 'Academic operations are unavailable in the Admin portal.' }, { status: 403 });
  }
  if (!principal) return err('Authentication required.', 401);
  if (!(principal.isManagement || principal.isStaff)) {
    return err('Only staff and administrators can send holiday notices.', 403);
  }

  const db = getAdminDb();
  if (!db) return err('Database service unavailable.', 503);

  const body = await request.json().catch(() => ({} as Record<string, unknown>));
  const date = String(body.date || '').trim().slice(0, 10);
  const name = String(body.name || '').trim();
  const description = String(body.description || '').trim() || undefined;
  const category = String(body.category || 'institutional').trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return err('A valid holiday date (YYYY-MM-DD) is required.');
  if (!name) return err('The holiday name is required.');

  const requestedBranch = String(body.branchId || '').trim();
  const branchId = requestedBranch || String(principal.branchId || '').trim();

  // Central roles may target a branch explicitly; branch staff are limited to their own.
  if (
    principal.branchId &&
    branchId &&
    principal.branchId !== branchId &&
    !principal.isSuperAdmin
  ) {
    return err('You can only send holiday notices for your own institution.', 403);
  }

  try {
    let studentsQuery = db.collection(STUDENTS).limit(MAX_STUDENTS);
    if (branchId) {
      studentsQuery = db.collection(STUDENTS).where('branchId', '==', branchId).limit(MAX_STUDENTS);
    }
    const studentsSnap = await studentsQuery.get();

    const targets = new Set<string>();
    const emails = new Set<string>();

    studentsSnap.docs.forEach((doc) => {
      const student = doc.data() as Record<string, unknown>;
      if (student.userId) targets.add(String(student.userId));
      [student.fatherEmail, student.parentEmail, student.email]
        .map((value) => String(value || '').trim().toLowerCase())
        .filter(Boolean)
        .forEach((email) => emails.add(email));
    });

    const emailList = Array.from(emails).slice(0, 30);
    if (emailList.length > 0) {
      try {
        const usersSnap = await db.collection(USERS).where('email', 'in', emailList).get();
        usersSnap.docs.forEach((doc) => {
          const role = String((doc.data() as { role?: string }).role || '').toLowerCase();
          if (role === 'student' || role === 'parent' || role === 'user') targets.add(doc.id);
        });
      } catch {
        /* parent account lookup is best-effort */
      }
    }

    const holiday = { date, name, description, category };
    let delivered = 0;
    for (const uid of Array.from(targets)) {
      if (await deliver(db, uid, holiday)) delivered += 1;
    }

    try {
      await db.collection(AUDIT).add({
        action: 'HOLIDAY_STUDENT_NOTICE_SENT',
        recordId: `${date}_${name}`,
        module: 'academics',
        branchId: branchId || 'ALL',
        actorUid: principal.uid,
        actorEmail: principal.authEmail || principal.profile?.email || '',
        meta: { holidayDate: date, holidayName: name, delivered, scannedStudents: studentsSnap.size },
        createdAt: new Date().toISOString(),
      });
    } catch {
      /* audit failures never block delivery */
    }

    return ok({
      date,
      name,
      scannedStudents: studentsSnap.size,
      notifiedAccounts: targets.size,
      delivered,
    });
  } catch (error: unknown) {
    return err((error instanceof Error ? error.message : String(error)) || 'Could not send holiday notices.', 500);
  }
}
