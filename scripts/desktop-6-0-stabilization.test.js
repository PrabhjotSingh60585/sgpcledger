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
  fn(require, mod, mod.exports, fullPath, path.dirname(fullPath));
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

// 4. AI-01, AI-02, AI-03: NVIDIA NIM router, SSRF guard, Copilot grounding, keyless fallback disabled
{
  const router = loadTsModule('src/lib/ai/provider-router.ts');
  const diags = router.getAiProviderDiagnostics();
  assert.ok(diags.some((d) => d.provider === 'nvidia_nim'), 'provider-router must expose nvidia_nim diagnostics');
  assert.ok(diags.some((d) => d.provider === 'openai'), 'provider-router must expose openai diagnostics');

  const copilotSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/api/desktop-copilot/route.ts'), 'utf8');
  assert.equal(copilotSrc.includes('sanitizeNumber(rawContext.bankPct, 100)'), false, 'Copilot must not fabricate 100% bankPct');
  assert.ok(copilotSrc.includes('sanitizeOptionalPct(rawContext.bankPct)'), 'Copilot must preserve null/unknown percentages');

  const hubSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/desktop/desktop-os-5-hub.tsx'), 'utf8');
  assert.equal(hubSrc.includes('pendingSalaries: (data.salaries || []).length'), false, 'Hub must not count all salaries as pending');

  const scanBillSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/api/scan-bill/route.ts'), 'utf8');
  assert.ok(scanBillSrc.includes("SCAN_BILL_KEYLESS_FALLBACK === 'true'"), 'Keyless Pollinations fallback must be disabled by default');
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
}

console.log('ALL DESKTOP 6.0 STABILIZATION TESTS PASSED.');
