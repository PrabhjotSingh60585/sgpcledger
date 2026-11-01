import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { BranchSubmissionService } from '@/lib/branch-submission-service';
import { PermissionResolver } from '@/lib/permission-resolver';
import type { UserProfile } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * Staff-to-Branch Submission Engine API
 * 
 * Handles:
 * - POST: Staff submits work directly to their branch queue.
 * - GET: Fetch branch pending submissions (for Branch Reviewers / Principals).
 * - PUT: Review action (Approve, Reject, Return for Correction, Escalate).
 */
export async function POST(req: NextRequest) {
  try {
    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 500 });
    }

    const body = await req.json();
    const { staffUid, module, featureId, title, data, amount } = body;

    if (!staffUid || !module || !featureId || !title) {
      return NextResponse.json({ success: false, error: 'Missing required submission fields' }, { status: 400 });
    }

    // Fetch authoritative staff user profile from Firestore
    const userDoc = await db.collection('users').doc(staffUid).get();
    if (!userDoc.exists) {
      return NextResponse.json({ success: false, error: 'Staff account not found' }, { status: 404 });
    }

    const staffProfile = userDoc.data() as UserProfile;

    // Validate permission and prerequisites
    const validation = BranchSubmissionService.validateSubmission(staffProfile, module, featureId, data);
    if (!validation.valid) {
      return NextResponse.json({ success: false, error: validation.error }, { status: 403 });
    }

    // Build submission record with immutable branch binding
    const submissionRecord = BranchSubmissionService.createSubmissionRecord(
      staffProfile,
      module,
      featureId,
      title,
      data,
      amount
    );

    // Persist into workflow_submissions collection
    await db.collection('workflow_submissions').doc(submissionRecord.submissionId).set(submissionRecord);

    // Create an audit entry
    await db.collection('workflow_audit_logs').add({
      submissionId: submissionRecord.submissionId,
      action: 'SUBMIT_TO_BRANCH',
      staffUid: staffProfile.uid,
      branchId: staffProfile.branchId,
      module,
      featureId,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({ success: true, submission: submissionRecord });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Internal error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 500 });
    }

    const { searchParams } = new URL(req.url);
    const branchId = searchParams.get('branchId');
    const staffUid = searchParams.get('staffUid');

    if (!branchId && !staffUid) {
      return NextResponse.json({ success: false, error: 'branchId or staffUid required' }, { status: 400 });
    }

    let query: FirebaseFirestore.Query = db.collection('workflow_submissions');

    if (branchId) {
      query = query.where('branchId', '==', branchId);
    }
    if (staffUid) {
      query = query.where('staffUid', '==', staffUid);
    }

    const snapshot = await query.get();
    const submissions = snapshot.docs.map((doc) => doc.data());

    return NextResponse.json({ success: true, submissions });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Internal error' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 500 });
    }

    const body = await req.json();
    const { submissionId, reviewerUid, action, comments } = body;

    if (!submissionId || !reviewerUid || !action) {
      return NextResponse.json({ success: false, error: 'Missing review action parameters' }, { status: 400 });
    }

    // Verify reviewer account
    const reviewerDoc = await db.collection('users').doc(reviewerUid).get();
    if (!reviewerDoc.exists) {
      return NextResponse.json({ success: false, error: 'Reviewer account not found' }, { status: 404 });
    }
    const reviewer = reviewerDoc.data() as UserProfile;

    const subDocRef = db.collection('workflow_submissions').doc(submissionId);
    const subDoc = await subDocRef.get();
    if (!subDoc.exists) {
      return NextResponse.json({ success: false, error: 'Submission not found' }, { status: 404 });
    }

    const submission = subDoc.data() as any;

    // Branch match check: Reviewer must belong to the submission branch or be Head Office / Admin
    const isHO = reviewer.role === 'admin' || reviewer.role === 'super-admin';
    if (!isHO && reviewer.branchId !== submission.branchId) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Cross-branch review attempt' }, { status: 403 });
    }

    // Action status mapping
    let newStatus = submission.status;
    if (action === 'APPROVE') newStatus = 'branch_approved';
    else if (action === 'REJECT') newStatus = 'rejected';
    else if (action === 'RETURN') newStatus = 'returned_for_correction';
    else if (action === 'ESCALATE') newStatus = 'escalated_to_ho';

    const now = new Date().toISOString();
    const newHistory = [
      ...(submission.history || []),
      {
        action,
        actorUid: reviewer.uid,
        actorName: reviewer.displayName || reviewer.name || reviewer.email || 'Reviewer',
        actorRole: reviewer.role || 'branch',
        timestamp: now,
        comments: comments || '',
      },
    ];

    await subDocRef.update({
      status: newStatus,
      updatedAt: now,
      history: newHistory,
    });

    await db.collection('workflow_audit_logs').add({
      submissionId,
      action: `REVIEW_${action}`,
      actorUid: reviewer.uid,
      branchId: submission.branchId,
      timestamp: now,
      comments: comments || '',
    });

    return NextResponse.json({ success: true, status: newStatus });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Internal error' }, { status: 500 });
  }
}

