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
      templates: letterheads,
    });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const authContext = await getAdminRequestContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const body = await request.json();
    // Accept flat payload from LetterheadManager or nested { data }
    const action = body.action || 'save';
    const letterheadId = body.letterheadId || body.id;
    const data = body.data || body;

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
      institutionHeader: data?.institutionHeader || data?.orgName || 'SHIROMANI GURDWARA PARBANDHAK COMMITTEE',
      subHeader: data?.subHeader || data?.branchDetails || `OFFICE OF ${targetBranch.toUpperCase()}`,
      addressLine: data?.addressLine || data?.address || 'Golden Temple Complex, Sri Amritsar, Punjab',
      contactPhone: data?.contactPhone || 'Contact: +91-183-2553957',
      contactEmail: data?.contactEmail || 'Email: info@sgpc.net',
      authorizedSignatory: data?.authorizedSignatory || data?.signatory1 || 'Principal',
      signatoryDesignation: data?.signatoryDesignation || 'Principal / Officer In-Charge',
      version: Number(data?.version) || 1,
      isActive: data?.isActive !== false,
      effectiveDate: data?.effectiveDate || now.split('T')[0],
      templateType: data?.templateType || 'digital_config',
      logoUrl: data?.logoUrl || data?.branchLogoUrl || '',
      headerImageUrl: data?.headerImageUrl || data?.letterheadImageUrl || '',
      footerImageUrl: data?.footerImageUrl || '',
      marginTopMm: Number(data?.marginTopMm ?? data?.topMargin ?? 25),
      marginBottomMm: Number(data?.marginBottomMm ?? data?.bottomMargin ?? 25),
      marginLeftMm: Number(data?.marginLeftMm ?? data?.leftMargin ?? 25),
      marginRightMm: Number(data?.marginRightMm ?? data?.rightMargin ?? 25),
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
      template: payload,
    });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}
