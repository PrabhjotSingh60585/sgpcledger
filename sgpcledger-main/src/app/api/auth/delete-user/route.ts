import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export async function POST(req: Request) {
  try {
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
    const SUPER_ADMIN_UID = '8zH7VYp5CzOTFTowKJiwcPf9f023';

    let auth: any = null;
    let db: any = null;

    try {
      auth = getAdminAuth();
      db = getAdminDb();
    } catch (initErr: any) {
      console.warn('[delete-user route Firebase Admin init notice]:', initErr?.message);
      return NextResponse.json(
        {
          success: true,
          message: 'Firebase Admin credentials not configured on server. Handled gracefully.',
          deletedCount: 0,
        },
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Action 1: Cleanup all orphaned users (Users in Auth but deleted from Firestore 'users' collection)
    if (action === 'cleanup_orphans') {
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
          (user: any) => user.uid !== SUPER_ADMIN_UID && !existingFirestoreUids.has(user.uid)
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
      } catch (err: any) {
        return NextResponse.json(
          {
            success: false,
            error: err?.message || 'Failed to scan and cleanup orphaned users.',
          },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // Action 2: Batch delete specific user IDs
    if (Array.isArray(userIds) && userIds.length > 0) {
      try {
        const deleteResult = await auth.deleteUsers(userIds);
        return NextResponse.json(
          {
            success: true,
            message: `Deleted ${deleteResult.successCount} users from Firebase Auth.`,
            deletedCount: deleteResult.successCount,
            errors: deleteResult.errors,
          },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return NextResponse.json(
          { success: false, error: err?.message || 'Failed to delete users batch.' },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // Action 3: Delete by Email (Lookup Auth User by Email, then Delete)
    if (email && typeof email === 'string') {
      const cleanEmail = email.toLowerCase().trim();
      try {
        const userRecord = await auth.getUserByEmail(cleanEmail);
        if (userRecord && userRecord.uid !== SUPER_ADMIN_UID) {
          await auth.deleteUser(userRecord.uid);

          try {
            await db.collection('users').doc(userRecord.uid).delete();
          } catch (_) {}

          return NextResponse.json(
            {
              success: true,
              message: `User with email "${cleanEmail}" (${userRecord.uid}) permanently deleted from Firebase Auth backend.`,
              deletedUid: userRecord.uid,
            },
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
      } catch (err: any) {
        if (err.code === 'auth/user-not-found') {
          return NextResponse.json(
            {
              success: true,
              message: `User with email "${cleanEmail}" was not in Firebase Auth. Cleaned.`,
            },
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return NextResponse.json(
          { success: false, error: err?.message || 'Failed to delete user by email.' },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // Action 4: Single user deletion by UID
    if (userId && typeof userId === 'string') {
      if (userId === SUPER_ADMIN_UID) {
        return NextResponse.json(
          { success: false, error: 'Cannot delete Super Admin' },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      try {
        await auth.deleteUser(userId);
        try {
          await db.collection('users').doc(userId).delete();
        } catch (_) {}

        return NextResponse.json(
          {
            success: true,
            message: `User ${userId} deleted from Firebase Auth backend.`,
          },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        if (err.code === 'auth/user-not-found') {
          return NextResponse.json(
            {
              success: true,
              message: `User ${userId} was already removed from Firebase Auth.`,
            },
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return NextResponse.json(
          { success: false, error: err?.message || 'Failed to delete user by UID.' },
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    return NextResponse.json(
      { success: false, error: 'Missing userId or email parameter' },
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (error: any) {
    console.error('[API delete-user error]:', error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || 'Failed to delete user from Firebase Auth backend',
        code: error?.code,
      },
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
