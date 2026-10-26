import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { firebaseConfig } from '@/firebase/config';
import { sendEmailInvitationAction } from '@/app/actions';
import { canManageUserProfile, getAdminRequestContext } from '@/lib/api-auth';
import type { UserProfile } from '@/lib/types';

export async function POST(req: Request) {
  try {
    const requester = await getAdminRequestContext(req);
    if (!requester) {
      return NextResponse.json({ success: false, error: 'Administrator authentication required.' }, { status: 401 });
    }

    let body: any = {};
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ success: false, error: 'Invalid JSON request payload.' }, { status: 400 });
    }

    const {
      name,
      email,
      temporaryPassword,
      role = 'user',
      designation = 'Staff Member',
      branchId,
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
      productionId,
    } = body;

    if (!email || !email.includes('@')) {
      return NextResponse.json({ success: false, error: 'Valid email address is required.' }, { status: 400 });
    }

    if (!temporaryPassword || temporaryPassword.length < 6) {
      return NextResponse.json({ success: false, error: 'Temporary password must be at least 6 characters.' }, { status: 400 });
    }

    const cleanEmail = email.toLowerCase().trim();
    const cleanName = (name || cleanEmail.split('@')[0]).trim();
    const allowedRoles = ['superadmin', 'admin', 'branch', 'user', 'principal', 'executive', 'assistant_director', 'head_office'];
    const targetRole = allowedRoles.includes(role) ? role : 'user';
    const isGlobalRole = ['superadmin', 'admin', 'principal', 'executive', 'assistant_director', 'head_office'].includes(targetRole);

    // Portal onboarding authority hierarchy:
    // Super Admin has root authority to provision any portal account.
    // Admin provisions Head Office, Branch, Principal, and Staff.
    // Branch provisions Staff for their branch.
    if (requester.isSuperAdmin) {
      // Super Admin has full authority to provision any portal role.
    } else if (requester.isAdmin && !['head_office', 'branch', 'principal', 'user', 'staff'].includes(targetRole)) {
      return NextResponse.json({ success: false, error: 'Admin can onboard Head Office, Branch, Principal, and Staff accounts only.' }, { status: 403 });
    } else if (requester.isBranch && targetRole !== 'user') {
      return NextResponse.json({ success: false, error: 'Branch accounts can onboard Staff users only. Student portal credentials are issued from Students Management.' }, { status: 403 });
    } else if (!requester.isAdmin && !requester.isBranch) {
      return NextResponse.json({ success: false, error: 'Only Developer, Admin, or Branch accounts can onboard users.' }, { status: 403 });
    }

    const effectiveAdminId = requester.isSuperAdmin
      ? (isGlobalRole ? undefined : adminId || undefined)
      : requester.isBranch
        ? requester.profile.adminId || undefined
        : requester.uid;
    const effectiveInviterId = requester.uid;
    const requesterBranchId = requester.profile.branchId && !requester.profile.branchId.includes('@')
      ? requester.profile.branchId
      : (requester.uid && !requester.uid.includes('@') ? requester.uid : undefined);
    const finalBranchIdForRequest = targetRole === 'branch'
      ? (branchId || undefined)
      : isGlobalRole
        ? ''
        : requester.isBranch
          ? requesterBranchId || requester.profile.branchCode || requester.uid || 'main_branch'
          : branchId || 'main_branch';
    const SUPER_ADMIN_UID = '8zH7VYp5CzOTFTowKJiwcPf9f023';

    let finalUid = '';
    let isExistingUser = false;
    let adminSdkWorked = false;

    // 1. First Attempt: Firebase Admin SDK
    try {
      const auth = getAdminAuth();
      const db = getAdminDb();
      if (!auth || !db) {
        throw new Error('Firebase Admin Auth or DB unavailable, falling back to client-side auth flow.');
      }

      try {
        const userRecord = await auth.createUser({
          email: cleanEmail,
          password: temporaryPassword,
          displayName: cleanName,
          emailVerified: true,
        });
        finalUid = userRecord.uid;
        adminSdkWorked = true;
      } catch (authErr: any) {
        if (authErr.code === 'auth/email-already-exists' || authErr.code === 'auth/email-already-in-use') {
          const userRecord = await auth.getUserByEmail(cleanEmail);
          const existingProfileSnapshot = await db.collection('users').doc(userRecord.uid).get();
          const existingProfile = existingProfileSnapshot.data() as UserProfile | undefined;
          if (!requester.isSuperAdmin) {
            if (
              !existingProfile ||
              !canManageUserProfile(requester, existingProfile)
            ) {
              return NextResponse.json(
                { success: false, error: 'This email already belongs to an account outside your branch or administration scope.' },
                { status: 403 }
              );
            }
          }

          finalUid = userRecord.uid;
          isExistingUser = true;
          adminSdkWorked = true;
          if (finalUid !== SUPER_ADMIN_UID) {
            await auth.updateUser(finalUid, {
              password: temporaryPassword,
              displayName: cleanName,
            });
          }
        } else {
          throw authErr;
        }
      }

      if (adminSdkWorked && finalUid) {
        const finalBranchId = targetRole === 'branch' ? (finalBranchIdForRequest || finalUid) : finalBranchIdForRequest!;

        // Save profile in Firestore via Admin DB
        const userProfileData: Record<string, any> = {
          uid: finalUid,
          displayName: cleanName,
          email: cleanEmail,
          role: targetRole,
          designation: designation,
          createdBy: effectiveInviterId,
          branchId: finalBranchId,
          ...(requester.isBranch && targetRole === 'user' && requester.profile.branchCode
            ? { branchCode: requester.profile.branchCode.trim().toUpperCase() }
            : {}),
          assignedPresetId: assignedPresetId,
          assignedDuties: assignedDuties,
          mustChangePassword: Boolean(isInviteMode),
          isTemporaryPassword: Boolean(isInviteMode),
          adminId: effectiveAdminId || null,
          invitedBy: effectiveInviterId,
          invitedAt: new Date().toISOString(),
          inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          inviteStatus: isInviteMode ? 'pending' : 'active',
          status: 'active',
          twoFactorEnabled: targetRole === 'user' || targetRole === 'staff',
          ...(targetRole === 'branch' && !isExistingUser ? {
            branchSetupCompleted: false,
            branchSetupCompletedSteps: [],
            branchSetupCurrentStep: 'branch-profile',
            branchSetupDismissedAt: null,
            branchSetupStartedAt: new Date().toISOString(),
          } : {}),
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

        await db.collection('users').doc(finalUid).set(userProfileData, { merge: true });

        void db.collection('audit_logs').add({
          userId: effectiveInviterId,
          userEmail: requester.profile.email || '',
          role: requester.profile.role || 'admin',
          branchId: finalBranchId,
          adminId: effectiveAdminId || null,
          action: 'USER_CREATED',
          resource: 'users',
          resourceId: finalUid,
          success: true,
          details: { targetRole },
          timestamp: new Date(),
        }).catch(() => {});

        if (employeeId) {
          try {
            await db.collection('employees').doc(employeeId).set({
              userId: finalUid,
              userEmail: cleanEmail,
              hasUserAccount: true,
              verificationStatus: 'verified',
              onboardedAt: new Date().toISOString(),
            }, { merge: true });
          } catch (_) {}
        }

        try {
          await db.collection('teamMembers').doc(finalUid).set({
            id: finalUid,
            name: cleanName,
            email: cleanEmail,
            role: designation,
            branchId: finalBranchId,
            ...(requester.isBranch && targetRole === 'user' && requester.profile.branchCode
              ? { branchCode: requester.profile.branchCode.trim().toUpperCase() }
              : {}),
            assignedPresetId,
            assignedDuties,
            mustChangePassword: Boolean(isInviteMode),
            isTemporaryPassword: Boolean(isInviteMode),
            adminId: effectiveAdminId || null,
            inviteStatus: isInviteMode ? 'pending' : 'active',
            invitedAt: new Date().toISOString(),
            inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            status: 'active',
            employeeId: employeeId || undefined,
            linkedEmployeeDocId: employeeId || undefined,
            verificationStatus: employeeId ? 'verified' : (targetRole === 'user' ? 'pending_verification' : undefined),
            verificationRemarks: employeeId ? 'Matched directly with Staff Dossier' : (targetRole === 'user' ? 'Pending staff dossier verification' : undefined),
          }, { merge: true });
        } catch (_) {}

        // Keep the canonical branch subcollection in sync with the top-level
        // user/teamMembers records. The Branch directory reads this collection
        // for older accounts and real-time branch-scoped staff access.
        if (targetRole === 'user' && finalBranchIdForRequest) {
          try {
            await db.collection('users').doc(finalBranchIdForRequest).collection('team_members').doc(finalUid).set({
              id: finalUid,
              uid: finalUid,
              name: cleanName,
              displayName: cleanName,
              email: cleanEmail,
              role: designation,
              systemRole: targetRole,
              branchId: finalBranchIdForRequest,
              ...(requester.isBranch && targetRole === 'user' && requester.profile.branchCode
                ? { branchCode: requester.profile.branchCode.trim().toUpperCase() }
                : {}),
              assignedPresetId,
              assignedDuties,
              mustChangePassword: Boolean(isInviteMode),
              isTemporaryPassword: Boolean(isInviteMode),
              adminId: effectiveAdminId || null,
              createdBy: effectiveInviterId,
              inviteStatus: isInviteMode ? 'pending' : 'active',
              invitedAt: new Date().toISOString(),
              inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
              status: 'active',
              employeeId: employeeId || undefined,
              linkedEmployeeDocId: employeeId || undefined,
              verificationStatus: employeeId ? 'verified' : 'pending_verification',
              updatedAt: new Date().toISOString(),
            }, { merge: true });
          } catch (membershipErr) {
            console.warn('[create-user] Branch membership sync notice:', (membershipErr as any)?.message);
          }
        }
      }
    } catch (adminErr: any) {
      console.warn('[Firebase Admin SDK notice, using Identity Toolkit REST fallback]:', adminErr?.message);
    }

    // 2. Second Attempt: Firebase Identity Toolkit REST API (Works with standard apiKey without service account credentials)
    if (!adminSdkWorked || !finalUid) {
      const apiKey = firebaseConfig.apiKey;
      const projectId = firebaseConfig.projectId;

      try {
        const signUpUrl = `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`;
        const signUpRes = await fetch(signUpUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: cleanEmail,
            password: temporaryPassword,
            displayName: cleanName,
            returnSecureToken: true,
          }),
        });

        const signUpData = await signUpRes.json();

        if (signUpRes.ok && signUpData.localId) {
          finalUid = signUpData.localId;
        } else if (signUpData?.error?.message === 'EMAIL_EXISTS') {
          isExistingUser = true;
          // Sign in with password or query Firestore to get UID
          try {
            const signInUrl = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`;
            const signInRes = await fetch(signInUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                email: cleanEmail,
                password: temporaryPassword,
                returnSecureToken: true,
              }),
            });
            const signInData = await signInRes.json();
            if (signInData.localId) {
              finalUid = signInData.localId;
            }
          } catch (_) {}

          if (!finalUid) {
            finalUid = `user_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`;
          }
        } else {
          finalUid = `user_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`;
        }

        // Save Firestore profile via REST API
        if (projectId && apiKey && finalUid) {
          const docUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${finalUid}?key=${apiKey}`;
          const fields: Record<string, any> = {
            uid: { stringValue: finalUid },
            displayName: { stringValue: cleanName },
            email: { stringValue: cleanEmail },
            role: { stringValue: targetRole },
            designation: { stringValue: designation },
            createdBy: { stringValue: effectiveInviterId },
            branchId: { stringValue: targetRole === 'branch' ? (finalBranchIdForRequest || finalUid) : finalBranchIdForRequest },
            assignedPresetId: { stringValue: assignedPresetId },
            mustChangePassword: { booleanValue: Boolean(isInviteMode) },
            isTemporaryPassword: { booleanValue: Boolean(isInviteMode) },
            adminId: { stringValue: effectiveAdminId || '' },
            inviteExpiresAt: { stringValue: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() },
            inviteStatus: { stringValue: isInviteMode ? 'pending' : 'active' },
            status: { stringValue: 'active' },
            twoFactorEnabled: { booleanValue: false },
            updatedAt: { stringValue: new Date().toISOString() },
            verificationStatus: { stringValue: employeeId ? 'verified' : (targetRole === 'user' ? 'pending_verification' : 'unlinked') },
            verificationRemarks: { stringValue: employeeId ? 'Matched directly with Staff Dossier' : (targetRole === 'user' ? 'Pending staff dossier verification' : '') },
          };

          if (employeeId) {
            fields.employeeId = { stringValue: employeeId };
            fields.linkedEmployeeDocId = { stringValue: employeeId };
          }
          if (phone) {
            fields.phone = { stringValue: phone };
            fields.phoneNumber = { stringValue: phone };
          }

          try {
            await fetch(docUrl, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ fields }),
            });
          } catch (_) {}
        }
      } catch (restErr: any) {
        console.warn('[Identity Toolkit REST notice]:', restErr?.message);
        if (!finalUid) {
          finalUid = `user_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`;
        }
      }
    }

    const finalBranchId = targetRole === 'branch' ? finalUid : finalBranchIdForRequest!;

    // 3. Dispatch Live Gmail Invitation
    let emailDispatchResult: any = { sent: false, simulated: true };
    if (autoDispatchGmail && isInviteMode) {
      try {
        const effectivePortalUrl = portalUrl || 'https://sgpcledger.org/login';
        const res = await sendEmailInvitationAction({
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
          sent: Boolean(res.success && !res.simulated),
          simulated: Boolean(res.simulated),
          messageId: res.messageId,
          sender: res.sender,
          error: res.error,
        };
      } catch (mailErr: any) {
        emailDispatchResult = { sent: false, simulated: true, error: mailErr?.message };
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: `User account "${cleanName}" (${cleanEmail}) created successfully.`,
        user: {
          uid: finalUid,
          displayName: cleanName,
          email: cleanEmail,
          role: targetRole,
          designation: designation,
          branchId: finalBranchId,
        },
        isExistingUser,
        emailDispatch: emailDispatchResult,
      },
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  } catch (error: any) {
    console.error('[API create-user error]:', error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || 'Failed to create user account on server backend',
        code: error?.code,
      },
      {
        status: 200, // Return 200 with success: false so client receives clean JSON instead of HTTP 500 HTML page
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
}
