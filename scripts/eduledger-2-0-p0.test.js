import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveVerifiedTenantContext,
  assertTenantRecordAccess,
  buildTenantStoragePrefix,
} from '../src/lib/server-tenant-guard.ts';
import {
  EDULEDGER_MODULE_STATUS_REGISTER,
  summarizeModuleStatuses,
} from '../src/lib/eduledger-module-status.ts';

test('resolveVerifiedTenantContext never trusts mismatched client-supplied tenantId', () => {
  const unauth = resolveVerifiedTenantContext(null, 'tenant-a');
  assert.equal(unauth.ok, false);
  assert.equal(unauth.httpStatus, 401);

  const noTenant = resolveVerifiedTenantContext({ uid: 'u1' }, 'tenant-a');
  assert.equal(noTenant.ok, false);
  assert.equal(noTenant.code, 'missing_tenant_membership');

  const spoof = resolveVerifiedTenantContext(
    { uid: 'u1', tenantId: 'tenant-a', branchId: 'br-1' },
    'tenant-b'
  );
  assert.equal(spoof.ok, false);
  assert.equal(spoof.httpStatus, 403);
  assert.equal(spoof.code, 'cross_tenant_denied');

  const valid = resolveVerifiedTenantContext(
    { uid: 'u1', tenantId: 'tenant-a', branchId: 'br-1' },
    'tenant-a'
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.tenantId, 'tenant-a');
});

test('assertTenantRecordAccess and buildTenantStoragePrefix block cross-tenant & traversal inputs', () => {
  assert.equal(assertTenantRecordAccess('tenant-a', 'tenant-b').ok, false);
  assert.equal(assertTenantRecordAccess('tenant-a', null).ok, false);
  assert.equal(assertTenantRecordAccess('tenant-a', 'tenant-a').ok, true);

  assert.equal(buildTenantStoragePrefix('tenant_01', 'receipts'), 'tenants/tenant_01/receipts');
  assert.equal(buildTenantStoragePrefix('ten../ant', 'docs/../x'), 'tenants/tenant/docsx');
  assert.throws(() => buildTenantStoragePrefix('', 'receipts'));
});

test('EDULEDGER_MODULE_STATUS_REGISTER classifies all modules using Section 2.3 statuses', () => {
  assert.ok(EDULEDGER_MODULE_STATUS_REGISTER.length >= 12);
  const summary = summarizeModuleStatuses();
  assert.ok(summary.production_verified >= 1);
  assert.ok(summary.deprecated >= 1);
  assert.ok(summary.planned >= 1);
  for (const mod of EDULEDGER_MODULE_STATUS_REGISTER) {
    assert.ok(mod.owner.length > 0);
    assert.ok(mod.evidenceNote.length > 10);
  }
});
