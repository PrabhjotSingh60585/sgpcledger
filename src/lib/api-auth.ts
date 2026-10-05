import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import type { UserProfile } from '@/lib/types';

export const SUPER_ADMIN_UIDS = [
  '8zH7VYp5CzOTFTowKJiwcPf9f023',
  'qfNmMOdLBFcvGv5whZusePkRSpF2',
  'prabhjotsinghmusic-superadmin',
];

export const SUPER_ADMIN_EMAILS = [
  'prabhjotsinghmsuic@gmail.com',
  'prabhjotsinghmusic@gmail.com',
  'prabhjotsinghmusis@gmail.com',
  'prabhjotsinghmusic2@gmail.com',
];

export type AdminRequestContext = {
  uid: string;
  profile: UserProfile;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isBranch: boolean;
};

export async function getAdminRequestContext(req: Request): Promise<AdminRequestContext | null> {
  const authorization = req.headers.get('authorization');
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return null;

  try {
    const decodedToken = await getAdminAuth().verifyIdToken(token);
    const profileSnapshot = await getAdminDb().collection('users').doc(decodedToken.uid).get();
    const profile = profileSnapshot.data() as UserProfile | undefined;
    const isSuperAdmin = SUPER_ADMIN_UIDS.includes(decodedToken.uid) ||
      SUPER_ADMIN_EMAILS.includes(decodedToken.email?.toLowerCase() || '') ||
      SUPER_ADMIN_EMAILS.includes(profile?.email?.toLowerCase() || '') ||
      profile?.role === 'superadmin';

    const isAdmin = profile?.role === 'admin';
    const isBranch = profile?.role === 'branch' || profile?.role === 'branch_manager';
    if (!profile || (!isSuperAdmin && !isAdmin && !isBranch)) return null;
    if (profile.status === 'suspended' || profile.status === 'deleted') return null;

    return {
      uid: decodedToken.uid,
      profile,
      isSuperAdmin,
      isAdmin,
      isBranch,
    };
  } catch {
    return null;
  }
}