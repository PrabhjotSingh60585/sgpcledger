import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeGmailBranch, canManageGmail } from '@/lib/gmail/gmail-api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ELEVATED = new Set(['admin', 'superadmin', 'super_admin', 'super-admin', 'head_office', 'secretary', 'secretary_education', 'assistant_director', 'executive']);

export async function GET(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || '';
    const surveyId = searchParams.get('surveyId') || '';
    if (!surveyId) return NextResponse.json({ success: false, error: 'Survey ID is required.' }, { status: 400 });
    const principal = await authorizeGmailBranch(request, branchId);
    if (!canManageGmail(principal.role) && principal.role !== 'user') return NextResponse.json({ success: false, error: 'You cannot view these form responses.' }, { status: 403 });
    const db = getAdminDb();
    if (!db) throw new Error('Firestore Admin is unavailable.');
    const surveyDoc = await db.collection('surveys').doc(surveyId).get();
    if (!surveyDoc.exists) return NextResponse.json({ success: false, error: 'Survey not found.' }, { status: 404 });
    const survey = surveyDoc.data() || {};
    if (!ELEVATED.has(principal.role)) {
      const assigned = String(principal.branchId || '');
      const allowed = survey.ownerBranchId === assigned || (survey.targetBranchIds || []).includes('all') || (survey.targetBranchIds || []).includes(assigned);
      if (!allowed) return NextResponse.json({ success: false, error: 'You are not assigned to this form.' }, { status: 403 });
    }
    const snapshot = await db.collection('form_responses').where('surveyId', '==', surveyId).get();
    const allResponses = snapshot.docs.map(doc => ({ ...doc.data(), documentId: doc.id }));
    // Branch accounts must never receive unverified or other-branch submissions.
    const visibleResponses = ELEVATED.has(principal.role)
      ? allResponses
      : allResponses.filter((item: any) =>
          item.verifiedBranchId === principal.branchId ||
          (survey.audience === 'staff' && survey.ownerBranchId === principal.branchId &&
            principal.email && String(item.respondentEmail || '').toLowerCase() === principal.email.toLowerCase())
        );
    const responses = visibleResponses
      .sort((a: any, b: any) => String(b.lastSubmittedTime || b.createTime || '').localeCompare(String(a.lastSubmittedTime || a.createTime || '')));
    return NextResponse.json({ success: true, responses });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Could not load Google Forms responses.' }, { status: 400 });
  }
}
