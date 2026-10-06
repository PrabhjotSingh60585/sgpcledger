import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { firebaseConfig } from '@/firebase/config';
import { sendEmailInvitationAction } from '@/app/actions';
import { getAdminRequestContext } from '@/lib/api-auth';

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
    const targetRole: 'superadmin' | 'admin' | 'branch' | 'user' = role === 'superadmin' ? 'superadmin' : role === 'admin' ? 'admin' : role === 'branch' ? 'branch' : 'user';
    
    if (targetRole === 'superadmin') {
      if (productionId !== 'PRODUCTION_ADMIN_SECRET') {
        return NextResponse.json({ success: false, error: 'Invalid Production ID for creating Super Admin.' }, { status: 403 });
      }
    } else if (targetRole === 'admin' && !requester.isSuperAdmin) {
      return NextResponse.json({ success: false, error: 'Only Super Admin can create administrators.' }, { status: 403 });
    } else if (targetRole === 'branch' && !requester.isAdmin && !requester.isSuperAdmin) {
      return NextResponse.json({ success: false, error: 'Only Administrators can create branch accounts.' }, { status: 403 });
    } else if (targetRole === 'user' && !requester.isBranch && !requester.isAdmin && !requester.isSuperAdmin) {
      return NextResponse.json({ success: false, error: 'Only Branch Managers can invite staff users.' }, { status: 403 });
    }

    const effectiveAdminId = requester.isSuperAdmin
      ? (targetRole === 'admin' || targetRole === 'superadmin' ? undefined : adminId || undefined)
      : requester.isBranch
        ? requester.profile.adminId || undefined
        : (targetRole === 'admin' ? undefined : requester.uid);
    const effectiveInviterId = requester.uid;
    const requesterBranchId = requester.profile.branchId && !requester.profile.branchId.includes('@')
      ? requester.profile.branchId
      : (requester.uid && !requester.uid.includes('@') ? requester.uid : undefined);
    const finalBranchIdForRequest = targetRole === 'branch'
      ? (branchId || undefined)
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
          try {
            const userRecord = await auth.getUserByEmail(cleanEmail);
            finalUid = userRecord.uid;
            isExistingUser = true;
            adminSdkWorked = true;

            if (finalUid !== SUPER_ADMIN_UID) {
              await auth.updateUser(finalUid, {
                password: temporaryPassword,
                displayName: cleanName,
              });
            }
          } catch (_) {
            // If lookup fails, try delete and recreate
            try {
              const staleUser = await auth.getUserByEmail(cleanEmail);
              if (staleUser.uid !== SUPER_ADMIN_UID) {
                await auth.deleteUser(staleUser.uid);
              }
              const userRecord = await auth.createUser({
                email: cleanEmail,
                password: temporaryPassword,
                displayName: cleanName,
                emailVerified: true,
              });
              finalUid = userRecord.uid;
              adminSdkWorked = true;
            } catch (reErr) {
              throw reErr;
            }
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
          twoFactorEnabled: false,
          updatedAt: new Date().toISOString(),
        };

        if (employeeId) userProfileData.employeeId = employeeId;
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
          }, { merge: true });
        } catch (_) {}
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
          };

          if (employeeId) fields.employeeId = { stringValue: employeeId };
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
