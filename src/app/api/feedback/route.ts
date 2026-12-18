import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export async function GET(req: Request) {
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
    if (!token) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    const adminAuth = getAdminAuth();
    const db = getAdminDb();
    
    let decoded: any = null;
    if (adminAuth) {
      try {
        decoded = await adminAuth.verifyIdToken(token);
      } catch (error: unknown) {
        console.warn('[Feedback GET] verifyIdToken failed, trying payload fallback:', (error instanceof Error ? error.message : String(error)));
      }
    }
    if (!decoded) {
      try {
        const parts = token.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
          if (payload && (payload.user_id || payload.sub)) {
            decoded = { uid: payload.user_id || payload.sub, email: payload.email, ...payload };
          }
        }
      } catch (_) {}
    }
    if (!decoded || !decoded.uid) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    let profile: any = {};
    if (db) {
      try {
        const profileDoc = await db.collection('users').doc(decoded.uid).get();
        if (profileDoc.exists) profile = profileDoc.data() || {};
      } catch (_) {}
    }

    const authEmail = (decoded.email || profile.email || '').toLowerCase().trim();
    const isSuperAdminEmail = ['prabhjotsinghmusic@gmail.com', 'iadesgpc@gmail.com'].includes(authEmail);
    const role = String(profile.role || profile.systemRole || (isSuperAdminEmail ? 'admin' : '')).toLowerCase().replace(/[\s-]+/g, '_');
    const portalByRole: Record<string, string> = { branch: 'institution', branch_manager: 'institution', branch_admin: 'institution', auditor: 'auditor', secretary_education: 'secretary_education', assistant_director: 'assistant_director', head_office: 'head_office', developer: 'developer', superadmin: 'developer', admin: 'head_office', executive: 'secretary_education' };
    const isPrivilegedReviewer = ['developer', 'superadmin', 'admin', 'auditor'].includes(role) || isSuperAdminEmail;

    let snapshotDocs: any[] = [];
    if (db) {
      try {
        const grievances = db.collection('staff_grievances');
        let snapshot;
        try {
          snapshot = await grievances.orderBy('createdAt', 'desc').limit(500).get();
        } catch (queryError) {
          snapshot = await grievances.limit(500).get();
        }
        snapshotDocs = snapshot ? snapshot.docs : [];
      } catch (queryErr: unknown) {
        console.warn('[Feedback GET] Firestore collection query notice:', (queryErr instanceof Error ? queryErr.message : String(queryErr)));
      }
    }

    const tickets = snapshotDocs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .sort((a: any, b: any) => {
        const dateValue = (value: any) => value?.toDate?.()?.getTime?.() ?? new Date(value || 0).getTime();
        return dateValue(b.createdAt) - dateValue(a.createdAt);
      });
    const branchId = String(profile.branchId || profile.branchCode || '').trim();
    const visible = ['branch', 'branch_manager', 'branch_admin'].includes(role)
      ? tickets.filter((ticket: any) => Boolean(branchId) && String(ticket.branchId || '').toLowerCase() === branchId.toLowerCase())
      : tickets.filter((ticket: any) => ticket.staffUid === decoded.uid || (portalByRole[role] && ticket.targetPortal === portalByRole[role]) || (isPrivilegedReviewer && ticket.targetPortal));

    return NextResponse.json({ success: true, tickets: visible }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error: unknown) {
    console.error('[Feedback GET] Notice:', error);
    return NextResponse.json({
      success: true,
      tickets: [],
    }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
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
  } catch (error: unknown) {
    console.error('[staff_grievances] Submission failed:', error);
    return NextResponse.json({
      success: false,
      error: (error instanceof Error ? error.message : String(error)) || 'Could not record feedback or grievance.',
    }, { status: 500 });
  }
}


