import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeGmailBranch, canManageGmail } from '@/lib/gmail/gmail-api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { setGoogleFormResponseState } from '@/lib/google-forms/google-forms-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const body = await request.json();
    const branchId = String(body?.branchId || 'central');
    const surveyId = String(body?.surveyId || '');
    const accepting = Boolean(body?.accepting);
    if (!surveyId) return NextResponse.json({ success: false, error: 'Survey ID is required.' }, { status: 400 });
    const principal = await authorizeGmailBranch(request, branchId);
    if (!canManageGmail(principal.role) && principal.role !== 'user') return NextResponse.json({ success: false, error: 'You do not have permission to manage this form.' }, { status: 403 });
    const db = getAdminDb();
    if (!db) throw new Error('Firestore Admin is unavailable.');
    const surveyDoc = await db.collection('surveys').doc(surveyId).get();
    if (!surveyDoc.exists) return NextResponse.json({ success: false, error: 'Survey not found.' }, { status: 404 });
    const survey = surveyDoc.data() || {};
    const elevated = ['admin', 'superadmin', 'super_admin', 'super-admin', 'head_office', 'secretary', 'secretary_education', 'assistant_director', 'executive'].includes(principal.role);
    if (!elevated && survey.ownerBranchId !== principal.branchId) return NextResponse.json({ success: false, error: 'Branch users can only manage their own staff forms.' }, { status: 403 });
    await setGoogleFormResponseState(surveyId, accepting);
    return NextResponse.json({ success: true, status: accepting ? 'published' : 'closed', accepting });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Could not update Google Form response settings.' }, { status: 400 });
  }
}
