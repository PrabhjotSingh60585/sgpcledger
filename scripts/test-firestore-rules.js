/**
 * SGPC Ledger — Firestore Rules Security & Syntax Validator
 * Validates that firestore.rules exists, has valid rule structure,
 * and contains all mandatory branch-isolation and role-separation helpers.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

function testFirestoreRules() {
  const rulesPath = path.resolve(__dirname, '..', 'firestore.rules');
  if (!fs.existsSync(rulesPath)) {
    throw new Error('Critical: firestore.rules file was not found at root repository directory.');
  }

  const content = fs.readFileSync(rulesPath, 'utf8').replace(/\r\n/g, '\n');

  // 1. Syntax & Version checks
  assert.match(content, /rules_version\s*=\s*'2';/, 'Firestore rules must use rules_version 2');
  assert.match(content, /service\s+cloud\.firestore/, 'Must declare service cloud.firestore');
  assert.match(content, /match\s+\/databases\/\{database\}\/documents/, 'Must match database documents root');

  // 2. Required Security & Multi-tenant Isolation Functions
  const requiredHelpers = [
    'isSignedIn',
    'isSuperAdmin',
    'isAdmin',
    'isSecretaryEducation',
    'isHeadOffice',
    'isBranch',
    'isActiveUser',
    'hasCompletedTwoFactor',
    'canAccessBranch',
    'canReadBranch',
    'belongsToBranch',
  ];

  const missingHelpers = [];
  for (const helper of requiredHelpers) {
    const fnRegex = new RegExp(`function\\s+${helper}\\s*\\(`, 'm');
    if (!fnRegex.test(content)) {
      missingHelpers.push(helper);
    }
  }

  if (missingHelpers.length > 0) {
    throw new Error(`Critical security helpers missing from firestore.rules: ${missingHelpers.join(', ')}`);
  }

  // 3. Operational segregation: SuperAdmin must NOT bypass branch operational approvals
  assert.match(
    content,
    /canUseOperationalWorkflow/,
    'Operational workflow rules must exist to separate system administration from branch financial operations'
  );

  // 4. Authoritative financial collections must enforce the configured 2FA claim
  // because report pages also use direct Firestore listeners, not only API routes.
  for (const collectionName of [
    'accounting_journal_entries',
    'accounting_source_events',
    'accounting_posting_mappings',
    'accounting_posting_exceptions',
  ]) {
    const block = content.match(new RegExp(`match\\s+/${collectionName}/\\{[^}]+\\}\\s*\\{([\\s\\S]*?)\\r?\\n\\s*\\}`));
    assert.ok(block, `Missing Firestore rule block for ${collectionName}`);
    assert.match(block[1], /allow read, list: if[^;]*hasCompletedTwoFactor\(\)/,
      `Financial reads for ${collectionName} must enforce two-factor verification`);
  }

  const salaryStructureRules = content.match(/match\s+\/salary_structures\/\{[^}]+\}\s*\{([\s\S]*?)\r?\n\s*\}/);
  assert.ok(salaryStructureRules, 'Missing salary structure Firestore rules');
  assert.match(salaryStructureRules[1], /allow create: if canManageSalaryStructure\(request\.resource\.data\.branchId\)/,
    'Salary structure creation must enforce salary-configuration authorization');
  assert.match(salaryStructureRules[1], /allow update: if resource\.data\.branchId == request\.resource\.data\.branchId/,
    'Salary structure updates must not move records across branches');
  assert.match(salaryStructureRules[1], /request\.resource\.data\.get\('revision', 1\) == resource\.data\.get\('revision', 0\) \+ 1/,
    'Salary structure updates must atomically advance the revision');
  assert.match(salaryStructureRules[1], /allow update: if[\s\S]*canUpdateSalaryStructure\(resource\.data\.branchId\)/,
    'Salary structure updates must enforce lock state and role authorization');
  assert.match(salaryStructureRules[1], /allow delete: if canDeleteSalaryStructure\(resource\.data\.branchId\)/,
    'Salary structure deletion must enforce salary-configuration authorization');

  const salaryStructurePermission = content.match(/function\s+canManageSalaryStructure\s*\([^)]*\)\s*\{([\s\S]*?)\r?\n\s*\}/);
  assert.ok(salaryStructurePermission, 'Missing salary configuration authorization helper');
  assert.match(salaryStructurePermission[1], /hasCompletedTwoFactor\(\)/,
    'Salary structure mutations must enforce configured two-factor verification');
  assert.match(salaryStructurePermission[1], /canManageSalaryConfig/,
    'Salary structure authorization must honor the salary configuration duty');
  assert.match(salaryStructurePermission[1], /!isSuperAdmin\(\)/,
    'Super Admin must not bypass operational salary configuration permissions');
  const salaryStructureUpdatePermission = content.match(/function\s+canUpdateSalaryStructure\s*\([^)]*\)\s*\{([\s\S]*?)\r?\n\s*\}/);
  assert.ok(salaryStructureUpdatePermission, 'Missing salary structure update authorization helper');
  assert.match(salaryStructureUpdatePermission[1], /isLocked/,
    'Locked salary structures must not accept normal updates');
  assert.match(salaryStructureUpdatePermission[1], /isAdmin\(\)/,
    'Only Admin may change salary structure lock state');
  const salaryStructureDeletePermission = content.match(/function\s+canDeleteSalaryStructure\s*\([^)]*\)\s*\{([\s\S]*?)\r?\n\s*\}/);
  assert.ok(salaryStructureDeletePermission, 'Missing salary structure delete authorization helper');
  assert.match(salaryStructureDeletePermission[1], /isLocked/,
    'Locked salary structures must not be deleted');

  // 5. Balanced brackets and braces syntax check
  let braceCount = 0;
  for (let i = 0; i < content.length; i++) {
    if (content[i] === '{') braceCount++;
    if (content[i] === '}') braceCount--;
    if (braceCount < 0) {
      throw new Error(`Mismatched closing brace at character index ${i}`);
    }
  }
  if (braceCount !== 0) {
    throw new Error(`Unclosed braces in firestore.rules! Open braces remaining: ${braceCount}`);
  }

  console.log('✔ firestore.rules passed all syntax, bracket balancing, and security isolation checks.');
  return true;
}

if (require.main === module) {
  try {
    testFirestoreRules();
    process.exit(0);
  } catch (err) {
    console.error('::error::' + err.message);
    process.exit(1);
  }
}

module.exports = { testFirestoreRules };