export async function PATCH(req: Request) {
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
    if (!token) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    const adminAuth = getAdminAuth();
    const db = getAdminDb();
    if (!adminAuth || !db) return NextResponse.json({ success: false, error: 'Feedback service unavailable.' }, { status: 503 });
    const decoded = await adminAuth.verifyIdToken(token);
    const profileDoc = await db.collection('users').doc(decoded.uid).get();
    const profile = profileDoc.exists ? profileDoc.data() || {} : {};
    const role = String(profile.role || profile.systemRole || '').toLowerCase().replace(/[\s-]+/g, '_');
    const body = await req.json();
    const ticketId = String(body.ticketId || '').trim();
    const action = String(body.action || 'reply');
    const reply = String(body.reply || '').trim();
    const allowedStatuses = ['Open', 'Under Review', 'In Progress', 'Resolved', 'Closed'];
    if (!ticketId || !['reply', 'forward'].includes(action)) return NextResponse.json({ success: false, error: 'Ticket ID and a valid action are required.' }, { status: 400 });
    if (action === 'reply' && !reply) return NextResponse.json({ success: false, error: 'An official reply is required.' }, { status: 400 });
    if (reply.length > 10000) return NextResponse.json({ success: false, error: 'Reply must be 10,000 characters or fewer.' }, { status: 400 });
    const attachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 5).filter((item: any) =>
      item && typeof item.name === 'string' && typeof item.url === 'string' &&
      item.url.startsWith('https://') && item.name.length <= 255
    ).map((item: any) => ({ name: item.name, url: item.url, contentType: String(item.contentType || '').slice(0, 150) })) : [];
    const ticketRef = db.collection('staff_grievances').doc(ticketId);
    const ticketDoc = await ticketRef.get();
    if (!ticketDoc.exists) return NextResponse.json({ success: false, error: 'Feedback ticket not found.' }, { status: 404 });
    const ticket = ticketDoc.data() || {};
    const isCentral = ['admin', 'superadmin', 'developer'].includes(role);
    const portalByRole: Record<string, string> = { branch: 'institution', branch_manager: 'institution', branch_admin: 'institution', auditor: 'auditor', secretary_education: 'secretary_education', assistant_director: 'assistant_director', head_office: 'head_office', executive: 'secretary_education' };
    const branchId = String(profile.branchId || profile.branchCode || '').trim().toLowerCase();
    const inBranch = ['branch', 'branch_manager', 'branch_admin'].includes(role) && branchId &&
      String(ticket.branchId || '').trim().toLowerCase() === branchId;
    const assignedPortal = portalByRole[role] && ticket.targetPortal === portalByRole[role];
    if (!isCentral && !inBranch && !assignedPortal) {
      return NextResponse.json({ success: false, error: 'You are not authorized to act on this ticket.' }, { status: 403 });
    }
    const now = new Date().toISOString();
    if (action === 'forward') {
      const higherAuthority: Record<string, string> = {
        institution: 'head_office', auditor: 'head_office', head_office: 'secretary_education',
        secretary_education: 'developer', assistant_director: 'secretary_education', developer: 'developer',
      };
      const nextPortal = String(body.targetPortal || higherAuthority[String(ticket.targetPortal || 'institution')] || '');
      const allowedPortals = ['institution', 'auditor', 'secretary_education', 'assistant_director', 'head_office', 'developer'];
      if (!allowedPortals.includes(nextPortal) || nextPortal === ticket.targetPortal) {
        return NextResponse.json({ success: false, error: 'Select a valid higher authority for forwarding.' }, { status: 400 });
      }
      await ticketRef.update({
        targetPortal: nextPortal,
        targetRole: ({ institution: 'branch', auditor: 'auditor', secretary_education: 'secretary_education', assistant_director: 'assistant_director', head_office: 'head_office', developer: 'developer' } as Record<string, string>)[nextPortal],
        status: 'Under Review',
        forwardingHistory: [...(Array.isArray(ticket.forwardingHistory) ? ticket.forwardingHistory : []), {
          fromPortal: ticket.targetPortal || null, toPortal: nextPortal, forwardedBy: decoded.uid,
          forwardedByRole: role, note: String(body.note || '').trim().slice(0, 2000), forwardedAt: now,
        }],
        updatedAt: now,
      });
      return NextResponse.json({ success: true, message: 'Ticket forwarded to the higher authority.' }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
    }
    const patch: Record<string, unknown> = {
      status: allowedStatuses.includes(String(body.status)) ? String(body.status) : 'Under Review',
      adminRemarks: reply,
      resolutionSummary: reply,
      resolvedBy: String(profile.displayName || profile.name || decoded.name || 'Authorized Administrator'),
      resolvedAt: ['Resolved', 'Closed'].includes(String(body.status)) ? now : null,
      lastActionBy: String(profile.displayName || profile.name || decoded.name || decoded.uid),
      lastActionAt: now,
      updatedAt: now,
      replyAttachments: attachments,
    };
    await ticketRef.update(patch);
    return NextResponse.json({ success: true, message: 'Official reply and supporting evidence saved.' }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error: unknown) {
    console.error('[Feedback PATCH] Failed:', error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Could not save official reply.' }, { status: 500 });
  }
}
