import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export async function GET(req: Request) {
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer\\s+/i, '').trim();
    if (!token) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    const adminAuth = getAdminAuth();
    const db = getAdminDb();
    if (!adminAuth || !db) return NextResponse.json({ success: false, error: 'Feedback service unavailable.' }, { status: 503 });
    const decoded = await adminAuth.verifyIdToken(token);
    const profileDoc = await db.collection('users').doc(decoded.uid).get();
    const profile = profileDoc.exists ? profileDoc.data() || {} : {};
    const role = String(profile.role || profile.systemRole || '').toLowerCase().replace(/[\s-]+/g, '_');
    const portalByRole: Record<string, string> = { branch: 'institution', auditor: 'auditor', secretary_education: 'secretary_education', assistant_director: 'assistant_director', head_office: 'head_office', developer: 'developer', superadmin: 'developer', admin: 'head_office', executive: 'secretary_education' };
    const isPrivilegedReviewer = ['developer', 'superadmin', 'admin'].includes(role);
    const snapshot = await db.collection('staff_grievances').orderBy('createdAt', 'desc').limit(500).get();
    const tickets = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    const branchId = String(profile.branchId || profile.branchCode || '').trim();
    const visible = ['branch', 'branch_manager', 'branch_admin'].includes(role)
      ? tickets.filter((ticket: any) => Boolean(branchId) && String(ticket.branchId || '') === branchId)
      : tickets.filter((ticket: any) => ticket.staffUid === decoded.uid || (portalByRole[role] && ticket.targetPortal === portalByRole[role]) || (isPrivilegedReviewer && ticket.targetPortal));
    return NextResponse.json({ success: true, tickets: visible }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error: any) {
    console.error('[Feedback GET] Failed:', error);
    return NextResponse.json({
      success: false,
      error: process.env.NODE_ENV === 'production'
        ? 'Could not load feedback tickets. Please retry; if the problem continues, contact the system administrator.'
        : (error?.message || 'Could not load feedback tickets.'),
    }, { status: 500, headers: { 'Cache-Control': 'no-store, max-age=0' } });
  }
}

