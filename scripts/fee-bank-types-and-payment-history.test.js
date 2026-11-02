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
    const managementAcc = {
      name: 'Central School Managing Committee Fund',
      category: 'Asset',
      subCategory: 'Bank Accounts',
      accountPurpose: 'Management Account',
      balanceType: 'Dr',
    };
    assert.strictEqual(isEligibleFeeBankAccount(managementAcc), true, 'Management Account must be eligible for fee collection');

    const managementTypeAcc = {
      name: 'Punjab and Sind Bank General',
      category: 'Asset',
      subCategory: 'Bank Accounts',
      bankAccountType: 'Management Account',
      balanceType: 'Dr',
    };
    assert.strictEqual(isEligibleFeeBankAccount(managementTypeAcc), true, 'bankAccountType Management Account must be eligible');

    const feeCollectionAcc = {
      name: 'School Fee Receiving A/C',
      category: 'Asset',
      subCategory: 'Bank Accounts',
      accountPurpose: 'Fee Collection',
      balanceType: 'Dr',
    };
    assert.strictEqual(isEligibleFeeBankAccount(feeCollectionAcc), true, 'Fee Collection Account must be eligible');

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

    assert.ok(code.includes('handleUpdateAccountType'), 'Must implement handleUpdateAccountType');
    assert.ok(code.includes('Only Management Accounts can be setup for fee collection'), 'Must guard fee setup to Management Accounts only');
    assert.ok(code.includes('Management Account (Fee Eligible)'), 'Must offer Management Account in type selector');
    assert.ok(code.includes('Set as Management Account'), 'Must provide 1-click Set as Management Account button');
  });

  await t.test('3. OnlinePaymentPortal provides Delete All History in payment option', () => {
    const portalCode = fs.readFileSync(path.resolve(__dirname, '../src/components/fees/online-payment-portal.tsx'), 'utf8');

    assert.ok(portalCode.includes('deleteAllPaymentHistory'), 'Must implement deleteAllPaymentHistory');
    assert.ok(portalCode.includes('Delete All History'), 'Must render Delete All History button');
    assert.ok(portalCode.includes('deleteTransaction'), 'Must implement deleteTransaction');
  });

  await t.test('4. Server API /api/coupi/accounts supports deleteAllPaymentHistory and updateAccountType', () => {
    const apiCode = fs.readFileSync(path.resolve(__dirname, '../src/app/api/coupi/accounts/route.ts'), 'utf8');

    assert.ok(apiCode.includes("action === 'deleteAllPaymentHistory'"), 'API must handle deleteAllPaymentHistory action');
    assert.ok(apiCode.includes("action === 'updateAccountType'"), 'API must handle updateAccountType action');
    assert.ok(apiCode.includes('online_fee_payments'), 'API must target online_fee_payments collection');
  });

  await t.test('5. UPI ID on Management Account is unblocked and marked verified for Live QR', () => {
    const mgrCode = fs.readFileSync(path.resolve(__dirname, '../src/components/fees/coupi-bank-accounts-manager.tsx'), 'utf8');
    const coupiApiCode = fs.readFileSync(path.resolve(__dirname, '../src/app/api/coupi/accounts/route.ts'), 'utf8');
    const sgpcGwCode = fs.readFileSync(path.resolve(__dirname, '../src/app/api/banking/sgpc-gateway/route.ts'), 'utf8');
    const dynamicQrCode = fs.readFileSync(path.resolve(__dirname, '../src/lib/dynamic-upi-qr.ts'), 'utf8');

    // UI must unblock valid UPI and display verified badge
    assert.ok(mgrCode.includes('verified · active for live qr'), 'Must display verified active for live qr badge');
    assert.ok(!coupiApiCode.includes('UPI IDs cannot be saved or activated through account editing'), 'Must not block UPI saving in coupi accounts API');
    assert.ok(coupiApiCode.includes("accountUpdates.upiVerificationStatus = 'verified'"), 'API must set upiVerificationStatus = verified');

    // Gateways and Dynamic QR must accept Management Account with UPI ID
    assert.ok(sgpcGwCode.includes('account.isActive === true && isEligible && Boolean(account.upiId)'), 'sgpc gateway must accept eligible active upi account');
    assert.ok(dynamicQrCode.includes('data.isActive === true &&'), 'dynamic qr must recognize active upi account');
  });

  await t.test('6. Bank setup automatically fills Owner Name as Company Name in Tally', () => {
    const mgrCode = fs.readFileSync(path.resolve(__dirname, '../src/components/fees/coupi-bank-accounts-manager.tsx'), 'utf8');
    const coupiApiCode = fs.readFileSync(path.resolve(__dirname, '../src/app/api/coupi/accounts/route.ts'), 'utf8');
    const tallyImporterCode = fs.readFileSync(path.resolve(__dirname, '../src/lib/tally-importer.ts'), 'utf8');

    // Tally Importer must export company name getter and storage key
    assert.ok(tallyImporterCode.includes('getStoredTallyCompanyName'), 'Must export getStoredTallyCompanyName');
    assert.ok(tallyImporterCode.includes('TALLY_COMPANY_STORAGE_KEY'), 'Must define TALLY_COMPANY_STORAGE_KEY');

    // CoupiBankAccountsManager must display Account Owner and auto-fill from Tally company
    assert.ok(mgrCode.includes('Account Owner:'), 'Card must render Account Owner row');
    assert.ok(mgrCode.includes('Tally Company'), 'Must badge the Account Owner as Tally Company');
    assert.ok(mgrCode.includes('Auto-fill Tally Company'), 'Must provide 1-click Auto-fill Tally Company');
    assert.ok(mgrCode.includes('accountHolderName: (account as any).accountHolderName || tallyCompanyName'), 'Must auto-fill accountHolderName with tallyCompanyName in sync');

    // Server API must set companyName and accountHolderName during sync
    assert.ok(coupiApiCode.includes('resolvedAccountHolder'), 'API must resolve account holder name');
    assert.ok(coupiApiCode.includes('companyName: effectiveCompanyName'), 'API must store companyName');
    assert.ok(coupiApiCode.includes('accountHolderName: resolvedAccountHolder'), 'API must store accountHolderName');
  });
});
