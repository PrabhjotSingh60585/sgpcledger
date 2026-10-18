import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const authContext = await getAdminRequestContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || (authContext.isBranch ? authContext.profile.branchId : undefined);

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    let queryRef: FirebaseFirestore.Query = db.collection('branch_letterheads');
    if (branchId && branchId !== 'ALL') {
      queryRef = queryRef.where('branchId', '==', branchId);
    }

    const snap = await queryRef.get();
    const letterheads = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    return NextResponse.json({
      success: true,
      count: letterheads.length,
      letterheads,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const authContext = await getAdminRequestContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const body = await request.json();
    const { action = 'save', letterheadId, data } = body;

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    const now = new Date().toISOString();
    const targetBranch = data?.branchId || (authContext.isBranch ? authContext.profile.branchId : 'main_branch');

    // Cross-branch guard: non-admin can only configure their own branch letterhead
    if (authContext.isBranch && targetBranch !== authContext.profile.branchId) {
      return NextResponse.json({ success: false, error: 'Forbidden: You can only configure letterheads for your authorized branch.' }, { status: 403 });
    }

    if (action === 'delete') {
      if (!letterheadId) return NextResponse.json({ success: false, error: 'Letterhead ID required' }, { status: 400 });
      await db.collection('branch_letterheads').doc(letterheadId).delete();
      return NextResponse.json({ success: true, message: 'Letterhead removed.' });
    }

    // Save or version update
    const docId = letterheadId || `lh_${targetBranch}_${Date.now()}`;
    const payload = {
      id: docId,
      branchId: targetBranch,
      branchName: data?.branchName || authContext.profile.branchName || 'SGPC Institutional Campus',
      version: Number(data?.version) || 1,
      isActive: data?.isActive !== false,
      effectiveDate: data?.effectiveDate || now.split('T')[0],
      templateType: data?.templateType || 'standard_branding',
      letterheadImageUrl: data?.letterheadImageUrl || '',
      branchLogoUrl: data?.branchLogoUrl || '',
      orgName: data?.orgName || 'SHIROMANI GURDWARA PARBANDHAK COMMITTEE',
      branchDetails: data?.branchDetails || `OFFICE OF ${targetBranch.toUpperCase()}`,
      address: data?.address || 'Golden Temple Complex, Sri Amritsar, Punjab',
      contact: data?.contact || 'Contact: +91-183-2553957 | Email: info@sgpc.net',
      topMargin: Number(data?.topMargin) || 25,
      bottomMargin: Number(data?.bottomMargin) || 25,
      leftMargin: Number(data?.leftMargin) || 25,
      rightMargin: Number(data?.rightMargin) || 25,
      refPlacement: data?.refPlacement || 'left',
      datePlacement: data?.datePlacement || 'right',
      signatory1: data?.signatory1 || 'Accountant',
      signatory2: data?.signatory2 || 'Principal',
      signatory3: data?.signatory3 || 'Secretary',
      uploadedBy: authContext.uid,
      uploadedByName: authContext.profile.displayName || authContext.authEmail,
      createdAt: now,
      updatedAt: now,
    };

    await db.collection('branch_letterheads').doc(docId).set(payload, { merge: true });

    // Record audit event
    await db.collection('audit_logs').add({
      action: letterheadId ? 'BRANCH_LETTERHEAD_UPDATED' : 'BRANCH_LETTERHEAD_CONFIGURED',
      recordId: docId,
      branchId: targetBranch,
      actorUid: authContext.uid,
      actorEmail: authContext.authEmail || authContext.profile.email,
      createdAt: now,
    });

    return NextResponse.json({
      success: true,
      message: 'Official branch letterhead saved successfully.',
      letterhead: payload,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
