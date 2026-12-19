import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { isTwoFactorExempt } from '@/lib/two-factor-exempt';

export const dynamic = 'force-dynamic';

const COLLECTIONS = {
  welfare: 'student_welfare_cases',
  facilities: 'facility_work_orders',
  compliance: 'institutional_compliance_items',
} as const;

type RecordType = keyof typeof COLLECTIONS;
const CENTRAL_ROLES = new Set(['admin', 'auditor', 'internal_auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office', 'developer', 'superadmin', 'super-admin']);
const BRANCH_ROLES = new Set(['branch', 'branch_manager', 'branch_head', 'branch_admin', 'principal']);
type OperationsContext = { uid: string; profile: Record<string, unknown>; role: string; isBranch: boolean; branchId: string; authEmail: string };
async function getOperationsContext(request: Request): Promise<OperationsContext | null> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  const auth = getAdminAuth();
  const db = getAdminDb();
  if (!auth || !db) return null;
  try {
    const decoded = await auth.verifyIdToken(token);
    const snap = await db.collection('users').doc(decoded.uid).get();
    if (!snap.exists) return null;
    const profile = snap.data() || {};
    if (['suspended', 'deleted', 'inactive'].includes(String(profile.status || 'active').toLowerCase())) return null;
    const role = String(profile.role || profile.systemRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const isCentral = CENTRAL_ROLES.has(role);
    const isBranch = BRANCH_ROLES.has(role);
    if (!isCentral && !isBranch) return null;
    if (profile.twoFactorEnabled && !isTwoFactorExempt({ uid: decoded.uid, email: decoded.email || profile.email })) {
      const verifiedAt = Number((decoded as any).twoFactorVerifiedAt || 0);
      const authTime = Number((decoded as any).auth_time || 0);
      if (!verifiedAt || !authTime || verifiedAt < authTime - 5) return null;
    }
    return { uid: decoded.uid, profile, role, isBranch, branchId: String(profile.branchId || profile.branchCode || '').trim(), authEmail: String(decoded.email || profile.email || '').toLowerCase() };
  } catch { return null; }
}
const ACTIVE_STATUSES = new Set(['open', 'in_review', 'in_progress', 'awaiting_evidence', 'resolved', 'closed', 'rejected']);
const clean = (value: unknown, max = 500) => String(value ?? '').trim().slice(0, max);
const validDate = (value: string) => { if (!value) return true; if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const parsed = new Date(value + 'T00:00:00Z'); return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value; };

function resolveBranch(context: OperationsContext, requested: string) {
  const own = clean(context.profile.branchId || context.profile.branchCode, 120);
  if (context.isBranch) return own && (!requested || requested.toLowerCase() === own.toLowerCase()) ? own : '';
  return requested;
}

