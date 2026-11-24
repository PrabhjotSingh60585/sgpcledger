import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext, getRequestPrincipal } from '@/lib/api-auth';
import { BranchSubmissionService } from '@/lib/branch-submission-service';
import { requiresLargeAmountApproval, resolvePortalId } from '@/lib/portal-registry';
import type { UserProfile } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * Staff-to-Branch & Central Approval Workflow Engine API
 * 
 * Enforces:
 * 1. Strict bearer token verification via Firebase Admin.
 * 2. Spoofing prevention: staffUid and reviewerUid are bound to the caller's verified token.
 * 3. Developer isolation: Developer has ZERO operational approval authority.
 * 4. Academic vs Executive segregation: Assistant Director has academic oversight only;
 *    Secretary Education executes executive sanctions (>= ₹5,000).
 * 5. Institutional scoping: Principal/Branch only see and approve own branch submissions;
 *    Auditor, Secretary Education, and Head Office have cross-branch visibility.
 * 6. Self-approval prevention: Creators cannot approve their own submissions.
 * 7. State-machine integrity: No stage skipping. Approvals follow
 *    pending_branch_review -> pending_principal -> pending_auditor -> (pending_secretary if >= 5000) -> approved.
 */

async function getCallerContext(req: NextRequest) {
  // Try getAdminRequestContext first (handles management/admins)
  const adminCtx = await getAdminRequestContext(req);
  if (adminCtx) return adminCtx;

  // Fallback to getRequestPrincipal (handles teaching/staff)
  const principal = await getRequestPrincipal(req);
  if (principal) {
    const rawRole = String(principal.profile?.role || principal.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const resolvedRole = resolvePortalId(rawRole) || 'staff';
    return {
      uid: principal.uid,
      profile: principal.profile,
      canonicalRole: resolvedRole,
      isSuperAdmin: principal.isSuperAdmin,
      isAdmin: principal.isAdmin,
      isExecutive: principal.isExecutive,
      isBranch: principal.isBranch,
      isPrincipal: resolvedRole === 'principal',
      isAuditor: resolvedRole === 'auditor' || principal.isAdmin,
      isSecretaryEducation: resolvedRole === 'secretary_education',
      isAssistantDirector: resolvedRole === 'assistant_director',
      isHeadOffice: resolvedRole === 'head_office',
      isDeveloper: resolvedRole === 'developer' || principal.isSuperAdmin,
      authEmail: principal.authEmail,
    };
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const caller = await getCallerContext(req);
    if (!caller) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 500 });
    }

    const body = await req.json();
    const { module, featureId, title, data, amount } = body;
    let staffUid = body.staffUid;

    // Enforce anti-spoofing: Caller must be the submitter unless caller is branch admin submitting for staff
    if (!staffUid || staffUid !== caller.uid) {
      if (caller.isBranch || caller.isPrincipal || caller.isSuperAdmin || caller.isAdmin) {
        // Authorized manager submitting on behalf, keep provided staffUid or default to caller.uid
        staffUid = staffUid || caller.uid;
      } else {
        // Staff cannot spoof another staff member's UID
        staffUid = caller.uid;
      }
    }

    if (!module || !featureId || !title) {
      return NextResponse.json({ success: false, error: 'Missing required submission fields' }, { status: 400 });
    }

    // Fetch authoritative staff user profile from Firestore
    let staffProfile: UserProfile = caller.profile;
    if (staffUid !== caller.uid) {
      const userDoc = await db.collection('users').doc(staffUid).get();
      if (!userDoc.exists) {
        return NextResponse.json({ success: false, error: 'Staff account not found' }, { status: 404 });
      }
      staffProfile = userDoc.data() as UserProfile;
    }

    // Enforce institutional binding from profile
    const branchId = caller.profile.branchId || caller.profile.branchCode || staffProfile.branchId;
    if (!branchId) {
      return NextResponse.json({ success: false, error: 'User is not assigned to an active institution/branch' }, { status: 400 });
    }
    staffProfile.branchId = branchId;

    // Validate permission and prerequisites
    const validation = BranchSubmissionService.validateSubmission(staffProfile, module, featureId, data);
    if (!validation.valid) {
      return NextResponse.json({ success: false, error: validation.error }, { status: 403 });
    }

    // Build submission record with immutable branch binding
    const parsedAmount = typeof amount === 'number' ? amount : Number(amount) || 0;
    const submissionRecord = BranchSubmissionService.createSubmissionRecord(
      staffProfile,
      module,
      featureId,
      title,
      data,
      parsedAmount
    );

    // Initial stage is pending_branch_review
    submissionRecord.status = 'pending_branch_review';

    // Persist into workflow_submissions collection
    await db.collection('workflow_submissions').doc(submissionRecord.submissionId).set(submissionRecord);

    // Create an audit entry
    await db.collection('workflow_audit_logs').add({
      submissionId: submissionRecord.submissionId,
      action: 'SUBMIT_TO_BRANCH',
      staffUid: staffProfile.uid,
      branchId,
      module,
      featureId,
      amount: parsedAmount,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({ success: true, submission: submissionRecord });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Internal error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const caller = await getCallerContext(req);
    if (!caller) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 500 });
    }

    const { searchParams } = new URL(req.url);
    const requestedBranchId = searchParams.get('branchId');
    const requestedStaffUid = searchParams.get('staffUid');

    const isCentralReviewer = caller.isAuditor || caller.isSecretaryEducation || caller.isHeadOffice || caller.isAdmin || caller.canonicalRole === 'auditor';
    const callerBranchId = caller.profile.branchId || caller.profile.branchCode;

    let query: FirebaseFirestore.Query = db.collection('workflow_submissions');

    if (isCentralReviewer) {
      // Central Auditor / Secretary / Head Office can query all branches or a specific branch
      if (requestedBranchId && requestedBranchId !== 'all' && requestedBranchId !== 'ALL') {
        query = query.where('branchId', '==', requestedBranchId);
      }
      if (requestedStaffUid) {
        query = query.where('staffUid', '==', requestedStaffUid);
      }
    } else if (caller.isPrincipal || caller.isBranch || caller.canonicalRole === 'principal' || caller.canonicalRole === 'branch') {
      // Institutional roles are strictly bounded to their own branch
      if (!callerBranchId) {
        return NextResponse.json({ success: false, error: 'Caller account missing assigned branch identifier' }, { status: 403 });
      }
      if (requestedBranchId && requestedBranchId !== callerBranchId) {
        return NextResponse.json({ success: false, error: 'Unauthorized: Cannot query other institutional branches' }, { status: 403 });
      }
      query = query.where('branchId', '==', callerBranchId);
      if (requestedStaffUid) {
        query = query.where('staffUid', '==', requestedStaffUid);
      }
    } else {
      // Staff roles can strictly only view their own submissions
      query = query.where('staffUid', '==', caller.uid);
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
    const caller = await getCallerContext(req);
    if (!caller) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 500 });
    }

    // 1. Developer is governance-only and has zero operational approval authority
    if (caller.isDeveloper || caller.canonicalRole === 'developer') {
      return NextResponse.json({
        success: false,
        error: 'Developer has zero operational approval authority. System governance only.',
      }, { status: 403 });
    }

    // 2. Assistant Director has academic oversight only; financial approval is restricted to Secretary Education
    if (caller.isAssistantDirector || caller.canonicalRole === 'assistant_director') {
      return NextResponse.json({
        success: false,
        error: 'Assistant Director has academic oversight only; operational and financial sanction is restricted to Secretary Education.',
      }, { status: 403 });
    }

    const body = await req.json();
    const { submissionId, action, comments } = body;

    if (!submissionId || !action) {
      return NextResponse.json({ success: false, error: 'Missing review action parameters (submissionId, action)' }, { status: 400 });
    }

    // Reviewer identity is immutable from caller token (reject spoofing)
    const reviewerUid = caller.uid;
    const reviewerName = caller.profile.displayName || caller.profile.name || caller.authEmail || 'Reviewer';
    const reviewerRole = caller.canonicalRole;

    const subDocRef = db.collection('workflow_submissions').doc(submissionId);
    const subDoc = await subDocRef.get();
    if (!subDoc.exists) {
      return NextResponse.json({ success: false, error: 'Submission record not found' }, { status: 404 });
    }

    const submission = subDoc.data() as any;

    // 3. Self-approval is strictly forbidden
    if (submission.staffUid === reviewerUid) {
      return NextResponse.json({
        success: false,
        error: 'Self-approval is strictly prohibited. Submissions must be reviewed by independent authority.',
      }, { status: 403 });
    }

    // 4. Cross-branch isolation: Branch & Principal reviewers can only review submissions for their own branch
    const isCentralAuditor = caller.isAuditor || caller.canonicalRole === 'auditor' || caller.isAdmin;
    const isSecretaryEducation = caller.isSecretaryEducation || caller.canonicalRole === 'secretary_education';
    const isHeadOffice = caller.isHeadOffice || caller.canonicalRole === 'head_office';
    const hasCrossBranchAuthority = isCentralAuditor || isSecretaryEducation || isHeadOffice;

    const callerBranchId = caller.profile.branchId || caller.profile.branchCode;
    if (!hasCrossBranchAuthority && callerBranchId !== submission.branchId) {
      return NextResponse.json({
        success: false,
        error: 'Unauthorized: Cross-branch review attempt is strictly forbidden for institutional accounts.',
      }, { status: 403 });
    }

    // 5. State Machine Transition Logic
    const currentStatus = String(submission.status || 'pending_branch_review');
    let nextStatus = currentStatus;
    const submissionAmount = Number(submission.amount) || 0;
    const requiresSecApproval = requiresLargeAmountApproval(submissionAmount); // amount >= 5000

    if (action === 'REJECT') {
      nextStatus = 'rejected';
    } else if (action === 'RETURN') {
      nextStatus = 'returned_for_correction';
    } else if (action === 'ESCALATE') {
      nextStatus = 'escalated_to_ho';
    } else if (action === 'APPROVE') {
      // Validate current stage and reviewer authority
      if (currentStatus === 'pending_branch_review' || currentStatus === 'submitted') {
        if (!caller.isBranch && !caller.isPrincipal && !hasCrossBranchAuthority) {
          return NextResponse.json({ success: false, error: 'Only Branch Reviewers or Principals can approve at this stage' }, { status: 403 });
        }
        // If Principal approved directly, advance to auditor; if branch reviewer, advance to principal
        nextStatus = (caller.isPrincipal || caller.canonicalRole === 'principal') ? 'pending_auditor' : 'pending_principal';
      } else if (currentStatus === 'pending_principal') {
        if (!caller.isPrincipal && caller.canonicalRole !== 'principal' && !hasCrossBranchAuthority) {
          return NextResponse.json({ success: false, error: 'Only Principal can approve at pending_principal stage' }, { status: 403 });
        }
        nextStatus = 'pending_auditor';
      } else if (currentStatus === 'pending_auditor') {
        if (!isCentralAuditor) {
          return NextResponse.json({ success: false, error: 'Only Central Auditor can approve at pending_auditor stage' }, { status: 403 });
        }
        // If amount >= ₹5,000, must be approved by Secretary Education
        nextStatus = requiresSecApproval ? 'pending_secretary' : 'approved';
      } else if (currentStatus === 'pending_secretary') {
        if (!isSecretaryEducation) {
          return NextResponse.json({ success: false, error: 'Only Secretary Education can approve transactions of ₹5,000 or greater' }, { status: 403 });
        }
        nextStatus = 'approved';
      } else if (currentStatus === 'approved' || currentStatus === 'branch_approved') {
        return NextResponse.json({ success: false, error: 'Workflow submission is already approved and finalized' }, { status: 400 });
      } else if (currentStatus === 'rejected') {
        return NextResponse.json({ success: false, error: 'Cannot approve a rejected submission' }, { status: 400 });
      } else {
        return NextResponse.json({ success: false, error: `Invalid transition from current state '${currentStatus}'` }, { status: 400 });
      }
    } else {
      return NextResponse.json({ success: false, error: `Unsupported workflow action: ${action}` }, { status: 400 });
    }

    const now = new Date().toISOString();
    const historyItem = {
      action,
      actorUid: reviewerUid,
      actorName: reviewerName,
      actorRole: reviewerRole,
      timestamp: now,
      comments: comments || '',
    };

    const newHistory = [...(submission.history || []), historyItem];

    await subDocRef.update({
      status: nextStatus,
      updatedAt: now,
      history: newHistory,
      lastReviewedBy: reviewerUid,
      lastReviewedRole: reviewerRole,
    });

    await db.collection('workflow_audit_logs').add({
      submissionId,
      action: `REVIEW_${action}`,
      previousStatus: currentStatus,
      newStatus: nextStatus,
      actorUid: reviewerUid,
      actorRole: reviewerRole,
      branchId: submission.branchId,
      amount: submissionAmount,
      timestamp: now,
      comments: comments || '',
    });

    return NextResponse.json({
      success: true,
      submissionId,
      previousStatus: currentStatus,
      status: nextStatus,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Internal error' }, { status: 500 });
  }
}
