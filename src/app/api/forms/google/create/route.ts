import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeGmailBranch, canManageGmail } from '@/lib/gmail/gmail-api-auth';
import { createGoogleFormForSurvey } from '@/lib/google-forms/google-forms-service';
import type { SurveyForm } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const body = await request.json();
    const branchId = String(body?.branchId || 'central');
    const principal = await authorizeGmailBranch(request, branchId);
    if (!canManageGmail(principal.role) && principal.role !== 'user') return NextResponse.json({ success: false, error: 'You do not have permission to create institutional forms.' }, { status: 403 });
    const survey = body?.survey as SurveyForm;
    if (!survey || typeof survey !== 'object') return NextResponse.json({ success: false, error: 'A survey definition is required.' }, { status: 400 });
    const elevated = ['admin', 'superadmin', 'super_admin', 'super-admin', 'head_office', 'secretary', 'secretary_education', 'assistant_director', 'executive'].includes(principal.role);
    if (!elevated && (survey.audience !== 'staff' || survey.ownerBranchId !== principal.branchId || (!(survey.targetBranchIds || []).length || !(survey.targetBranchIds || []).every((id: string) => id === principal.branchId)))) {
      return NextResponse.json({ success: false, error: 'Branch users can only create staff forms for their own branch.' }, { status: 403 });
    }
    const result = await createGoogleFormForSurvey(survey, branchId);
    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    const message = String(error?.message || 'Google Form creation failed.');
    const status = /not authorized|missing|permission|connect/i.test(message) ? 409 : 400;
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