export async function POST(req: Request) {
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    const adminAuth = getAdminAuth();
    if (!adminAuth) {
      return NextResponse.json({ success: false, error: 'Authentication service unavailable.' }, { status: 503 });
    }

    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(token);
    } catch {
      return NextResponse.json({ success: false, error: 'Invalid or expired authentication session.' }, { status: 401 });
    }

    const body = await req.json();
    const {
      type = 'Grievance',
      category = 'Workplace Environment',
      priority = 'Normal',
      subject,
      description,
      isAnonymous = false,
      staffName,
      staffEmail,
      staffDesignation,
      staffEmployeeId,
      branchId,
      branchName,
      targetPortal = 'institution',
    } = body;

    const allowedPortals = ['institution', 'auditor', 'secretary_education', 'assistant_director', 'head_office', 'developer'];
    const resolvedTargetPortal = allowedPortals.includes(String(targetPortal)) ? String(targetPortal) : 'institution';

    if (!subject?.trim() || !description?.trim()) {
      return NextResponse.json({ success: false, error: 'Subject and description are required.' }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });
    }
    const userDoc = await db.collection('users').doc(decoded.uid).get();
    const userData = userDoc.exists ? userDoc.data() : null;
    const requesterRole = String(userData?.role || userData?.systemRole || '').toLowerCase().replace(/[\s-]+/g, '_');
    if (['branch', 'branch_manager', 'branch_admin'].includes(requesterRole)) {
      return NextResponse.json({ success: false, error: 'Branch portal access is view-only for Feedback & Grievance. Please contact the authorized office to submit a grievance.' }, { status: 403 });
    }

    const resolvedBranchId = branchId || userData?.branchId || userData?.branchCode || 'HEAD_OFFICE';
    const resolvedBranchName = branchName || userData?.branchName || 'Institutional Branch';
    const resolvedStaffName = isAnonymous
      ? 'Confidential Staff Member'
      : (staffName || userData?.displayName || userData?.name || decoded.name || 'Staff Member');
    const resolvedStaffEmail = isAnonymous
      ? 'confidential@sgpcledger.org'
      : (staffEmail || userData?.email || decoded.email || 'staff@sgpcledger.org');
    const resolvedStaffDesignation = isAnonymous
      ? 'Protected Staff'
      : (staffDesignation || userData?.designation || 'Institutional Employee');
    const resolvedStaffEmployeeId = isAnonymous
      ? null
      : (staffEmployeeId || userData?.employeeId || decoded.uid);

    const ticketNumber = `GRV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const newTicket = {
      ticketNo: ticketNumber,
      type,
      category,
      priority,
      subject: subject.trim(),
      description: description.trim(),
      isAnonymous: Boolean(isAnonymous),
      status: 'Open',
      staffUid: decoded.uid,
      staffName: resolvedStaffName,
      staffEmail: resolvedStaffEmail,
      staffDesignation: resolvedStaffDesignation,
      staffEmployeeId: resolvedStaffEmployeeId,
      branchId: resolvedBranchId,
      branchName: resolvedBranchName,
      targetPortal: resolvedTargetPortal,
      targetRole: ({ institution: 'branch', auditor: 'auditor', secretary_education: 'secretary_education', assistant_director: 'assistant_director', head_office: 'head_office', developer: 'developer' } as Record<string, string>)[resolvedTargetPortal],
      createdAt: new Date().toISOString(),
    };

    const docRef = await db.collection('staff_grievances').add(newTicket);

    return NextResponse.json({
      success: true,
      ticketId: docRef.id,
      ticketNo: ticketNumber,
      message: 'Feedback/Grievance registered successfully.',
    });
  } catch (error: any) {
    console.error('[staff_grievances] Submission failed:', error);
    return NextResponse.json({
      success: false,
      error: error?.message || 'Could not record feedback or grievance.',
    }, { status: 500 });
  }
}


export async function PATCH(req: Request) {
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer\\s+/i, '').trim();
    if (!token) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    const adminAuth = getAdminAuth();
    const db = getAdminDb();
    if (!adminAuth || !db) return NextResponse.json({ success: false, error: 'Feedback service unavailable.' }, { status: 503 });
    const decoded = await adminAuth.verifyIdToken(token);
    const profileDoc = await db.collection('users').doc(decoded.uid).get();
    const profile = profileDoc.exists ? profileDoc.data() || {} : {};
    const role = String(profile.role || profile.systemRole || '').toLowerCase().replace(/[\\s-]+/g, '_');
    if (!['admin', 'superadmin', 'developer'].includes(role)) {
      return NextResponse.json({ success: false, error: 'Only authorized central administrators can send official replies and update ticket status.' }, { status: 403 });
    }
    const body = await req.json();
    const ticketId = String(body.ticketId || '').trim();
    const reply = String(body.reply || '').trim();
    const allowedStatuses = ['Open', 'Under Review', 'In Progress', 'Resolved', 'Closed'];
    if (!ticketId || !reply) return NextResponse.json({ success: false, error: 'Ticket ID and official reply are required.' }, { status: 400 });
    if (reply.length > 10000) return NextResponse.json({ success: false, error: 'Reply must be 10,000 characters or fewer.' }, { status: 400 });
    const attachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 5).filter((item: any) =>
      item && typeof item.name === 'string' && typeof item.url === 'string' &&
      /^https:\\/\\//i.test(item.url) && item.name.length <= 255
    ).map((item: any) => ({ name: item.name, url: item.url, contentType: String(item.contentType || '').slice(0, 150) })) : [];
    const ticketRef = db.collection('staff_grievances').doc(ticketId);
    const ticketDoc = await ticketRef.get();
    if (!ticketDoc.exists) return NextResponse.json({ success: false, error: 'Feedback ticket not found.' }, { status: 404 });
    const now = new Date().toISOString();
    const patch: Record<string, any> = {
      status: allowedStatuses.includes(String(body.status)) ? String(body.status) : 'Under Review',
      adminRemarks: reply,
      resolutionSummary: reply,
      resolvedBy: String(profile.displayName || profile.name || decoded.name || 'Authorized Administrator'),
      resolvedAt: now,
      updatedAt: now,
      replyAttachments: attachments,
    };
    await ticketRef.update(patch);
    return NextResponse.json({ success: true, message: 'Official reply and supporting evidence saved.' }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error: any) {
    console.error('[Feedback PATCH] Failed:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Could not save official reply.' }, { status: 500 });
  }
}
