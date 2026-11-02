const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const reception = fs.readFileSync('src/components/reception/reception-hub.tsx', 'utf8');
const types = fs.readFileSync('src/lib/types.ts', 'utf8');

test('admission enquiry captures required canonical student profile fields', () => {
  for (const field of ['motherName', 'studentGender', 'studentDob', 'studentAddress', 'studentCity', 'studentState', 'studentPincode', 'studentSection']) {
    assert.match(reception, new RegExp(field));
  }
  assert.match(types, /gender\?: 'Male' \| 'Female' \| 'Other'/);
  assert.match(types, /pincode\?: string/);
  assert.match(types, /section\?: string/);
});

test('admission conversion never fabricates student identity or demographic defaults', () => {
  assert.doesNotMatch(reception, /gender:\s*'Male'/);
  assert.doesNotMatch(reception, /dateOfBirth:\s*enquiry\.dateOfBirth\s*\|\|/);
  assert.doesNotMatch(reception, /address:\s*enquiry\.address\s*\|\|/);
  assert.doesNotMatch(reception, /@sgpc\.org/);
  assert.match(reception, /if \(missing\.length\)/);
  assert.match(reception, /No student record was created/);
});

test('admission conversion uses the enquiry ID for a stable admission number and repairs retries', () => {
  assert.match(reception, /SGPC-\$\{enquiry\.id\.replace\(\/\^enq-\//);
  assert.match(reception, /students\.find\(student => student\.admissionNo === admissionNo\)/);
  assert.match(reception, /registeredStudentId: admissionNo/);
});
