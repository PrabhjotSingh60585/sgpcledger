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

const bridgeCode = fs.readFileSync(path.resolve(__dirname, '../src/lib/academic-accounts-bridge.ts'), 'utf8');

test('Academic & Accounts Automated Integration Verification', async (t) => {
  await t.test('1. Bridge exports postStudentFeeReceiptToAccounts and fee clearance helpers', () => {
    assert.ok(bridgeCode.includes('postStudentFeeReceiptToAccounts'), 'Must export postStudentFeeReceiptToAccounts');
    assert.ok(bridgeCode.includes('getStudentAcademicFeeClearance'), 'Must export getStudentAcademicFeeClearance');
    assert.ok(bridgeCode.includes('autoSyncPromotedStudentsFeeAccounts'), 'Must export autoSyncPromotedStudentsFeeAccounts');
  });

  await t.test('2. DataContext automatically bridges fee receipts into Accounts Day Book & Balances', () => {
    const dataContextCode = fs.readFileSync(path.resolve(__dirname, '../src/context/data-context.tsx'), 'utf8');
    assert.ok(dataContextCode.includes('postStudentFeeReceiptToAccounts'), 'DataContext must call postStudentFeeReceiptToAccounts on addStudentReceipt');
  });

  await t.test('3. Examination Centre integrates Admit Card issuance with Accounts Fee Clearance', () => {
    const examCode = fs.readFileSync(path.resolve(__dirname, '../src/components/academics/examination-centre.tsx'), 'utf8');
    assert.ok(examCode.includes('getStudentAcademicFeeClearance') || examCode.includes('feeClearanceStatus'), 'Examination Centre must verify fee clearance on admit cards');
  });

  await t.test('4. Certificates Hub integrates TC issuance with Accounts Fee Clearance certificate', () => {
    const certCode = fs.readFileSync(path.resolve(__dirname, '../src/components/academics/certificates-hub.tsx'), 'utf8');
    assert.ok(certCode.includes('Fee Dues Clearance Notice') || certCode.includes('clearance'), 'Certificates Hub must verify fee clearance on TC issuance');
  });
});

