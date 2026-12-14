import { NextRequest } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

const GMAIL_MANAGER_ROLES = new Set([
  'admin', 'superadmin', 'super-admin', 'super_admin', 'head_office', 'secretary',
  'secretary_education', 'executive', 'assistant_director', 'branch', 'branch_manager', 'principal',
]);

export function canManageGmail(role: string): boolean {
  return GMAIL_MANAGER_ROLES.has(role);
}

export async function authorizeGmailBranch(request: NextRequest, branchId: string) {
  if (!branchId || !/^[a-zA-Z0-9_-]{1,100}$/.test(branchId)) throw new Error('A valid institution/branch identifier is required.');
  const auth = getAdminAuth();
  const db = getAdminDb();
  if (!auth || !db) throw new Error('Server authentication is unavailable.');
  const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!bearer) throw new Error('Sign in is required.');
  const decoded = await auth.verifyIdToken(bearer);
  const userDoc = await db.collection('users').doc(decoded.uid).get();
  const profile = userDoc.data() || {};
  const role = String(profile.role || decoded.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const elevated = ['admin', 'superadmin', 'super_admin', 'head_office', 'secretary', 'secretary_education', 'assistant_director', 'executive'].includes(role);
  const assignedBranch = String(profile.branchId || decoded.branchId || (['branch', 'branch_manager', 'principal'].includes(role) ? decoded.uid : ''));
  if (!elevated && assignedBranch !== branchId) throw new Error('You do not have permission to access this institution’s Gmail records.');
  return { uid: decoded.uid, email: decoded.email || '', role, branchId: assignedBranch };
}
