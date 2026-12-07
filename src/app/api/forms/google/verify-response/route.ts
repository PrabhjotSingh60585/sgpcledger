import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeGmailBranch } from '@/lib/gmail/gmail-api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ELEVATED = new Set(['admin', 'superadmin', 'super_admin', 'super-admin', 'head_office', 'secretary', 'secretary_education', 'assistant_director', 'executive']);

export async function POST(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const body = await request.json();
    const surveyId = String(body?.surveyId || '');
    const responseDocumentId = String(body?.responseDocumentId || '');
    const verifiedBranchId = String(body?.verifiedBranchId || '');
    const principal = await authorizeGmailBranch(request, 'central');
    if (!ELEVATED.has(principal.role)) return NextResponse.json({ success: false, error: 'Only Head Office administrators can verify Google respondent identities.' }, { status: 403 });
    if (!surveyId || !responseDocumentId || !verifiedBranchId) return NextResponse.json({ success: false, error: 'Survey, response and branch identifiers are required.' }, { status: 400 });
    const db = getAdminDb();
    if (!db) throw new Error('Firestore Admin is unavailable.');
    const [surveyDoc, responseDoc, branches] = await Promise.all([
      db.collection('surveys').doc(surveyId).get(),
      db.collection('form_responses').doc(responseDocumentId).get(),
      db.collection('branches').get(),
    ]);
    if (!surveyDoc.exists || !responseDoc.exists || responseDoc.data()?.surveyId !== surveyId) return NextResponse.json({ success: false, error: 'Survey response not found.' }, { status: 404 });
    const branchDoc = branches.docs.find(doc => {
      const data = doc.data() || {};
      return doc.id === verifiedBranchId || String(data.id || '') === verifiedBranchId || String(data.code || data.branchCode || '') === verifiedBranchId;
    });
    if (!branchDoc) return NextResponse.json({ success: false, error: 'The selected branch does not exist in the SGPC branch register.' }, { status: 404 });
    const survey = surveyDoc.data() || {};
    const surveyTargets = survey.targetBranchIds || [];
    if (!(surveyTargets.includes('all') || surveyTargets.includes(verifiedBranchId) || survey.ownerBranchId === verifiedBranchId)) {
      return NextResponse.json({ success: false, error: 'The selected branch is not an allowed target for this form.' }, { status: 400 });
    }
    const branchData = branchDoc.data() || {};
    const branchName = String(branchData.name || branchData.branchName || branchData.institutionName || verifiedBranchId);
    await responseDoc.ref.set({
      verifiedBranchId,
      verifiedBranchName: branchName,
      branchVerificationStatus: 'verified',
      verifiedBy: principal.uid,
      verifiedAt: new Date().toISOString(),
    }, { merge: true });
    return NextResponse.json({ success: true, verifiedBranchId, verifiedBranchName: branchName });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Could not verify Google respondent identity.' }, { status: 400 });
  }
}
