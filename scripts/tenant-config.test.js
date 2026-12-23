import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TENANT_CONFIG,
  isModuleEnabledForTenant,
  resolveTenantApprovalTier,
  getTenantStorageKey,
  validateTenantIsolation,
} from '../src/lib/tenant-config.ts';

test('edition gating separates School, Enterprise, and Institutional modules', () => {
  const school = { ...DEFAULT_TENANT_CONFIG, edition: 'school' };
  assert.equal(isModuleEnabledForTenant(school, 'students'), true);
  assert.equal(isModuleEnabledForTenant(school, 'fees'), true);
  assert.equal(isModuleEnabledForTenant(school, 'inventory'), false);
  assert.equal(isModuleEnabledForTenant(school, 'multi_institution_admin'), false);

  const enterprise = { ...DEFAULT_TENANT_CONFIG, edition: 'enterprise' };
  assert.equal(isModuleEnabledForTenant(enterprise, 'biometric_cloud'), true);
  assert.equal(isModuleEnabledForTenant(enterprise, 'ai_timetable'), true);
  assert.equal(isModuleEnabledForTenant(enterprise, 'multi_institution_admin'), false);

  const institutional = { ...DEFAULT_TENANT_CONFIG, edition: 'institutional' };
  assert.equal(isModuleEnabledForTenant(institutional, 'multi_institution_admin'), true);

  // Explicit override takes precedence
  const overridden = { ...school, moduleOverrides: { ai_assistant: true } };
  assert.equal(isModuleEnabledForTenant(overridden, 'ai_assistant'), true);
});

test('resolveTenantApprovalTier uses society-configurable thresholds', () => {
  const custom = {
    ...DEFAULT_TENANT_CONFIG,
    approvalThresholds: [
      { minAmount: 0, maxAmount: 24999.99, tierLabel: 'Director Level', requiredRoles: ['director'] },
      { minAmount: 25000, maxAmount: null, tierLabel: 'Board Trustee Level', requiredRoles: ['trustee'] },
    ],
  };
  assert.equal(resolveTenantApprovalTier(custom, 10000).tierLabel, 'Director Level');
  assert.equal(resolveTenantApprovalTier(custom, 25000).tierLabel, 'Board Trustee Level');
});

test('getTenantStorageKey and validateTenantIsolation enforce strict tenant separation', () => {
  const k1 = getTenantStorageKey('society-a', 'u1', 'prefs');
  const k2 = getTenantStorageKey('society-b', 'u1', 'prefs');
  assert.notEqual(k1, k2);
  assert.equal(k1, 'eduledger::society-a::u1::prefs');

  assert.equal(validateTenantIsolation('', 'society-a').allowed, false);
  assert.equal(validateTenantIsolation('society-a', '').allowed, false);
  assert.equal(validateTenantIsolation('society-a', 'society-b').allowed, false);
  assert.equal(validateTenantIsolation('society-a', 'society-a').allowed, true);
});
