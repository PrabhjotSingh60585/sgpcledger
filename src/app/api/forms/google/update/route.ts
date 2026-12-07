import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeGmailBranch, canManageGmail } from '@/lib/gmail/gmail-api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { updateGoogleFormForSurvey } from '@/lib/google-forms/google-forms-service';
import type { SurveyForm } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const body = await request.json();
    const branchId = String(body?.branchId || 'central');
    const survey = body?.survey as SurveyForm;
    if (!survey?.id) return NextResponse.json({ success: false, error: 'A valid survey is required.' }, { status: 400 });
    const principal = await authorizeGmailBranch(request, branchId);
    if (!canManageGmail(principal.role) && principal.role !== 'user') return NextResponse.json({ success: false, error: 'You do not have permission to edit institutional forms.' }, { status: 403 });
    const db = getAdminDb();
    if (!db) throw new Error('Firestore Admin is unavailable.');
    const existing = await db.collection('surveys').doc(survey.id).get();
    if (!existing.exists) return NextResponse.json({ success: false, error: 'Survey not found.' }, { status: 404 });
    const stored = existing.data() || {};
    const elevated = ['admin', 'superadmin', 'super_admin', 'super-admin', 'head_office', 'secretary', 'secretary_education', 'assistant_director', 'executive'].includes(principal.role);
    if (!elevated && stored.ownerBranchId !== principal.branchId) return NextResponse.json({ success: false, error: 'Branch users can only edit their own staff forms.' }, { status: 403 });
    const safeSurvey = elevated ? survey : {
      ...survey,
      createdBy: stored.createdBy,
      createdAt: stored.createdAt,
      ownerBranchId: stored.ownerBranchId,
      ownerBranchName: stored.ownerBranchName,
      audience: stored.audience,
      targetBranchIds: stored.targetBranchIds,
    };
    const result = await updateGoogleFormForSurvey(safeSurvey, branchId);
    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Google Form update failed.' }, { status: 400 });
  }
}
