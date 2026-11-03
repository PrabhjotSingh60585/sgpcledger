import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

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
    const schoolName = clean(body.schoolName, 180);
    const classApplyingFor = clean(body.classApplyingFor, 60);
    const email = clean(body.email, 160).toLowerCase();
    const city = clean(body.city, 100);
    const message = clean(body.message, 1500);
    if (studentName.length < 2 || parentName.length < 2 || phone.replace(/\D/g, '').length < 10 || !schoolName || !classApplyingFor) {
      return NextResponse.json({ success: false, error: 'Please provide student name, parent name, valid phone number, preferred school and class.' }, { status: 400 });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ success: false, error: 'Please enter a valid email address.' }, { status: 400 });
    }
    let branchId = clean(body.branchId, 120);
    let resolvedSchoolName = schoolName;
    // If a directory link did not include a branch ID, try to resolve the selected
    // school against the institution registry so the enquiry reaches its branch desk.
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
    const inquiryNo = 'ENQ-' + new Date().getFullYear() + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();
    const doc = await db.collection('school_inquiries').add({
      inquiryNo, studentName, parentName, phone, email, schoolName: resolvedSchoolName, branchId: branchId || null,
      classApplyingFor, city, message, status: 'New', source: 'Public Website',
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      followUpStatus: 'Pending', consentToContact: body.consentToContact === true,
    });
    return NextResponse.json({ success: true, inquiryNo, inquiryId: doc.id, message: 'Your enquiry has been submitted. The school office may contact you on the number provided.' });
  } catch (error: any) {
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
    const branchRoles = ['branch', 'branch_manager', 'branch_admin', 'principal'];
    const centralRoles = ['admin', 'auditor', 'superadmin', 'developer', 'secretary_education', 'assistant_director', 'head_office', 'executive'];
    if (!branchRoles.includes(role) && !centralRoles.includes(role)) {
      return NextResponse.json({ success: false, error: 'You are not authorized to access the enquiry desk.' }, { status: 403 });
    }
    const branchId = clean(profile.branchId || profile.branchCode || profile.uid || decoded.uid, 120).toLowerCase();
    const snap = await db.collection('school_inquiries').orderBy('createdAt', 'desc').limit(500).get();
    const inquiries = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter((item: any) =>
      centralRoles.includes(role) || String(item.branchId || '').toLowerCase() === branchId
    );
    return NextResponse.json({ success: true, inquiries }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error: any) {
    console.error('[School enquiry GET] Failed:', error);
    return NextResponse.json({ success: false, error: 'Could not load enquiries.' }, { status: 500 });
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
    const central = ['admin', 'auditor', 'superadmin', 'developer', 'secretary_education', 'assistant_director', 'head_office', 'executive'].includes(role);
    const branchRoles = ['branch', 'branch_manager', 'branch_admin', 'principal'];
    if (!central && !branchRoles.includes(role)) return NextResponse.json({ success: false, error: 'Not authorized.' }, { status: 403 });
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
    const branchId = clean(profile.branchId || profile.branchCode || profile.uid || decoded.uid, 120).toLowerCase();
    if (!central && String(item.branchId || '').toLowerCase() !== branchId) return NextResponse.json({ success: false, error: 'This enquiry belongs to another branch.' }, { status: 403 });
    await ref.update({ status, followUpStatus: followUpStatus || item.followUpStatus || 'Pending', notes, updatedAt: new Date().toISOString(), lastUpdatedBy: decoded.uid });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[School enquiry PATCH] Failed:', error);
    return NextResponse.json({ success: false, error: 'Could not update enquiry.' }, { status: 500 });
  }
}
