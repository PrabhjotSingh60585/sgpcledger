import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { v4 as uuidv4 } from 'uuid';
import type { DispatchLetter, OutwardDispatchAuditLog, OutwardDispatchDocument } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface CommunicationAuthUser {
  uid: string;
  email: string | null;
  displayName: string;
  role: string;
  branchId: string | null;
  branchCode: string | null;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isHeadOffice: boolean;
  isBranch: boolean;
}

async function verifyAuth(request: Request): Promise<CommunicationAuthUser | null> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;

  try {
    const auth = getAdminAuth();
    const db = getAdminDb();
    if (!auth || !db) return null;

    const decoded = await auth.verifyIdToken(token);
    const snap = await db.collection('users').doc(decoded.uid).get();
    if (!snap.exists) return null;

    const profile = snap.data() as any;
    if (['deleted', 'suspended'].includes(profile?.status)) return null;

    const role = profile?.role || 'user';
    const isSuperAdmin = role === 'super-admin' || role === 'superadmin';
    const isAdmin = isSuperAdmin || role === 'admin';
    const isHeadOffice = role === 'head_office';
    const isBranch = role === 'branch' || role === 'principal';

    return {
      uid: decoded.uid,
      email: decoded.email?.toLowerCase() || profile?.email?.toLowerCase() || null,
      displayName: profile?.displayName || profile?.name || decoded.email || 'Authorized User',
      role,
      branchId: profile?.branchId || null,
      branchCode: profile?.branchCode || null,
      isSuperAdmin,
      isAdmin,
      isHeadOffice,
      isBranch,
    };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const user = await verifyAuth(request);
    if (!user) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Valid authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId');
    const dutyStatus = searchParams.get('dutyStatus');
    const status = searchParams.get('status');
    const hoDepartment = searchParams.get('hoDepartment');
    const assignedOfficerId = searchParams.get('assignedOfficerId');
    const searchQuery = searchParams.get('q')?.toLowerCase();

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    let queryRef: FirebaseFirestore.Query = db.collection('dispatch_letters');

    // Branch users can query their own branch dispatches AND letters addressed to them
    if (!user.isAdmin && !user.isHeadOffice) {
      if (user.branchId) {
        const [outwardSnap, inwardSnap] = await Promise.all([
          db.collection('dispatch_letters').where('branchId', '==', user.branchId).get(),
          db.collection('dispatch_letters').where('internalRecipientId', 'in', [user.branchId, 'ALL_BRANCHES', 'ALL']).get(),
        ]);
        const letterMap = new Map<string, any>();
        outwardSnap.docs.forEach(d => letterMap.set(d.id, { id: d.id, ...d.data() }));
        inwardSnap.docs.forEach(d => letterMap.set(d.id, { id: d.id, ...d.data() }));
        let letters = Array.from(letterMap.values());
        if (dutyStatus && dutyStatus !== 'ALL') letters = letters.filter(l => l.dutyStatus === dutyStatus);
        if (status && status !== 'ALL') letters = letters.filter(l => l.status === status);
        if (searchQuery) {
          letters = letters.filter(l => 
            (l.dispatchNo || '').toLowerCase().includes(searchQuery) ||
            (l.subject || '').toLowerCase().includes(searchQuery) ||
            (l.recipient || '').toLowerCase().includes(searchQuery) ||
            (l.senderOffice || '').toLowerCase().includes(searchQuery)
          );
        }
        letters.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
        return NextResponse.json({ success: true, count: letters.length, dispatches: letters });
      } else {
        queryRef = queryRef.where('createdBy', '==', user.uid);
      }
    } else if (branchId && branchId !== 'ALL') {
      queryRef = queryRef.where('branchId', '==', branchId);
    }

    if (dutyStatus && dutyStatus !== 'ALL') {
      queryRef = queryRef.where('dutyStatus', '==', dutyStatus);
    }

    if (status && status !== 'ALL') {
      queryRef = queryRef.where('status', '==', status);
    }

    if (hoDepartment && hoDepartment !== 'ALL') {
      queryRef = queryRef.where('hoDepartment', '==', hoDepartment);
    }

    if (assignedOfficerId && assignedOfficerId !== 'ALL') {
      queryRef = queryRef.where('assignedOfficerId', '==', assignedOfficerId);
    }

    const snap = await queryRef.get();
    let dispatches = snap.docs.map(doc => ({ id: doc.id, ...doc.data() })) as DispatchLetter[];

    if (searchQuery) {
      dispatches = dispatches.filter(d => 
        (d.dispatchNo && d.dispatchNo.toLowerCase().includes(searchQuery)) ||
        (d.letterRefNo && d.letterRefNo.toLowerCase().includes(searchQuery)) ||
        (d.subject && d.subject.toLowerCase().includes(searchQuery)) ||
        (d.recipient && d.recipient.toLowerCase().includes(searchQuery)) ||
        (d.senderOffice && d.senderOffice.toLowerCase().includes(searchQuery)) ||
        (d.trackingNumber && d.trackingNumber.toLowerCase().includes(searchQuery))
      );
    }

    // Sort descending by date or creation
    dispatches.sort((a, b) => {
      const timeA = new Date(a.date || a.letterDate || 0).getTime();
      const timeB = new Date(b.date || b.letterDate || 0).getTime();
      return timeB - timeA;
    });

    return NextResponse.json({
      success: true,
      count: dispatches.length,
      dispatches,
    });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await verifyAuth(request);
    if (!user) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const body = await request.json();
    const { action, dispatchId, data } = body;

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    const now = new Date().toISOString();

    // =========================================================================
    // ACTION: CREATE OUTWARD DISPATCH
    // =========================================================================
    if (action === 'create') {
      const dispatchNo = String(data?.dispatchNo || '').trim();
      if (!dispatchNo) {
        return NextResponse.json({ success: false, error: 'Dispatch Number is required and must be unique' }, { status: 400 });
      }

      if (!data?.subject || !data?.recipient) {
        return NextResponse.json({ success: false, error: 'Subject and Recipient are mandatory' }, { status: 400 });
      }

      // Verify Dispatch Number uniqueness
      const existingSnap = await db.collection('dispatch_letters').where('dispatchNo', '==', dispatchNo).limit(1).get();
      if (!existingSnap.empty) {
        return NextResponse.json({ success: false, error: `Dispatch number "${dispatchNo}" already exists in the registry. Please use a unique number.` }, { status: 409 });
      }

      const id = data?.id || uuidv4();
      const effectiveBranchId = data?.branchId || user.branchId || (user.isHeadOffice ? 'head_office' : 'main_branch');
      const requiresHOAction = Boolean(data?.requiresHeadOfficeAction);
      const initialDutyStatus = requiresHOAction ? 'Pending' : 'No Action Required';

      const initialAuditLog: OutwardDispatchAuditLog = {
        id: uuidv4(),
        timestamp: now,
        actorId: user.uid,
        actorName: user.displayName,
        actorRole: user.role,
        action: 'DISPATCH_CREATED',
        fromStatus: 'None',
        toStatus: data?.status || 'Dispatched',
        remarks: `Outward Dispatch registered. Head Office Duty Tracking: ${requiresHOAction ? 'Active (Pending)' : 'No Action Required'}`,
        evidenceUrl: data?.originalLetterUrl || undefined,
      };

      const newDispatch: DispatchLetter = {
        id,
        dispatchNo,
        date: data?.date || now.split('T')[0],
        dispatchTime: data?.dispatchTime || now.split('T')[1]?.slice(0, 5) || '10:00',
        letterRefNo: data?.letterRefNo || dispatchNo,
        letterDate: data?.letterDate || data?.date || now.split('T')[0],
        subject: data?.subject,
        content: data?.content || data?.description || '',
        category: data?.category || 'Administrative Directive',
        priority: data?.priority || 'Normal',
        senderOffice: data?.senderOffice || (user.isHeadOffice ? 'SGPC Head Office, Amritsar' : 'Branch Office'),
        senderDesignation: data?.senderDesignation || user.displayName,
        senderName: data?.senderName || user.displayName,
        recipient: data?.recipient,
        recipientDesignation: data?.recipientDesignation || '',
        recipientOffice: data?.recipientOffice || '',
        recipientAddress: data?.recipientAddress || '',
        dispatchMethod: data?.dispatchMethod || 'Speed Post',
        trackingNumber: data?.trackingNumber || '',
        trackingUrl: data?.trackingUrl || '',
        originalLetterUrl: data?.originalLetterUrl || '',
        originalLetterName: data?.originalLetterName || '',
        supportingDocuments: Array.isArray(data?.supportingDocuments) ? data.supportingDocuments : [],
        instructions: data?.instructions || '',
        remarks: data?.remarks || '',
        confidential: Boolean(data?.confidential),
        urgent: ['Urgent', 'Most Urgent'].includes(data?.priority),
        isInternal: Boolean(data?.isInternal),
        internalRecipientId: data?.internalRecipientId || undefined,

        // Head Office Duty Management
        requiresHeadOfficeAction: requiresHOAction,
        hoDepartment: requiresHOAction ? (data?.hoDepartment || 'General Administration') : undefined,
        assignedOfficerId: data?.assignedOfficerId || undefined,
        assignedOfficerName: data?.assignedOfficerName || undefined,
        assignedOfficerEmail: data?.assignedOfficerEmail || undefined,
        dueDate: data?.dueDate || undefined,
        dutyStatus: initialDutyStatus,
        dutyRemarks: data?.dutyRemarks || '',
        actionTakenReport: '',
        dutyEvidenceDocuments: [],

        // Lifecycle & audit
        status: data?.status || 'Dispatched',
        approvalStatus: data?.approvalStatus || 'Not Required',
        createdBy: user.uid,
        branchId: effectiveBranchId,
        language: data?.language || 'English',
        fontFamily: data?.fontFamily || 'Inter',
        fontSize: data?.fontSize || '11pt',
        auditTrail: [initialAuditLog],
      };

      await db.collection('dispatch_letters').doc(id).set(newDispatch);

      // Audit log collection
      await db.collection('audit_logs').add({
        action: 'OUTWARD_DISPATCH_CREATED',
        dispatchId: id,
        dispatchNo,
        branchId: effectiveBranchId,
        requiresHeadOfficeAction: requiresHOAction,
        dutyStatus: initialDutyStatus,
        actorUid: user.uid,
        actorEmail: user.email,
        createdAt: now,
      });

      // Notify Head Office if follow-up duty required
      if (requiresHOAction) {
        await db.collection('notifications').add({
          type: 'communication',
          title: 'New Head Office Duty Assigned',
          message: `Dispatch ${dispatchNo} requires action by ${newDispatch.hoDepartment}. Subject: ${newDispatch.subject}`,
          dispatchId: id,
          dispatchNo,
          targetRole: 'head_office',
          isRead: false,
          createdAt: now,
        });
      }

      return NextResponse.json({
        success: true,
        message: 'Outward Dispatch registered successfully.',
        dispatch: newDispatch,
      });
    }

    // For all subsequent actions, dispatchId is required
    if (!dispatchId) {
      return NextResponse.json({ success: false, error: 'Dispatch ID is required' }, { status: 400 });
    }

    const docRef = db.collection('dispatch_letters').doc(dispatchId);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return NextResponse.json({ success: false, error: 'Dispatch record not found' }, { status: 404 });
    }

    const currentData = docSnap.data() as DispatchLetter;
    const existingAudit = Array.isArray(currentData.auditTrail) ? currentData.auditTrail : [];

    // =========================================================================
    // ACTION: ASSIGN OR REASSIGN HEAD OFFICE DUTY
    // =========================================================================
    if (action === 'assign_duty') {
      if (!user.isHeadOffice && !user.isAdmin) {
        return NextResponse.json({ success: false, error: 'Only Head Office officers or Administrators can assign or reassign duties.' }, { status: 403 });
      }

      const { hoDepartment, assignedOfficerId, assignedOfficerName, assignedOfficerEmail, dueDate, instructions } = data || {};
      if (!hoDepartment) {
        return NextResponse.json({ success: false, error: 'Head Office Department is required.' }, { status: 400 });
      }

      const auditEntry: OutwardDispatchAuditLog = {
        id: uuidv4(),
        timestamp: now,
        actorId: user.uid,
        actorName: user.displayName,
        actorRole: user.role,
        action: 'DUTY_ASSIGNED',
        fromStatus: currentData.dutyStatus || 'Pending',
        toStatus: 'Pending',
        remarks: `Assigned to Dept: ${hoDepartment}, Officer: ${assignedOfficerName || 'Pending Designation'}. Due: ${dueDate || 'Not Specified'}`,
      };

      const updates: Partial<DispatchLetter> = {
        requiresHeadOfficeAction: true,
        hoDepartment,
        assignedOfficerId: assignedOfficerId || null,
        assignedOfficerName: assignedOfficerName || null,
        assignedOfficerEmail: assignedOfficerEmail || null,
        assignedAt: now,
        assignedBy: user.uid,
        assignedByName: user.displayName,
        dueDate: dueDate || currentData.dueDate,
        instructions: instructions || currentData.instructions,
        dutyStatus: currentData.dutyStatus === 'Completed' ? 'In Progress' : (currentData.dutyStatus || 'Pending'),
        auditTrail: [...existingAudit, auditEntry],
      };

      await docRef.update(updates);

      // Notify the assigned officer if email/ID provided
      if (assignedOfficerId) {
        await db.collection('notifications').add({
          type: 'communication',
          title: 'Official Duty Assigned to You',
          message: `You have been assigned duty on Dispatch ${currentData.dispatchNo}: ${currentData.subject}. Due: ${dueDate || 'N/A'}`,
          dispatchId,
          recipientId: assignedOfficerId,
          isRead: false,
          createdAt: now,
        });
      }

      return NextResponse.json({
        success: true,
        message: 'Head Office duty assigned successfully.',
        updates,
      });
    }

    // =========================================================================
    // ACTION: START DUTY (IN PROGRESS)
    // =========================================================================
    if (action === 'start_duty') {
      if (!user.isHeadOffice && !user.isAdmin) {
        return NextResponse.json({ success: false, error: 'Only Head Office personnel or Admins can mark duties as In Progress.' }, { status: 403 });
      }

      const remarks = data?.remarks || 'Action initiated by Head Office officer.';
      const auditEntry: OutwardDispatchAuditLog = {
        id: uuidv4(),
        timestamp: now,
        actorId: user.uid,
        actorName: user.displayName,
        actorRole: user.role,
        action: 'DUTY_STARTED',
        fromStatus: currentData.dutyStatus || 'Pending',
        toStatus: 'In Progress',
        remarks,
      };

      const updates: Partial<DispatchLetter> = {
        dutyStatus: 'In Progress',
        dutyRemarks: remarks,
        auditTrail: [...existingAudit, auditEntry],
      };

      await docRef.update(updates);

      return NextResponse.json({
        success: true,
        message: 'Duty status updated to In Progress.',
        updates,
      });
    }

    // =========================================================================
    // ACTION: COMPLETE DUTY
    // CRITICAL: Branch users CANNOT mark Head Office duties completed!
    // =========================================================================
    if (action === 'complete_duty') {
      if (!user.isHeadOffice && !user.isAdmin) {
        return NextResponse.json({
          success: false,
          error: 'Security Violation: Branch users cannot mark Head Office duties as Completed. Only an authorized Head Office officer or designated supervisor may execute completion.'
        }, { status: 403 });
      }

      const completionRemarks = String(data?.completionRemarks || '').trim();
      if (!completionRemarks) {
        return NextResponse.json({ success: false, error: 'Completion remarks and action-taken summary are mandatory to finalize a Head Office duty.' }, { status: 400 });
      }

      const actionTakenReport = data?.actionTakenReport || completionRemarks;
      const evidenceDocs: OutwardDispatchDocument[] = Array.isArray(data?.dutyEvidenceDocuments) ? data.dutyEvidenceDocuments : [];

      const auditEntry: OutwardDispatchAuditLog = {
        id: uuidv4(),
        timestamp: now,
        actorId: user.uid,
        actorName: user.displayName,
        actorRole: user.role,
        action: 'DUTY_COMPLETED',
        fromStatus: currentData.dutyStatus || 'In Progress',
        toStatus: 'Completed',
        remarks: completionRemarks,
        evidenceUrl: evidenceDocs[0]?.url,
      };

      const updates: Partial<DispatchLetter> = {
        dutyStatus: 'Completed',
        completedAt: now,
        completedBy: user.uid,
        completedByName: user.displayName,
        completionRemarks,
        actionTakenReport,
        dutyEvidenceDocuments: [...(currentData.dutyEvidenceDocuments || []), ...evidenceDocs],
        auditTrail: [...existingAudit, auditEntry],
      };

      await docRef.update(updates);

      // Audit log entry
      await db.collection('audit_logs').add({
        action: 'HEAD_OFFICE_DUTY_COMPLETED',
        dispatchId,
        dispatchNo: currentData.dispatchNo,
        completedByUid: user.uid,
        completedByName: user.displayName,
        remarks: completionRemarks,
        createdAt: now,
      });

      // Notify the originating branch that duty is completed!
      if (currentData.branchId) {
        await db.collection('notifications').add({
          type: 'communication',
          title: 'Head Office Duty Completed',
          message: `Duty on Dispatch ${currentData.dispatchNo} (${currentData.subject}) has been officially completed by ${user.displayName}. Remarks: ${completionRemarks.slice(0, 100)}`,
          dispatchId,
          dispatchNo: currentData.dispatchNo,
          targetBranchId: currentData.branchId,
          isRead: false,
          createdAt: now,
        });
      }

      return NextResponse.json({
        success: true,
        message: 'Head Office duty marked as Completed successfully.',
        updates,
      });
    }

    // =========================================================================
    // ACTION: RETURN FOR CORRECTION
    // =========================================================================
    if (action === 'return_duty') {
      if (!user.isHeadOffice && !user.isAdmin) {
        return NextResponse.json({ success: false, error: 'Only Head Office or Administrators can return a duty for correction.' }, { status: 403 });
      }

      const returnRemarks = String(data?.remarks || '').trim();
      if (!returnRemarks) {
        return NextResponse.json({ success: false, error: 'Reason for return/correction is required.' }, { status: 400 });
      }

      const auditEntry: OutwardDispatchAuditLog = {
        id: uuidv4(),
        timestamp: now,
        actorId: user.uid,
        actorName: user.displayName,
        actorRole: user.role,
        action: 'DUTY_RETURNED_FOR_CORRECTION',
        fromStatus: currentData.dutyStatus || 'Pending',
        toStatus: 'Returned',
        remarks: returnRemarks,
      };

      const updates: Partial<DispatchLetter> = {
        dutyStatus: 'Returned',
        dutyRemarks: returnRemarks,
        auditTrail: [...existingAudit, auditEntry],
      };

      await docRef.update(updates);

      // Notify originating branch
      if (currentData.branchId) {
        await db.collection('notifications').add({
          type: 'communication',
          title: 'Dispatch Returned for Correction',
          message: `Head Office returned Dispatch ${currentData.dispatchNo} for correction: ${returnRemarks}`,
          dispatchId,
          targetBranchId: currentData.branchId,
          isRead: false,
          createdAt: now,
        });
      }

      return NextResponse.json({
        success: true,
        message: 'Duty returned for correction.',
        updates,
      });
    }

    // =========================================================================
    // ACTION: REOPEN COMPLETED DUTY
    // =========================================================================
    if (action === 'reopen_duty') {
      if (!user.isHeadOffice && !user.isAdmin) {
        return NextResponse.json({ success: false, error: 'Only Head Office supervisors or Administrators can reopen a completed duty.' }, { status: 403 });
      }

      const reopenReason = String(data?.reopenReason || '').trim();
      if (!reopenReason) {
        return NextResponse.json({ success: false, error: 'Reopen reason is mandatory.' }, { status: 400 });
      }

      const auditEntry: OutwardDispatchAuditLog = {
        id: uuidv4(),
        timestamp: now,
        actorId: user.uid,
        actorName: user.displayName,
        actorRole: user.role,
        action: 'DUTY_REOPENED',
        fromStatus: 'Completed',
        toStatus: 'In Progress',
        remarks: `Reopened by ${user.displayName}: ${reopenReason}`,
      };

      const updates: Partial<DispatchLetter> = {
        dutyStatus: 'In Progress',
        reopenedAt: now,
        reopenedBy: user.uid,
        reopenReason,
        auditTrail: [...existingAudit, auditEntry],
      };

      await docRef.update(updates);

      return NextResponse.json({
        success: true,
        message: 'Duty reopened for further action.',
        updates,
      });
    }

    return NextResponse.json({ success: false, error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}
