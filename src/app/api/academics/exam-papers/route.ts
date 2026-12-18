import { resolvePortalId } from '@/lib/portal-registry';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

const moderators = new Set([
  'principal',
  'admin',
  'executive',
  'assistant_director',
  'secretary_education',
  'exam_incharge',
  'examination_incharge',
  'branch',
  'branch_manager',
  'hod',
]);
const approvers = new Set(['principal', 'admin', 'executive', 'assistant_director', 'secretary_education']);

export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (principal && (principal.isAdmin || resolvePortalId(principal.role, principal.profile?.role) === 'auditor')) {
    return Response.json({ error: 'Academic operations are unavailable in the Admin portal.' }, { status: 403 });
  }
  if (!principal) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const role = String(principal.role || '').toLowerCase();
  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const paperId = String(body.paperId || '').trim();
  const action = String(body.action || '');
  const moderationNote = String(body.note || '').trim().slice(0, 600);
  const allowedActions = ['submit', 'moderate_verify', 'return_for_correction', 'approve', 'lock_version', 'log_confidential_print'];

  if (!/^[a-zA-Z0-9_-]{1,180}$/.test(paperId) || !allowedActions.includes(action)) {
    return NextResponse.json({ error: 'Invalid paper/action.' }, { status: 400 });
  }

  const ref = db.collection('examination_question_papers').doc(paperId);
  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { code: 404, error: 'Paper not found.' };
      const paper = snap.data() || {};
      const branch = String(paper.branchId || '');
      const ownBranch = String(principal.branchId || principal.profile?.branchId || '');
      const central =
        principal.isAdmin ||
        principal.isExecutive ||
        ['assistant_director', 'head_office', 'auditor', 'secretary_education'].includes(role);
      if (!branch || (!central && (!ownBranch || branch !== ownBranch))) {
        return { code: 403, error: 'Branch access denied.' };
      }

      const now = new Date().toISOString();
      const historyEntry = {
        action,
        actorUid: principal.uid,
        actorName: principal.profile?.name || principal.profile?.email || principal.uid,
        actorRole: role,
        note: moderationNote || undefined,
        at: now,
      };
      const prevHistory = Array.isArray(paper.accessHistory) ? paper.accessHistory : [];
      const nextHistory = [...prevHistory.slice(-49), historyEntry];

      if (action === 'log_confidential_print') {
        if (!['approved', 'locked'].includes(String(paper.status || ''))) {
          return { code: 403, error: 'Confidential printing is allowed only for approved or locked papers.' };
        }
        if (!approvers.has(role) && !moderators.has(role) && paper.createdBy !== principal.uid) {
          return { code: 403, error: 'Insufficient permission for confidential print access.' };
        }
        tx.update(ref, {
          printCount: Number(paper.printCount || 0) + 1,
          lastPrintedAt: now,
          lastPrintedBy: principal.uid,
          accessHistory: nextHistory,
        });
        tx.create(db.collection('audit_logs').doc(), {
          action: 'EXAM_PAPER_CONFIDENTIAL_PRINT',
          module: 'examinations',
          branchId: branch,
          recordId: paperId,
          actorUid: principal.uid,
          actorRole: role,
          createdAt: now,
        });
        return { code: 200, status: paper.status };
      }

      if (action === 'submit' && (paper.status !== 'draft' || paper.createdBy !== principal.uid)) {
        return { code: 403, error: 'Only the author can submit their draft.' };
      }
      if (action === 'moderate_verify' && (paper.status !== 'submitted' || !moderators.has(role) || paper.createdBy === principal.uid)) {
        return { code: 403, error: 'Independent moderator verification required.' };
      }
      if (action === 'return_for_correction' && (!['submitted', 'moderated'].includes(String(paper.status || '')) || !moderators.has(role))) {
        return { code: 403, error: 'Only a moderator or approver can return a submitted paper for correction.' };
      }
      if (
        action === 'approve' &&
        (!['submitted', 'moderated'].includes(String(paper.status || '')) || !approvers.has(role) || paper.createdBy === principal.uid)
      ) {
        return { code: 403, error: 'Independent authorized approval required.' };
      }
      if (action === 'lock_version' && (paper.status !== 'approved' || !approvers.has(role))) {
        return { code: 403, error: 'Only an authorized approver can lock an approved paper version.' };
      }

      // Enforce paper integrity on the server, not only in the teacher's browser.
      const questions = Array.isArray(paper.questions) ? paper.questions : [];
      const ids = Array.isArray(paper.questionIds) ? paper.questionIds : [];
      const marks = questions.reduce((sum: number, q: any) => sum + Number(q?.marks || 0), 0);
      const duration = Number(paper.durationMinutes);
      if (
        !questions.length ||
        !Number.isFinite(marks) ||
        questions.some((q: any) => !Number.isFinite(Number(q?.marks)) || Number(q.marks) <= 0 || !String(q?.question || '').trim()) ||
        marks !== Number(paper.totalMarks) ||
        !Number.isInteger(duration) ||
        duration < 1 ||
        duration > 480 ||
        ids.length !== questions.length ||
        new Set(ids).size !== ids.length
      ) {
        return { code: 422, error: 'Paper questions, marks, duration or question references are invalid.' };
      }

      const assessment = await tx.get(db.collection('examination_assessments').doc(String(paper.examId || '')));
      if (
        !assessment.exists ||
        assessment.data()?.branchId !== branch ||
        Number(assessment.data()?.maxMarks) !== marks ||
        String(assessment.data()?.subject || '').trim().toLowerCase() !== String(paper.subject || '').trim().toLowerCase() ||
        String(assessment.data()?.className || '').trim().toLowerCase() !== String(paper.className || '').trim().toLowerCase()
      ) {
        return { code: 422, error: 'Paper does not match its examination, class, subject or maximum marks.' };
      }

      const statusMap: Record<string, string> = {
        submit: 'submitted',
        moderate_verify: 'moderated',
        return_for_correction: 'draft',
        approve: 'approved',
        lock_version: 'locked',
      };
      const status = statusMap[action];
      const nextVersion = action === 'lock_version' || action === 'approve' ? Number(paper.version || 1) + 1 : Number(paper.version || 1);

      const updatePayload: Record<string, any> = {
        status,
        version: nextVersion,
        accessHistory: nextHistory,
      };
      if (action === 'submit') {
        updatePayload.submittedBy = principal.uid;
        updatePayload.submittedAt = now;
      } else if (action === 'moderate_verify') {
        updatePayload.moderatedBy = principal.uid;
        updatePayload.moderatedAt = now;
        updatePayload.moderationNote = moderationNote;
      } else if (action === 'return_for_correction') {
        updatePayload.returnedBy = principal.uid;
        updatePayload.returnedAt = now;
        updatePayload.moderationNote = moderationNote || 'Returned for revision.';
      } else if (action === 'approve') {
        updatePayload.approvedBy = principal.uid;
        updatePayload.approvedAt = now;
      } else if (action === 'lock_version') {
        updatePayload.lockedBy = principal.uid;
        updatePayload.lockedAt = now;
      }

      tx.update(ref, updatePayload);
      tx.create(db.collection('audit_logs').doc(), {
        action: 'EXAM_PAPER_' + status.toUpperCase(),
        module: 'examinations',
        branchId: branch,
        recordId: paperId,
        actorUid: principal.uid,
        actorRole: role,
        note: moderationNote || undefined,
        createdAt: now,
      });
      return { code: 200, status };
    });

    return NextResponse.json(
      result.code === 200 ? { success: true, status: result.status } : { error: result.error },
      { status: result.code }
    );
  } catch (error) {
    console.error('[Exam paper approval]', error);
    return NextResponse.json({ error: 'Paper transition failed.' }, { status: 500 });
  }
}
