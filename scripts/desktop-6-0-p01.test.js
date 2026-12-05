const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.join(__dirname, '..');
function parseCsvRecord(line) {
  const values = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < line.length; index++) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') { value += '"'; index++; }
      else quoted = !quoted;
    } else if (character === ',' && !quoted) {
      values.push(value);
      value = '';
    } else value += character;
  }
  values.push(value);
  return values;
}
function readCsv(relativePath) {
  const lines = fs.readFileSync(path.join(root, relativePath), 'utf8').split(/\r?\n/).filter(Boolean);
  const headers = parseCsvRecord(lines[0]);
  return lines.slice(1).map((line) => {
    const values = parseCsvRecord(line);
    return Object.fromEntries(headers.map((header, index) => [header, values[index] || '']));
  });
}
const preferenceSource = fs.readFileSync(path.join(root, 'src/lib/desktop-preferences.ts'), 'utf8');
const compiled = ts.transpileModule(preferenceSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const stored = new Map();
const preferenceModule = { exports: {} };
vm.runInNewContext(compiled, {
  module: preferenceModule,
  exports: preferenceModule.exports,
  URL,
  window: { localStorage: { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) } },
});
const { loadDesktopPreferences, restoreWorkspaceTabs, sanitizeDesktopInternalPath, getSavedWorkspaceFinancialYear } = preferenceModule.exports;
const shell = fs.readFileSync(path.join(root, 'src/components/desktop/desktop-app-shell.tsx'), 'utf8');
const dashboardLayoutSource = fs.readFileSync(path.join(root, 'src/app/dashboard/layout.tsx'), 'utf8');
const gridSource = fs.readFileSync(path.join(root, 'src/components/desktop/desktop-data-grid.tsx'), 'utf8');
const reportViewerSource = fs.readFileSync(path.join(root, 'src/app/dashboard/reports/universal-report-viewer-dialog.tsx'), 'utf8');
const gridKeyboardSource = fs.readFileSync(path.join(root, 'src/lib/desktop-grid-keyboard.ts'), 'utf8');
const formPrimitiveSource = fs.readFileSync(path.join(root, 'src/components/desktop/desktop-form-primitives.tsx'), 'utf8');
const gridKeyboardCompiled = ts.transpileModule(gridKeyboardSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const gridKeyboardModule = { exports: {} };
vm.runInNewContext(gridKeyboardCompiled, { module: gridKeyboardModule, exports: gridKeyboardModule.exports });
const { getNextDesktopGridRowIndex, shouldHandleDesktopGridKeyboardTarget } = gridKeyboardModule.exports;
const workspaceStoreSource = fs.readFileSync(path.join(root, 'src/lib/desktop-workspace-store.ts'), 'utf8');
const workspaceStoreCompiled = ts.transpileModule(workspaceStoreSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const workspaceStoreModule = { exports: {} };
vm.runInNewContext(workspaceStoreCompiled, {
  module: workspaceStoreModule,
  exports: workspaceStoreModule.exports,
  require: () => ({ SGPC_GATEWAY_COMMANDS: [], getAuthorizedCategories: () => [], isCommandAuthorizedForPortal: () => false }),
  Date,
});
const { buildCanonicalWorkspaceKey, upsertWorkspaceLru, closeWorkspaceTab, revalidateWorkspacesForContext } = workspaceStoreModule.exports;

test('split-view preferences only restore same-application internal routes', () => {
  stored.set('sgpc_desktop_prefs_v3_review', JSON.stringify({ splitScreenPath: 'https://example.org/private' }));
  assert.equal(loadDesktopPreferences('review').splitScreenPath, null);

  stored.set('sgpc_desktop_prefs_v3_review', JSON.stringify({ splitScreenPath: '/dashboard/accounts?tab=day_book' }));
  assert.equal(loadDesktopPreferences('review').splitScreenPath, '/dashboard/accounts?tab=day_book');
  assert.equal(sanitizeDesktopInternalPath('//example.org'), null);
  assert.equal(sanitizeDesktopInternalPath('javascript:alert(1)'), null);
  assert.equal(sanitizeDesktopInternalPath('/\\\\example.org'), null);
});

test('workspace restore deduplicates safe routes and preserves query contexts within the tab limit', () => {
  const tabs = restoreWorkspaceTabs([
    { path: '/dashboard/accounts?tab=day_book', label: 'Day Book', portalId: 'principal', branchId: 'branch-a', financialYear: '2025-2026', lastAccessedAt: 123 },
    { path: '/dashboard/accounts?tab=general_ledger', label: 'General Ledger' },
    { path: '/dashboard/accounts?tab=day_book', label: 'Duplicate' },
    { path: 'https://example.org', label: 'External' },
  ], '/dashboard/current', (route) => route);

  assert.equal(tabs.some((tab) => tab.path === '/dashboard/accounts?tab=day_book'), true);
  assert.deepEqual(
    [tabs[0].portalId, tabs[0].branchId, tabs[0].financialYear],
    ['principal', 'branch-a', '2025-2026']
  );
  assert.equal(tabs[0].lastAccessedAt, 123);
  assert.equal(tabs.some((tab) => tab.path === '/dashboard/accounts?tab=general_ledger'), true);
  assert.equal(tabs.some((tab) => tab.path === 'https://example.org'), false);
  assert.equal(tabs.some((tab) => tab.path === '/dashboard/current'), true);
  const invalidYear = restoreWorkspaceTabs(
    [{ path: '/dashboard/accounts', label: 'Accounts', financialYear: '2025-26' }],
    '/dashboard/current',
    (route) => route
  );
  assert.equal(invalidYear[0].financialYear, undefined);
  const bounded = restoreWorkspaceTabs(
    Array.from({ length: 14 }, (_, index) => ({ path: `/dashboard/report-${index}`, label: `Report ${index}` })),
    '/dashboard/current',
    (route) => route
  );
  assert.equal(bounded.filter((tab) => !tab.pinned).length, 12);
});

test('saved active workspace year initializes the provider only in its matching portal and branch', () => {
  stored.set('sgpc_desktop_prefs_v3_review', JSON.stringify({ savedTabs: [
    { path: '/dashboard', portalId: 'branch', branchId: 'branch-a', financialYear: '2026-2027' },
    { path: '/dashboard/reports', portalId: 'branch', branchId: 'branch-a', financialYear: '2025-2026' },
    { path: '/dashboard/students', portalId: 'branch', branchId: 'branch-b', financialYear: '2024-2025' },
    { path: '/dashboard/bad-year', portalId: 'branch', branchId: 'branch-a', financialYear: '2025-26' },
  ] }));
  assert.equal(getSavedWorkspaceFinancialYear('review', '/dashboard', { portalId: 'branch', branchId: 'branch-a' }), '2026-2027');
  assert.equal(getSavedWorkspaceFinancialYear('review', '/dashboard/reports', { portalId: 'branch', branchId: 'branch-a' }), '2025-2026');
  assert.equal(getSavedWorkspaceFinancialYear('review', '/dashboard/students', { portalId: 'branch', branchId: 'branch-a' }), null);
  assert.equal(getSavedWorkspaceFinancialYear('review', '/dashboard', { portalId: 'student', branchId: 'branch-a' }), null);
  assert.equal(getSavedWorkspaceFinancialYear('review', '/dashboard/bad-year', { portalId: 'branch', branchId: 'branch-a' }), null);
  assert.match(dashboardLayoutSource, /getSavedWorkspaceFinancialYear\([\s\S]*route[\s\S]*portalId[\s\S]*branchId/);
  assert.match(dashboardLayoutSource, /initialFinancialYear=\{workspaceYear \|\| profileYear\}/);
});

test('workspace tabs expose tab semantics, roving focus, and a labelled panel', () => {
  assert.match(shell, /role="tablist" aria-label="Open workspace tabs"/);
  assert.match(shell, /role="tab"/);
  assert.match(shell, /aria-selected=\{active\}/);
  assert.match(shell, /ArrowLeft', 'ArrowRight', 'Home', 'End/);
  assert.match(shell, /role=\{[^\n]*'tabpanel'/);
  assert.match(shell, /aria-labelledby=\{[^\n]*workspaceTabDomId\(fullRoute\)/);
  assert.match(shell, /tab\.financialYear !== selectedFinancialYear\) \{\s*if \(tab\.path === fullRoute\) setSelectedFinancialYear\(tab\.financialYear\);\s*else pendingWorkspaceTabRef\.current = \{ path: tab\.path, financialYear: tab\.financialYear \};/);
  assert.match(shell, /toWorkspaceDescriptor\(/);
  assert.match(shell, /const contextFinancialYear = pendingDestinationActive \? pendingTab\.financialYear : fyScope/);
  assert.match(shell, /pendingWorkspaceTabRef\.current = \{ path: tab\.path, financialYear: tab\.financialYear \}/);
  assert.match(shell, /const pendingDestinationActive = pendingTab\?\.path === fullRoute/);
  assert.match(shell, /const contextFinancialYear = pendingDestinationActive \? pendingTab\.financialYear : fyScope/);
  assert.match(shell, /upsertWorkspaceLru\(\s*descriptors,/);
  assert.match(shell, /closeWorkspaceTab\(\s*descriptors\.map/);
  assert.match(shell, /closeWorkspaceTab\(remainingDescriptors, descriptor\.key\)/);
  assert.match(shell, /closedTabs\.length > 0[\s\S]*?upsertWorkspaceLru\([\s\S]*?toWorkspaceDescriptor\(reopened/);
});

test('close-other-tabs flow confirms dirty workspaces and preserves pinned tabs', () => {
  assert.match(shell, /const closeOtherTabsSafely = \(keepPath: string\)/);
  assert.match(shell, /const dirty = closing\.filter\(\(tab\) => isWorkspaceDirty\(tab\.path\)\)/);
  assert.match(shell, /unsaved changes\. Close these tabs anyway\?/);
  assert.match(shell, /const closing = openTabs\.filter\(\(tab\) => tab\.path !== keepPath && !tab\.pinned\)/);
  assert.match(shell, /const confirmedPaths = new Set\(closing\.map\(\(tab\) => tab\.path\)\)/);
  assert.match(shell, /closeWorkspaceTab\(remainingDescriptors, descriptor\.key\)/);
  assert.match(shell, /if \(fullRoute !== keepPath\) navigateTo\(keepPath\)/);
});

test('user changes replace tabs and hide previous-user workspaces while preferences reload', () => {
  assert.match(shell, /const userIdChanged = tabOwnerRef\.current !== userId/);
  assert.match(shell, /const restoredTabs = restoreWorkspaceTabs\(loaded\.savedTabs, fullRoute, resolveTabLabel\)\.map\(/);
  assert.match(shell, /pendingWorkspaceTabRef\.current = \{ path: activeRouteTab\.path, financialYear: activeRouteTab\.financialYear \};\s*setSelectedFinancialYear\(activeRouteTab\.financialYear\)/);
  assert.match(shell, /setClosedTabs\(\[\]\)/);
  assert.match(shell, /if \(userIdChanged\) return/);
  assert.match(shell, /userIdChanged \|\| \(!currentUserProfile && !currentBranchId\)/);
  assert.match(shell, /!userIdChanged && prefs\.layoutMode !== 'focus' && prefs\.splitScreenPath/);
});

test('grid navigation handles arrows, paging, Home and End within bounds', () => {
  assert.equal(getNextDesktopGridRowIndex('ArrowDown', -1, 5, 2), 0);
  assert.equal(getNextDesktopGridRowIndex('ArrowUp', -1, 5, 2), 0);
  assert.equal(getNextDesktopGridRowIndex('ArrowDown', 4, 5, 2), 4);
  assert.equal(getNextDesktopGridRowIndex('PageDown', 1, 20, 6), 7);
  assert.equal(getNextDesktopGridRowIndex('PageUp', 4, 20, 6), 0);
  assert.equal(getNextDesktopGridRowIndex('Home', 8, 10, 3), 0);
  assert.equal(getNextDesktopGridRowIndex('End', 0, 10, 3), 9);
  assert.equal(getNextDesktopGridRowIndex('Escape', 0, 10, 3), null);
  assert.equal(getNextDesktopGridRowIndex('End', 0, 0, 3), null);
});

test('grid keyboard events leave interactive descendants alone and sortable headers are accessible', () => {
  const childTarget = { closest: (selector) => selector.includes('button') ? {} : null };
  const gridTarget = { closest: () => null };
  assert.equal(shouldHandleDesktopGridKeyboardTarget(childTarget), false);
  assert.equal(shouldHandleDesktopGridKeyboardTarget(gridTarget), true);
  assert.match(gridSource, /data-desktop-grid-scroll/);
  assert.match(gridSource, /aria-keyshortcuts=/);
  assert.match(gridSource, /aria-sort=/);
  assert.match(gridSource, /aria-label=\{`Sort by/);
  assert.match(gridSource, /scrollIntoView\(\{ block: 'nearest' \}\)/);
  assert.match(gridSource, /desktop-grid-region-\$\{desktopGridRowDomId\(moduleId, 'root'\)\}/);
  assert.match(gridSource, /getNextDesktopGridRowIndex\(e\.key, focusedRowIndex, allRows\.length, pageStep\)/);
  assert.match(gridSource, /setRenderLimit\(Math\.min\(allRows\.length, Math\.ceil\(\(next \+ 1\) \/ VIRTUAL_WINDOW_STEP\) \* VIRTUAL_WINDOW_STEP\)\)/);
  assert.match(gridSource, /onClick=\{\(event\) => \{\s*if \(!shouldHandleDesktopGridKeyboardTarget\(event\.target as HTMLElement\)\) return;/);
  assert.match(gridSource, /onDoubleClick=\{\(event\) => \{\s*if \(shouldHandleDesktopGridKeyboardTarget\(event\.target as HTMLElement\)\)/);
  assert.match(gridSource, /focusedRowIndex >= 0\s*\? idx === focusedRowIndex\s*: Boolean\(selectedRowId && row\.id === selectedRowId\)/);
  assert.match(reportViewerSource, /if \(!isElectronDesktopRuntime\(\) \|\| !shouldHandleDesktopGridKeyboardTarget/);
  assert.match(reportViewerSource, /getNextDesktopGridRowIndex\(event\.key, focusedRowIndex, rowCount, pageStep\)/);
  assert.match(reportViewerSource, /data-report-row-index=\{rowIndex\}/);
  assert.match(reportViewerSource, /isElectronDesktopRuntime\(\) \? 'region' : undefined/);
});

test('shared form fields connect labels, hints, required state, and validation to the control', () => {
  assert.match(formPrimitiveSource, /htmlFor=\{controlId\}/);
  assert.match(formPrimitiveSource, /'aria-labelledby':/);
  assert.match(formPrimitiveSource, /'aria-describedby':/);
  assert.match(formPrimitiveSource, /'aria-invalid': error \? true/);
  assert.match(formPrimitiveSource, /'aria-required': required \? true/);
  assert.match(formPrimitiveSource, /id=\{errorId\}[^\n]*role="alert"/);
});

test('workspace upsert preserves distinct record, branch, and financial-year contexts on one route', () => {
  const first = {
    portalId: 'principal', branchId: 'branch-a', financialYear: '2026-2027',
    path: '/dashboard/accounts', recordId: 'JV-100', label: 'Journal 100', pinned: false,
  };
  const second = { ...first, recordId: 'JV-101', label: 'Journal 101' };
  const third = { ...first, branchId: 'branch-b' };
  const fourth = { ...first, financialYear: '2025-26' };
  let tabs = [];
  for (const incoming of [first, second, third, fourth]) {
    tabs = upsertWorkspaceLru(tabs, incoming).tabs;
  }
  assert.equal(tabs.length, 4);
  assert.equal(new Set(tabs.map((tab) => tab.key)).size, 4);
  assert.equal(tabs.find((tab) => tab.recordId === 'JV-101').branchId, 'branch-a');
  assert.equal(buildCanonicalWorkspaceKey(first), tabs[0].key);
});

test('workspace close refuses an ambiguous legacy path and closes exact canonical keys', () => {
  const contexts = ['JV-100', 'JV-101'].map((recordId) => {
    const descriptor = {
      portalId: 'principal', branchId: 'branch-a', financialYear: '2026-2027',
      path: '/dashboard/accounts', recordId, label: recordId, pinned: false, dirty: false,
    };
    return { ...descriptor, key: buildCanonicalWorkspaceKey(descriptor), lastAccessedAt: 1 };
  });
  const ambiguous = closeWorkspaceTab(contexts, '/dashboard/accounts');
  assert.equal(ambiguous.tabs.length, 2);
  assert.equal(ambiguous.closedStack.length, 0);
  const exact = closeWorkspaceTab(contexts, contexts[1].key);
  assert.deepEqual(Array.from(exact.tabs, (tab) => tab.recordId), ['JV-100']);
  assert.equal(exact.closedStack[0].descriptor.recordId, 'JV-101');
  const legacyUnique = closeWorkspaceTab([contexts[0]], '/dashboard/accounts');
  assert.equal(legacyUnique.tabs.length, 0);
});

test('workspace context revalidation rebuilds canonical keys when the authorized context changes', () => {
  const oldContext = {
    portalId: 'principal', branchId: 'branch-a', financialYear: '2025-2026',
    path: '/dashboard', label: 'Dashboard', pinned: true, lastAccessedAt: 1,
  };
  const result = revalidateWorkspacesForContext([
    { ...oldContext, key: buildCanonicalWorkspaceKey(oldContext) },
  ], { portalId: 'auditor', branchId: 'branch-a', financialYear: '2026-2027' });
  assert.equal(result.authorizedTabs.length, 1);
  assert.equal(result.authorizedTabs[0].portalId, 'auditor');
  assert.equal(result.authorizedTabs[0].financialYear, '2025-2026');
  assert.equal(result.authorizedTabs[0].key, buildCanonicalWorkspaceKey(result.authorizedTabs[0]));
});

test('P00 expanded register preserves every baseline surface ID, source, control and disposition', () => {
  const baselineRows = readCsv('docs/desktop-6-0-surface-review.csv');
  const expandedRows = readCsv('docs/sgpc-ledger-desktop-6.0-surface-register.csv');
  const expandedById = new Map(expandedRows.map((row) => [row.surface_id, row]));
  assert.equal(baselineRows.length, 2048);
  assert.equal(expandedRows.length, 24326);
  assert.equal(expandedById.size, expandedRows.length);

  for (const baseline of baselineRows) {
    const row = expandedById.get(baseline.surface_id);
    assert.ok(row, `missing baseline surface ${baseline.surface_id}`);
    assert.equal(row.surface_type, 'baseline_review_row');
    assert.equal(row.route_or_destination, baseline.route, baseline.surface_id);
    assert.equal(row.label_or_control, baseline.control, baseline.surface_id);
    assert.equal(row.baseline_disposition, baseline.disposition, baseline.surface_id);
    const source = baseline.baseline_source.match(/^(.*)#L(\d+)$/);
    assert.equal(row.source_file, source ? source[1] : baseline.baseline_source, baseline.surface_id);
    assert.equal(row.source_line, source ? source[2] : '', baseline.surface_id);
    assert.ok(row.current_source_mapping, `missing current symbol mapping for ${baseline.surface_id}`);
    assert.notEqual(row.source_mapping_status, 'unresolved-source-reference', baseline.surface_id);
  }

  assert.equal(expandedRows.filter((row) => row.surface_type === 'baseline_unclassified_source').length, 483);
  assert.equal(expandedRows.filter((row) => row.source_mapping_status === 'manually-remapped-current-symbol').length, 3);
  assert.equal(expandedRows.filter((row) => row.surface_type === 'baseline_review_row' && row.current_source_mapping).length, 2048);

  const before = JSON.parse(fs.readFileSync(path.join(root, 'docs/ui-evidence/desktop-shell-6.0-before.json'), 'utf8'));
  const after = JSON.parse(fs.readFileSync(path.join(root, 'docs/ui-evidence/desktop-shell-6.0-after.json'), 'utf8'));
  assert.deepEqual(before.viewport, after.viewport);
  assert.equal(before.workspaceSemanticsVerified, false);
  assert.equal(after.workspaceSemanticsVerified, true);
});
