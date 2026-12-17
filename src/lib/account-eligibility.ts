import { getAdminAuth, getAdminDb } from './firebase-admin';

export interface AccountEligibilityResult {
  eligible: boolean;
  reason?: string;
  user?: {
    uid?: string;
    email: string;
    displayName?: string;
    role?: string;
    status?: string;
  };
}

/**
 * Verifies whether an email address is registered with an active, eligible account
 * in SGPC Ledger before dispatching 2FA OTP codes, password reset links, or other
 * sensitive communications.
 *
 * Rules:
 * 1. An account must exist either in Firebase Authentication OR in the Firestore User Directory
 *    (`users`, `teamMembers`, or `employees` collections).
 * 2. If the account is disabled in Firebase Auth, it is NOT eligible.
 * 3. If the account in Firestore is marked 'deleted', 'suspended', or 'inactive', it is NOT eligible.
 * 4. If the account does NOT exist anywhere in the system, it MUST NOT receive an OTP email.
 */
export async function checkAccountEligibilityForEmail(
  email: string,
  options?: { isDiagnosticTest?: boolean }
): Promise<AccountEligibilityResult> {
  const cleanEmail = (email || '').trim().toLowerCase();

  if (!cleanEmail || !cleanEmail.includes('@')) {
    return {
      eligible: false,
      reason: 'A valid email address is required.',
    };
  }

  // Diagnostic self-tests triggered by authorized admins in Settings may bypass registration check
  if (options?.isDiagnosticTest) {
    return {
      eligible: true,
      user: { email: cleanEmail },
    };
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();

  let authUser: any = null;
  let authChecked = false;
  let authUserNotFound = false;

  // 1. Verify against Firebase Authentication
  if (adminAuth) {
    try {
      authUser = await adminAuth.getUserByEmail(cleanEmail);
      authChecked = true;
      if (authUser?.disabled) {
        return {
          eligible: false,
          reason: 'This account has been disabled or suspended. Please contact your branch administrator.',
        };
      }
    } catch (authErr: unknown) {
      authChecked = true;
      if ((authErr as { code?: string; message?: string })?.code === 'auth/user-not-found') {
        authUserNotFound = true;
      } else {
        console.warn('[Account Eligibility Auth Check Notice]:', (authErr as { code?: string; message?: string })?.message || authErr);
      }
    }
  }

  // 2. Verify against Firestore User Directory (users, employees, teamMembers)
  let foundUserData: any = null;
  let foundEmpData: any = null;
  let foundTeamData: any = null;
  let dbChecked = false;

  if (adminDb) {
    dbChecked = true;
    try {
      // Query users collection by email or auth UID
      const userByEmailSnap = await adminDb.collection('users').where('email', '==', cleanEmail).limit(1).get();
      if (!userByEmailSnap.empty) {
        foundUserData = userByEmailSnap.docs[0].data();
      } else if (authUser?.uid) {
        const userByUidSnap = await adminDb.collection('users').doc(authUser.uid).get();
        if (userByUidSnap.exists) {
          foundUserData = userByUidSnap.data();
        }
      }
    } catch (err: unknown) {
      console.warn('[Account Eligibility Users Check Notice]:', (err instanceof Error ? err.message : String(err)) || err);
    }

    try {
      // Query employees collection by email fields
      const empQueries = [
        adminDb.collection('employees').where('userEmail', '==', cleanEmail).limit(1).get(),
        adminDb.collection('employees').where('email', '==', cleanEmail).limit(1).get(),
        adminDb.collection('employees').where('officialEmail', '==', cleanEmail).limit(1).get(),
        adminDb.collection('employees').where('personalEmail', '==', cleanEmail).limit(1).get(),
      ];
      const empSnaps = await Promise.all(empQueries);
      for (const snap of empSnaps) {
        if (!snap.empty) {
          foundEmpData = snap.docs[0].data();
          break;
        }
      }
    } catch (err: unknown) {
      console.warn('[Account Eligibility Employees Check Notice]:', (err instanceof Error ? err.message : String(err)) || err);
    }

    try {
      // Query teamMembers collection
      const tmByEmailSnap = await adminDb.collection('teamMembers').where('email', '==', cleanEmail).limit(1).get();
      if (!tmByEmailSnap.empty) {
        foundTeamData = tmByEmailSnap.docs[0].data();
      } else if (authUser?.uid) {
        const tmByUidSnap = await adminDb.collection('teamMembers').doc(authUser.uid).get();
        if (tmByUidSnap.exists) {
          foundTeamData = tmByUidSnap.data();
        }
      }
    } catch (err: unknown) {
      console.warn('[Account Eligibility Team Check Notice]:', (err instanceof Error ? err.message : String(err)) || err);
    }
  }

  // 3. Status checks on existing records
  if (foundUserData) {
    const status = String(foundUserData.status || '').toLowerCase();
    if (status === 'deleted' || status === 'suspended') {
      return {
        eligible: false,
        reason: 'This account has been deactivated or suspended.',
      };
    }
    if (status === 'inactive') {
      return {
        eligible: false,
        reason: 'This account is currently inactive.',
      };
    }
  }

  if (foundEmpData) {
    const empStatus = String(foundEmpData.status || '').toLowerCase();
    if (empStatus === 'inactive' || empStatus === 'terminated' || empStatus === 'suspended') {
      // If employee dossier is inactive and no active user doc exists, block
      if (!foundUserData || String(foundUserData.status || '').toLowerCase() === 'inactive') {
        return {
          eligible: false,
          reason: 'This staff record is currently inactive.',
        };
      }
    }
  }

  if (foundTeamData) {
    const tmStatus = String(foundTeamData.status || '').toLowerCase();
    if (tmStatus === 'inactive' || tmStatus === 'deleted' || tmStatus === 'suspended') {
      if (!foundUserData) {
        return {
          eligible: false,
          reason: 'This team member account is currently inactive.',
        };
      }
    }
  }

  // 4. Registration verification: must exist in Auth OR Firestore User Directory
  const existsInDirectory = Boolean(authUser || foundUserData || foundEmpData || foundTeamData);
  if (!existsInDirectory) {
    // If we checked Auth or DB and found no record, reject
    if (authChecked || dbChecked) {
      return {
        eligible: false,
        reason: 'No registered SGPC account is linked to this email address. Verification code was not sent.',
      };
    }
  }

  return {
    eligible: true,
    user: {
      uid: authUser?.uid || foundUserData?.uid,
      email: cleanEmail,
      displayName: foundUserData?.displayName || foundUserData?.name || foundEmpData?.name || authUser?.displayName,
      role: foundUserData?.role || foundTeamData?.role || 'user',
      status: foundUserData?.status || 'active',
    },
  };
}
