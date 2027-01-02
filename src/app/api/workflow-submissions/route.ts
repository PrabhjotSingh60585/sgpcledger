import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext, getRequestPrincipal } from '@/lib/api-auth';
import { BranchSubmissionService } from '@/lib/branch-submission-service';
import { resolvePortalId } from '@/lib/portal-registry';
import type { UserProfile } from '@/lib/types';
import { createHash } from 'crypto';
import {
  computeNextWorkflowTransition,
  computeWorkflowPayloadHash,
  deriveWorkflowState,
  normalizeLegacyWorkflowStatus,
  validateCanonicalAmount,
  validateSourceRecordPathScope,
  validateWorkflowOnBehalfScope,
  type WorkflowReviewAction,
} from '@/lib/canonical-workflow-engine';
import {
  buildImmutableObjectionEvent,
  deriveLifecycleDimensions,
  validatePreApprovalChecks,
} from '@/lib/approval-workflow-5-engine';

export const dynamic = 'force-dynamic';

/**
 * Staff-to-Branch & Central Approval Workflow Engine API (Canonical: `approval_requests`)
 *
 * Enforces:
 * 1. Strict bearer token verification via Firebase Admin.
 * 2. Spoofing prevention & cross-branch staff-on-behalf guard.
 * 3. Developer (0 operational authority) and Assistant Director (academic oversight only) isolation.
 * 4. Canonical `approval_requests` persistence with legacy `workflow_submissions` read fallback.
 * 5. Mandatory amount validation (integer paise threshold >= 500000 for ₹5,000.00).
 * 6. Idempotency key & payloadHash replay / 409 conflict detection + compare-and-set version checks.
 */

class ConflictError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

