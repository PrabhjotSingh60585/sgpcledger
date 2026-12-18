import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { getAdminDb, getAdminAuth } from '@/lib/firebase-admin';
import { firebaseConfig } from '@/firebase/config';
import { dispatchRealLiveEmail, getActiveSmtpCredentialsAsync } from '@/lib/smtp';
import { isTeachingStaff } from '@/lib/permission-presets';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Simple in-memory rate limiting map for signup attempts: IP or signup code
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, limit = 10, windowMs = 60000): boolean {
  const now = Date.now();
  const record = rateLimitMap.get(key);
  if (!record || record.resetAt < now) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (record.count >= limit) {
    return false;
  }
  record.count++;
  return true;
}

function escapeEmailHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>\"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&#39;' }[char] || char));
}

function normalizeStaffCode(value: unknown): string {
  return String(value ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function signupCodeHash(code: string): string {
  return createHash('sha256').update(normalizeStaffCode(code)).digest('hex');
}

interface SignupCodeValidationResult {
  isInvalid: boolean;
  isRetired: boolean;
  isExpired: boolean;
  isConsumed: boolean;
  httpStatus: number;
  error?: string;
}

/**
 * Validates signup code against staffSignupCodeHistory and optional employee doc.
 * Accurately distinguishes between:
 * - 'active': newly generated or freshly regenerated code within validity period
 * - 'expired': code whose expiresAt has passed
 * - 'consumed': code already redeemed
 * - 'retired' / 'revoked': old code replaced by admin regeneration or account deletion
 */
async function validateSignupCodeLifecycle(
  adminDb: any,
  cleanCode: string,
  employeeData?: any
): Promise<SignupCodeValidationResult> {
  const norm = normalizeStaffCode(cleanCode);
  if (!norm) {
    return {
      isInvalid: true,
      isRetired: false,
      isExpired: false,
      isConsumed: false,
      httpStatus: 400,
      error: 'Signup code is required.',
    };
  }

  const codeHash = signupCodeHash(norm);

  // 1. Check permanent history registry
  try {
    const historyDoc = await adminDb.collection('staffSignupCodeHistory').doc(codeHash).get();
    if (historyDoc.exists) {
      const hData = historyDoc.data() || {};
      const status = String(hData.status || '').trim().toLowerCase();

      // Explicitly retired or revoked codes can NEVER be used
      if (status === 'retired' || status.includes('revoked')) {
        return {
          isInvalid: true,
          isRetired: true,
          isExpired: false,
          isConsumed: false,
          httpStatus: 410,
          error: 'This signup code has been retired and can never be reused. Request a newly generated code from an authorized administrator.',
        };
      }

      // Explicitly consumed / redeemed codes
      if (status === 'consumed' || status === 'redeemed') {
        return {
          isInvalid: true,
          isRetired: false,
          isExpired: false,
          isConsumed: true,
          httpStatus: 409,
          error: 'This signup code has already been used and cannot be reused, even if the linked account was later deleted. Contact your Branch Administrator for a new code.',
        };
      }

      // Active status: check expiry date
      if (status === 'active') {
        if (hData.expiresAt) {
          const expTime = new Date(hData.expiresAt).getTime();
          if (Number.isFinite(expTime) && Date.now() > expTime) {
            return {
              isInvalid: true,
              isRetired: false,
              isExpired: true,
              isConsumed: false,
              httpStatus: 410,
              error: 'This signup code has expired. Request a newly generated code from an authorized administrator.',
            };
          }
        }
        // It is actively valid!
      } else if (!status) {
        // Legacy entries in staffSignupCodeHistory created before status field existed were exclusively retired codes
        return {
          isInvalid: true,
          isRetired: true,
          isExpired: false,
          isConsumed: false,
          httpStatus: 410,
          error: 'This signup code has been retired and can never be reused. Request a newly generated code from an authorized administrator.',
        };
      }
    }
  } catch (err) {
    console.warn('[Staff Signup] History lookup notice:', err);
  }

  // 2. Validate against employee record if provided
  if (employeeData) {
    // If the employee doc still marks the code as consumed
    if (employeeData.signupCodeConsumed === true || employeeData.signupRedeemedAt || employeeData.signupRedeemedBy) {
      return {
        isInvalid: true,
        isRetired: false,
        isExpired: false,
        isConsumed: true,
        httpStatus: 409,
        error: 'This signup code has already been used and cannot be reused, even if the linked account was later deleted. Contact your Branch Administrator for a new code.',
      };
    }

    // Check expiration recorded on employee document
    if (employeeData.signupCodeExpiresAt) {
      const expTime = new Date(employeeData.signupCodeExpiresAt).getTime();
      if (Number.isFinite(expTime) && Date.now() > expTime) {
        return {
          isInvalid: true,
          isRetired: false,
          isExpired: true,
          isConsumed: false,
          httpStatus: 410,
          error: 'This signup code has expired. Request a newly generated code from an authorized administrator.',
        };
      }
    }
  }

  return {
    isInvalid: false,
    isRetired: false,
    isExpired: false,
    isConsumed: false,
    httpStatus: 200,
  };
}

async function findEmployeeByCodeOrId(adminDb: any, cleanCode: string) {
  const normUpper = normalizeStaffCode(cleanCode);
  const normLower = normUpper.toLowerCase();

  // Parse code prefix & sequence number (e.g. YORU03 -> prefix: YORU, sequence: 3)
  const match = normUpper.match(/^([A-Z0-9]+?)0*(\d+)$/);
  const prefixPart = match ? match[1] : '';
  const seqNum = match ? parseInt(match[2], 10) : null;
  const unpaddedCode = match ? `${prefixPart}${match[2]}` : normUpper;
  const twoDigitCode = match && seqNum !== null ? `${prefixPart}${String(seqNum).padStart(2, '0')}` : normUpper;
  const threeDigitCode = match && seqNum !== null ? `${prefixPart}${String(seqNum).padStart(3, '0')}` : normUpper;

  const candidateCodes = Array.from(new Set([
    normUpper,
    normLower,
    unpaddedCode,
    twoDigitCode,
    threeDigitCode
  ]));

  // 1. Try direct match on signupCode across candidate variations
  for (const c of candidateCodes) {
    const snap = await adminDb.collection('employees').where('signupCode', '==', c).limit(1).get();
    if (!snap.empty) return snap.docs[0];
  }

  // 2. Try employeeId match across candidate variations
  for (const c of candidateCodes) {
    const snap = await adminDb.collection('employees').where('employeeId', '==', c).limit(1).get();
    if (!snap.empty) return snap.docs[0];
  }

  // 3. Try staffId match across candidate variations
  for (const c of candidateCodes) {
    const snap = await adminDb.collection('employees').where('staffId', '==', c).limit(1).get();
    if (!snap.empty) return snap.docs[0];
  }

  // 4. Try biometricId match across candidate variations
  for (const c of candidateCodes) {
    const snap = await adminDb.collection('employees').where('biometricId', '==', c).limit(1).get();
    if (!snap.empty) return snap.docs[0];
  }

  // 5. Try document ID direct lookup
  try {
    const directDoc = await adminDb.collection('employees').doc(cleanCode.trim()).get();
    if (directDoc.exists) return directDoc;
  } catch (_) {}

  // 6. Fallback: Scan employees collection with fuzzy & sequential resolution
  try {
    const allSnap = await adminDb.collection('employees').limit(1000).get();
    if (!allSnap.empty) {
      // 6a. Exact string or candidate matches
      let matched = allSnap.docs.find((d: any) => {
        const data = d.data();
        const sc = normalizeStaffCode(data?.signupCode);
        const eid = normalizeStaffCode(data?.employeeId);
        const sid = normalizeStaffCode(data?.staffId);
        const bid = normalizeStaffCode(data?.biometricId);
        const docId = normalizeStaffCode(d.id);

        return (
          candidateCodes.some((candidate) => normalizeStaffCode(candidate) === sc) ||
          candidateCodes.some((candidate) => normalizeStaffCode(candidate) === eid) ||
          candidateCodes.some((candidate) => normalizeStaffCode(candidate) === sid) ||
          candidateCodes.some((candidate) => normalizeStaffCode(candidate) === bid) ||
          candidateCodes.some((candidate) => normalizeStaffCode(candidate) === docId)
        );
      });
      if (matched) return matched;

      // 6b. Match by branch prefix + sequence number (e.g. YORU03 matches 3rd employee in Nabha / YoRUU... branch)
      if (prefixPart && seqNum !== null) {
        // Find employees belonging to branch with matching prefix (e.g. branchId starts with prefix or Nabha)
        const branchEmployees = allSnap.docs.filter((d: any) => {
          const data = d.data();
          const bId = String(data?.branchId || '').trim().toUpperCase();
          const bName = String(data?.branchName || '').trim().toUpperCase();
          const empSignup = String(data?.signupCode || '').trim().toUpperCase();

          if (prefixPart === 'YORU' || prefixPart === 'BAS') {
            return (
              bId.includes('YORU') ||
              bId.includes('BABA') ||
              bName.includes('NABHA') ||
              bName.includes('AJAPAL') ||
              empSignup.startsWith('YORU') ||
              empSignup.startsWith('BAS')
            );
          }
          return bId.startsWith(prefixPart) || empSignup.startsWith(prefixPart);
        });

        // Check if any has matching srNo or index
        matched = branchEmployees.find((d: any, idx: number) => {
          const data = d.data();
          const sr = Number(data?.srNo || data?.serialNo || data?.order);
          if (sr === seqNum) return true;
          // Or 1-based index in the branch
          if (idx + 1 === seqNum) return true;
          return false;
        });

        if (matched) return matched;
      }
    }
  } catch (_) {}

  return null;
}

/**
 * Checks whether an employee's recorded userId actually points to a live user account.
 * If the user was deleted or never finished auth creation, this returns null so the
 * code can be redeemed or registered properly instead of permanently locking the staff member.
 */
async function checkActiveLinkedUser(adminDb: any, userId?: string | null): Promise<any | null> {
  if (!userId || !userId.trim()) return null;
  try {
    const userDoc = await adminDb.collection('users').doc(userId.trim()).get();
    if (userDoc.exists) {
      const uData = userDoc.data();
      if (uData && uData.status !== 'deleted') {
        return uData;
      }
    }
  } catch (_) {}

  try {
    const adminAuth = getAdminAuth();
    if (adminAuth) {
      const authUser = await adminAuth.getUser(userId.trim());
      if (authUser && !authUser.disabled) {
        return authUser;
      }
    }
  } catch (_) {}

  return null;
}

/**
 * GET /api/auth/staff-signup?code=BAS01
 * Verifies code existence and returns the official staff member's name and details for instant auto-fill.
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const rawCode = searchParams.get('code');
    if (!rawCode || !rawCode.trim()) {
      return NextResponse.json({ success: false, error: 'Signup code is required.' }, { status: 400 });
    }

    const cleanCode = normalizeStaffCode(rawCode);
    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });
    }

    const directCodeCheck = await validateSignupCodeLifecycle(adminDb, cleanCode);
    if (directCodeCheck.isInvalid) {
      return NextResponse.json({
        success: false,
        error: directCodeCheck.error,
        isRedeemed: directCodeCheck.isRetired || directCodeCheck.isConsumed,
        isExpired: directCodeCheck.isExpired,
      }, { status: directCodeCheck.httpStatus });
    }

    const employeeDoc = await findEmployeeByCodeOrId(adminDb, cleanCode);
    if (!employeeDoc) {
      return NextResponse.json(
        { success: false, error: `Signup code "${cleanCode}" not found in staff registry.` },
        { status: 404 }
      );
    }

    const data = employeeDoc.data();

    const canonicalCode = data.signupCode ? normalizeStaffCode(data.signupCode) : cleanCode;
    const employeeCodeCheck = await validateSignupCodeLifecycle(adminDb, canonicalCode, data);
    if (employeeCodeCheck.isInvalid) {
      return NextResponse.json({
        success: false,
        error: employeeCodeCheck.error,
        isRedeemed: employeeCodeCheck.isRetired || employeeCodeCheck.isConsumed,
        isExpired: employeeCodeCheck.isExpired,
      }, { status: employeeCodeCheck.httpStatus });
    }

    if (data.status && data.status.toLowerCase() === 'inactive') {
      return NextResponse.json(
        { success: false, error: 'This staff record is currently inactive.' },
        { status: 403 }
      );
    }

    // Verify if actually linked to an active user account
    const activeLinkedUser = await checkActiveLinkedUser(adminDb, data.userId);
    if (activeLinkedUser) {
      return NextResponse.json(
        {
          success: false,
          error: `Signup code "${cleanCode}" has already been redeemed by ${activeLinkedUser.email || 'another active account'}. Please sign in instead.`,
          isRedeemed: true,
        },
        { status: 409 }
      );
    }

    const branchIdForDisplay = String(data.branchId || '').trim();
    let resolvedBranchName = String(data.branchName || '').trim();
    if (branchIdForDisplay && (!resolvedBranchName || resolvedBranchName === branchIdForDisplay)) {
      try {
        const branchDoc = await adminDb.collection('users').doc(branchIdForDisplay).get();
        const branchProfile = branchDoc.exists ? branchDoc.data() || {} : {};
        resolvedBranchName = String(branchProfile.displayName || branchProfile.branchName || branchProfile.name || branchProfile.schoolName || '').trim();
      } catch (branchLookupError) {
        console.warn('[Staff Signup] Could not resolve branch display name:', branchLookupError);
      }
    }
    if (!resolvedBranchName || resolvedBranchName === branchIdForDisplay) resolvedBranchName = String(data.branchCode || 'Assigned Branch').trim();

    return NextResponse.json({
      success: true,
      code: data.signupCode || cleanCode,
      name: data.name || '',
      officialName: data.name || '',
      designation: data.designation || 'Staff',
      branchId: data.branchId || '',
      branchName: resolvedBranchName,
      branchCode: data.branchCode || '',
      email: data.userEmail || data.personalEmail || data.officialEmail || '',
      phone: data.phoneNumber || data.phone || data.mobileNumber || '',
      staffId: data.staffId || data.employeeId || data.empCode || '',
      employeeId: data.employeeId || data.empCode || '',
      employeeDocId: employeeDoc.id,
      biometricId: data.biometricId || '',
      groupId: data.groupId || '',
      groupName: data.groupName || '',
      contractType: data.contractType || '',
      photoUrl: data.photoUrl || '',
      fatherOrHusbandName: data.fatherOrHusbandName || '',
      dateOfBirth: data.dateOfBirth || '',
      appointmentDate: data.appointmentDate || '',
    });
  } catch (err: unknown) {
    console.error('[Staff Signup Verification API Error]:', err);
    return NextResponse.json(
      { success: false, error: 'Staff verification service failed. Please retry shortly.' },
      { status: 500 },
      );
  }
}

/**
 * POST /api/auth/staff-signup
 * Body: { signupCode: string, email: string, password: string, name?: string, phone?: string }
 *
 * Atomically validates and redeems a branch-prefix signup code (e.g., BAS01),
 * links the created user directly with the existing Employee Dossier record,
 * assigns correct branch and permissions, marks the code redeemed, and returns user info.
 */
export async function POST(req: Request) {
  try {
    const ip = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'unknown-ip';
    if (!checkRateLimit(`signup-ip:${ip}`, 15, 60000)) {
      return NextResponse.json(
        { success: false, error: 'Too many signup attempts. Please wait a minute and try again.' },
        { status: 429 }
      );
    }

    let body: any = {};
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ success: false, error: 'Invalid JSON request payload.' }, { status: 400 });
    }

    const { signupCode, email, password, name, phone } = body;

    if (!signupCode || typeof signupCode !== 'string' || !signupCode.trim()) {
      return NextResponse.json(
        { success: false, error: 'Staff Signup Code is required (e.g. BAS01).' },
        { status: 400 }
      );
    }

    if (!email || !email.includes('@')) {
      return NextResponse.json(
        { success: false, error: 'A valid email address is required.' },
        { status: 400 }
      );
    }

    if (!password || password.length < 6) {
      return NextResponse.json(
        { success: false, error: 'Password must be at least 6 characters long.' },
        { status: 400 }
      );
    }

    const cleanCode = normalizeStaffCode(signupCode);
    const cleanEmail = email.trim().toLowerCase();

    if (!checkRateLimit(`signup-code:${cleanCode}`, 5, 60000)) {
      return NextResponse.json(
        { success: false, error: 'Too many attempts with this signup code. Please try again later.' },
        { status: 429 }
      );
    }

    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json(
        { success: false, error: 'Database service is currently initializing. Please try again.' },
        { status: 503 }
      );
    }

    const directCheck = await validateSignupCodeLifecycle(adminDb, cleanCode);
    if (directCheck.isInvalid) {
      return NextResponse.json({
        success: false,
        error: directCheck.error,
        isExpired: directCheck.isExpired,
      }, { status: directCheck.httpStatus });
    }

    // 1. Find employee by signupCode or Staff ID
    const employeeDoc = await findEmployeeByCodeOrId(adminDb, cleanCode);
    if (!employeeDoc) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid signup code "${cleanCode}". Please verify your code with your Branch Manager or HR Desk.`,
        },
        { status: 404 }
      );
    }

    const employeeData = employeeDoc.data();
    const employeeId = employeeDoc.id;

    const canonicalCode = employeeData.signupCode ? normalizeStaffCode(employeeData.signupCode) : cleanCode;
    const empCheck = await validateSignupCodeLifecycle(adminDb, canonicalCode, employeeData);
    if (empCheck.isInvalid) {
      return NextResponse.json({
        success: false,
        error: empCheck.error,
        isExpired: empCheck.isExpired,
      }, { status: empCheck.httpStatus });
    }

    // Check status
    if (employeeData.status && employeeData.status.toLowerCase() === 'inactive') {
      return NextResponse.json(
        { success: false, error: 'This staff record is currently inactive. Contact your Branch Administrator.' },
        { status: 403 }
      );
    }

    // Check if already redeemed by an ACTIVE user account (different email)
    const activeLinkedUser = await checkActiveLinkedUser(adminDb, employeeData.userId);
    if (activeLinkedUser && activeLinkedUser.email?.toLowerCase() !== cleanEmail.toLowerCase()) {
      return NextResponse.json(
        {
          success: false,
          error: `Signup code "${cleanCode}" has already been redeemed and linked to account ${activeLinkedUser.email || employeeData.userId}. Please sign in instead.`,
        },
        { status: 409 }
      );
    }

    // 2. Create the Firebase Auth account
    let finalUid = '';
    const cleanName = (name || employeeData.name || cleanEmail.split('@')[0]).trim();
    const cleanPhone = (phone || employeeData.phoneNumber || employeeData.phone || '').trim();

    try {
      const adminAuth = getAdminAuth();
      if (adminAuth) {
        try {
          const userRecord = await adminAuth.createUser({
            email: cleanEmail,
            password: password,
            displayName: cleanName,
            phoneNumber: cleanPhone ? (cleanPhone.startsWith('+') ? cleanPhone : `+91${cleanPhone.replace(/^0+/, '')}`) : undefined,
          });
          finalUid = userRecord.uid;
        } catch (createErr: unknown) {
          if ((createErr as { code?: string; message?: string })?.code === 'auth/email-already-exists' || (createErr as { code?: string; message?: string })?.message?.includes('email-already-in-use')) {
            // Check if this Auth user has NO profile or is linked to this exact employee
            const existingUser = await adminAuth.getUserByEmail(cleanEmail);
            const userDocSnap = await adminDb.collection('users').doc(existingUser.uid).get();
            const existingProfile = userDocSnap.exists ? userDocSnap.data() : null;

            // If user has no Firestore profile, or was previously tied to this employee record
            if (!existingProfile || !existingProfile.branchId || employeeData.userId === existingUser.uid) {
              // Update password & displayName to match current signup attempt
              await adminAuth.updateUser(existingUser.uid, {
                password: password,
                displayName: cleanName,
              });
              finalUid = existingUser.uid;
            } else {
              return NextResponse.json(
                {
                  success: false,
                  error: 'An account with this email address already exists. Please sign in instead.',
                },
                { status: 409 }
              );
            }
          } else {
            throw createErr;
          }
        }
      }
    } catch (authErr: unknown) {
      console.warn('[Staff Signup Admin Auth Notice, trying REST API]:', (authErr instanceof Error ? authErr.message : String(authErr)));
    }

    // REST API fallback
    if (!finalUid) {
      const apiKey = firebaseConfig.apiKey;
      const signUpUrl = `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`;
      const signUpRes = await fetch(signUpUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          password: password,
          displayName: cleanName,
          returnSecureToken: true,
        }),
      });

      const signUpData = await signUpRes.json();
      if (signUpRes.ok && signUpData.localId) {
        finalUid = signUpData.localId;
      } else if (signUpData?.error?.message === 'EMAIL_EXISTS') {
        return NextResponse.json(
          {
            success: false,
            error: 'An account with this email address already exists. Please sign in instead.',
          },
          { status: 409 }
        );
      } else {
        return NextResponse.json(
          {
            success: false,
            error: signUpData?.error?.message || 'Could not create authentication credentials.',
          },
          { status: 500 }
        );
      }
    }

    // 3. Perform atomic transaction to redeem code and link accounts
    const nowIso = new Date().toISOString();
    const branchId = employeeData.branchId || '';
    const branchCode = employeeData.branchCode || cleanCode.replace(/\d+$/, '');
    const canonicalStaffId = employeeData.employeeId || employeeData.staffId || cleanCode;

    await adminDb.runTransaction(async (transaction) => {
      const empRef = adminDb.collection('employees').doc(employeeId);
      const userRef = adminDb.collection('users').doc(finalUid);
      const teamRef = adminDb.collection('teamMembers').doc(finalUid);

      const latestEmpSnap = await transaction.get(empRef);
      if (!latestEmpSnap.exists) {
        throw new Error('Staff record no longer exists.');
      }
      const latestEmp = latestEmpSnap.data()!;
      // Allow re-linking if the code was linked to this same user/UID or if previous transaction aborted
      const isSameUser = latestEmp.userId === finalUid || latestEmp.userEmail?.toLowerCase() === cleanEmail.toLowerCase();
      if (!isSameUser) {
        if (latestEmp.signupCodeConsumed === true || latestEmp.signupRedeemedAt || latestEmp.signupRedeemedBy) {
          throw new Error('This signup code has already been redeemed and cannot be reused. Contact your Branch Administrator for a new code.');
        }
        if (latestEmp.userId) {
          const activeOwner = await checkActiveLinkedUser(adminDb, latestEmp.userId);
          if (activeOwner) {
            throw new Error('Signup code was just redeemed by another active user session.');
          }
        }
      }

      // Mark employee redeemed
      transaction.update(empRef, {
        userId: finalUid,
        userEmail: cleanEmail,
        hasUserAccount: true,
        signupStatus: 'Registered',
        signupCodeConsumed: true,
        signupRedeemedAt: nowIso,
        signupRedeemedBy: finalUid,
        verificationStatus: 'verified',
        onboardedAt: nowIso,
      });

      // Atomically mark signup code consumed in permanent history
      const histRef = adminDb.collection('staffSignupCodeHistory').doc(signupCodeHash(canonicalCode));
      transaction.set(histRef, {
        codeHash: signupCodeHash(canonicalCode),
        employeeId,
        staffId: canonicalStaffId,
        branchId,
        status: 'consumed',
        redeemedAt: nowIso,
        redeemedBy: finalUid,
        userEmail: cleanEmail,
      }, { merge: true });

      if (cleanCode && cleanCode !== canonicalCode) {
        const inputHistRef = adminDb.collection('staffSignupCodeHistory').doc(signupCodeHash(cleanCode));
        transaction.set(inputHistRef, {
          codeHash: signupCodeHash(cleanCode),
          employeeId,
          staffId: canonicalStaffId,
          branchId,
          status: 'consumed',
          redeemedAt: nowIso,
          redeemedBy: finalUid,
          userEmail: cleanEmail,
        }, { merge: true });
      }

      // Every signup-code staff account receives a safe self-service baseline.
      // Existing explicit dossier assignments are merged last, so branch-authorized
      // false values can still revoke a default. These are not payroll/admin rights.
      const defaultStaffDuties: Record<string, boolean> = {
        canAccessDashboard: true,
        canAccessHelp: true,
        canAccessSettings: true,
        canViewLeaveHistory: true,
        canRequestStaffProfileUpdates: true,
      };
      const staffDesignation = String(latestEmp.designation || employeeData.designation || '').trim();
      if (isTeachingStaff(staffDesignation)) {
        Object.assign(defaultStaffDuties, {
          canManageTimetable: true,
          canManageDigitalDiary: true,
          canManageStudentAttendance: true,
          canManageAcademicPlanner: true,
          canManageELearning: true,
          canCreateBatchModules: true,
          canManageStudentRanking: true,
          canIssueIdCards: true,
          canIssueBusPasses: true,
          canIssueCertificates: true,
        });
      }
      const inheritedAssignedDuties = {
        ...defaultStaffDuties,
        ...(employeeData.assignedDuties || {}),
        ...(latestEmp.assignedDuties || {}),
      };
      const inheritedPresetId = latestEmp.assignedPresetId || employeeData.assignedPresetId || 'general_staff';
      const inheritedGranular = latestEmp.granularPermissions || employeeData.granularPermissions || null;

      // Create / update user document
      transaction.set(userRef, {
        uid: finalUid,
        email: cleanEmail,
        name: cleanName,
        displayName: cleanName,
        role: 'user',
        status: 'active',
        twoFactorEnabled: true,
        branchId,
        branchCode,
        employeeId: canonicalStaffId,
        linkedEmployeeDocId: employeeId,
        signupCode: cleanCode,
        designation: employeeData.designation || 'Staff Member',
        staffCategory: employeeData.staffCategory || employeeData.facultyType || (isTeachingStaff(employeeData.designation) ? 'Academic Faculty' : (employeeData.groupName || 'General Staff')),
        phone: cleanPhone || '',
        phoneNumber: cleanPhone || '',
        verificationStatus: 'verified',
        verificationRemarks: `Registered via Staff Signup Code (${cleanCode}) linked to ${employeeData.name || 'Dossier'}`,
        assignedDuties: inheritedAssignedDuties,
        assignedPresetId: inheritedPresetId,
        ...(inheritedGranular ? { granularPermissions: inheritedGranular } : {}),
        // Auto-mapped dossier fields
        ...(employeeData.biometricId ? { biometricId: employeeData.biometricId } : {}),
        ...(employeeData.groupId ? { groupId: employeeData.groupId } : {}),
        ...(employeeData.groupName ? { groupName: employeeData.groupName } : {}),
        ...(employeeData.contractType ? { contractType: employeeData.contractType } : {}),
        ...(employeeData.photoUrl ? { photoUrl: employeeData.photoUrl } : {}),
        ...(employeeData.fatherOrHusbandName ? { fatherOrHusbandName: employeeData.fatherOrHusbandName } : {}),
        ...(employeeData.dateOfBirth ? { dateOfBirth: employeeData.dateOfBirth } : {}),
        ...(employeeData.appointmentDate ? { appointmentDate: employeeData.appointmentDate } : {}),
        createdAt: nowIso,
        updatedAt: nowIso,
      }, { merge: true });

      // Create / update teamMembers document
      const teamMemberPayload = {
        id: finalUid,
        name: cleanName,
        email: cleanEmail,
        role: employeeData.designation || 'Staff',
        staffCategory: employeeData.staffCategory || employeeData.facultyType || (isTeachingStaff(employeeData.designation) ? 'Academic Faculty' : (employeeData.groupName || 'General Staff')),
        branchId,
        branchCode,
        employeeId: canonicalStaffId,
        linkedEmployeeDocId: employeeId,
        signupCode: cleanCode,
        status: 'active',
        assignedDuties: inheritedAssignedDuties,
        assignedPresetId: inheritedPresetId,
        ...(inheritedGranular ? { granularPermissions: inheritedGranular } : {}),
        // Auto-mapped dossier fields
        ...(employeeData.biometricId ? { biometricId: employeeData.biometricId } : {}),
        ...(employeeData.groupId ? { groupId: employeeData.groupId } : {}),
        ...(employeeData.contractType ? { contractType: employeeData.contractType } : {}),
        createdAt: nowIso,
      };

      transaction.set(teamRef, teamMemberPayload, { merge: true });

      // Also write directly to the branch's team_members subcollection (users/{branchId}/team_members/{finalUid})
      // This guarantees the user appears in the Branch user list queried by data-context & /api/auth/branch-team-members
      // Write membership only to the branch roots recorded on the employee dossier.
      // A hard-coded branch UID here leaked staff membership across unrelated branches.
      const branchRootsToWrite = Array.from(new Set([
        branchId,
        employeeData.branchId,
      ].filter((value): value is string => typeof value === 'string' && Boolean(value.trim()))));

      for (const bRoot of branchRootsToWrite) {
        const branchSubMemberRef = adminDb.collection('users').doc(bRoot).collection('team_members').doc(finalUid);
        transaction.set(branchSubMemberRef, teamMemberPayload, { merge: true });
      }
    });

    // 4. Record Audit Log
    void adminDb.collection('audit_logs').add({
      userId: finalUid,
      userEmail: cleanEmail,
      role: 'user',
      branchId: branchId || null,
      action: 'USER_CREATED',
      resource: 'staff_signup_code',
      resourceId: cleanCode,
      success: true,
      details: {
        staffName: employeeData.name,
        employeeId,
        signupCode: cleanCode,
        method: 'branch_prefix_signup_code',
      },
      timestamp: new Date(),
    }).catch(() => {});

    // Send a branch-branded welcome email only after account creation and dossier linking succeed.
    let welcomeEmail: { sent: boolean; error?: string } = { sent: false };
    try {
      const smtp = await getActiveSmtpCredentialsAsync();
      const branchIdForDisplay = String(employeeData.branchId || '').trim();
      let branchName = String(employeeData.branchName || '').trim();
      if (branchIdForDisplay && (!branchName || branchName === branchIdForDisplay)) {
        try {
          const branchDoc = await adminDb.collection('users').doc(branchIdForDisplay).get();
          const branchProfile = branchDoc.exists ? branchDoc.data() || {} : {};
          branchName = String(branchProfile.displayName || branchProfile.branchName || branchProfile.name || branchProfile.schoolName || '').trim();
        } catch (branchLookupError) {
          console.warn('[Staff Signup] Could not resolve branch name for welcome email:', branchLookupError);
        }
      }
      if (!branchName || branchName === branchIdForDisplay) branchName = String(employeeData.branchCode || 'Your SGPC Branch').trim();
      const safeName = escapeEmailHtml(cleanName);
      const safeBranch = escapeEmailHtml(branchName);
      const senderEmail = smtp.user || smtp.fromEmail || 'babaajapalsingh@gmail.com';
      const welcomeResult = await dispatchRealLiveEmail({
        toEmail: cleanEmail,
        subject: `Welcome to SGPC Ledger — ${branchName}`,
        fromName: `${branchName} — SGPC Ledger`,
        fromEmail: senderEmail,
        html: `<div style=\"font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172033;border:1px solid #dbe4f0;border-radius:16px;overflow:hidden\"><div style=\"background:#0b2545;color:white;padding:24px\"><h1 style=\"margin:0;font-size:24px\">Welcome to SGPC Ledger</h1><p style=\"margin:8px 0 0;color:#dbeafe\">${safeBranch}</p></div><div style=\"padding:24px;line-height:1.65\"><p>Dear ${safeName},</p><p>Your staff account has been created successfully and linked to the staff record for <strong>${safeBranch}</strong>.</p><p>You can now sign in using your registered email address and the password you created during signup. For your security, two-factor verification is enabled and a one-time code will be sent to your email when required.</p><p>If you need help accessing your account, please contact your Branch Administrator.</p><p style=\"margin-top:28px\">Regards,<br><strong>${safeBranch} Administration</strong><br>SGPC Ledger</p></div></div>`,
        text: `Welcome to SGPC Ledger, ${cleanName}. Your staff account has been created successfully and linked to ${branchName}. Sign in using your registered email and the password you created. Two-factor verification is enabled. For assistance, contact ${branchName} Administration.`,
      });
      welcomeEmail = welcomeResult.isLiveEmailSent ? { sent: true } : { sent: false, error: welcomeResult.error || 'SMTP delivery was not confirmed.' };
    } catch (mailError: unknown) {
      console.error('[Staff Signup Welcome Email Error]:', mailError);
      welcomeEmail = { sent: false, error: (mailError instanceof Error ? mailError.message : String(mailError)) || 'Welcome email could not be sent.' };
    }

    return NextResponse.json({
      success: true,
      emailDispatch: welcomeEmail,
      message: `Welcome, ${cleanName}! Your staff account has been registered and linked to your staff dossier.${welcomeEmail.sent ? ' A welcome email has been sent.' : ' Account creation succeeded, but the welcome email could not be confirmed; please check SMTP configuration.'}`,
      staff: {
        name: employeeData.name,
        designation: employeeData.designation,
        branchId,
        branchCode,
        signupCode: cleanCode,
        employeeId,
        employeeDocId: employeeId,
        staffId: employeeData.staffId || employeeData.employeeId || '',
        biometricId: employeeData.biometricId || '',
        groupId: employeeData.groupId || '',
        groupName: employeeData.groupName || '',
        contractType: employeeData.contractType || '',
        photoUrl: employeeData.photoUrl || '',
      },
    });
  } catch (error: unknown) {
    console.error('[Staff Signup Code API Error]:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'An error occurred during staff signup.' },
      { status: 500 }
    );
  }
}
