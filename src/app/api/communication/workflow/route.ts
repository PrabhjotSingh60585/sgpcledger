import { NextResponse } from 'next/server';
import { getAdminRequestContext, type AdminRequestContext } from '@/lib/api-auth';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

async function getCommunicationContext(request: Request): Promise<AdminRequestContext | null> {
  const authorized = await getAdminRequestContext(request);
  if (authorized) return authorized;

  // Head Office has communication-only access. Do not grant this role access to
  // unrelated administrative APIs through the general API authorization helper.
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  try {
    const auth = getAdminAuth();
    const db = getAdminDb();
    if (!auth || !db) return null;
    const decoded = await auth.verifyIdToken(token);
    const snapshot = await db.collection('users').doc(decoded.uid).get();
    const profile = snapshot.data() as any;
    if (!snapshot.exists || profile?.role !== 'head_office' || ['deleted', 'suspended'].includes(profile?.status)) return null;
    return {
      uid: decoded.uid,
      profile,
      isSuperAdmin: false,
      isAdmin: false,
      isExecutive: false,
      isBranch: false,
      authEmail: decoded.email?.toLowerCase() || null,
    };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const authContext = await getCommunicationContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || (authContext.isBranch ? authContext.profile.branchId : undefined);
    const purpose = searchParams.get('purpose');
    const status = searchParams.get('status');

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    let queryRef: FirebaseFirestore.Query = db.collection('official_workflow_requests');
    if (branchId && branchId !== 'ALL') {
      queryRef = queryRef.where('branchId', '==', branchId);
    }
    if (purpose && purpose !== 'all') {
      queryRef = queryRef.where('purpose', '==', purpose);
    }
    if (status && status !== 'all') {
      queryRef = queryRef.where('status', '==', status);
    }

    const snap = await queryRef.get();
    const requests = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    // Sort descending by creation date
    requests.sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

    return NextResponse.json({
      success: true,
      count: requests.length,
      requests,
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
    const { action, requestId, data } = body;
    if (authContext.profile.role === 'head_office' && action !== 'submit_request') {
      return NextResponse.json({ success: false, error: 'Head Office may submit communication requests but cannot approve or close them.' }, { status: 403 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    const now = new Date().toISOString();
    const actorUid = authContext.uid;
    const actorName = authContext.profile.displayName || authContext.authEmail || 'Authorized Officer';
    const actorRole = authContext.profile.role || 'user';
    const targetBranch = data?.branchId || (authContext.isBranch ? authContext.profile.branchId : authContext.profile.role === 'head_office' ? 'head_office' : 'main_branch');

    // =========================================================================
    // ACTION 1: SUBMIT NEW OFFICIAL WORKFLOW REQUEST
    // =========================================================================
    if (action === 'submit_request') {
      const docId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const purpose = data?.purpose || 'General Correspondence';

      // The core rule: Permissions, Purchases, and Duties MUST default to Pending Approval
      const requiresApproval = [
        'Permission Request',
        'Purchase Approval',
        'Duty Assignment / Duty Permission',
      ].includes(purpose);

      const initialStatus = requiresApproval
        ? 'Pending Approval' // Pending Approval — Official Response Awaited
        : data?.status || 'Work in Progress';

      const newRequest = {
        id: docId,
        referenceNo: data?.referenceNo || `REQ/${new Date().getFullYear()}/${Date.now().toString().slice(-4)}`,
        letterId: data?.letterId || null,
        surveyId: data?.surveyId || null,
        branchId: targetBranch,
        branchName: data?.branchName || authContext.profile.branchName || 'SGPC Institutional Campus',
        senderUid: actorUid,
        senderName: actorName,
        senderEmail: authContext.authEmail || authContext.profile.email,
        recipientId: data?.recipientId || 'HEAD_OFFICE',
        recipientName: data?.recipientName || 'Head Office / Executive Directorate',
        purpose,
        subcategory: data?.subcategory || 'General',
        subject: data?.subject || 'Official Communication',
        description: data?.description || '',
        priority: data?.priority || 'Routine',
        requiredAction: data?.requiredAction || '',
        dueDate: data?.dueDate || null,
        purchaseDetails: data?.purchaseDetails || null,
        dutyDetails: data?.dutyDetails || null,
        status: initialStatus,
        history: [
          {
            stage: 'Request Submitted',
            actionBy: actorUid,
            actionByName: actorName,
            actionRole: actorRole,
            timestamp: now,
            remarks: `Initial submission under purpose: ${purpose}`,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      await db.collection('official_workflow_requests').doc(docId).set(newRequest);

      // Audit log entry
      await db.collection('audit_logs').add({
        action: 'WORKFLOW_REQUEST_SUBMITTED',
        requestId: docId,
        referenceNo: newRequest.referenceNo,
        purpose,
        branchId: targetBranch,
        actorUid,
        actorEmail: authContext.authEmail,
        createdAt: now,
      });

      return NextResponse.json({
        success: true,
        message: 'Official workflow request registered successfully.',
        request: newRequest,
      });
    }

    // =========================================================================
    // ACTION 2: RECORD / VERIFY OFFICIAL DECISION LETTER (Executive / Admin)
    // =========================================================================
    if (action === 'verify_decision_letter') {
      if (!requestId) return NextResponse.json({ success: false, error: 'Request ID is required' }, { status: 400 });

      // Check admin/executive authority
      const isExecutive = authContext.profile.role === 'executive' || authContext.profile.role === 'assistant_director';
      const isAdmin = authContext.profile.role === 'admin' || authContext.profile.role === 'superadmin' || authContext.profile.role === 'super-admin';

      if (!isAdmin && !isExecutive) {
        return NextResponse.json({ success: false, error: 'Unauthorized: Only Executive or Admin authorities can verify official decisions.' }, { status: 403 });
      }

      const reqDoc = await db.collection('official_workflow_requests').doc(requestId).get();
      if (!reqDoc.exists) {
        return NextResponse.json({ success: false, error: 'Workflow request not found' }, { status: 404 });
      }

      const existingData = reqDoc.data() as any;
      const {
        letterRefNo,
        issuingAuthority,
        decisionDate,
        decision, // 'Approved' | 'Rejected' | 'Returned for Correction'
        decisionLetterUrl,
        decisionLetterBase64,
        verificationNotes,
      } = data;

      if (!letterRefNo || !decision) {
        return NextResponse.json({ success: false, error: 'Decision and Letter Reference Number are mandatory' }, { status: 400 });
      }

      let newStatus = existingData.status;
      if (decision === 'Approved') {
        newStatus = 'Approved'; // Moves to Execution Pending next
      } else if (decision === 'Rejected') {
        newStatus = 'Rejected';
      } else if (decision === 'Returned for Correction') {
        newStatus = 'Returned for Correction';
      }

      const officialResponsePayload = {
        letterRefNo,
        issuingAuthority: issuingAuthority || actorName,
        decisionDate: decisionDate || now.split('T')[0],
        decision,
        decisionLetterUrl: decisionLetterUrl || '',
        decisionLetterBase64: decisionLetterBase64 || '',
        verifiedByUid: actorUid,
        verifiedByName: actorName,
        verifiedAt: now,
        verificationNotes: verificationNotes || '',
      };

      const updatedHistory = [
        ...(existingData.history || []),
        {
          stage: `Decision Recorded: ${decision}`,
          actionBy: actorUid,
          actionByName: actorName,
          actionRole: actorRole,
          timestamp: now,
          remarks: `Official Letter Ref: ${letterRefNo} by ${issuingAuthority}. Notes: ${verificationNotes || 'None'}`,
        },
      ];

      await db.collection('official_workflow_requests').doc(requestId).update({
        status: newStatus,
        officialResponse: officialResponsePayload,
        history: updatedHistory,
        updatedAt: now,
      });

      // Audit log
      await db.collection('audit_logs').add({
        action: `DECISION_LETTER_VERIFIED_${decision.toUpperCase()}`,
        requestId,
        letterRefNo,
        decision,
        actorUid,
        actorEmail: authContext.authEmail,
        createdAt: now,
      });

      return NextResponse.json({
        success: true,
        message: `Decision officially verified as ${decision}.`,
        status: newStatus,
      });
    }

    // =========================================================================
    // ACTION 3: SUBMIT WORK COMPLETION (Responsible Officer)
    // =========================================================================
    if (action === 'submit_completion') {
      if (!requestId) return NextResponse.json({ success: false, error: 'Request ID is required' }, { status: 400 });

      const reqDoc = await db.collection('official_workflow_requests').doc(requestId).get();
      if (!reqDoc.exists) return NextResponse.json({ success: false, error: 'Request not found' }, { status: 404 });

      const existingData = reqDoc.data() as any;
      if (existingData.status !== 'Approved' && existingData.status !== 'Execution Pending' && existingData.status !== 'Work in Progress') {
        return NextResponse.json({ success: false, error: 'Only officially approved work can have completion submitted.' }, { status: 400 });
      }

      const completionPayload = {
        submittedByUid: actorUid,
        submittedByName: actorName,
        submittedAt: now,
        completionNotes: data?.completionNotes || 'Work reported completed.',
        evidenceUrls: data?.evidenceUrls || [],
        isVerified: false,
      };

      const updatedHistory = [
        ...(existingData.history || []),
        {
          stage: 'Completion Submitted',
          actionBy: actorUid,
          actionByName: actorName,
          actionRole: actorRole,
          timestamp: now,
          remarks: data?.completionNotes || 'Work execution reported complete with documentation.',
        },
      ];

      await db.collection('official_workflow_requests').doc(requestId).update({
        status: 'Completion Submitted',
        completion: completionPayload,
        history: updatedHistory,
        updatedAt: now,
      });

      return NextResponse.json({
        success: true,
        message: 'Completion evidence submitted for authorized authority verification.',
      });
    }

    // =========================================================================
    // ACTION 4: VERIFY COMPLETION & CLOSE (Authorized Authority)
    // =========================================================================
    if (action === 'verify_completion_and_close') {
      if (!requestId) return NextResponse.json({ success: false, error: 'Request ID is required' }, { status: 400 });

      const isAdmin = authContext.profile.role === 'admin' || authContext.profile.role === 'superadmin' || authContext.profile.role === 'super-admin' || authContext.profile.role === 'executive' || authContext.profile.role === 'assistant_director';
      if (!isAdmin) {
        return NextResponse.json({ success: false, error: 'Unauthorized: Only Executive or Admin can verify completion.' }, { status: 403 });
      }

      const reqDoc = await db.collection('official_workflow_requests').doc(requestId).get();
      if (!reqDoc.exists) return NextResponse.json({ success: false, error: 'Request not found' }, { status: 404 });

      const existingData = reqDoc.data() as any;
      const updatedCompletion = {
        ...(existingData.completion || {}),
        verifiedByUid: actorUid,
        verifiedByName: actorName,
        verifiedAt: now,
        isVerified: true,
      };

      const updatedHistory = [
        ...(existingData.history || []),
        {
          stage: 'Completion Verified & Closed',
          actionBy: actorUid,
          actionByName: actorName,
          actionRole: actorRole,
          timestamp: now,
          remarks: data?.verificationNotes || 'Work audited, approved, and officially closed.',
        },
      ];

      await db.collection('official_workflow_requests').doc(requestId).update({
        status: 'Completed',
        completion: updatedCompletion,
        history: updatedHistory,
        updatedAt: now,
      });

      return NextResponse.json({
        success: true,
        message: 'Completion verified and official workflow closed.',
      });
    }

    return NextResponse.json({ success: false, error: `Invalid action: ${action}` }, { status: 400 });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}