async function getCallerContext(req: NextRequest) {
  const adminCtx = await getAdminRequestContext(req);
  if (adminCtx) return adminCtx;

  const principal = await getRequestPrincipal(req);
  if (principal) {
    const rawRole = String(principal.profile?.role || principal.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const resolvedRole = resolvePortalId(rawRole);
    if (!resolvedRole) return null;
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

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid JSON request payload' }, { status: 400 });
    }
    const { module, featureId, title, data, amount } = body;
    let staffUid = body.staffUid;

    if (caller.isDeveloper || caller.canonicalRole === 'developer') {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Developer role has zero operational workflow authority.' },
        { status: 403 }
      );
    }

    if (!staffUid || staffUid !== caller.uid) {
      if (caller.isBranch || caller.isPrincipal || caller.isAdmin) {
        staffUid = staffUid || caller.uid;
      } else {
        staffUid = caller.uid;
      }
    }

    if (!module || !featureId || !title) {
      return NextResponse.json({ success: false, error: 'Missing required submission fields' }, { status: 400 });
    }

    const amountCheck = validateCanonicalAmount(amount);
    if (!amountCheck.valid) {
      return NextResponse.json({ success: false, error: amountCheck.error }, { status: 400 });
    }

    let staffProfile: UserProfile = { ...caller.profile };
    if (staffUid !== caller.uid) {
      const userDoc = await db.collection('users').doc(staffUid).get();
      if (!userDoc.exists) {
        return NextResponse.json({ success: false, error: 'Staff account not found' }, { status: 404 });
      }
      staffProfile = userDoc.data() as UserProfile;
    }

    const callerBranchId = caller.profile.branchId || caller.profile.branchCode;
    const staffBranchId = staffProfile.branchId || staffProfile.branchCode;
    const onBehalfCheck = validateWorkflowOnBehalfScope({
      callerUid: caller.uid,
      targetStaffUid: staffUid,
      callerCanonicalRole: String(caller.canonicalRole || ''),
      callerBranchId,
      targetStaffBranchId: staffBranchId,
      callerIsBranch: Boolean(caller.isBranch || caller.canonicalRole === 'branch'),
      callerIsPrincipal: Boolean(caller.isPrincipal || caller.canonicalRole === 'principal'),
      callerIsAdmin: Boolean(caller.isAdmin || caller.isAuditor),
      callerIsDeveloper: Boolean(caller.isDeveloper),
    });
    if (!onBehalfCheck.allowed) {
      return NextResponse.json(
        { success: false, error: onBehalfCheck.error || 'Unauthorized: Cross-institution submission denied.' },
        { status: 403 }
      );
    }

    const branchId = staffUid !== caller.uid ? staffBranchId : (callerBranchId || staffBranchId);
    if (!branchId) {
      return NextResponse.json({ success: false, error: 'User is not assigned to an active institution/branch' }, { status: 400 });
    }
    staffProfile.branchId = branchId;

    const sourceRecordPath = String(body.sourceRecordPath || '').trim();
    if (!validateSourceRecordPathScope(sourceRecordPath, branchId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid or cross-institution sourceRecordPath.' },
        { status: 403 }
      );
    }

    const validation = BranchSubmissionService.validateSubmission(staffProfile, module, featureId, data);
    if (!validation.valid) {
      return NextResponse.json({ success: false, error: validation.error }, { status: 403 });
    }

    const submissionRecord = BranchSubmissionService.createSubmissionRecord(
      staffProfile,
      module,
      featureId,
      title,
      data,
      amountCheck.amount
    );
    const sourceRecordId = String(body.sourceRecordId || data?.sourceRecordId || data?.recordId || data?.id || '').trim();
    const idempotencyKey = String(body.idempotencyKey || req.headers.get('x-idempotency-key') || '').trim();

    if (idempotencyKey) {
      submissionRecord.submissionId = `approval_${createHash('sha256').update(`${branchId}:${caller.uid}:${idempotencyKey}`).digest('hex').slice(0, 32)}`;
    } else if (sourceRecordId) {
      submissionRecord.submissionId = `approval_${createHash('sha256').update(`${branchId}:${module}:${featureId}:${sourceRecordId}`).digest('hex').slice(0, 32)}`;
    }

    const payloadHash = computeWorkflowPayloadHash({
      branchId,
      module: String(module),
      featureId: String(featureId),
      title: String(title),
      amountPaise: amountCheck.paise,
      sourceRecordId,
      data,
    });

    // Initial canonical stage is pending_branch_review (derived consistently across status/stage/role)
    const derived = deriveWorkflowState(module, amountCheck.amount, 'pending_branch_review');
    const now = new Date().toISOString();

    const preCheck = validatePreApprovalChecks({
      module: String(module),
      branchId,
      financialYear: String(body.financialYear || ''),
      amount: amountCheck.amount,
      sourceRecordId: sourceRecordId || submissionRecord.submissionId,
      evidenceRefs: Array.isArray(body.evidenceRefs) ? body.evidenceRefs : [],
      requireEvidence: Boolean(body.requireEvidence),
      isPeriodLocked: Boolean(body.isPeriodLocked),
      hasQuotationComparison: body.hasQuotationComparison !== false,
    });
    if (!preCheck.valid) {
      return NextResponse.json(
        { success: false, error: preCheck.blockers[0]?.message || 'Pre-approval validation failed', blockers: preCheck.blockers },
        { status: 422 }
      );
    }

    const persistedRecord = {
      ...submissionRecord,
      id: submissionRecord.submissionId,
      approvalId: submissionRecord.submissionId,
      workflowId: `${String(module).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')}_v1`,
      workflowVersion: 1,
      requiredApprovalStages: derived.requiredApprovalStages,
      canonicalWorkflow: true,
      isWorkflowSubmission: true,
      sourceCollection: String(body.sourceCollection || ''),
      sourceRecordId,
      sourceRecordPath,
      financialYear: String(body.financialYear || ''),
      referenceId: sourceRecordId || submissionRecord.submissionId,
      referenceTitle: title,
      requestedBy: staffProfile.uid,
      requestedByName: staffProfile.displayName || staffProfile.name || staffProfile.email || 'Branch Staff',
      amount: amountCheck.amount,
      amountPaise: amountCheck.paise,
      idempotencyKey: idempotencyKey || submissionRecord.submissionId,
      payloadHash,
      currentStepIndex: derived.currentStepIndex,
      status: derived.status,
      currentStage: derived.currentStage,
      approvalStage: derived.currentStage,
      currentApproverRole: derived.currentApproverRole,
      approvalStatus: derived.approvalStatus,
      disbursementStatus: 'Not Started',
      accountingStatus: 'Not Posted',
      sourceRevision: Number(body.sourceRevision || 1),
      stageEnteredAt: now,
      objections: [] as unknown[],
      lifecycleDimensions: deriveLifecycleDimensions({
        status: derived.status,
        disbursementStatus: 'Not Started',
        accountingStatus: 'Not Posted',
      }),
      version: 1,
      createdAt: submissionRecord.createdAt || now,
      updatedAt: now,
    };

    const submissionRef = db.collection('approval_requests').doc(submissionRecord.submissionId);
    const auditRef = db.collection('workflow_audit_logs').doc();

    let replayResult: Record<string, unknown> | null = null;
    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(submissionRef);
      if (existing.exists) {
        const existingData = existing.data() as Record<string, unknown>;
        if (existingData.payloadHash === payloadHash) {
          replayResult = existingData;
          return;
        }
        throw new ConflictError(
          'IDEMPOTENCY_CONFLICT',
          'Submission identifier or idempotency key already exists with a different payload.'
        );
      }

      transaction.create(submissionRef, persistedRecord);
      transaction.create(auditRef, {
        submissionId: submissionRecord.submissionId,
        approvalId: submissionRecord.submissionId,
        action: 'SUBMIT_TO_BRANCH',
        staffUid: staffProfile.uid,
        branchId,
        module,
        featureId,
        amount: amountCheck.amount,
        amountPaise: amountCheck.paise,
        timestamp: now,
      });
    });

    if (replayResult) {
      return NextResponse.json({
        success: true,
        idempotentReplay: true,
        submission: replayResult,
      });
    }

    return NextResponse.json({ success: true, submission: persistedRecord });
  } catch (err: unknown) {
    if (err instanceof ConflictError) {
      return NextResponse.json({ success: false, code: err.code, error: err.message }, { status: 409 });
    }
    const message = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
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
    const requestedId = searchParams.get('id')?.trim() || '';
    const requestedBranchId = searchParams.get('branchId');
    const requestedStaffUid = searchParams.get('staffUid');

    const isCentralReviewer =
      caller.isAuditor ||
      caller.isSecretaryEducation ||
      caller.isHeadOffice ||
      caller.isAdmin ||
      caller.canonicalRole === 'auditor';
    const callerBranchId = caller.profile.branchId || caller.profile.branchCode;

    if (requestedId) {
      const canonicalSnap = await db.collection('approval_requests').doc(requestedId).get();
      const legacySnap = canonicalSnap.exists
        ? null
        : await db.collection('workflow_submissions').doc(requestedId).get();
      const docSnap = canonicalSnap.exists ? canonicalSnap : legacySnap;
      if (!docSnap || !docSnap.exists) {
        return NextResponse.json({ success: false, error: 'Submission record not found' }, { status: 404 });
      }
      const record: Record<string, unknown> = { id: docSnap.id, ...(docSnap.data() as Record<string, unknown>) };
      if (!isCentralReviewer) {
        if (caller.isPrincipal || caller.isBranch || caller.canonicalRole === 'principal' || caller.canonicalRole === 'branch') {
          if (!callerBranchId || record.branchId !== callerBranchId) {
            return NextResponse.json({ success: false, error: 'Unauthorized: Cross-branch read denied' }, { status: 403 });
          }
        } else if (record.staffUid !== caller.uid && record.requestedBy !== caller.uid) {
          return NextResponse.json({ success: false, error: 'Unauthorized: Record belongs to another user' }, { status: 403 });
        }
      }
      return NextResponse.json({ success: true, submission: record, submissions: [record] });
    }

    const applyScopeFilters = (base: FirebaseFirestore.Query): FirebaseFirestore.Query | NextResponse => {
      let q = base;
      if (isCentralReviewer) {
        if (requestedBranchId && requestedBranchId !== 'all' && requestedBranchId !== 'ALL') {
          q = q.where('branchId', '==', requestedBranchId);
        }
        if (requestedStaffUid) {
          q = q.where('staffUid', '==', requestedStaffUid);
        }
      } else if (caller.isPrincipal || caller.isBranch || caller.canonicalRole === 'principal' || caller.canonicalRole === 'branch') {
        if (!callerBranchId) {
          return NextResponse.json({ success: false, error: 'Caller account missing assigned branch identifier' }, { status: 403 });
        }
        if (requestedBranchId && requestedBranchId !== callerBranchId) {
          return NextResponse.json({ success: false, error: 'Unauthorized: Cannot query other institutional branches' }, { status: 403 });
        }
        q = q.where('branchId', '==', callerBranchId);
        if (requestedStaffUid) {
          q = q.where('staffUid', '==', requestedStaffUid);
        }
      } else {
        q = q.where('staffUid', '==', caller.uid);
      }
      return q;
    };

    const canonicalQueryOrRes = applyScopeFilters(db.collection('approval_requests'));
    if (canonicalQueryOrRes instanceof NextResponse) return canonicalQueryOrRes;
    const legacyQueryOrRes = applyScopeFilters(db.collection('workflow_submissions'));
    if (legacyQueryOrRes instanceof NextResponse) return legacyQueryOrRes;

    const [canonicalSnap, legacySnap] = await Promise.all([canonicalQueryOrRes.get(), legacyQueryOrRes.get()]);

    const byId = new Map<string, Record<string, unknown>>();
    for (const d of legacySnap.docs) {
      byId.set(d.id, { id: d.id, ...(d.data() as Record<string, unknown>), legacySource: true });
    }
    for (const d of canonicalSnap.docs) {
      byId.set(d.id, { id: d.id, ...(d.data() as Record<string, unknown>) });
    }

    const submissions = Array.from(byId.values());
    return NextResponse.json({ success: true, submissions });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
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

    if (caller.isDeveloper || caller.canonicalRole === 'developer') {
      return NextResponse.json(
        { success: false, error: 'Developer has zero operational approval authority. System governance only.' },
        { status: 403 }
      );
    }

    if (caller.isAssistantDirector || caller.canonicalRole === 'assistant_director') {
      return NextResponse.json(
        {
          success: false,
          error: 'Assistant Director has academic oversight only; operational and financial sanction is restricted to Secretary Education.',
        },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid JSON request payload' }, { status: 400 });
    }
    const { submissionId, action, comments, expectedVersion } = body as {
      submissionId?: string;
      action?: WorkflowReviewAction;
      comments?: string;
      expectedVersion?: number;
      idempotencyKey?: string;
    };
    const reviewIdempotencyKey = String(body.idempotencyKey || req.headers.get('x-idempotency-key') || '').trim();

    if (!submissionId || !action) {
      return NextResponse.json({ success: false, error: 'Missing review action parameters (submissionId, action)' }, { status: 400 });
    }

    if ((action === 'REJECT' || action === 'RETURN') && String(comments || '').trim().length < 5) {
      return NextResponse.json({ success: false, error: 'A reason of at least 5 characters is required.' }, { status: 400 });
    }

    const reviewerUid = caller.uid;
    const reviewerName = caller.profile.displayName || caller.profile.name || caller.authEmail || 'Reviewer';
    const reviewerRole = caller.canonicalRole;

    const canonicalRef = db.collection('approval_requests').doc(submissionId);
    const legacyRef = db.collection('workflow_submissions').doc(submissionId);

    const isCentralAuditor = caller.isAuditor || caller.canonicalRole === 'auditor';
    const isSecretaryEducation = caller.isSecretaryEducation || caller.canonicalRole === 'secretary_education';
    const hasCrossBranchAuthority = isCentralAuditor || isSecretaryEducation;
    const callerBranchId = caller.profile.branchId || caller.profile.branchCode;

    const now = new Date().toISOString();
    const auditRef = db.collection('workflow_audit_logs').doc();

    let txOutcome: {
      httpStatus: number;
      body: Record<string, unknown>;
    } | null = null;

    await db.runTransaction(async (transaction) => {
      const canonicalSnap = await transaction.get(canonicalRef);
      const legacySnap = canonicalSnap.exists ? null : await transaction.get(legacyRef);
      const activeSnap = canonicalSnap.exists ? canonicalSnap : legacySnap;

      if (!activeSnap || !activeSnap.exists) {
        txOutcome = { httpStatus: 404, body: { success: false, error: 'Submission record not found' } };
        return;
      }

      const submission = activeSnap.data() as Record<string, unknown>;
      const processedKeys = (submission.processedReviewKeys as Record<string, Record<string, unknown>> | undefined) || {};
      if (reviewIdempotencyKey && processedKeys[reviewIdempotencyKey]) {
        txOutcome = {
          httpStatus: 200,
          body: {
            success: true,
            idempotentReplay: true,
            ...processedKeys[reviewIdempotencyKey],
          },
        };
        return;
      }

      if (
        expectedVersion !== undefined &&
        expectedVersion !== null &&
        Number(submission.version || 0) !== Number(expectedVersion)
      ) {
        throw new ConflictError(
          'VERSION_CONFLICT',
          'This request changed while you were reviewing it. Refresh the approval queue.'
        );
      }

      if (!hasCrossBranchAuthority && callerBranchId !== submission.branchId) {
        txOutcome = {
          httpStatus: 403,
          body: {
            success: false,
            error: 'Unauthorized: Cross-branch review attempt is strictly forbidden for institutional accounts.',
          },
        };
        return;
      }

      const currentStatus = normalizeLegacyWorkflowStatus(
        submission.status as string | undefined,
        (submission.currentStage || submission.approvalStage) as string | undefined
      );

      const amountCheck = validateCanonicalAmount(submission.amount);
      const transition = computeNextWorkflowTransition({
        currentStatus,
        action,
        actorRole: String(reviewerRole || ''),
        actorIsBranch: Boolean(caller.isBranch || caller.canonicalRole === 'branch'),
        actorIsPrincipal: Boolean(caller.isPrincipal || caller.canonicalRole === 'principal'),
        actorIsAuditor: Boolean(isCentralAuditor),
        actorIsSecretary: Boolean(isSecretaryEducation),
        actorUid: reviewerUid,
        staffUid: String(submission.staffUid || submission.requestedBy || ''),
        module: String(submission.module || ''),
        amountPaise: Number(submission.amountPaise ?? amountCheck.paise),
      });

      if (!transition.allowed) {
        txOutcome = {
          httpStatus: transition.httpStatus,
          body: { success: false, error: transition.error },
        };
        return;
      }

      const nextDerived = deriveWorkflowState(
        String(submission.module || ''),
        Number(submission.amount ?? amountCheck.amount),
        transition.nextStatus
      );

      const historyItem = {
        action,
        actorUid: reviewerUid,
        actorName: reviewerName,
        actorRole: reviewerRole,
        timestamp: now,
        comments: comments || '',
        previousStatus: currentStatus,
        newStatus: nextDerived.status,
      };

      const existingHistory = Array.isArray(submission.history) ? submission.history : [];
      const newHistory = [...existingHistory, historyItem];
      const nextVersion = Number(submission.version || 0) + 1;

      const receipt = {
        submissionId,
        previousStatus: currentStatus,
        status: nextDerived.status,
        currentStage: nextDerived.currentStage,
        currentApproverRole: nextDerived.currentApproverRole,
        approvalStatus: nextDerived.approvalStatus,
        version: nextVersion,
      };

      const existingObjections = Array.isArray(submission.objections) ? submission.objections : [];
      const nextObjections =
        action === 'RETURN' || action === 'REJECT'
          ? [
              ...existingObjections,
              buildImmutableObjectionEvent({
                id: `obj_${Date.now()}_${nextVersion}`,
                stage: currentStatus,
                actorUid: reviewerUid,
                actorRole: String(reviewerRole || ''),
                category: action === 'REJECT' ? 'rejection' : 'correction_required',
                severity: 'blocking',
                reason: comments || '',
                sourceRevision: Number(submission.sourceRevision || 1),
                timestamp: now,
              }),
            ]
          : existingObjections;

      const nextSourceRevision =
        action === 'RESUBMIT'
          ? Number(submission.sourceRevision || 1) + 1
          : Number(submission.sourceRevision || 1);

      const updatedPayload = {
        ...(!canonicalSnap.exists ? submission : {}),
        id: submissionId,
        approvalId: (submission.approvalId as string | undefined) || submissionId,
        canonicalWorkflow: true,
        status: nextDerived.status,
        approvalStatus: nextDerived.approvalStatus,
        currentStage: nextDerived.currentStage,
        approvalStage: nextDerived.currentStage,
        currentApproverRole: nextDerived.currentApproverRole,
        currentStepIndex: nextDerived.currentStepIndex,
        requiredApprovalStages: nextDerived.requiredApprovalStages,
        stageEnteredAt: now,
        sourceRevision: nextSourceRevision,
        objections: nextObjections,
        lifecycleDimensions: deriveLifecycleDimensions({
          ...submission,
          status: nextDerived.status,
        }),
        updatedAt: now,
        version: nextVersion,
        history: newHistory,
        lastReviewedBy: reviewerUid,
        lastReviewedRole: reviewerRole,
        ...(reviewIdempotencyKey
          ? { processedReviewKeys: { ...processedKeys, [reviewIdempotencyKey]: receipt } }
          : {}),
      };

      if (canonicalSnap.exists) {
        transaction.update(canonicalRef, updatedPayload);
      } else {
        transaction.set(canonicalRef, updatedPayload);
      }

      transaction.create(auditRef, {
        submissionId,
        approvalId: (submission.approvalId as string | undefined) || submissionId,
        action: `REVIEW_${action}`,
        previousStatus: currentStatus,
        newStatus: nextDerived.status,
        actorUid: reviewerUid,
        actorRole: reviewerRole,
        branchId: submission.branchId,
        amount: Number(submission.amount || 0),
        timestamp: now,
        comments: comments || '',
      });

      txOutcome = {
        httpStatus: 200,
        body: {
          success: true,
          ...receipt,
        },
      };
    });

    if (txOutcome) {
      return NextResponse.json((txOutcome as { httpStatus: number; body: Record<string, unknown> }).body, {
        status: (txOutcome as { httpStatus: number; body: Record<string, unknown> }).httpStatus,
      });
    }

    return NextResponse.json({ success: false, error: 'Transaction did not produce an outcome' }, { status: 500 });
  } catch (err: unknown) {
    if (err instanceof ConflictError) {
      return NextResponse.json({ success: false, code: err.code, error: err.message }, { status: 409 });
    }
    const message = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
