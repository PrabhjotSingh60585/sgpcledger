import { NextResponse } from 'next/server';
import {
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { buildPublicHeaders } from '@/lib/public-school-api';

function buildStudentAccessCorsHeaders(request: Request, cacheControl = 'no-store, max-age=0'): Record<string, string> {
  const base = buildPublicHeaders(request, cacheControl);
  return {
    ...base,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-BASKPS-Branch',
  };
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: buildStudentAccessCorsHeaders(request, 'no-store'),
  });
}

function withCors(request: Request, response: NextResponse) {
  const headers = buildStudentAccessCorsHeaders(request, response.headers.get('Cache-Control') || 'no-store, max-age=0');
  Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
  return response;
}

function cleanCode(value: unknown) {
  return String(value || '').trim().toUpperCase();
}

function cleanIdentity(value: unknown) {
  return String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US');
}

function authEmail(studentId: string) {
  return `student-${studentId}@student.sgpcledger.local`;
}

async function findStudent(db: any, code: string) {
  // Never treat a publicly guessable admission number as an access credential.
  for (const field of ['studentAccessCode', 'portalAccessCode', 'accessCode']) {
    const snap = await db.collection('students').where(field, '==', code).limit(1).get();
    if (!snap.empty) return snap.docs[0];
  }
  const all = await db.collection('students').limit(5000).get();
  return all.docs.find((studentDoc: any) => {
    const data = studentDoc.data() || {};
    return [data.studentAccessCode, data.portalAccessCode, data.accessCode]
      .some((value) => cleanCode(value) === code);
  }) || null;
}

function hashPasscode(passcode: string, salt = randomBytes(16).toString('hex')) {
  return {
    salt,
    hash: scryptSync(passcode, salt, 64).toString('hex'),
  };
}

function passcodeMatches(passcode: string, salt: string, expectedHash: string) {
  const actual = scryptSync(passcode, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}

function makeAccessCode(student: any) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 8 }, () => alphabet[randomInt(0, alphabet.length)]).join('');
}

async function resolveClassName(db: any, student: any) {
  if (student.className || student.currentClass) return String(student.className || student.currentClass);
  if (student.classId) {
    const snap = await db.collection('class_fees').doc(String(student.classId)).get();
    if (snap.exists) {
      const data = snap.data() || {};
      return String(data.name || data.className || student.classId);
    }
  }
  return String(student.classId || '');
}

function identityMatches(input: unknown, expected: unknown) {
  return cleanIdentity(input) !== '' && cleanIdentity(input) === cleanIdentity(expected);
}

async function authenticateStaff(request: Request, db: any, adminAuth: any) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return { error: 'Authentication required.', status: 401 };
  const decoded = await adminAuth.verifyIdToken(token);
  const profileSnap = await db.collection('users').doc(decoded.uid).get();
  const profile = profileSnap.exists ? profileSnap.data() || {} : {};
  // Student portal credentials are a Branch-owned workflow. Only the assigned Branch issues them.
  if (!['branch', 'branch_manager'].includes(String(profile.role || '')) ||
      ['deleted', 'suspended'].includes(String(profile.status || 'active'))) {
    return { error: 'Only the assigned Branch can issue parent portal credentials.', status: 403 };
  }
  return { decoded, profile };
}

export async function POST(request: Request) {
  const response = await handlePost(request);
  return withCors(request, response);
}