export async function GET(request: Request) {
  const context = await getOperationsContext(request);
  if (!context) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const type = clean(searchParams.get('type'), 30) as RecordType;
  if (!(type in COLLECTIONS)) return NextResponse.json({ success: false, error: 'Invalid operations register.' }, { status: 400 });
  const requestedBranch = clean(searchParams.get('branchId'), 120);
  const branchId = resolveBranch(context, requestedBranch);
  if (context.isBranch && !branchId) return NextResponse.json({ success: false, error: 'Cross-branch access denied.' }, { status: 403 });
  if (!context.isBranch && !CENTRAL_ROLES.has(context.role)) {
    return NextResponse.json({ success: false, error: 'You are not authorized to view this register.' }, { status: 403 });
  }
  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
  try {
    let query: FirebaseFirestore.Query = db.collection(COLLECTIONS[type]);
    if (branchId && branchId !== 'ALL') query = query.where('branchId', '==', branchId);
    const snapshot = await query.limit(250).get();
    const records = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
      .sort((a: any, b: any) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
    return NextResponse.json({ success: true, records }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Institutional operations GET]', error);
    return NextResponse.json({ success: false, error: 'Unable to load the register.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const context = await getOperationsContext(request);
  if (!context) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 }); }

  const type = clean(body.type, 30) as RecordType;
  if (!(type in COLLECTIONS)) return NextResponse.json({ success: false, error: 'Invalid operations register.' }, { status: 400 });
  const branchId = resolveBranch(context, clean(body.branchId, 120));
  if (!branchId) return NextResponse.json({ success: false, error: 'A valid branch is required.' }, { status: 403 });

  const title = clean(body.title, 160);
  const description = clean(body.description, 3000);
  if (title.length < 3 || description.length < 10) {
    return NextResponse.json({ success: false, error: 'Enter a title and a description of at least 10 characters.' }, { status: 400 });
  }

  const role = String(context.profile.role || '').toLowerCase();
  if (type === 'welfare' && !context.isBranch && !CENTRAL_ROLES.has(role)) {
    return NextResponse.json({ success: false, error: 'Not authorized for confidential welfare records.' }, { status: 403 });
  }

  const now = new Date().toISOString();
  const ref = db.collection(COLLECTIONS[type]).doc();
  const auditRef = db.collection('audit_logs').doc();
  const common = {
    id: ref.id, branchId, title, description,
    status: 'open', priority: ['low', 'normal', 'high', 'urgent'].includes(body.priority) ? body.priority : 'normal',
    createdAt: now, updatedAt: now, createdByUid: context.uid,
    createdByName: clean(context.profile.displayName || context.profile.name || context.authEmail || context.uid, 120),
    updatedByUid: context.uid,
  };
  let record: Record<string, unknown>;
  if (type === 'welfare') {
    const severity = ['low', 'moderate', 'high', 'critical'].includes(body.severity) ? body.severity : 'moderate';
    record = { ...common, studentReference: clean(body.studentReference, 100), caseCategory: clean(body.category, 80) || 'General', severity, consentRecorded: body.consentRecorded === true, nextReviewDate: validDate(clean(body.dueDate, 10)) ? clean(body.dueDate, 10) : '', restricted: true };
  } else if (type === 'facilities') {
    const dueDate = clean(body.dueDate, 10);
    if (!validDate(dueDate)) return NextResponse.json({ success: false, error: 'Due date must use YYYY-MM-DD.' }, { status: 400 });
    record = { ...common, location: clean(body.location, 160), assetReference: clean(body.assetReference, 100), workCategory: clean(body.category, 80) || 'General', dueDate, assignedTo: clean(body.assignedTo, 120) };
  } else {
    const dueDate = clean(body.dueDate, 10);
    if (!validDate(dueDate) || !dueDate) return NextResponse.json({ success: false, error: 'A valid compliance due date is required.' }, { status: 400 });
    record = { ...common, framework: clean(body.framework, 120), requirement: clean(body.category, 160), dueDate, owner: clean(body.assignedTo, 120), evidenceUrl: clean(body.evidenceUrl, 500) };
  }

  try {
    const batch = db.batch();
    batch.create(ref, record);
    batch.create(auditRef, {
      action: `INSTITUTIONAL_${type.toUpperCase()}_CREATED`, resource: COLLECTIONS[type],
      resourceId: ref.id, branchId, actorUid: context.uid, actorRole: role,
      createdAt: now, metadata: { priority: record.priority, status: 'open' },
    });
    await batch.commit();
    return NextResponse.json({ success: true, record }, { status: 201 });
  } catch (error) {
    console.error('[Institutional operations POST]', error);
    return NextResponse.json({ success: false, error: 'Unable to create the register entry.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const context = await getOperationsContext(request);
  if (!context) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 }); }
  const type = clean(body.type, 30) as RecordType;
  const recordId = clean(body.recordId, 180);
  const status = clean(body.status, 40);
  const reason = clean(body.reason, 1000);
  if (!(type in COLLECTIONS) || !recordId || !ACTIVE_STATUSES.has(status)) {
    return NextResponse.json({ success: false, error: 'Valid type, record ID and status are required.' }, { status: 400 });
  }
  if (['resolved', 'closed', 'rejected'].includes(status) && reason.length < 8) {
    return NextResponse.json({ success: false, error: 'A resolution or closure reason of at least 8 characters is required.' }, { status: 400 });
  }
  const requestedBranch = clean(body.branchId, 120);
  const branchId = resolveBranch(context, requestedBranch);
  if (context.isBranch && !branchId) return NextResponse.json({ success: false, error: 'Cross-branch access denied.' }, { status: 403 });
  const ref = db.collection(COLLECTIONS[type]).doc(recordId);
  const auditRef = db.collection('audit_logs').doc();
  const now = new Date().toISOString();
  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { error: 'Record not found.', status: 404 };
      const existing = snap.data() as any;
      if (context.isBranch && String(existing.branchId).toLowerCase() !== branchId.toLowerCase()) return { error: 'Cross-branch access denied.', status: 403 };
      if (!context.isBranch && branchId && branchId !== 'ALL' && String(existing.branchId).toLowerCase() !== branchId.toLowerCase()) return { error: 'Branch scope mismatch.', status: 403 };
      const previousStatus = String(existing.status || 'open');
      const transitions: Record<string, string[]> = {
        open: ['in_review', 'in_progress', 'awaiting_evidence', 'rejected'],
        in_review: ['in_progress', 'awaiting_evidence', 'resolved', 'rejected'],
        in_progress: ['in_review', 'awaiting_evidence', 'resolved', 'rejected'],
        awaiting_evidence: ['in_review', 'in_progress', 'resolved', 'rejected'],
        resolved: ['closed'],
        closed: [],
        rejected: [],
      };
      const isCentral = CENTRAL_ROLES.has(context.role);
      const reopening = ['resolved', 'closed', 'rejected'].includes(previousStatus) && ['in_review', 'in_progress'].includes(status) && isCentral && reason.length >= 8;
      if (!(transitions[previousStatus] || []).includes(status) && !reopening) {
        return { error: 'This status transition is not permitted. Reopening a completed record requires central authorization and an audit reason.', status: 409 };
      }
      const update = { status, updatedAt: now, updatedByUid: context.uid, ...(reason ? { lastActionReason: reason } : {}), ...(status === 'resolved' || status === 'closed' ? { closedAt: now, closedByUid: context.uid } : reopening ? { reopenedAt: now, reopenedByUid: context.uid } : {}) };
      tx.update(ref, update);
      tx.create(auditRef, { action: `INSTITUTIONAL_${type.toUpperCase()}_STATUS_CHANGED`, resource: COLLECTIONS[type], resourceId: recordId, branchId: existing.branchId, actorUid: context.uid, actorRole: context.role, previousStatus: existing.status || 'open', newStatus: status, reason, createdAt: now });
      return { record: { id: recordId, ...existing, ...update } };
    });
    if ('error' in result) return NextResponse.json({ success: false, error: result.error }, { status: result.status });
    return NextResponse.json({ success: true, record: result.record });
  } catch (error) {
    console.error('[Institutional operations PATCH]', error);
    return NextResponse.json({ success: false, error: 'Unable to update the register entry.' }, { status: 500 });
  }
}
