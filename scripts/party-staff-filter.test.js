/**
 * SGPC Ledger — Staff Name Matching for Vendor & Supplier Filter Tabs
 * Run with: node --test scripts/party-staff-filter.test.js
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

function loadTs(relPath) {
  const fullPath = path.join(ROOT, relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: fullPath,
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, require, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const classifier = loadTs('src/lib/party-staff-classifier.ts');

test('Classifies beneficiaries matching Staff Data names into Staff tab instead of Vendors', () => {
  const employees = [
    { id: 'emp1', srNo: 1, name: 'Harpreet Kaur', designation: 'Principal' },
    { id: 'emp2', srNo: 2, name: 'Sukhbir Singh', designation: 'Teacher' },
    { id: 'emp3', srNo: 3, name: 'Jaswinder Singh', designation: 'Clerk' },
  ];

  const partyStaffWithVendorType = { id: 'p1', name: 'Mrs. Harpreet Kaur', type: 'Vendor' };
  const partyStaffTitleAndSuffix = { id: 'p2', name: 'Sukhbir Singh (Library)', type: 'Vendor' };
  const partyAdvance = { id: 'p3', name: 'Advance Jaswinder Singh', type: 'Vendor' };
  const commercialVendor = { id: 'p4', name: 'Singh Stationery Traders', type: 'Vendor' };
  const contractor = { id: 'p5', name: 'Khalsa Civil Contractor', type: 'Contractor' };

  assert.strictEqual(classifier.classifyPartyBucket(partyStaffWithVendorType, employees), 'staff');
  assert.strictEqual(classifier.classifyPartyBucket(partyStaffTitleAndSuffix, employees), 'staff');
  assert.strictEqual(classifier.classifyPartyBucket(partyAdvance, employees), 'staff_advance');
  assert.strictEqual(classifier.classifyPartyBucket(commercialVendor, employees), 'vendors');
  assert.strictEqual(classifier.classifyPartyBucket(contractor, employees), 'contractors');

  // Explicit tab category overrides take precedence so users can move any entry across tabs
  assert.strictEqual(
    classifier.classifyPartyBucket({ ...partyStaffWithVendorType, tabCategory: 'contractors', category: 'Contractor' }, employees),
    'contractors'
  );
  assert.strictEqual(
    classifier.classifyPartyBucket({ ...commercialVendor, tabCategory: 'staff', category: 'Staff' }, employees),
    'staff'
  );
  assert.strictEqual(
    classifier.classifyPartyBucket({ ...partyStaffWithVendorType, tabCategory: 'vendors', category: 'Vendor' }, employees),
    'vendors'
  );
});
