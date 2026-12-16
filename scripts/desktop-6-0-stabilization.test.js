const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTsModule(relPath) {
  const fullPath = path.resolve(process.cwd(), relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    fileName: fullPath,
  });
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', transpiled.outputText);
  fn(id => id === './provider-catalog' ? loadTsModule('src/lib/ai/provider-catalog.ts') : require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

console.log('Running Desktop 6.0 Stabilization & Regression Closure tests...');

// 1. CAL-01: Safe arithmetic parser replaces eval()
{
  const calcSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/calculator/floating-calculator.tsx'), 'utf8');
  assert.equal(calcSrc.includes('eval('), false, 'floating-calculator.tsx must NEVER call eval()');
  assert.ok(calcSrc.includes('evaluateSafeArithmetic('), 'floating-calculator.tsx must use evaluateSafeArithmetic');

  const safeArith = loadTsModule('src/lib/calculator/safe-arithmetic.ts');
  assert.equal(safeArith.evaluateSafeArithmetic('100 + 25 × 2'), 150);
  assert.equal(safeArith.evaluateSafeArithmetic('(1000 ÷ 4) - 50'), 200);
  assert.equal(safeArith.evaluateSafeArithmetic('0.1 + 0.2'), 0.3);
  assert.equal(safeArith.evaluateSafeArithmetic('-45.5 + 10'), -35.5);
  assert.throws(() => safeArith.evaluateSafeArithmetic('10 / 0'), /Division by zero/);
  assert.throws(() => safeArith.evaluateSafeArithmetic('process.exit(1)'), /Unsupported token/);
}

// 2. PAY-01 & PAY-03: Period refresh loop elimination
{
  const sheetSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/salary/attendance-spreadsheet-dialog.tsx'), 'utf8');
  assert.ok(sheetSrc.includes('prevInitialPeriodRef'), 'attendance-spreadsheet-dialog must use prevInitialPeriodRef single-source guard');
  assert.ok(sheetSrc.includes('commitPeriod('), 'attendance-spreadsheet-dialog must commit user period changes explicitly');
  assert.equal(sheetSrc.includes('onPeriodChange?.(month, year);\n  }, [month, year'), false, 'ping-pong broadcast effect must be removed');

  const salaryTabSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/dashboard/salary/salary-tab.tsx'), 'utf8');
  assert.ok(salaryTabSrc.includes('totalDaysInMonth, selectedMonth, selectedYear]'), 'handleEmployeeChange must include selectedMonth & selectedYear');
  assert.ok(salaryTabSrc.includes('consumedAttendanceHandoffRef'), 'URL attendance handoff must be guarded as one-shot');
}

// 3. INF-01 & INF-02: Infrastructure command registry entry & preview labeling
{
  const regSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/desktop-command-registry.ts'), 'utf8');
  assert.ok(regSrc.includes("code: 'INF'"), 'Infrastructure command INF must be registered');
  assert.ok(regSrc.includes("'/dashboard/infrastructure-5'"), 'INF command must target /dashboard/infrastructure-5');
  assert.ok(regSrc.includes('(Preview)'), 'INF command must transparently label prototype as Preview');
}

// 4. AI-01, AI-02, AI-03: Vercel AI Gateway router, fixed endpoint, Copilot grounding, keyless fallback disabled
{
  const router = loadTsModule('src/lib/ai/provider-router.ts');
  const diags = router.getAiProviderDiagnostics();
  assert.deepEqual(diags.map(d => d.provider), ['vercel_gateway'], 'provider-router exposes only Vercel AI Gateway');

  const copilotSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/api/desktop-copilot/route.ts'), 'utf8');
  assert.equal(copilotSrc.includes('sanitizeNumber(rawContext.bankPct, 100)'), false, 'Copilot must not fabricate 100% bankPct');
  assert.ok(!copilotSrc.includes('rawContext.bankPct') && copilotSrc.includes('pendingSalaries: number | null'), 'Copilot must preserve null/unknown percentages');

  const hubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/desktop/desktop-os-5-hub.tsx'), 'utf8');
  assert.equal(hubSrc.includes('pendingSalaries: (data.salaries || []).length'), false, 'Hub must not count all salaries as pending');

  const scanBillSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/api/scan-bill/route.ts'), 'utf8');
  assert.ok(!scanBillSrc.includes('pollinations.ai') && scanBillSrc.includes('requestAdvisoryChatCompletion'), 'Keyless Pollinations fallback must be disabled by default');
}

// 5. Phase 6B: Daily Closing Integrity & Branch Dashboard Information Centre
{
  const closingApiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/api/branch/daily-closing/route.ts'), 'utf8');
  assert.ok(closingApiSrc.includes("existing.status === 'locked' && body.status !== 'draft'"), 'Daily closing API must block locked->locked overwrite unless idempotent replay');
  assert.ok(closingApiSrc.includes('Number.isFinite(Number(v))'), 'Daily closing API must validate finite numbers');

  const wizardSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/dashboard/daily-closing-wizard.tsx'), 'utf8');
  assert.equal(wizardSrc.includes('Math.max(0, openingCash + cashReceivedToday - cashPaidToday)'), false, 'Wizard must not clamp negative expected closing cash to 0');
  assert.ok(wizardSrc.includes('if (!response.ok || responseJson?.error)'), 'Wizard must verify server HTTP response before showing closed toast');

  const coverageCsv = fs.readFileSync(path.resolve(process.cwd(), 'docs/branch-dashboard-coverage.csv'), 'utf8');
  assert.ok(coverageCsv.includes('infrastructure,Infrastructure (Preview),Operations,/dashboard/infrastructure-5,prototype'), 'Coverage matrix must classify infrastructure as prototype');
}

// 6. Post-Dashboard Upgrade (A01, A02, A07, A08)
{
  const backup = loadTsModule('src/lib/offline/backup-manifest.ts');
  assert.equal(backup.isAllowlistedBackupKey('sgpc_desktop_prefs_u1'), true);
  assert.equal(backup.isAllowlistedBackupKey('sgpc_auth_token'), false);
  assert.equal(backup.isAllowlistedBackupKey('sgpc_firebase_secret'), false);
  const crossBranch = backup.validateBackupRestorePayload(
    { branchId: 'branch_a', localStorageData: { sgpc_desktop_prefs_u1: '{}' } },
    'branch_b'
  );
  assert.equal(crossBranch.valid, false);

  const policy = loadTsModule('src/lib/workflows/policy-evaluator.ts');
  const blockedStudent = policy.evaluateWorkflowRuleDryRun({ ruleId: 'bank_utr_to_journal', userRole: 'student', unmatchedBankTxns: 2 });
  assert.equal(blockedStudent.outcome, 'BLOCKED');
  const noMatchCash = policy.evaluateWorkflowRuleDryRun({ ruleId: 'fee_cash_deposit_threshold', userRole: 'branch', cashReceiptsToday: 12000 });
  assert.equal(noMatchCash.outcome, 'NO_MATCH');
  const passedCash = policy.evaluateWorkflowRuleDryRun({ ruleId: 'fee_cash_deposit_threshold', userRole: 'branch', cashReceiptsToday: 75000 });
  assert.equal(passedCash.outcome, 'PASSED');

  const gridSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/desktop/desktop-data-grid.tsx'), 'utf8');
  assert.ok(gridSrc.includes('useWindowedVirtual'), 'DesktopDataGrid must use bounded windowed virtualization');

  const gatewaySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/desktop/sgpc-gateway-dialog.tsx'), 'utf8');
  assert.ok(gatewaySrc.includes('expHits') && gatewaySrc.includes('stuHits') && gatewaySrc.includes('rcptHits'), 'Gateway must use independent per-category result caps');
}

// 7. Motion Tokens, Reduced Motion, & Restrained UI Primitives
{
  const tokensCss = fs.readFileSync(path.resolve(process.cwd(), 'src/styles/desktop-tokens.css'), 'utf8');
  assert.ok(tokensCss.includes('--desktop-motion-fast: 100ms'), 'desktop-tokens.css must define --desktop-motion-fast');
  assert.ok(tokensCss.includes('prefers-reduced-motion: reduce'), 'desktop-tokens.css must respect prefers-reduced-motion');
  assert.ok(tokensCss.includes('[data-sgpc-reduced-motion="1"]'), 'desktop-tokens.css must support desktop reduced motion attribute');

  const dialogSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ui/dialog.tsx'), 'utf8');
  assert.ok(dialogSrc.includes('bg-slate-950/45'), 'DialogOverlay must use subdued slate-950/45 backdrop');

  const sheetSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ui/sheet.tsx'), 'utf8');
  assert.ok(sheetSrc.includes('bg-slate-950/45'), 'SheetOverlay must use subdued slate-950/45 backdrop');
  assert.equal(sheetSrc.includes('duration-500'), false, 'Sheet must not use slow 500ms duration');

  const alertDialogSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ui/alert-dialog.tsx'), 'utf8');
  assert.ok(alertDialogSrc.includes('bg-slate-950/45'), 'AlertDialogOverlay must use subdued slate-950/45 backdrop');

  const toastSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ui/toast.tsx'), 'utf8');
  assert.ok(toastSrc.includes('opacity-75'), 'ToastClose must remain visibly discoverable');

  const skeletonSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ui/skeleton.tsx'), 'utf8');
  assert.ok(skeletonSrc.includes('motion-reduce:animate-none'), 'Skeleton must disable pulse under reduced motion');

  const popoverSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ui/popover.tsx'), 'utf8');
  assert.ok(popoverSrc.includes('duration-100'), 'PopoverContent must use restrained 100ms duration');

  const selectSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ui/select.tsx'), 'utf8');
  assert.ok(selectSrc.includes('duration-100'), 'SelectContent must use restrained 100ms duration');

  const tooltipSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ui/tooltip.tsx'), 'utf8');
  assert.ok(tooltipSrc.includes('duration-100'), 'TooltipContent must use restrained 100ms duration');

  const tabsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ui/tabs.tsx'), 'utf8');
  assert.equal(tabsSrc.includes('transition-all'), false, 'TabsTrigger must use explicit transition properties');

  const progressSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ui/progress.tsx'), 'utf8');
  assert.ok(progressSrc.includes('transition-transform'), 'Progress indicator must use transition-transform');

  const dropdownSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ui/dropdown-menu.tsx'), 'utf8');
  assert.ok(dropdownSrc.includes('duration-100'), 'DropdownMenu must use restrained 100ms duration');
}

// 8. M15 Infrastructure Category, M12 Tab Opening Sound, M13 Launcher, M14 EN/PA Parity
{
  const cmdRegSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/desktop-command-registry.ts'), 'utf8');
  assert.ok(
    cmdRegSrc.includes("{ id: 'infrastructure', label: 'Infrastructure', punjabiLabel: 'ਬੁਨਿਆਦੀ ਢਾਂਚਾ ਪ੍ਰਬੰਧਨ', keyGuideLetter: 'B'"),
    'infrastructure category with KeyGuide letter B and Punjabi label must exist'
  );
  assert.ok(
    cmdRegSrc.includes("code: 'INF', label: 'Infrastructure Management (Preview)'") &&
      cmdRegSrc.includes("category: 'infrastructure'") &&
      cmdRegSrc.includes("keyGuideKey: 'I'"),
    'INF command must belong to infrastructure category with keyGuideKey I'
  );
  assert.ok(
    cmdRegSrc.includes("cat.id === 'infrastructure'"),
    'developer category filter must include infrastructure'
  );

  const featRegSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/desktop-feature-registry.ts'), 'utf8');
  assert.equal(
    featRegSrc.includes("id: 'feat:INF5'"),
    false,
    'Duplicate feat:INF5 registration must be removed'
  );

  const wavPath = path.resolve(process.cwd(), 'public/audio/sgpc-tab-open-signature.wav');
  assert.ok(fs.existsSync(wavPath), 'First-party tab-opening WAV signature must exist');
  assert.equal(fs.statSync(wavPath).size, 17324, 'WAV must be 180ms 48kHz 16-bit mono PCM (17324 bytes)');

  const prefsMod = loadTsModule('src/lib/desktop-preferences.ts');
  assert.equal(prefsMod.DEFAULT_DESKTOP_PREFERENCES.tabOpeningSoundEnabled, false, 'Tab opening sound must default OFF');

  const soundSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/desktop-tab-sound.ts'), 'utf8');
  assert.ok(soundSrc.includes('MIN_BURST_INTERVAL_MS = 200'), 'Tab sound must suppress rapid bursts < 200ms');

  const shellSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/desktop/desktop-app-shell.tsx'), 'utf8');
  assert.ok(shellSrc.includes("id: 'tab-opening-sound'"), 'Tools panel must expose Tab Opening Sound toggle');

  const keyguideSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/desktop/sgpc-keyguide.tsx'), 'utf8');
  assert.ok(keyguideSrc.includes('useLanguage()'), 'KeyGuide must subscribe to reactive useLanguage()');

  const launcherSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/desktop/desktop-portal-launcher.tsx'), 'utf8');
  assert.ok(launcherSrc.includes('punjabiDescription:'), 'Launcher portals must have Punjabi descriptions');
  assert.equal(launcherSrc.includes('animate-spin'), false, 'Launcher must not use decorative animate-spin');
  assert.equal(launcherSrc.includes('animate-ping'), false, 'Launcher must not use decorative animate-ping');
  assert.equal(launcherSrc.includes('duration-1000'), false, 'Launcher must not use 1000ms hover sweep');
  assert.ok(launcherSrc.includes("engineStatus: 'checking'"), 'Launcher must initialize engineStatus as checking');
}

// 9. Reopened P0 Report Completeness (RPT-13, RPT-14, RPT-16) & Phase 5B Provider Policy
{
  const feeDatasetSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/fee-reports-dataset.ts'), 'utf8');
  assert.equal(feeDatasetSrc.includes('.slice(0, 50)'), false, 'RPT-13: fee-activity must not slice dataset to 50 rows');
  assert.equal(feeDatasetSrc.includes("'Audited & Verified'"), false, 'RPT-13: fee-activity must not fabricate Audited & Verified on roster rows');
  assert.equal(feeDatasetSrc.includes('const positional = configuredIndex >= 0'), false, 'RPT-16: fee template mapping must not guess by column position');

  const classFeeSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/dashboard/reports/class-fee-summary/page.tsx'), 'utf8');
  assert.ok(classFeeSrc.includes("useState<string>('live')"), 'RPT-14: class-fee-summary must default to live institutional dataset');
  assert.equal(classFeeSrc.includes("schoolName: 'BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA'"), false, 'RPT-14: class-fee-summary must not hardcode Nabha school name for live data');
  assert.equal(classFeeSrc.includes('liveSystemDataset.rows.length > 0 ? liveSystemDataset : OFFICIAL_SGPC_FEE_DATA_2025_26'), false, 'RPT-14: class-fee-summary must not fall back to 2025-26 archive when live rows are empty');
  assert.ok(classFeeSrc.includes('isRealizedFeeReceipt'), 'RPT-14: live fee totals must exclude pending/cancelled/unverified receipts');
  const salaryPdfDialogSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/salary/salary-pdf-formatting-dialog.tsx'), 'utf8');
  assert.ok(salaryPdfDialogSrc.includes('Center All Text'), 'Salary PDF: final-review formatting must expose center-all-text');
  assert.ok(salaryPdfDialogSrc.includes('isAllTextCentered'), 'Salary PDF: center-all-text preference must be saved');
  assert.ok(classFeeSrc.includes('liveSession'), 'RPT-14: live fee report must use the active financial session label');
  assert.equal((classFeeSrc.match(/'Concession'/g) || []).length >= 1, true, 'RPT-14: comparative PDF must include fee concession');

  const copilotRouteSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/api/desktop-copilot/route.ts'), 'utf8');
  assert.equal(copilotRouteSrc.includes("? body.preferredProvider\r\n      : 'auto'") || copilotRouteSrc.includes("? body.preferredProvider\n      : 'auto'"), false, 'Phase 5B: Copilot route must not force implicit auto override over SGPC_AI_PROVIDER');
}

// 10. Quality & Launch Reliability Fixes (Q01, Q03, Q04, Q05, Q06)
{
  const pkgSrc = fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8');
  assert.ok(pkgSrc.includes('"test:6-0"') && pkgSrc.includes('"test:release"'), 'Q01: package.json must include test:6-0 and test:release');

  const dashRegSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/dashboard/branch-dashboard-registry.ts'), 'utf8');
  assert.equal(dashRegSrc.includes("'/dashboard/fees'"), false, 'Q03: branch-dashboard-registry must use /dashboard/fee-management');
  assert.equal(dashRegSrc.includes("'/dashboard/students'"), false, 'Q03: branch-dashboard-registry must use canonical student route');
  assert.equal(dashRegSrc.includes("'/dashboard/purchases'"), false, 'Q03: branch-dashboard-registry must use /dashboard/bill-management');
  assert.equal(dashRegSrc.includes("'main_branch'"), false, 'Q04: branch-dashboard-registry must not fall back to main_branch');
  assert.ok(dashRegSrc.includes('Asia/Kolkata'), 'Q04: branch-dashboard-registry must use local Asia/Kolkata business date');
  assert.ok(dashRegSrc.includes("'Undated'"), 'Q05: undated exceptions must be classified as Undated instead of Overdue');

  const gridSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/desktop/desktop-data-grid.tsx'), 'utf8');
  assert.ok(gridSrc.includes('focusedRowId'), 'Q06: DesktopDataGrid must track stable focusedRowId across virtual windows');
  assert.ok(gridSrc.includes('!useWindowedVirtual && enableVirtualSlice'), 'Q06: Load more rows button must be omitted when windowed virtualization is active');
}

// ---------------------------------------------------------------------------
// 14. AI Connect Centre (Function Registry, API Route, Dashboard UI)
// ---------------------------------------------------------------------------
{
  const registryPath = path.resolve(process.cwd(), 'src/lib/ai/function-registry.ts');
  assert.ok(fs.existsSync(registryPath), '14.1: src/lib/ai/function-registry.ts must exist');
  const registrySrc = fs.readFileSync(registryPath, 'utf8');
  assert.ok(registrySrc.includes('AI_FUNCTION_REGISTRY'), '14.2: function-registry must export AI_FUNCTION_REGISTRY');
  assert.ok(registrySrc.includes('routeTaskToEngine'), '14.3: function-registry must export routeTaskToEngine');
  const requiredFns = [
    'getFeeOutstanding',
    'analysePayroll',
    'reconcileAttendance',
    'generateReport',
    'compareQuotations',
    'analyseBudgetVariance',
    'suggestLedgerMapping',
    'generateQuestionPaper',
    'suggestSubstitution',
    'prepareAuditSummary',
  ];
  for (const fnName of requiredFns) {
    assert.ok(registrySrc.includes(fnName), `14.4: AI_FUNCTION_REGISTRY must include ${fnName}`);
  }
  assert.ok(registrySrc.includes("sensitivity === 'sensitive_local'") && registrySrc.includes("'deterministic'"), '14.5: routeTaskToEngine must route sensitive tasks to deterministic processing');

  const apiPath = path.resolve(process.cwd(), 'src/app/api/ai-connect/route.ts');
  assert.ok(fs.existsSync(apiPath), '14.6: src/app/api/ai-connect/route.ts must exist');
  const apiSrc = fs.readFileSync('src/lib/ai/connect-api.ts', 'utf8');
  assert.ok(apiSrc.includes('getAiProviderDiagnostics'), '14.7: ai-connect API must use getAiProviderDiagnostics');
  assert.ok(apiSrc.includes('test_provider') && apiSrc.includes('route_command'), '14.8: ai-connect API must support test_provider and route_command');

  const uiPath = path.resolve(process.cwd(), 'src/app/dashboard/ai-connect/page.tsx');
  assert.ok(fs.existsSync(uiPath), '14.9: src/app/dashboard/ai-connect/page.tsx must exist');
  const uiSrc = fs.readFileSync(uiPath, 'utf8');
  assert.ok(uiSrc.includes('AI Connect Centre'), '14.10: AI Connect Centre page must render title');
  assert.ok(uiSrc.includes('ERP Function Registry') && uiSrc.includes('Security'), '14.11: AI Connect Centre page must include registry and security tabs');
}

// ---------------------------------------------------------------------------
// 15. Stable 1.0 Final Stabilization (Slide Recovery, Default NextGen, Floating Toolbar)
// ---------------------------------------------------------------------------
{
  const slideErrorPath = path.resolve(process.cwd(), 'src/app/dashboard/error.tsx');
  assert.ok(fs.existsSync(slideErrorPath), '15.1: src/app/dashboard/error.tsx must exist for slide-level recovery');
  const slideErrorSrc = fs.readFileSync(slideErrorPath, 'utf8');
  assert.ok(slideErrorSrc.includes('Retry Slide') && slideErrorSrc.includes('reset()'), '15.2: dashboard error boundary must provide Retry Slide');

  const layoutSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/dashboard/layout.tsx'), 'utf8');
  assert.ok(layoutSrc.includes('activeFloatingTool') && layoutSrc.includes('<FloatingVoiceControl'), '15.3: dashboard layout must unify FloatingVoiceControl and FloatingCalculator without overlap');

  const calcSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/calculator/floating-calculator.tsx'), 'utf8');
  assert.ok(calcSrc.includes('lastTargetInputRef') && calcSrc.includes('Insert'), '15.4: FloatingCalculator must support inserting results into active form fields');

  const sidebarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/layout/sidebar.tsx'), 'utf8');
  assert.ok(sidebarSrc.includes("'/dashboard/ai-connect'"), '15.5: sidebar must link to /dashboard/ai-connect');
}

// ---------------------------------------------------------------------------
// 16. AI Connect Settings, Communication/Manual/Google Fixes, Attendance Save Lock
// ---------------------------------------------------------------------------
{
  const aiPageSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/dashboard/ai-connect/page.tsx'), 'utf8');
  assert.ok(aiPageSrc.includes('<AiConfiguration '), '16.1: AI Connect Centre must mount AiConfiguration settings UI');
  assert.ok(aiPageSrc.includes('Authorization: `Bearer ${token}`'), '16.2: AI Connect Centre must send Bearer auth token');

  const commPageSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/dashboard/communication/page.tsx'), 'utf8');
  assert.ok(commPageSrc.includes('Suspense'), '16.3: communication page must wrap CommunicationHub in Suspense');
  const commHubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/communication/communication-hub.tsx'), 'utf8');
  assert.ok(commHubSrc.includes('Authorization: `Bearer ${token}`'), '16.4: communication hub workflow fetch must include Bearer auth token');

  const manualPageSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/dashboard/user-manual/page.tsx'), 'utf8');
  assert.ok(manualPageSrc.includes('Suspense'), '16.5: user-manual page must wrap UserManualClient in Suspense');

  const googlePageSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/dashboard/google-integrations/page.tsx'), 'utf8');
  assert.ok(googlePageSrc.includes('Suspense'), '16.6: google-integrations page must wrap GoogleIntegrationsSuite in Suspense');

  const detailedAttSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/dashboard/salary/detailed-attendance-report.tsx'), 'utf8');
  assert.ok(!detailedAttSrc.includes('handleTimeEdit('), '16.7: detailed-attendance-report must keep biometric punch timing read-only (no editable time inputs)');
  assert.ok(detailedAttSrc.includes('s.attendanceLocked'), '16.8: detailed-attendance-report must persist lock from salary attendanceLocked flag');

  const attTabSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/dashboard/salary/attendance-tab.tsx'), 'utf8');
  assert.ok(attTabSrc.includes("OD: 'CL'") && attTabSrc.includes("CL: 'ML'"), '16.9: attendance-tab must cycle CL and ML along with HD, OD, and LWP');
  assert.ok(attTabSrc.includes('existingSalaryRow?.attendanceLocked'), '16.10: attendance-tab must honor persisted attendanceLocked state');

  const indAttSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/dashboard/salary/individual-attendance-tab.tsx'), 'utf8');
  assert.ok(indAttSrc.includes('Timing · Read-Only'), '16.11: individual-attendance-tab must mark punch timings read-only');
  assert.ok(indAttSrc.includes('isRowLocked(row)') && indAttSrc.includes('attendanceLocked: true'), '16.12: individual-attendance-tab must lock CL/ML/HD/OD/LWP after Save');
}

console.log('ALL DESKTOP 6.0 STABILIZATION TESTS PASSED.');
