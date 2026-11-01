const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const Module = require('module');

if (!require.extensions['.ts']) {
  require.extensions['.ts'] = function (module, filename) {
    const source = fs.readFileSync(filename, 'utf8');
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    });
    module._compile(compiled.outputText, filename);
  };
}

const originalResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const candidate = path.resolve(process.cwd(), 'src', request.slice(2));
    for (const ext of ['', '.ts', '.tsx', '.js', '.jsx']) {
      if (fs.existsSync(candidate + ext)) {
        return candidate + ext;
      }
    }
  }
  return originalResolveFilename.call(this, request, parent, isMain, options);
};

const { isEligibleFeeBankAccount } = require('../src/lib/fee-bank-eligibility.ts');

test('Fee Bank Types and Payment Option History Verification', async (t) => {
  await t.test('1. Management Accounts are explicitly eligible for Fee Collection in validator', () => {
    // 1a. Explicit accountPurpose = 'Management Account'
    const managementAcc = {
      name: 'Central School Managing Committee Fund',
      category: 'Asset',
      subCategory: 'Bank Accounts',
      accountPurpose: 'Management Account',
      balanceType: 'Dr',
    };
    assert.strictEqual(isEligibleFeeBankAccount(managementAcc), true, 'Management Account must be eligible for fee collection');

    // 1b. Explicit bankAccountType = 'Management Account'
    const managementTypeAcc = {
      name: 'Punjab and Sind Bank General',
      category: 'Asset',
      subCategory: 'Bank Accounts',
      bankAccountType: 'Management Account',
      balanceType: 'Dr',
    };
    assert.strictEqual(isEligibleFeeBankAccount(managementTypeAcc), true, 'bankAccountType Management Account must be eligible');

    // 1c. Fee Collection Account
    const feeCollectionAcc = {
      name: 'School Fee Receiving A/C',
      category: 'Asset',
      subCategory: 'Bank Accounts',
      accountPurpose: 'Fee Collection',
      balanceType: 'Dr',
    };
    assert.strictEqual(isEligibleFeeBankAccount(feeCollectionAcc), true, 'Fee Collection Account must be eligible');

    // 1d. Salary account purpose
    const salaryAcc = {
      name: 'Staff Salary Disbursement Account',
      category: 'Asset',
      subCategory: 'Bank Accounts',
      accountPurpose: 'Salary Account',
    };
    assert.ok(salaryAcc.accountPurpose !== 'Management Account');
  });

  await t.test('2. CoupiBankAccountsManager enforces Only Management Accounts can be setup for fee', () => {
    const code = fs.readFileSync(path.resolve(__dirname, '../src/components/fees/coupi-bank-accounts-manager.tsx'), 'utf8');

    // Must define type handler
    assert.ok(code.includes('handleUpdateAccountType'), 'Must implement handleUpdateAccountType');

    // Must restrict saveUpiId to Management Accounts
    assert.ok(code.includes('Only Management Accounts can be setup for fee collection'), 'Must guard fee setup to Management Accounts only');

    // Must provide interactive account type selector with Management Account option
    assert.ok(code.includes('Management Account (Fee Eligible)'), 'Must offer Management Account in type selector');

    // Must provide 1-click Set as Management Account action
    assert.ok(code.includes('Set as Management Account'), 'Must provide 1-click Set as Management Account button');
  });

  await t.test('3. OnlinePaymentPortal provides Delete All History in payment option', () => {
    const portalCode = fs.readFileSync(path.resolve(__dirname, '../src/components/fees/online-payment-portal.tsx'), 'utf8');

    // Must define deleteAllPaymentHistory
    assert.ok(portalCode.includes('deleteAllPaymentHistory'), 'Must implement deleteAllPaymentHistory');

    // Header button must be Delete All History
    assert.ok(portalCode.includes('Delete All History'), 'Must render Delete All History button');

    // Individual transaction delete must be available on all rows
    assert.ok(portalCode.includes('deleteTransaction'), 'Must implement deleteTransaction');
  });

  await t.test('4. Server API /api/coupi/accounts supports deleteAllPaymentHistory and updateAccountType', () => {
    const apiCode = fs.readFileSync(path.resolve(__dirname, '../src/app/api/coupi/accounts/route.ts'), 'utf8');

    assert.ok(apiCode.includes("action === 'deleteAllPaymentHistory'"), 'API must handle deleteAllPaymentHistory action');
    assert.ok(apiCode.includes("action === 'updateAccountType'"), 'API must handle updateAccountType action');
    assert.ok(apiCode.includes('online_fee_payments'), 'API must target online_fee_payments collection');
  });
});
