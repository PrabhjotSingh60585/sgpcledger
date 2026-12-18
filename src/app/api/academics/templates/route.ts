import { resolvePortalId } from '@/lib/portal-registry';
import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const authContext = await getAdminRequestContext(request);
    if (authContext && (authContext.isAdmin || resolvePortalId(authContext.canonicalRole, authContext.profile?.role) === 'auditor')) {
      return Response.json({ error: 'Academic operations are unavailable in the Admin portal.' }, { status: 403 });
    }
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || (authContext.isBranch ? authContext.profile.branchId : undefined);
    const templateType = searchParams.get('type') || 'all';

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    let queryRef: FirebaseFirestore.Query = db.collection('academic_templates');
    if (branchId) {
      queryRef = queryRef.where('branchId', 'in', [branchId, 'GLOBAL']);
    }
    if (templateType !== 'all') {
      queryRef = queryRef.where('type', '==', templateType);
    }

    const snap = await queryRef.get();
    const templates = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    return NextResponse.json({ success: true, templates });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const authContext = await getAdminRequestContext(request);
    if (authContext && (authContext.isAdmin || resolvePortalId(authContext.canonicalRole, authContext.profile?.role) === 'auditor')) {
      return Response.json({ error: 'Academic operations are unavailable in the Admin portal.' }, { status: 403 });
    }
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    if (!authContext.isSuperAdmin && !authContext.isAdmin && !authContext.isBranch) {
      return NextResponse.json({ success: false, error: 'Forbidden: Insufficient permissions to modify templates' }, { status: 403 });
    }

    const body = await request.json();
    const { action = 'save', templateId, templateData } = body;

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    const now = new Date().toISOString();

    if (action === 'delete') {
      if (!templateId) return NextResponse.json({ success: false, error: 'Template ID required' }, { status: 400 });
      await db.collection('academic_templates').doc(templateId).delete();
      return NextResponse.json({ success: true, message: 'Template removed successfully' });
    }

    const docId = templateId || `tpl_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const finalData = {
      id: docId,
      ...templateData,
      branchId: templateData?.branchId || (authContext.isBranch ? authContext.profile.branchId : 'GLOBAL'),
      updatedAt: now,
      updatedBy: authContext.authEmail || authContext.profile.email,
    };

    await db.collection('academic_templates').doc(docId).set(finalData, { merge: true });

    return NextResponse.json({
      success: true,
      message: 'Template saved successfully',
      template: finalData,
    });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}
