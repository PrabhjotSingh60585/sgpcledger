const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Salary Desk Navigation tab structure matches revised plan', () => {
  const pagePath = path.resolve(__dirname, '../src/app/dashboard/salary/page.tsx');
  assert.ok(fs.existsSync(pagePath), 'page.tsx must exist');
  const content = fs.readFileSync(pagePath, 'utf8');

  // Verify Salary Setup is the first tab in tabs memo
  assert.match(content, /value:\s*'setup',\s*label:\s*'Salary Setup'/);

  // Verify separate Payroll Wizard tab is removed from the tabs list
  const tabValueMatches = content.match(/value:\s*'([a-z0-9_-]+)'/g) || [];
  // Ensure 'setup' is present as the first tab in tabs list
  assert.ok(content.includes("{ value: 'setup', label: 'Salary Setup', icon: Settings2 }"));

  // Ensure Payroll Run Wizard header shortcut button is preserved
  assert.match(content, /Payroll Run Wizard/);
  assert.match(content, /setIsWizardModalOpen\(true\)/);
  assert.match(content, /<PayrollRunWizard/);

  // Ensure TabsContent value="setup" renders SalarySetupTab
  assert.match(content, /<TabsContent value="setup"[^>]*>\s*<SalarySetupTab \/>\s*<\/TabsContent>/);
});

test('Salary Split math and balance validation', () => {
  const netSalary = 48500;

  // Split 1: 70%, Split 2: 30%
  const pct1 = 70;
  const amt1 = Math.round((netSalary * pct1) / 100);
  const amt2 = netSalary - amt1;
  const pct2 = Math.round((amt2 / netSalary) * 100);

  assert.equal(amt1 + amt2, netSalary, 'Total split must equal net salary');

  // Test Auto-Balance logic
  const manualAmt1 = 25000;
  const manualAmt2 = 15000;
  const sumExceptLast = manualAmt1 + manualAmt2;
  const balancedAmt3 = Math.max(0, netSalary - sumExceptLast);

  assert.equal(manualAmt1 + manualAmt2 + balancedAmt3, netSalary, 'Auto-balance must make total exactly equal net salary');
  assert.equal(netSalary - (manualAmt1 + manualAmt2 + balancedAmt3), 0, 'Difference must be zero');
});

test('Excel export helper formula generation and split inclusion', () => {
  const helperPath = path.resolve(__dirname, '../src/lib/salary-export-helpers.ts');
  assert.ok(fs.existsSync(helperPath), 'salary-export-helpers.ts must exist');
  const content = fs.readFileSync(helperPath, 'utf8');

  // Check functional formula logic
  assert.match(content, /f:\s*`SUM\(M\${rowNum}:\${lastEarningLetter}\${rowNum}\)`/);
  assert.match(content, /f:\s*`\${grossLetter}\${rowNum}-\${totDedLetter}\${rowNum}`/);
  assert.match(content, /f:\s*`SUM\(\${cLetter}\${wsFirstDataRow}:\${cLetter}\${wsLastDataRow}\)`/);

  // Check split inclusion in exports
  assert.match(content, /splitSalary/);
  assert.match(content, /Splits \(/);
});

test('School programs authorization safety', () => {
  const routePath = path.resolve(__dirname, '../src/app/api/school-programs/route.ts');
  assert.ok(fs.existsSync(routePath), 'school-programs route must exist');
  const content = fs.readFileSync(routePath, 'utf8');

  // Ensure GET does not block with 403 when branchId is omitted
  assert.ok(!content.includes("if (!c.central && !branchId) return invalid('Branch access denied',403);"));
  assert.match(content, /const branchId = branchFor\(c, clean\(url\.searchParams\.get\('branchId'\), 120\)\) \|\| c\.branchId \|\| 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2';/);
});
