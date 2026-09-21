const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const SUPER_ADMIN_UID = '8zH7VYp5CzOTFTowKJiwcPf9f023';
const INVITATION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const BRANCH_SCOPED_COLLECTIONS = [
  'leave_requests',
  'staff_profile_update_requests',
  'staff_documents',
  'purchase_orders',
  'employees',
  'salaries',
  'dispatch_letters',
  'receipt_letters',
  'students',
  'student_receipts',
  'salary_structures',
  'employee_groups',
  'shifts',
  'roles',
  'contract_types',
  'class_fees',
  'fee_structures',
  'fee_discounts',
];

function loadEnvironment() {
  const envLocalPath = path.resolve(__dirname, '../.env.local');
  if (fs.existsSync(envLocalPath)) dotenv.config({ path: envLocalPath });
  dotenv.config({ path: path.resolve(__dirname, '../.env') });
}

function toIso(value) {
  if (!value) return null;
  if (typeof value === 'string') return new Date(value).toISOString();
  if (value && typeof value.toDate === 'function') return value.toDate().toISOString();
  if (value && typeof value._seconds === 'number') return new Date(value._seconds * 1000).toISOString();
  return null;
}

function buildAdminBranchMap(userProfiles) {
  const admins = new Set(
    userProfiles
      .filter(({ uid, role }) => uid === SUPER_ADMIN_UID || role === 'admin' || role === 'superadmin')
      .map(({ uid }) => uid)
  );
  const branchToAdmin = new Map();

  for (const profile of userProfiles) {
    if (profile.role !== 'branch' || !profile.uid) continue;
    const owner = profile.adminId || profile.createdBy;
    if (owner && (admins.has(owner) || profile.adminId === owner)) branchToAdmin.set(profile.uid, owner);
  }

  return branchToAdmin;
}

function buildUserPatch(profile, { branchToAdmin, now = new Date() } = {}) {
  const patch = {};
  const uid = profile.uid;
  const isSuperAdmin = uid === SUPER_ADMIN_UID;

  if (isSuperAdmin && profile.role !== 'superadmin') patch.role = 'superadmin';
  if (!profile.status) patch.status = 'active';

  if (!profile.adminId && !isSuperAdmin) {
    const inferredAdminId = branchToAdmin?.get(profile.branchId);
    if (inferredAdminId) patch.adminId = inferredAdminId;
  }

  if (!profile.governedBranchIds && (profile.role === 'admin' || isSuperAdmin)) {
    patch.governedBranchIds = Array.from(branchToAdmin.entries())
      .filter(([, adminId]) => adminId === uid)
      .map(([branchId]) => branchId);
  }

  if (!profile.inviteExpiresAt && (profile.inviteStatus === 'pending' || profile.mustChangePassword || profile.isTemporaryPassword)) {
    const invitedAt = toIso(profile.invitedAt) || now.toISOString();
    patch.inviteExpiresAt = new Date(new Date(invitedAt).getTime() + INVITATION_WINDOW_MS).toISOString();
  }

  return patch;
}

function buildRecordPatch(record, branchToAdmin) {
  if (!record.branchId || record.adminId) return {};
  const adminId = branchToAdmin.get(record.branchId);
  return adminId ? { adminId } : {};
}

async function initAdmin() {
  const { initializeApp, cert, getApps } = require('firebase-admin/app');
  const { getFirestore } = require('firebase-admin/firestore');
  loadEnvironment();

  if (getApps().length > 0) return getFirestore();
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'studio-2642813347-1f8c4';
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const serviceAccountPath = path.resolve(__dirname, '../service-account.json');
  const options = { projectId };

  if (fs.existsSync(serviceAccountPath)) options.credential = cert(require(serviceAccountPath));
  else if (clientEmail && privateKey) options.credential = cert({ projectId, clientEmail, privateKey });

  return getFirestore(initializeApp(options));
}

async function commitPatches(db, patches, apply) {
  if (!apply || patches.length === 0) return;
  for (let start = 0; start < patches.length; start += 400) {
    const batch = db.batch();
    for (const { ref, patch } of patches.slice(start, start + 400)) batch.set(ref, patch, { merge: true });
    await batch.commit();
  }
}

async function migrate({ apply = false } = {}) {
  const db = await initAdmin();
  const userSnapshot = await db.collection('users').get();
  const profiles = userSnapshot.docs.map((doc) => ({ uid: doc.id, ...doc.data() }));
  const branchToAdmin = buildAdminBranchMap(profiles);
  const userPatches = userSnapshot.docs
    .map((doc) => ({ ref: doc.ref, patch: buildUserPatch({ uid: doc.id, ...doc.data() }, { branchToAdmin }) }))
    .filter(({ patch }) => Object.keys(patch).length > 0);

  const recordPatches = [];
  for (const collectionName of BRANCH_SCOPED_COLLECTIONS) {
    const snapshot = await db.collection(collectionName).get();
    snapshot.docs.forEach((doc) => {
      const patch = buildRecordPatch(doc.data(), branchToAdmin);
      if (Object.keys(patch).length > 0) recordPatches.push({ ref: doc.ref, patch });
    });
  }

  await commitPatches(db, [...userPatches, ...recordPatches], apply);
  return {
    applied: apply,
    usersUpdated: userPatches.length,
    recordsUpdated: recordPatches.length,
    branchesMapped: branchToAdmin.size,
  };
}

if (require.main === module) {
  const apply = process.argv.includes('--apply');
  migrate({ apply })
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      if (!apply) console.log('Dry run only. Re-run with --apply to write these changes.');
    })
    .catch((error) => {
      console.error('[RBAC migration failed]', error.message);
      process.exitCode = 1;
    });
}

module.exports = {
  BRANCH_SCOPED_COLLECTIONS,
  INVITATION_WINDOW_MS,
  SUPER_ADMIN_UID,
  buildAdminBranchMap,
  buildRecordPatch,
  buildUserPatch,
  toIso,
};