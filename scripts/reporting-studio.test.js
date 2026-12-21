import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REPORTING_STUDIO_MODULES,
  UNIFIED_REPORTING_CATALOGUE,
  dedupeReportDefinitions,
  countReportsByModule,
  filterReportingStudioCatalogue,
  buildReportPrefsKey,
} from '../src/lib/reporting-studio-registry.ts';

test('UNIFIED_REPORTING_CATALOGUE has unique IDs and covers all 10 modules', () => {
  const deduped = dedupeReportDefinitions(UNIFIED_REPORTING_CATALOGUE);
  assert.equal(deduped.length, UNIFIED_REPORTING_CATALOGUE.length);
  const counts = countReportsByModule(UNIFIED_REPORTING_CATALOGUE);
  for (const mod of REPORTING_STUDIO_MODULES) {
    assert.ok(counts[mod] >= 4, `Expected at least 4 reports for ${mod}, got ${counts[mod]}`);
  }
});

test('filterReportingStudioCatalogue separates live vs preview and institutional vs central reports', () => {
  const branchLive = filterReportingStudioCatalogue(UNIFIED_REPORTING_CATALOGUE, {
    includeCentral: false,
    includePreview: false,
  });
  assert.ok(branchLive.length > 0);
  assert.equal(branchLive.some((r) => r.scope === 'central'), false);
  assert.equal(branchLive.some((r) => r.dataMode === 'preview'), false);

  const academics = filterReportingStudioCatalogue(UNIFIED_REPORTING_CATALOGUE, {
    module: 'Academics',
    query: 'boys',
    includeCentral: false,
    includePreview: true,
  });
  assert.equal(academics.length, 1);
  assert.equal(academics[0].id, 'acd-boys-girls');
});

test('buildReportPrefsKey scopes favourites and recent reports per user', () => {
  assert.equal(buildReportPrefsKey('uid_123'), 'sgpc_reporting_studio_prefs_uid_123');
  assert.equal(buildReportPrefsKey(null), 'sgpc_reporting_studio_prefs_anon');
});