async function handlePost(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const db = getAdminDb();
    const adminAuth = getAdminAuth();
    if (!db || !adminAuth) {
      return NextResponse.json({ error: 'Student access service is unavailable.' }, { status: 503 });
    }


    // Staff-only QR admit-card verification and single-use check-in.
    if (body.action === 'verify-admit-token') {
      const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
      if (!bearer) return NextResponse.json({ error: 'Staff authentication required.' }, { status: 401 });
      const decoded = await adminAuth.verifyIdToken(bearer);
      const profileSnap = await db.collection('users').doc(decoded.uid).get();
      const profile = profileSnap.exists ? profileSnap.data() || {} : {};
      const allowedRoles = ['branch', 'branch_manager', 'principal', 'admin', 'assistant_director', 'executive'];
      if (!allowedRoles.includes(String(profile.role || '').toLowerCase()) ||
          ['deleted', 'suspended', 'inactive'].includes(String(profile.status || 'active').toLowerCase())) {
        return NextResponse.json({ error: 'You are not authorized to verify examination admit cards.' }, { status: 403 });
      }
      let payload: any = body.qr;
      if (typeof payload === 'string') {
        try { payload = JSON.parse(payload); } catch { payload = { token: payload }; }
      }
      const token = String(payload?.token || body.token || '').trim();
      if (!/^[A-Za-z0-9-]{24,256}$/.test(token)) {
        return NextResponse.json({ error: 'QR code is invalid or unreadable.' }, { status: 400 });
      }
      const matches = await db.collection('examination_admit_cards').where('token', '==', token).limit(2).get();
      if (matches.size !== 1) return NextResponse.json({ error: 'No unique issued admit card matches this QR token.' }, { status: 404 });
      const cardRef = matches.docs[0].ref;
      const scanRef = db.collection('examination_admit_card_scans').doc();
      const branchKeys = new Set([profile.branchId, profile.branchCode, profile.branchUid, decoded.uid, profile.email]
        .filter(Boolean).map((value: unknown) => String(value).trim().toLowerCase()));
      const result = await db.runTransaction(async (tx: any) => {
        const cardSnap = await tx.get(cardRef);
        if (!cardSnap.exists) throw new Error('Admit card no longer exists.');
        const card = cardSnap.data() || {};
        const cardBranch = String(card.branchId || '').trim().toLowerCase();
        if (!cardBranch || !branchKeys.has(cardBranch)) throw new Error('This admit card belongs to another branch.');
        if ((payload?.examId && String(payload.examId) !== String(card.examId)) ||
            (payload?.studentId && String(payload.studentId) !== String(card.studentId)) ||
            (payload?.branchId && String(payload.branchId) !== String(card.branchId))) {
          throw new Error('QR data does not match the issued admit-card record.');
        }
        const alreadyCheckedIn = card.status === 'checked_in';
        if (card.status !== 'issued' && !alreadyCheckedIn) throw new Error('This admit card is cancelled or is not valid for entry.');
        if (!alreadyCheckedIn) {
          tx.update(cardRef, { status: 'checked_in', checkedInAt: new Date().toISOString(), checkedInBy: decoded.uid });
        }
        tx.create(scanRef, {
          admitCardId: cardSnap.id, examId: card.examId, studentId: card.studentId,
          branchId: card.branchId, scannedBy: decoded.uid,
          result: alreadyCheckedIn ? 'duplicate_scan' : 'verified_check_in',
          scannedAt: new Date().toISOString(),
        });
        return {
          verified: true, alreadyCheckedIn,
          studentName: String(card.studentName || 'Student'),
          admissionNo: String(card.admissionNo || ''),
          className: String(card.className || ''),
          examName: String(card.examName || ''),
          examDate: String(card.examDate || ''),
          status: alreadyCheckedIn ? 'Already checked in' : 'Entry verified',
        };
      });
      return NextResponse.json({ success: true, ...result }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
    }

    // Authenticated student/parent academic history. A student may request their own
    // record or a verified sibling; a parent must match the linked student record.
    if (body.action === 'student-academic-history' || body.action === 'student-dashboard-service') {
      const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
      if (!bearer) return NextResponse.json({ error: 'Student portal authentication required.' }, { status: 401 });
      const decoded = await adminAuth.verifyIdToken(bearer);
      const profileSnap = await db.collection('users').doc(decoded.uid).get();
      const profile = profileSnap.exists ? profileSnap.data() || {} : {};
      const role = String(profile.role || '').toLowerCase();
      if (!['student', 'parent', 'guardian'].includes(role) ||
          ['deleted', 'suspended', 'inactive'].includes(String(profile.status || 'active').toLowerCase())) {
        return NextResponse.json({ error: 'An active student or parent portal account is required.' }, { status: 403 });
      }
      const requestedStudentId = String(body.studentId || profile.studentId || '');
      if (!requestedStudentId) return NextResponse.json({ error: 'A linked student record is required.' }, { status: 400 });
      const studentSnap = await db.collection('students').doc(requestedStudentId).get();
      if (!studentSnap.exists) {
        return NextResponse.json({ error: 'Student record not found in your assigned branch.' }, { status: 404 });
      }
      const target = studentSnap.data() || {};
      if (!profile.branchId || String(target.branchId || '') !== String(profile.branchId)) {
        return NextResponse.json({ error: 'Student record not found in your assigned branch.' }, { status: 404 });
      }

      let linked = role === 'student' && String(profile.studentId || '') === requestedStudentId;
      if (!linked && role === 'student' && profile.studentId) {
        const baseSnap = await db.collection('students').doc(String(profile.studentId)).get();
        const base = baseSnap.exists ? baseSnap.data() || {} : {};
        linked = base.siblingGroupVerified === true && target.siblingGroupVerified === true &&
          String(base.siblingGroupId || '') !== '' && String(base.siblingGroupId || '') === String(target.siblingGroupId || '');
      }
      if (!linked && role !== 'student') {
        const normalize = (value: unknown) => String(value || '').trim().toLowerCase();
        const cleanPhone = (value: unknown) => String(value || '').replace(/\D/g, '').slice(-10);
        const userEmails = [decoded.email, profile.email].map(normalize).filter(Boolean);
        const studentEmails = [target.fatherEmail, target.parentEmail].map(normalize).filter(Boolean);
        const userPhone = cleanPhone(profile.phone || profile.phoneNumber);
        const studentPhones = [target.fatherPhone, target.parentPhone, target.phoneNumber, target.contactNumber]
          .map(cleanPhone).filter((value) => value.length >= 7);
        linked = String(target.portalUserId || target.userId || '') === decoded.uid ||
          (userEmails.length > 0 && userEmails.some((email) => studentEmails.includes(email))) ||
          (userPhone.length >= 7 && studentPhones.some((phone) => phone.endsWith(userPhone) || userPhone.endsWith(phone)));
        if (!linked && profile.studentId) {
          const baseSnap = await db.collection('students').doc(String(profile.studentId)).get();
          const base = baseSnap.exists ? baseSnap.data() || {} : {};
          linked = base.siblingGroupVerified === true && target.siblingGroupVerified === true &&
            String(base.siblingGroupId || '') !== '' && String(base.siblingGroupId || '') === String(target.siblingGroupId || '');
        }
      }
      if (!linked) return NextResponse.json({ error: 'You do not have access to this student academic record.' }, { status: 403 });

      if (body.action === 'student-dashboard-service') {
        const service = String(body.service || '');
        const serviceCollections: Record<string, string> = {
          timetable: 'academic_timetables',
          attendance: 'student_attendance',
          id_card: 'generated_id_cards',
          bus_pass: 'academic_bus_passes',
        };
        const collectionName = serviceCollections[service];
        if (!collectionName) return NextResponse.json({ error: 'Unsupported student dashboard service.' }, { status: 400 });
        const serviceQuery = db.collection(collectionName);
        const recordsSnap = await (service === 'attendance'
          ? serviceQuery.where('studentId', '==', requestedStudentId).get()
          : serviceQuery.where('branchId', '==', String(target.branchId)).get());
        const studentId = requestedStudentId;
        const admissionNo = String(target.admissionNo || '').trim().toLowerCase();
        const classNames = [target.className, target.currentClass, target.classId]
          .map((value: unknown) => String(value || '').trim().toLowerCase()).filter(Boolean);
        const section = String(target.section || '').trim().toLowerCase();
        const records = recordsSnap.docs.flatMap((recordDoc: any) => {
          const record = recordDoc.data() || {};
          if (String(record.branchId || '') !== String(target.branchId || '')) return [];
          if (service === 'timetable') {
            const recordClass = String(record.className || record.class || record.classId || '').trim().toLowerCase();
            const recordSection = String(record.section || '').trim().toLowerCase();
            if (!classNames.includes(recordClass) || (recordSection && recordSection !== 'all' && section && recordSection !== section)) return [];
          } else {
            const ids = [record.studentId, record.recipientId, record.student?.id]
              .map((value: unknown) => String(value || '').trim());
            const admissions = [record.admissionNo, record.recipientAdmissionNo]
              .map((value: unknown) => String(value || '').trim().toLowerCase());
            if (!ids.includes(studentId) && (!admissionNo || !admissions.includes(admissionNo))) return [];
          }
          return [{ id: recordDoc.id, ...record }];
        }).sort((a: any, b: any) => String(b.date || b.issuedAt || b.createdAt || '').localeCompare(String(a.date || a.issuedAt || a.createdAt || '')));
        return NextResponse.json({ success: true, service, records }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
      }
      const [snapshotsSnap, historySnap] = await Promise.all([
        db.collection('examination_result_snapshots').where('branchId', '==', String(profile.branchId || '')).get(),
        db.collection('student_academic_history').where('studentId', '==', requestedStudentId).get(),
      ]);
      const results = snapshotsSnap.docs.flatMap((snapshotDoc: any) => {
        const data = snapshotDoc.data() || {};
        const row = (Array.isArray(data.rows) ? data.rows : []).find((item: any) => String(item.studentId) === requestedStudentId);
        if (!row) return [];
        return [{
          id: snapshotDoc.id, examName: String(data.examName || ''),
          academicYear: String(data.academicYear || ''), className: String(data.className || ''),
          subject: String(data.subject || ''), marks: row.marks ?? null,
          attendanceStatus: String(row.attendanceStatus || ''),
          gradeStatus: String(row.gradeStatus || ''),
          publishedAt: data.publishedAt?.toDate ? data.publishedAt.toDate().toISOString() : String(data.publishedAt || ''),
        }];
      }).sort((a: any, b: any) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
      const progression = historySnap.docs.map((historyDoc: any) => {
        const item = historyDoc.data() || {};
        return {
          id: historyDoc.id, fromClass: String(item.fromClass || ''),
          toClass: String(item.toClass || ''), academicYear: String(item.academicYear || ''),
          eventType: String(item.eventType || 'academic update'),
          createdAt: item.createdAt?.toDate ? item.createdAt.toDate().toISOString() : String(item.createdAt || ''),
        };
      }).sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return NextResponse.json({ success: true, studentId: requestedStudentId, results, progression }, {
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      });
    }

    // Public payment page: return only the fee structure assigned to this student and this student's receipt history.
    // Never expose branch-wide fee structures or other students' financial records.
    if (body.action === 'payment-fee-ledger') {
      const rawRef = String(body.studentId || '').trim();
      if (!rawRef || rawRef.length > 160) {
        return NextResponse.json({ error: 'Valid student reference is required.' }, { status: 400 });
      }
      let studentSnap = await db.collection('students').doc(rawRef).get();
      if (!studentSnap.exists) {
        // Try resolving by student access code
        const byCode = await findStudent(db, cleanCode(rawRef));
        if (byCode) {
          studentSnap = byCode;
        } else {
          // Try resolving by admission number or roll number
          const admSnap = await db.collection('students').where('admissionNo', '==', rawRef).limit(1).get();
          if (!admSnap.empty) {
            studentSnap = admSnap.docs[0];
          } else {
            const rollSnap = await db.collection('students').where('rollNo', '==', rawRef).limit(1).get();
            if (!rollSnap.empty) {
              studentSnap = rollSnap.docs[0];
            }
          }
        }
      }
      if (!studentSnap.exists) {
        return NextResponse.json({ error: 'Student record not found.' }, { status: 404 });
      }
      const studentId = studentSnap.id;
      const student: any = { id: studentSnap.id, ...(studentSnap.data() || {}) };
      const resolvedPaymentClassName = await resolveClassName(db, student);
      const [structuresSnap, receiptsSnap, onlinePaymentsSnap, discountsSnap] = await Promise.all([
        db.collection('fee_structures').where('branchId', '==', String(student.branchId || '')).get(),
        db.collection('student_receipts').where('studentId', '==', studentId).get(),
        db.collection('online_fee_payments').where('studentId', '==', studentId).get(),
        db.collection('fee_discounts').where('branchId', '==', String(student.branchId || '')).get(),
      ]);
      const structures = structuresSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
      let assigned = student.feeStructureId
        ? structures.find((fs: any) => fs.id === student.feeStructureId)
        : undefined;
      if (!assigned) {
        assigned = structures.find((fs: any) =>
          fs.classId === student.classId &&
          (fs.section === student.section || fs.section === 'All' || !fs.section)
        ) || structures.find((fs: any) => fs.classId === student.classId);
      }
      const receipts = receiptsSnap.docs.map((d: any) => {
        const data = d.data() || {};
        // Expose only fields needed for the parent's payment history and fee calculation.
        return {
          id: d.id,
          studentId: String(data.studentId || studentId),
          receiptNo: String(data.receiptNo || data.receiptNumber || ''),
          receiptNumber: String(data.receiptNumber || ''),
          receiptDate: String(data.receiptDate || ''),
          amount: Number(data.amount ?? data.amountPaid ?? 0),
          amountPaid: Number(data.amountPaid ?? data.amount ?? 0),
          balanceAmount: Number(data.balanceAmount || 0),
          mode: String(data.mode || data.paymentMode || ''),
          receivedOn: String(data.receivedOn || ''),
          transactionDate: String(data.transactionDate || ''),
          period: String(data.period || ''),
          items: Array.isArray(data.items) ? data.items.map((item: any) => ({
            headId: String(item?.headId || ''),
            headName: String(item?.headName || ''),
            dueAmount: Number(item?.dueAmount || 0),
            paidAmount: Number(item?.paidAmount || 0),
          })) : [],
          narration: String(data.narration || ''),
          transactionId: String(data.transactionId || ''),
          utrNumber: String(data.utrNumber || ''),
          source: String(data.source || ''),
          onlinePaymentStatus: String(data.onlinePaymentStatus || ''),
          status: String(data.status || ''),
          createdAt: String(data.createdAt || ''),
        };
      });
      // Expose only the concession assigned to this student. The branch-wide
      // discount register is never returned to the public payment page.
      const feeDiscounts = discountsSnap.docs
        .map((d: any) => ({ id: d.id, ...(d.data() || {}) }))
        .filter((discount: any) => Boolean(student.discountId) && discount.id === String(student.discountId))
        .map((discount: any) => ({
          id: discount.id,
          name: String(discount.name || 'Concession'),
          discountType: String(discount.discountType || 'Percentage'),
          value: Number(discount.value || 0),
          isActive: discount.isActive !== false,
        }));
      const onlinePayments = onlinePaymentsSnap.docs.map((d: any) => {
        const data = d.data() || {};
        // Do not expose payer contact details, screenshots, internal notes, or gateway secrets.
        return {
          id: d.id,
          amount: Number(data.amount || 0),
          status: String(data.status || 'pending'),
          gateway: String(data.gateway || ''),
          paymentDate: String(data.paymentDate || ''),
          createdAt: String(data.createdAt || ''),
          updatedAt: String(data.updatedAt || ''),
          verifiedAt: String(data.verifiedAt || ''),
          receiptNo: String(data.receiptNo || ''),
          receiptId: String(data.receiptId || ''),
          period: String(data.period || ''),
          utrNumber: String(data.utrNumber || ''),
        };
      });
      return NextResponse.json({
        success: true,
        // Public payment-link view: expose only fields needed to identify the student and display fee payment details.
        // Do not return full student documents, guardian credentials, or internal administrative fields.
        student: {
          id: studentSnap.id,
          name: String(student.name || student.studentName || ''),
          fatherName: String(student.fatherName || ''),
          className: resolvedPaymentClassName,
          currentClass: String(student.currentClass || ''),
          classId: String(student.classId || ''),
          feeStructureId: String(student.feeStructureId || ''),
          section: String(student.section || ''),
          admissionNo: String(student.admissionNo || ''),
          branchId: String(student.branchId || ''),
          branchName: String(student.branchName || ''),
          fatherPhone: String(student.fatherPhone || ''),
          phoneNumber: String(student.phoneNumber || ''),
          studentType: String(student.studentType || ''),
          // Fee-calculation fields. Without these the public ledger cannot apply
          // the assigned concession or transport charge and shows gross dues.
          discountId: String(student.discountId || ''),
          discountName: String(student.discountName || ''),
          discountType: String(student.discountType || ''),
          discountValue: Number(student.discountValue || 0),
          transportEnrolled: Boolean(student.transportEnrolled),
          transportFare: Number(student.transportFare || 0),
          transportDiscountType: String(student.transportDiscountType || ''),
          transportDiscountValue: Number(student.transportDiscountValue || 0),
          admissionDate: String(student.admissionDate || ''),
          admissionMonthFeePercent: Number(student.admissionMonthFeePercent ?? 100),
          feeStructureStartMonth: String(student.feeStructureStartMonth || ''),
          monthlyFeeOverrides: student.monthlyFeeOverrides || {},
          monthlyTransportFareOverrides: student.monthlyTransportFareOverrides || {},
          fineAmount: Number(student.fineAmount ?? student.lateFine ?? 0),
          fineWaived: Boolean(student.fineWaived),
        },
        studentClassName: resolvedPaymentClassName,
        feeStructures: assigned ? [assigned] : [],
        feeDiscounts,
        receipts,
        onlinePayments,
      }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
    }

    // Public payment page: create a pending payment session with the Admin SDK.
    // Client-side Firestore writes are intentionally restricted by security rules.
    if (body.action === 'create-payment-session') {
      const studentId = String(body.studentId || '').trim();
      const amount = Number(body.amount);
      const gateway = String(body.gateway || 'sgpc');
      const allowedGateways = new Set(['sgpc', 'upi']);
      if (!studentId || studentId.length > 160 || !Number.isFinite(amount) || amount <= 0 || amount > 10000000 || !allowedGateways.has(gateway)) {
        return NextResponse.json({ error: 'Valid student, amount and payment method are required.' }, { status: 400 });
      }
      const studentSnap = await db.collection('students').doc(studentId).get();
      if (!studentSnap.exists) return NextResponse.json({ error: 'Student record not found.' }, { status: 404 });
      const student = studentSnap.data() || {};
      const submittedHeads = Array.isArray(body.feeHeads) ? body.feeHeads.slice(0, 50).map((head: any) => ({
        headId: String(head?.headId || '').slice(0, 160),
        headName: String(head?.headName || '').slice(0, 160),
        dueAmount: Math.max(0, Number(head?.dueAmount) || 0),
        paidAmount: Math.max(0, Number(head?.paidAmount) || 0),
      })) : [];
      const now = new Date().toISOString();
      const ref = db.collection('online_fee_payments').doc();
      await ref.create({
        studentId,
        studentName: String(student.name || 'Student'),
        admissionNo: String(student.admissionNo || ''),
        branchId: String(student.branchId || ''),
        amount: Math.round(amount * 100) / 100,
        feeHeads: submittedHeads,
        utrNumber: '',
        payerName: String(body.payerName || student.fatherName || 'Parent / Guardian').trim().slice(0, 120),
        payerPhone: String(body.payerPhone || '').trim().slice(0, 40),
        paymentDate: now.slice(0, 10),
        status: 'pending',
        gateway,
        createdAt: now,
        updatedAt: now,
        period: String(body.period || 'Current Cycle').slice(0, 100),
        narration: `SGPC ${gateway.toUpperCase()} payment session started for ${String(student.name || 'Student')}; awaiting trusted bank confirmation.`,
      });
      return NextResponse.json({ success: true, paymentId: ref.id }, { headers: { 'Cache-Control': 'no-store' } });
    }

    // Staff-only action: create access codes and one-time-display parent passcodes.
    if (body.action === 'issue-passcodes') {
      const staff = await authenticateStaff(request, db, adminAuth);
      if ('error' in staff) return NextResponse.json({ error: staff.error }, { status: staff.status });
      const studentIds = Array.isArray(body.studentIds)
        ? [...new Set<string>(body.studentIds.filter((id: unknown): id is string => typeof id === 'string' && id.length > 0))].slice(0, 150)
        : [];
      if (!studentIds.length) return NextResponse.json({ error: 'Select at least one student.' }, { status: 400 });

      const branchKeys = new Set([staff.profile.branchId, staff.profile.branchCode, staff.profile.uid, staff.profile.email, staff.decoded.uid]
        .filter(Boolean).map((value: unknown) => String(value).trim().toLowerCase()));
      const snapshots = await Promise.all(studentIds.map((studentId: string) => db.collection('students').doc(studentId).get()));
      const selectedStudents = snapshots.filter((snap: any) => snap.exists).map((snap: any) => ({ id: snap.id, ref: snap.ref, data: snap.data() || {} }));
      if (selectedStudents.length !== studentIds.length) {
        return NextResponse.json({ error: 'One or more selected students could not be found. No credentials were changed.' }, { status: 404 });
      }

      for (const item of selectedStudents) {
        const student = item.data;
        const studentBranchKeys = [student.branchId, student.branchCode, student.branchUid]
          .filter(Boolean).map((value: unknown) => String(value).trim().toLowerCase());
        if (!studentBranchKeys.some((key: string) => branchKeys.has(key))) {
          return NextResponse.json({ error: 'You can issue credentials only for students in your assigned branch. No credentials were changed.' }, { status: 403 });
        }
      }

      const activeCandidates = selectedStudents.filter((item: any) => String(item.data.status || 'Active').toLowerCase() === 'active');
      const activeStudents = await Promise.all(activeCandidates.map(async (item: any) => ({
        ...item,
        resolvedClassName: await resolveClassName(db, item.data),
      })));
      const incompleteStudent = activeStudents.find((item: any) =>
        !String(item.data.name || '').trim() ||
        !String(item.data.fatherName || '').trim() ||
        !String(item.resolvedClassName || '').trim()
      );
      if (incompleteStudent) {
        return NextResponse.json({
          error: `Complete the student name, father's name and class for admission ${String(incompleteStudent.data.admissionNo || incompleteStudent.id)} before issuing credentials. No credentials were changed.`,
        }, { status: 400 });
      }
      if (!activeStudents.length) {
        return NextResponse.json({ error: 'No active students were eligible for portal credentials.' }, { status: 400 });
      }

      const batch = db.batch();
      const records = [];
      for (const item of activeStudents) {
        const studentId = item.id;
        const studentRef = item.ref;
        const student = item.data;
        const accessCode = makeAccessCode(student);
        batch.set(db.collection('student_portal_secrets').doc(studentId), {
          studentId,
          branchId: student.branchId || '',
          passcodeSalt: '',
          passcodeHash: '',
          failedAttempts: 0,
          lockedUntilMs: 0,
          updatedAt: new Date().toISOString(),
        });
        // Provision the Student portal profile at credential issue time so the Branch can
        // configure that student's portal permissions before the parent signs in for the first time.
        const email = authEmail(studentId);
        let authUser: any;
        try {
          authUser = await adminAuth.getUserByEmail(email);
        } catch (error: unknown) {
          if ((error as { code?: string })?.code !== 'auth/user-not-found') throw error;
          authUser = await adminAuth.createUser({
            email,
            password: randomBytes(32).toString('hex'),
            displayName: String(student.name || student.admissionNo || 'Student'),
          });
        }
        const profileRef = db.collection('users').doc(authUser.uid);
        const existingProfileSnap = await profileRef.get();
        const existingProfile = existingProfileSnap.exists ? existingProfileSnap.data() || {} : {};
        if (existingProfile.role && existingProfile.role !== 'student') {
          throw new Error('A portal identity conflict was detected. Contact the system administrator before issuing credentials.');
        }
        batch.set(profileRef, {
          uid: authUser.uid,
          role: 'student',
          email,
          studentId,
          studentName: String(student.name || ''),
          admissionNo: String(student.admissionNo || ''),
          branchId: student.branchId || '',
          branchCode: student.branchCode || staff.profile.branchCode || '',
          branchName: student.branchName || staff.profile.branchName || '',
          status: 'active',
          studentPasswordSet: true,
          mustSetStudentPassword: false,
          updatedAt: new Date().toISOString(),
        }, { merge: true });
        batch.set(studentRef, {
          studentAccessCode: accessCode,
          parentPasscodeSet: false,
          portalUserId: authUser.uid,
          portalCredentialsUpdatedAt: new Date().toISOString(),
        }, { merge: true });
        records.push({
          studentId,
          studentName: String(student.name || ''),
          fatherName: String(student.fatherName || ''),
          className: item.resolvedClassName,
          section: String(student.section || ''),
          admissionNo: String(student.admissionNo || ''),
          branchName: String(student.branchName || staff.profile.branchName || ''),
          accessCode,
        });
      }
      await batch.commit();
      return NextResponse.json({ success: true, records });
    }

    // Look up a student from the short access code and return only the details needed for confirmation.
    if (body.action === 'lookup-code') {
      const code = cleanCode(body.code);
      if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {
        return NextResponse.json({ error: 'Enter the 8-character student access code.' }, { status: 400 });
      }
      const studentDoc = await findStudent(db, code);
      if (!studentDoc) return NextResponse.json({ error: 'Student access code was not found. Contact your school branch.' }, { status: 404 });
      const student = studentDoc.data() || {};
      if (String(student.status || 'Active').toLowerCase() !== 'active') return NextResponse.json({ error: 'This student account is inactive.' }, { status: 403 });
      const secretSnap = await db.collection('student_portal_secrets').doc(studentDoc.id).get();
      const secret = secretSnap.exists ? secretSnap.data() || {} : {};
      const challengeId = randomBytes(24).toString('hex');
      const now = Date.now();
      await db.collection('student_portal_challenges').doc(challengeId).set({ studentId: studentDoc.id, createdAtMs: now, expiresAtMs: now + 5 * 60 * 1000, attempts: 0, verified: true });
      return NextResponse.json({ 
        success: true, 
        challengeId, 
        studentId: studentDoc.id,
        branchId: String(student.branchId || ''),
        student: {
          id: studentDoc.id,
          name: String(student.name || ''),
          className: await resolveClassName(db, student),
          fatherName: String(student.fatherName || ''),
          admissionNo: String(student.admissionNo || ''),
          branchId: String(student.branchId || ''),
        }, 
        passcodeSet: Boolean(secret.passcodeHash && secret.passcodeSalt) 
      });
    }

    // Parents create their own dashboard passcode on first setup; no separate parent code is issued.
    if (body.action === 'setup-passcode') {
      const code = cleanCode(body.code);
      const passcode = String(body.passcode || '');
      const confirmPasscode = String(body.confirmPasscode || '');
      if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) return NextResponse.json({ error: 'Enter a valid student access code.' }, { status: 400 });
      if (!/^\d{6}$/.test(passcode) || passcode !== confirmPasscode) return NextResponse.json({ error: 'Create and confirm the same 6-digit passcode.' }, { status: 400 });
      const studentDoc = await findStudent(db, code);
      if (!studentDoc || String(studentDoc.data()?.status || 'Active').toLowerCase() !== 'active') return NextResponse.json({ error: 'Student access code could not be verified.' }, { status: 400 });
      const secretRef = db.collection('student_portal_secrets').doc(studentDoc.id);
      const existing = await secretRef.get();
      if (existing.exists && existing.data()?.passcodeHash) return NextResponse.json({ error: 'A passcode is already set. Enter it to sign in or ask your branch to reset access.' }, { status: 409 });
      const hashed = hashPasscode(passcode);
      await secretRef.set({ studentId: studentDoc.id, branchId: studentDoc.data()?.branchId || '', passcodeSalt: hashed.salt, passcodeHash: hashed.hash, failedAttempts: 0, lockedUntilMs: 0, updatedAt: new Date().toISOString() }, { merge: true });
      await studentDoc.ref.set({ parentPasscodeSet: true, portalCredentialsUpdatedAt: new Date().toISOString() }, { merge: true });
      return NextResponse.json({ success: true });
    }

    // Step 2: validate identity details after the parent has entered the access code.
    if (body.action === 'verify-details') {
      const code = cleanCode(body.code);
      if (code.length < 8 || code.length > 80) {
        return NextResponse.json({ error: 'Enter a valid access code and check the details.' }, { status: 400 });
      }
      const studentDoc = await findStudent(db, code);
      if (!studentDoc) {
        return NextResponse.json({ error: 'The access code or student details could not be verified.' }, { status: 400 });
      }
      const student = studentDoc.data() || {};
      if (String(student.status || 'Active').toLowerCase() !== 'active') {
        return NextResponse.json({ error: 'The access code or student details could not be verified.' }, { status: 400 });
      }
      const className = await resolveClassName(db, student);
      const classMatches = identityMatches(body.className, className) ||
        identityMatches(body.className, student.classId) ||
        identityMatches(body.className, student.currentClass);
      const verified = identityMatches(body.studentName, student.name) &&
        identityMatches(body.fatherName, student.fatherName) &&
        classMatches;
      if (!verified) {
        return NextResponse.json({ error: 'The access code or student details could not be verified. Check the details or contact your school.' }, { status: 400 });
      }

      const challengeId = randomBytes(24).toString('hex');
      const now = Date.now();
      await db.collection('student_portal_challenges').doc(challengeId).set({
        studentId: studentDoc.id,
        createdAtMs: now,
        expiresAtMs: now + 5 * 60 * 1000,
        attempts: 0,
        verified: true,
      });
      return NextResponse.json({ success: true, challengeId, expiresInSeconds: 300 });
    }

    // Step 3: verify the separate parent passcode and only then create a session.
    if (body.action === 'verify-passcode') {
      const challengeId = String(body.challengeId || '');
      const passcode = String(body.passcode || '').trim().toUpperCase();
      if (!/^\d{6}$/.test(passcode) || !/^[a-f0-9]{48}$/.test(challengeId)) {
        return NextResponse.json({ error: 'Enter your 6-digit dashboard passcode.' }, { status: 400 });
      }
      const challengeRef = db.collection('student_portal_challenges').doc(challengeId);
      const challengeSnap = await challengeRef.get();
      if (!challengeSnap.exists) return NextResponse.json({ error: 'Verification expired. Start again.' }, { status: 400 });
      const challenge = challengeSnap.data() || {};
      if (challenge.verified !== true || Number(challenge.expiresAtMs || 0) < Date.now()) {
        await challengeRef.delete().catch(() => undefined);
        return NextResponse.json({ error: 'Verification expired. Start again.' }, { status: 400 });
      }
      if (Number(challenge.attempts || 0) >= 5) {
        await challengeRef.delete().catch(() => undefined);
        return NextResponse.json({ error: 'Too many attempts. Start verification again.' }, { status: 429 });
      }

      const secretRef = db.collection('student_portal_secrets').doc(String(challenge.studentId));
      const secretSnap = await secretRef.get();
      const secret = secretSnap.exists ? secretSnap.data() || {} : {};
      if (Number(secret.lockedUntilMs || 0) > Date.now()) {
        await challengeRef.delete().catch(() => undefined);
        return NextResponse.json({ error: 'Too many incorrect passcodes. Contact your school or wait 15 minutes before trying again.' }, { status: 429 });
      }
      const valid = Boolean(secret.passcodeHash && secret.passcodeSalt) &&
        passcodeMatches(passcode, String(secret.passcodeSalt || ''), String(secret.passcodeHash || ''));
      if (!valid) {
        const failedAttempts = Number(secret.failedAttempts || 0) + 1;
        await secretRef.set({
          failedAttempts,
          lockedUntilMs: failedAttempts >= 5 ? Date.now() + 15 * 60 * 1000 : 0,
        }, { merge: true });
        await challengeRef.set({ attempts: Number(challenge.attempts || 0) + 1 }, { merge: true });
        return NextResponse.json({ error: failedAttempts >= 5
          ? 'Too many incorrect passcodes. Contact your school or wait 15 minutes before trying again.'
          : 'Parent passcode is incorrect.' }, { status: failedAttempts >= 5 ? 429 : 401 });
      }
      await secretRef.set({ failedAttempts: 0, lockedUntilMs: 0 }, { merge: true });

      const studentId = String(challenge.studentId);
      const studentRef = db.collection('students').doc(studentId);
      const studentSnap = await studentRef.get();
      if (!studentSnap.exists || String(studentSnap.data()?.status || 'Active').toLowerCase() !== 'active') {
        await challengeRef.delete().catch(() => undefined);
        return NextResponse.json({ error: 'This student account is inactive.' }, { status: 403 });
      }
      const student = studentSnap.data() || {};
      const email = authEmail(studentId);
      let authUser: any;
      try {
        authUser = await adminAuth.getUserByEmail(email);
      } catch (error: unknown) {
        if ((error as { code?: string })?.code !== 'auth/user-not-found') throw error;
        authUser = await adminAuth.createUser({
          email,
          password: randomBytes(32).toString('hex'),
          displayName: student.name || student.admissionNo || 'Student',
        });
      }
      const userRef = db.collection('users').doc(authUser.uid);
      await userRef.set({
        uid: authUser.uid,
        role: 'student',
        email,
        studentId,
        studentName: student.name || '',
        admissionNo: student.admissionNo || '',
        branchId: student.branchId || '',
        branchName: student.branchName || '',
        status: 'active',
        // Parent passcode is the portal credential; do not force a separate password setup.
        studentPasswordSet: true,
        mustSetStudentPassword: false,
        parentPasscodeVerifiedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      await studentRef.set({ portalUserId: authUser.uid }, { merge: true });
      const customToken = await adminAuth.createCustomToken(authUser.uid, { role: 'student', studentId });
      await challengeRef.delete().catch(() => undefined);
      return NextResponse.json({ success: true, customToken });
    }

    // Kept for authenticated sessions that use the optional dashboard password workflow.
    if (body.action === 'set-password') {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
      if (!token) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
      const decoded = await adminAuth.verifyIdToken(token);
      const userRef = db.collection('users').doc(decoded.uid);
      const userSnap = await userRef.get();
      const profile = userSnap.exists ? userSnap.data() || {} : {};
      if (profile.role !== 'student' || !profile.studentId) {
        return NextResponse.json({ error: 'Student profile is not valid.' }, { status: 403 });
      }
      const password = body.password;
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return NextResponse.json({ error: 'Password must be 8 to 128 characters.' }, { status: 400 });
      }
      await adminAuth.updateUser(decoded.uid, { password });
      await userRef.set({ studentPasswordSet: true, mustSetStudentPassword: false, passwordUpdatedAt: new Date().toISOString() }, { merge: true });
      await db.collection('students').doc(profile.studentId).set({ portalPasswordSet: true, portalUserId: decoded.uid }, { merge: true });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unsupported student access action.' }, { status: 400 });
  } catch (error: unknown) {
    console.error('[student-access]', error);
    return NextResponse.json({ error: 'Unable to complete student portal verification. Please try again.' }, { status: 500 });
  }
}
