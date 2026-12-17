import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { canManageUserProfile, getAdminRequestContext, SUPER_ADMIN_UIDS } from '@/lib/api-auth';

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
      return NextResponse.json(
        { success: false, error: 'Invalid JSON request payload.' },
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const { userId, userIds, email, action } = body;
    let auth: any = null;
    let db: any = null;

    try {
      auth = getAdminAuth();
      db = getAdminDb();
    } catch (initErr: unknown) {
      console.warn('[delete-user route Firebase Admin init notice]:', (initErr instanceof Error ? initErr.message : String(initErr)));
      return NextResponse.json(
        {
          success: true,
          message: 'Firebase Admin credentials not configured on server. Handled gracefully.',
          deletedCount: 0,
        },
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const canManageUser = async (targetUid: string): Promise<boolean> => {
      if (requester.isSuperAdmin) return true;
      const targetSnapshot = await db.collection('users').doc(targetUid).get();
      const target = targetSnapshot.data();
      if (target && canManageUserProfile(requester, target)) return true;
      if (!target && requester.isAdmin) return true; // Admin can delete orphaned accounts missing Firestore profile
      if (!requester.isBranch || (target && target.role !== 'user' && target.role !== 'staff')) return false;

      const branchRoots = Array.from(new Set([
        requester.uid,
        requester.profile.branchId,
        requester.profile.branchCode,
        requester.profile.email,
      ].filter((value): value is string => Boolean(value))));
      const memberships = await Promise.all(
        branchRoots.map((branchRoot) =>
          db.collection('users').doc(branchRoot).collection('team_members').doc(targetUid).get()
        )
      );
      return memberships.some((membership) =>
        membership.exists &&
        membership.data()?.status !== 'deleted' &&
        membership.data()?.inviteStatus !== 'revoked'
      );
    };

    const hardDeleteUser = async (targetUid: string): Promise<void> => {
      const deletedAt = new Date().toISOString();
      const crypto = await import('node:crypto');
      const hashCode = (c: string) => crypto.createHash('sha256').update(c.trim().toUpperCase()).digest('hex');

      // 1. Fetch user snapshot to identify emails and linked documents before deletion
      let targetEmail = '';
      try {
        const uSnap = await db.collection('users').doc(targetUid).get();
        if (uSnap.exists) {
          targetEmail = (uSnap.data()?.email || '').trim().toLowerCase();
        }
      } catch (_) {}

      // 2. Revoke active sessions and delete from Firebase Authentication
      try {
        if (typeof auth.revokeRefreshTokens === 'function') {
          await auth.revokeRefreshTokens(targetUid).catch(() => {});
        }
        await auth.deleteUser(targetUid);
      } catch (e: unknown) {
        if ((e as { code?: string }).code !== 'auth/user-not-found') throw e;
      }

      const batch = db.batch();
      batch.delete(db.collection('users').doc(targetUid));
      batch.delete(db.collection('teamMembers').doc(targetUid));

      if (requester.isBranch) {
        const branchRoots = Array.from(new Set([
          requester.uid,
          requester.profile.branchId,
          requester.profile.branchCode,
          requester.profile.email,
        ].filter((value): value is string => Boolean(value))));
        branchRoots.forEach((branchRoot) => {
          batch.delete(db.collection('users').doc(branchRoot).collection('team_members').doc(targetUid));
        });
      }

      // 3. Clear cloud OTP and password caches to eliminate resurrecting deleted accounts
      if (targetEmail) {
        batch.delete(db.collection('otps').doc(`pwd_${targetEmail}`));
        batch.delete(db.collection('otps').doc(`reg_${targetEmail}`));
        batch.delete(db.collection('otps').doc(targetEmail));
      }

      // 4. Securely unlink Staff Dossier in Firestore employees collection:
      // Invalidate the old signup code, record revocation in staffSignupCodeHistory,
      // and set userId to null so a fresh code can be generated when required.
      const empSnap = await db.collection('employees').where('userId', '==', targetUid).get();
      empSnap.forEach((empDoc: any) => {
        const empData = empDoc.data() || {};
        const oldCode = String(empData.signupCode || '').trim().toUpperCase();

        if (oldCode) {
          const codeHash = hashCode(oldCode);
          batch.set(db.collection('staffSignupCodeHistory').doc(codeHash), {
            codeHash,
            employeeId: empDoc.id,
            staffId: empData.employeeId || empData.staffId || empDoc.id,
            branchId: empData.branchId || '',
            status: 'REVOKED_ACCOUNT_DELETED',
            revokedAt: deletedAt,
            revokedBy: requester.uid,
            reason: 'Linked staff account was deleted from backend. A newly generated code is required to register.',
          }, { merge: true });
        }

        batch.update(empDoc.ref, {
          userId: null,
          userEmail: null,
          hasUserAccount: false,
          signupCodeConsumed: true,
          signupStatus: 'Not Registered',
          signupCode: '', // Old code permanently retired
          previousSignupCode: oldCode,
          accountDeletedAt: deletedAt,
          accountDeletedBy: requester.uid,
        });
      });

      // Also check employees by email if targetEmail exists and userId was not previously linked
      if (targetEmail) {
        const emailEmpSnap = await db.collection('employees').where('userEmail', '==', targetEmail).get();
        emailEmpSnap.forEach((empDoc: any) => {
          const empData = empDoc.data() || {};
          const oldCode = String(empData.signupCode || '').trim().toUpperCase();
          if (oldCode) {
            const codeHash = hashCode(oldCode);
            batch.set(db.collection('staffSignupCodeHistory').doc(codeHash), {
              codeHash,
              employeeId: empDoc.id,
              staffId: empData.employeeId || empData.staffId || empDoc.id,
              branchId: empData.branchId || '',
              status: 'REVOKED_ACCOUNT_DELETED',
              revokedAt: deletedAt,
              revokedBy: requester.uid,
              reason: 'Linked staff account was deleted from backend.',
            }, { merge: true });
          }
          batch.update(empDoc.ref, {
            userId: null,
            userEmail: null,
            hasUserAccount: false,
            signupCodeConsumed: true,
            signupStatus: 'Not Registered',
            signupCode: '',
            previousSignupCode: oldCode,
            accountDeletedAt: deletedAt,
            accountDeletedBy: requester.uid,
          });
        });
      }

      await batch.commit();
      void db.collection('audit_logs').add({
        userId: requester.uid,
        userEmail: requester.profile.email || '',
        role: requester.profile.role || 'admin',
        adminId: requester.isSuperAdmin ? null : requester.uid,
        action: 'USER_DELETED',
        resource: 'users',
        resourceId: targetUid,
        success: true,
        details: { mode: 'hard-delete', deletedAt, targetEmail },
        timestamp: new Date(),
      }).catch(() => {});
    };

    // Action 1: Cleanup all orphaned users (Users in Auth but deleted from Firestore 'users' collection)
    if (action === 'cleanup_orphans') {
      if (!requester.isSuperAdmin && !requester.isAdmin && !requester.isBranch) {
        return NextResponse.json({ success: false, error: 'Administrator clearance required to clean up orphaned users.' }, { status: 403 });
      }
      try {
        // 1. Fetch all Firestore user IDs
        const firestoreUsersSnapshot = await db.collection('users').get();
        const existingFirestoreUids = new Set<string>();
        firestoreUsersSnapshot.forEach((doc: any) => {
          existingFirestoreUids.add(doc.id);
          const data = doc.data();
          if (data?.uid) existingFirestoreUids.add(data.uid);
        });

        // 2. Fetch all Auth users in batches
        const authUsers: Array<{ uid: string; email?: string; displayName?: string }> = [];
        let nextPageToken: string | undefined = undefined;

        do {
          const listResult: any = await auth.listUsers(1000, nextPageToken);
          listResult.users.forEach((userRecord: any) => {
            authUsers.push({
              uid: userRecord.uid,
              email: userRecord.email,
              displayName: userRecord.displayName,
            });
          });
          nextPageToken = listResult.pageToken;
        } while (nextPageToken);

        // 3. Find orphaned users (in Auth, but missing in Firestore)
        const orphanedUsers = authUsers.filter(
          (user: any) => !SUPER_ADMIN_UIDS.includes(user.uid) && !existingFirestoreUids.has(user.uid)
        );

        if (orphanedUsers.length === 0) {
          return NextResponse.json(
            {
              success: true,
              message: 'No orphaned users found. Authentication backend is in sync with Firestore.',
              deletedCount: 0,
              orphanedUsers: [],
            },
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        // 4. Delete orphaned users from Firebase Auth
        const orphanedUids = orphanedUsers.map((u: any) => u.uid);
        const deleteResult = await auth.deleteUsers(orphanedUids);

        return NextResponse.json(
          {
            success: true,
            message: `Successfully cleaned up ${deleteResult.successCount} orphaned user(s) from Firebase Authentication.`,
            deletedCount: deleteResult.successCount,
            errors: deleteResult.errors,
            deletedUsers: orphanedUsers,
          },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      } catch (err: unknown) {
        return NextResponse.json(
          {
            success: false,
            error: (err instanceof Error ? err.message : String(err)) || 'Failed to scan and cleanup orphaned users.',
          },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // Action 2: Batch delete specific user IDs
    if (Array.isArray(userIds) && userIds.length > 0) {
      if (!requester.isSuperAdmin) {
        return NextResponse.json({ success: false, error: 'Only Super Admin can batch delete users.' }, { status: 403 });
      }
      try {
        await Promise.all(userIds.filter((id: string) => !SUPER_ADMIN_UIDS.includes(id)).map(async (targetUid: string) => {
          await hardDeleteUser(targetUid);
        }));
        return NextResponse.json(
          {
            success: true,
            message: `Hard-deleted ${userIds.length} users.`,
            deletedCount: userIds.length,
          },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      } catch (err: unknown) {
        return NextResponse.json(
          { success: false, error: (err instanceof Error ? err.message : String(err)) || 'Failed to delete users batch.' },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // Action 3: Delete by Email (Lookup Auth User by Email, then Delete)
    if (email && typeof email === 'string') {
      const cleanEmail = email.toLowerCase().trim();
      try {
        const userRecord = await auth.getUserByEmail(cleanEmail);
        if (userRecord && !SUPER_ADMIN_UIDS.includes(userRecord.uid)) {
          if (!(await canManageUser(userRecord.uid))) {
            return NextResponse.json({ success: false, error: 'You cannot manage this user.' }, { status: 403 });
          }
          await hardDeleteUser(userRecord.uid);

          return NextResponse.json(
            {
              success: true,
              message: `User with email "${cleanEmail}" (${userRecord.uid}) was permanently deleted.`,
              deletedUid: userRecord.uid,
            },
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
      } catch (err: unknown) {
        if ((err as { code?: string; message?: string }).code === 'auth/user-not-found') {
          return NextResponse.json(
            {
              success: true,
              message: `User with email "${cleanEmail}" was not in Firebase Auth. Cleaned.`,
            },
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return NextResponse.json(
          { success: false, error: (err as { code?: string; message?: string })?.message || 'Failed to delete user by email.' },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // Action 4: Single user deletion by UID (with optional email lookup)
    if (userId && typeof userId === 'string') {
      if (SUPER_ADMIN_UIDS.includes(userId)) {
        return NextResponse.json(
          { success: false, error: 'Cannot delete Super Admin' },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (!(await canManageUser(userId))) {
        return NextResponse.json({ success: false, error: 'You cannot manage this user.' }, { status: 403 });
      }

      try {
        await hardDeleteUser(userId);

        // If email was also provided, check and ensure any matching Auth account by email is removed as well
        if (email && typeof email === 'string') {
          try {
            const authRecord = await auth.getUserByEmail(email.toLowerCase().trim());
            if (authRecord && !SUPER_ADMIN_UIDS.includes(authRecord.uid)) {
              await hardDeleteUser(authRecord.uid);
            }
          } catch (_) {}
        }

        return NextResponse.json(
          {
            success: true,
            message: `User ${userId} was permanently deleted from backend and database.`,
          },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      } catch (err: unknown) {
        if ((err as { code?: string; message?: string }).code === 'auth/user-not-found') {
          // If not found by UID, try by email if provided
          if (email && typeof email === 'string') {
            try {
              const authRecord = await auth.getUserByEmail(email.toLowerCase().trim());
              if (authRecord && !SUPER_ADMIN_UIDS.includes(authRecord.uid)) {
                await hardDeleteUser(authRecord.uid);
              }
            } catch (_) {}
          }
          return NextResponse.json(
            {
              success: true,
              message: `User ${userId} was removed from Firebase Auth and database.`,
            },
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return NextResponse.json(
          { success: false, error: (err as { code?: string; message?: string })?.message || 'Failed to delete user by UID.' },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    return NextResponse.json(
      { success: false, error: 'Missing userId or email parameter' },
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    console.error('[API delete-user error]:', error);
    return NextResponse.json(
      {
        success: false,
        error: (error as { message?: string; code?: string })?.message || 'Failed to delete user from Firebase Auth backend',
        code: (error as { message?: string; code?: string })?.code,
      },
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
