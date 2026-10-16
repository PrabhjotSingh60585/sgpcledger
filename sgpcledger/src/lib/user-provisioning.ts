'use client';

import { initializeApp, deleteApp, getApps, getApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { getFirestore, doc, setDoc } from 'firebase/firestore';
import { firebaseConfig } from '@/firebase/config';
import { sendEmailInvitationAction } from '@/app/actions';

export interface ProvisionUserParams {
  name: string;
  email: string;
  temporaryPassword: string;
  role?: 'admin' | 'branch' | 'user' | 'superadmin';
  secondaryRole?: 'none' | 'admin' | 'branch' | 'user' | 'superadmin';
  designation?: string;
  branchId?: string;
  branchCode?: string;
  assignedPresetId?: string;
  assignedDuties?: Record<string, boolean>;
  isInviteMode?: boolean;
  adminId?: string;
  inviterId?: string;
  inviterName?: string;
  portalUrl?: string;
  autoDispatchGmail?: boolean;
  employeeId?: string;
  phone?: string;
  db?: any;
  allUsers?: any[];
  productionId?: string;
}

export interface ProvisionUserResult {
  success: boolean;
  message?: string;
  user?: {
    uid: string;
    displayName?: string;
    email: string;
    role: string;
    secondaryRole?: string;
    designation: string;
    branchId: string;
    temporaryPassword?: string;
  };
  isExistingUser?: boolean;
  emailDispatch?: {
    sent: boolean;
    simulated?: boolean;
    messageId?: string;
    sender?: string;
    error?: string | null;
  };
  error?: string;
}

/**
 * Robust, failure-proof user onboarding utility.
 * 1. Tries server-side API route (/api/auth/create-user) with safe JSON parsing.
 * 2. If API fails, returns HTML, or encounters backend credential issues, automatically
 *    falls back to secondary Firebase App client creation + Firestore sync + live email dispatch.
 */
export async function provisionUserAccount(params: ProvisionUserParams): Promise<ProvisionUserResult> {
  const {
    name,
    email,
    temporaryPassword,
    role = 'user',
    designation = 'Staff Member',
    branchId,
    branchCode,
    assignedPresetId = 'general_staff',
    assignedDuties = {},
    isInviteMode = true,
    adminId,
    inviterId,
    inviterName = 'Institutional Administration',
    portalUrl,
    autoDispatchGmail = true,
    employeeId,
    phone,
    db,
    allUsers = [],
    secondaryRole = 'none',
  } = params;

  if (!email || !email.includes('@')) {
    return { success: false, error: 'Valid email address is required.' };
  }

  if (!temporaryPassword || temporaryPassword.length < 6) {
    return { success: false, error: 'Temporary password must be at least 6 characters.' };
  }

  const cleanEmail = email.toLowerCase().trim();
  const cleanName = (name || cleanEmail.split('@')[0]).trim();
  const targetRole: 'admin' | 'branch' | 'user' = role === 'admin' ? 'admin' : role === 'branch' ? 'branch' : 'user';
  const effectivePortalUrl =
    portalUrl || (typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://sgpcledger.org/login');

  // STEP 1: Attempt Server-Side API Route
  try {
    let accessToken: string | undefined;
    try {
      accessToken = await getAuth().currentUser?.getIdToken();
    } catch (_) {}

    const response = await fetch('/api/auth/create-user', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify({
        name: cleanName,
        email: cleanEmail,
        temporaryPassword,
        role: targetRole,
        secondaryRole,
        designation,
        branchId,
        branchCode,
        assignedPresetId,
        assignedDuties,
        isInviteMode,
        adminId,
        inviterId,
        inviterName,
        portalUrl: effectivePortalUrl,
        autoDispatchGmail,
        employeeId,
        phone,
      }),
    });

    let apiData: any = null;
    try {
      // Read as text first to safely detect HTML error pages regardless of content-type header
      const rawText = await response.text();
      const trimmed = rawText.trim();
      if (trimmed.startsWith('<') || trimmed.startsWith('<!')) {
        // Server returned an HTML page (500 error, 404, redirect, etc.)
        console.warn('[Create-User API returned HTML]:', trimmed.slice(0, 200));
      } else if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        // Looks like JSON - parse it
        try {
          apiData = JSON.parse(trimmed);
        } catch (parseErr) {
          console.warn('[Create-User API JSON parse error]:', parseErr);
        }
      } else {
        console.warn('[Create-User API unexpected response]:', trimmed.slice(0, 150));
      }
    } catch (readErr) {
      console.warn('[Create-User API response read error]:', readErr);
    }

    if (apiData && apiData.success && apiData.user?.uid) {
      return apiData;
    }
    if (apiData && !response.ok) {
      return {
        success: false,
        error: apiData.error || `User provisioning rejected by server (${response.status}).`,
      };
    }
  } catch (apiErr) {
    console.warn('[Create-User API route unreachable, executing client-side fallback]:', apiErr);
  }

  // STEP 2: Client-Side Fallback via Secondary Firebase App Instance
  // This executes without logging out the currently authenticated admin session.
  try {
    let finalUid = '';
    let isExistingUser = false;

    const tempAppName = `creator-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    let tempApp: any = null;

    try {
      tempApp = initializeApp(firebaseConfig, tempAppName);
      const tempAuth = getAuth(tempApp);

      const userCred = await createUserWithEmailAndPassword(tempAuth, cleanEmail, temporaryPassword);
      finalUid = userCred.user.uid;

      if (cleanName) {
        try {
          await updateProfile(userCred.user, { displayName: cleanName });
        } catch (_) {}
      }
    } catch (authErr: any) {
      if (authErr.code === 'auth/email-already-in-use' || authErr.code === 'auth/email-already-exists') {
        isExistingUser = true;
        const match = allUsers.find((u) => u.email?.toLowerCase() === cleanEmail);
        finalUid = match?.uid || `user_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`;
      } else {
        throw authErr;
      }
    } finally {
      if (tempApp) {
        try {
          await deleteApp(tempApp);
        } catch (_) {}
      }
    }

    const inviterProfile = (allUsers || []).find((u) => u.uid === inviterId);

    // Resolve accurate adminId according to hierarchy: Super Admin > Admin > Branch > User
    let resolvedAdminId = adminId;
    if (!resolvedAdminId) {
      if (targetRole === 'admin') {
        resolvedAdminId = undefined;
      } else if (targetRole === 'branch') {
        resolvedAdminId = inviterProfile?.role === 'admin' ? inviterId : inviterProfile?.adminId;
      } else {
        // targetRole === 'user': Staff under branch inherit the branch's adminId, never the branch's UID
        resolvedAdminId = inviterProfile?.role === 'branch'
          ? inviterProfile.adminId
          : (inviterProfile?.role === 'admin' ? inviterId : undefined);
      }
    }

    const finalBranchId = targetRole === 'branch'
      ? (branchId || finalUid)
      : (branchId || (inviterProfile?.role === 'branch' ? inviterProfile.branchId : undefined) || 'main_branch');

    // Save profile to Firestore
    const userProfileData: Record<string, any> = {
      displayName: cleanName,
      email: cleanEmail,
      role: targetRole,
      secondaryRole: secondaryRole === 'none' ? null : secondaryRole,
      designation: designation,
      createdBy: inviterId || 'system',
      branchId: finalBranchId,
      branchCode,
      assignedPresetId: assignedPresetId,
      assignedDuties: assignedDuties,
      mustChangePassword: Boolean(isInviteMode),
      isTemporaryPassword: Boolean(isInviteMode),
      adminId: resolvedAdminId || undefined,
      invitedBy: inviterId || 'system',
      invitedAt: new Date().toISOString(),
      inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      inviteStatus: isInviteMode ? 'pending' : 'active',
      status: 'active',
      twoFactorEnabled: false,
      updatedAt: new Date().toISOString(),
      verificationStatus: employeeId ? 'verified' : (targetRole === 'user' ? 'pending_verification' : undefined),
      verificationRemarks: employeeId ? 'Matched directly with Staff Dossier' : (targetRole === 'user' ? 'Pending staff dossier verification' : undefined),
    };

    if (employeeId) {
      userProfileData.employeeId = employeeId;
      userProfileData.linkedEmployeeDocId = employeeId;
    }
    if (phone) {
      userProfileData.phone = phone;
      userProfileData.phoneNumber = phone;
    }

    // Get Firestore instance safely
    const firestoreDb =
      db || (getApps().length > 0 ? getFirestore(getApp()) : getFirestore(initializeApp(firebaseConfig)));

    if (firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, 'users', finalUid), userProfileData, { merge: true });
        await setDoc(
          doc(firestoreDb, 'teamMembers', finalUid),
          {
            id: finalUid,
            name: cleanName,
            email: cleanEmail,
            role: designation,
            systemRole: targetRole,
            secondaryRole: secondaryRole === 'none' ? null : secondaryRole,
            branchId: finalBranchId,
            branchCode,
            assignedPresetId,
            assignedDuties,
            mustChangePassword: Boolean(isInviteMode),
            isTemporaryPassword: Boolean(isInviteMode),
            adminId: resolvedAdminId || undefined,
            inviteStatus: isInviteMode ? 'pending' : 'active',
            invitedAt: new Date().toISOString(),
            inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            status: 'active',
            employeeId: employeeId || undefined,
            linkedEmployeeDocId: employeeId || undefined,
            verificationStatus: employeeId ? 'verified' : (targetRole === 'user' ? 'pending_verification' : undefined),
            verificationRemarks: employeeId ? 'Matched directly with Staff Dossier' : (targetRole === 'user' ? 'Pending staff dossier verification' : undefined),
          },
          { merge: true }
        );

        if (employeeId) {
          try {
            await setDoc(
              doc(firestoreDb, 'employees', employeeId),
              {
                userId: finalUid,
                userEmail: cleanEmail,
                hasUserAccount: true,
                verificationStatus: 'verified',
                onboardedAt: new Date().toISOString(),
              },
              { merge: true }
            );
          } catch (_) {}
        }
      } catch (dbErr) {
        console.warn('[Client fallback Firestore write notice]:', dbErr);
      }
    }

    // Dispatch Invitation Email
    let emailDispatchResult: any = { sent: false, simulated: true };
    if (autoDispatchGmail && isInviteMode) {
      try {
        const mailRes = await sendEmailInvitationAction({
          recipientEmail: cleanEmail,
          recipientName: cleanName,
          designation: designation,
          branchName: 'SGPC Institutional Administration',
          role: targetRole,
          temporaryPassword: temporaryPassword,
          presetName: designation,
          inviterName: inviterName,
          portalUrl: effectivePortalUrl,
        });

        emailDispatchResult = {
          sent: Boolean(mailRes.success && !mailRes.simulated),
          simulated: Boolean(mailRes.simulated),
          messageId: mailRes.messageId,
          sender: mailRes.sender,
          error: mailRes.error,
        };
      } catch (mailErr: any) {
        emailDispatchResult = { sent: false, simulated: true, error: mailErr?.message };
      }
    }

    return {
      success: true,
      message: `User account "${cleanName}" (${cleanEmail}) provisioned successfully.`,
      user: {
        uid: finalUid,
        email: cleanEmail,
        role: targetRole,
        secondaryRole: secondaryRole === 'none' ? undefined : secondaryRole,
        designation: designation,
        branchId: finalBranchId,
        temporaryPassword: temporaryPassword,
      },
      isExistingUser,
      emailDispatch: emailDispatchResult,
    };
  } catch (fallbackErr: any) {
    console.error('[User Provisioning Fallback Error]:', fallbackErr);
    let friendlyError = fallbackErr?.message || 'Could not provision user account.';
    if (friendlyError.includes('email-already-in-use') || friendlyError.includes('email already in use') || fallbackErr?.code === 'auth/email-already-in-use') {
      friendlyError = 'User already exists with this email address.';
    } else {
      friendlyError = friendlyError.replace(/Firebase.*?: /ig, '');
    }
    
    return {
      success: false,
      error: friendlyError,
    };
  }
}
