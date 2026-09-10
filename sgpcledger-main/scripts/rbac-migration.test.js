const assert = require('node:assert/strict');
const test = require('node:test');
const {
  SUPER_ADMIN_UID,
  buildAdminBranchMap,
  buildRecordPatch,
  buildUserPatch,
} = require('./migrate-rbac');

const adminId = 'admin-1';
const branchId = 'branch-1';

test('maps branches to an existing admin without overwriting explicit ownership', () => {
  const profiles = [
    { uid: adminId, role: 'admin' },
    { uid: branchId, role: 'branch', createdBy: adminId },
    { uid: 'admin-2', role: 'admin' },
    { uid: 'branch-2', role: 'branch', adminId: 'admin-2', createdBy: adminId },
  ];
  const branchToAdmin = buildAdminBranchMap(profiles);

  assert.equal(branchToAdmin.get(branchId), adminId);
  assert.equal(branchToAdmin.get('branch-2'), 'admin-2');
});

test('formalizes the Super Admin role and preserves existing lifecycle fields', () => {
  const patch = buildUserPatch({
    uid: SUPER_ADMIN_UID,
    role: 'admin',
    status: 'active',
    adminId: 'should-not-be-added',
  }, { branchToAdmin: new Map() });

  assert.deepEqual(patch, { role: 'superadmin', governedBranchIds: [] });
});

test('backfills active status and invitation expiry without changing existing expiry', () => {
  const branchToAdmin = new Map([[branchId, adminId]]);
  const patch = buildUserPatch({
    uid: 'staff-1',
    role: 'user',
    branchId,
    inviteStatus: 'pending',
    invitedAt: '2026-01-01T00:00:00.000Z',
  }, { branchToAdmin, now: new Date('2026-01-02T00:00:00.000Z') });

  assert.equal(patch.status, 'active');
  assert.equal(patch.adminId, adminId);
  assert.equal(patch.inviteExpiresAt, '2026-01-08T00:00:00.000Z');

  const existingExpiry = buildUserPatch({
    uid: 'staff-2',
    role: 'user',
    inviteStatus: 'pending',
    inviteExpiresAt: '2026-02-01T00:00:00.000Z',
  }, { branchToAdmin, now: new Date('2026-01-02T00:00:00.000Z') });
  assert.equal(existingExpiry.inviteExpiresAt, undefined);
});

test('backfills record ownership only when branch ownership is known', () => {
  const branchToAdmin = new Map([[branchId, adminId]]);
  assert.deepEqual(buildRecordPatch({ branchId }, branchToAdmin), { adminId });
  assert.deepEqual(buildRecordPatch({ branchId, adminId: 'admin-2' }, branchToAdmin), {});
  assert.deepEqual(buildRecordPatch({ branchId: 'unknown-branch' }, branchToAdmin), {});
});