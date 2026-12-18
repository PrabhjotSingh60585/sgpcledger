import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { SGPC_SCHOOLS_DIRECTORY } from '@/lib/sgpc-schools-directory';

const clean = (value: unknown, max = 200) => String(value || '').trim().slice(0, max);

export async function POST(req: Request) {
  try {
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Enquiry service is temporarily unavailable.' }, { status: 503 });

    const body = await req.json();

    // Honeypot field: bots should fill this hidden field; genuine visitors leave it empty.
    if (clean(body.website, 200)) return NextResponse.json({ success: true, message: 'Enquiry received.' });

    const studentName = clean(body.studentName, 120);
    const parentName = clean(body.parentName, 120);
    const phone = clean(body.phone, 20).replace(/[^0-9+\-\s]/g, '');
    const institutionType = body.institutionType === 'college' ? 'college' : 'school';
    const schoolName = clean(body.schoolName, 180);
    const classApplyingFor = clean(body.classApplyingFor, 100);
    const courseInterest = clean(body.courseInterest || (institutionType === 'college' ? body.classApplyingFor : ''), 100);
    const previousQualification = clean(body.previousQualification, 120);
    const universityAffiliation = clean(body.universityAffiliation, 160);
    const email = clean(body.email, 160).toLowerCase();
    const city = clean(body.city, 100);
    const message = clean(body.message, 1500);

    if (studentName.length < 2 || parentName.length < 2 || phone.replace(/\D/g, '').length < 10 || !schoolName || (institutionType === 'college' ? (!courseInterest || !previousQualification) : !classApplyingFor)) {
      return NextResponse.json({ success: false, error: institutionType === 'college' ? 'Please provide student and guardian names, valid phone number, preferred college, course and previous qualification.' : 'Please provide student name, parent name, valid phone number, preferred school and class.' }, { status: 400 });
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ success: false, error: 'Please enter a valid email address.' }, { status: 400 });
    }

    let branchId = clean(body.branchId, 120);
    let resolvedSchoolName = schoolName;

    // Resolve Branch ID and School Details
    const cleanSchoolName = schoolName.toLowerCase();

    // 1. Check live Firestore schools_directory settings
    try {
      const liveDirDoc = await db.collection('system_settings').doc('schools_directory').get();
      if (liveDirDoc.exists) {
        const liveList = (liveDirDoc.data()?.schools || []) as Array<{ id?: string; name: string; branchId?: string }>;
        const matched = liveList.find(s => 
          (s.branchId && s.branchId.toLowerCase() === branchId.toLowerCase()) ||
          (s.name && (s.name.toLowerCase() === cleanSchoolName || s.name.toLowerCase().includes(cleanSchoolName) || cleanSchoolName.includes(s.name.toLowerCase())))
        );
        if (matched) {
          if (!branchId && matched.branchId) branchId = matched.branchId;
          resolvedSchoolName = matched.name || resolvedSchoolName;
        }
      }
    } catch (e) {
      console.warn('[School enquiry] Could not read live directory settings:', e);
    }

    // 2. Check static SGPC_SCHOOLS_DIRECTORY fallback
    if (!branchId) {
      const staticMatch = SGPC_SCHOOLS_DIRECTORY.find(s => 
        (s.branchId && s.branchId.toLowerCase() === branchId.toLowerCase()) ||
        (s.name && (s.name.toLowerCase() === cleanSchoolName || s.name.toLowerCase().includes(cleanSchoolName) || cleanSchoolName.includes(s.name.toLowerCase())))
      );
      if (staticMatch) {
        branchId = staticMatch.branchId || `sgpc-school-${staticMatch.id}`;
        resolvedSchoolName = staticMatch.name || resolvedSchoolName;
      }
    }

    // 3. Check Firestore branches collection
    if (!branchId) {
      for (const field of ['branchName', 'schoolName', 'name']) {
        const match = await db.collection('branches').where(field, '==', schoolName).limit(1).get();
        if (!match.empty) {
          const branch = match.docs[0];
          const data = branch.data() || {};
          branchId = clean(data.branchId || data.branchCode || branch.id, 120);
          resolvedSchoolName = clean(data.branchName || data.schoolName || data.name || schoolName, 180);
          break;
        }
      }
    }

    // 4. Default deterministic branchId if still unassigned
    if (!branchId) {
      branchId = 'school-' + schoolName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
    }

    const inquiryNo = 'ENQ-' + new Date().getFullYear() + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();
    const doc = await db.collection('school_inquiries').add({
      inquiryNo,
      studentName,
      parentName,
      phone,
      email,
      institutionType,
      schoolName: resolvedSchoolName,
      collegeName: institutionType === 'college' ? resolvedSchoolName : '',
      branchId: branchId || null,
      classApplyingFor: institutionType === 'school' ? classApplyingFor : courseInterest,
      courseInterest: institutionType === 'college' ? courseInterest : '',
      previousQualification: institutionType === 'college' ? previousQualification : '',
      universityAffiliation: institutionType === 'college' ? universityAffiliation : '',
      city,
      message,
      status: 'New',
      source: 'Public Website',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      followUpStatus: 'Pending',
      consentToContact: body.consentToContact === true,
    });

    return NextResponse.json({
      success: true,
      inquiryNo,
      inquiryId: doc.id,
      branchId,
      message: institutionType === 'college' ? 'Your college enquiry has been submitted to the admissions team.' : 'Your enquiry has been submitted. The school office and administration have received your admission enquiry.'
    });
  } catch (error: unknown) {
    console.error('[School enquiry] Submission failed:', error);
    return NextResponse.json({ success: false, error: 'Unable to submit your enquiry right now. Please try again.' }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
    if (!token) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });

    const auth = getAdminAuth();
    const db = getAdminDb();
    if (!auth || !db) return NextResponse.json({ success: false, error: 'Enquiry desk unavailable.' }, { status: 503 });

    const decoded = await auth.verifyIdToken(token);
    const userDoc = await db.collection('users').doc(decoded.uid).get();
    const profile = userDoc.exists ? userDoc.data() || {} : {};
    const role = String(profile.role || profile.systemRole || '').toLowerCase().replace(/[\s-]+/g, '_');
    const userEmail = String(profile.email || decoded.email || '').toLowerCase();

    const branchRoles = ['branch', 'branch_manager', 'branch_admin', 'principal', 'teacher', 'staff', 'clerk'];
    const centralRoles = [
      'admin', 'auditor', 'superadmin', 'super-admin', 'super_admin', 'developer',
      'secretary_education', 'assistant_director', 'head_office', 'executive',
      'president', 'general_secretary'
    ];

    const isCentral = centralRoles.includes(role) || userEmail === 'iadesgpc@gmail.com' || role.includes('admin') || role.includes('developer');
    const isBranch = branchRoles.includes(role);

    if (!isCentral && !isBranch) {
      return NextResponse.json({ success: false, error: 'You are not authorized to access the enquiry desk.' }, { status: 403 });
    }

    const userBranchId = clean(profile.branchId || profile.assignedBranchId || profile.branchCode || profile.uid || decoded.uid, 120).toLowerCase();
    const userBranchCode = clean(profile.branchCode || '', 120).toLowerCase();
    const userSchoolName = clean(profile.schoolName || profile.institutionName || profile.branchName || profile.name || '', 180).toLowerCase();

    // Avoid requiring a Firestore composite/index ordering path for this register.
    // Fetch a bounded set, normalize Firestore Timestamp/DocumentReference values,
    // then sort safely in application code.
    const snap = await db.collection('school_inquiries').limit(500).get();

    const inquiries = snap.docs
      .map(d => {
        const raw = d.data() || {};
        const safe = JSON.parse(JSON.stringify(raw, (_key, value) => {
          if (value && typeof value === 'object' && typeof value.toDate === 'function') {
            return value.toDate().toISOString();
          }
          if (value && typeof value === 'object' && typeof value.path === 'string' && value.constructor?.name === 'DocumentReference') {
            return value.path;
          }
          return value;
        }));
        return { id: d.id, ...safe };
      })
      .sort((a: any, b: any) => {
        const dateValue = (value: any) => {
          const parsed = value ? new Date(value).getTime() : 0;
          return Number.isFinite(parsed) ? parsed : 0;
        };
        return dateValue(b.createdAt) - dateValue(a.createdAt);
      })
      .filter((item: any) => {
      if (isCentral) return true; // Central management sees all inquiries
      
      const itemBranchId = String(item.branchId || '').toLowerCase();
      const itemSchoolName = String(item.schoolName || '').toLowerCase();

      // Match on Branch ID / Code
      if (itemBranchId && (itemBranchId === userBranchId || itemBranchId === userBranchCode)) return true;

      // Match on School Name substring
      if (userSchoolName && itemSchoolName && (itemSchoolName.includes(userSchoolName) || userSchoolName.includes(itemSchoolName))) return true;

      // Match if school contact email matches user email
      const matchedSchool = SGPC_SCHOOLS_DIRECTORY.find(s => s.email && s.email.toLowerCase() === userEmail);
      if (matchedSchool && itemSchoolName.includes(matchedSchool.name.toLowerCase())) return true;

      return false;
    });

    return NextResponse.json({ 
      success: true, 
      isCentral,
      branchId: userBranchId,
      inquiries 
    }, { 
      headers: { 'Cache-Control': 'no-store, max-age=0' } 
    });
  } catch (error: unknown) {
    console.error('[School enquiry GET] Failed:', (error as { stack?: string; message?: string })?.stack || error);
    const detail = String((error as { stack?: string; message?: string })?.message || 'Unknown server error').slice(0, 240);
    return NextResponse.json({
      success: false,
      error: 'Could not load enquiries.',
      diagnostic: process.env.NODE_ENV === 'development' ? detail : undefined,
    }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}

export async function PATCH(req: Request) {
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
    if (!token) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });

    const auth = getAdminAuth();
    const db = getAdminDb();
    if (!auth || !db) return NextResponse.json({ success: false, error: 'Enquiry desk unavailable.' }, { status: 503 });

    const decoded = await auth.verifyIdToken(token);
    const userDoc = await db.collection('users').doc(decoded.uid).get();
    const profile = userDoc.exists ? userDoc.data() || {} : {};
    const role = String(profile.role || profile.systemRole || '').toLowerCase().replace(/[\s-]+/g, '_');
    const userEmail = String(profile.email || decoded.email || '').toLowerCase();

    const centralRoles = [
      'admin', 'auditor', 'superadmin', 'super-admin', 'super_admin', 'developer',
      'secretary_education', 'assistant_director', 'head_office', 'executive',
      'president', 'general_secretary'
    ];
    const branchRoles = ['branch', 'branch_manager', 'branch_admin', 'principal', 'teacher', 'staff'];
    const isCentral = centralRoles.includes(role) || userEmail === 'iadesgpc@gmail.com' || role.includes('admin') || role.includes('developer');

    if (!isCentral && !branchRoles.includes(role)) {
      return NextResponse.json({ success: false, error: 'Not authorized.' }, { status: 403 });
    }

    const body = await req.json();
    const id = clean(body.id, 150);
    const status = clean(body.status, 40);
    const followUpStatus = clean(body.followUpStatus, 40);
    const notes = clean(body.notes, 1500);

    if (!id || !['New', 'Contacted', 'Visit Scheduled', 'Admitted', 'Not Interested', 'Closed'].includes(status)) {
      return NextResponse.json({ success: false, error: 'Select a valid enquiry and status.' }, { status: 400 });
    }

    const ref = db.collection('school_inquiries').doc(id);
    const existing = await ref.get();
    if (!existing.exists) return NextResponse.json({ success: false, error: 'Enquiry not found.' }, { status: 404 });

    const item = existing.data() || {};
    const userBranchId = clean(profile.branchId || profile.assignedBranchId || profile.branchCode || profile.uid || decoded.uid, 120).toLowerCase();
    const itemBranchId = String(item.branchId || '').toLowerCase();

    if (!isCentral && itemBranchId && itemBranchId !== userBranchId) {
      return NextResponse.json({ success: false, error: 'This enquiry belongs to another branch.' }, { status: 403 });
    }

    await ref.update({
      status,
      followUpStatus: followUpStatus || item.followUpStatus || 'Pending',
      notes,
      updatedAt: new Date().toISOString(),
      lastUpdatedBy: decoded.uid,
      lastUpdatedRole: role
    });

    return NextResponse.json({ success: true, message: 'Enquiry status updated successfully.' });
  } catch (error: unknown) {
    console.error('[School enquiry PATCH] Failed:', error);
    return NextResponse.json({ success: false, error: 'Could not update enquiry.' }, { status: 500 });
  }
}
