import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('Student Portal fixes double-escaped phone regex bug', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/app/dashboard/student/page.tsx'), 'utf8');
  assert.equal(src.includes('/\\\\D/g'), false, 'Double-escaped phone regex must not exist');
  assert.match(src, /Student Profile Summary/);
  assert.match(src, /Download Fee Statement/);
  assert.match(src, /Fee Receipts &amp; History/);
});

test('Student Login Step 2 has readable contrast on white card', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/app/login/student/page.tsx'), 'utf8');
  assert.equal(src.includes('text-white/65'), false);
  assert.equal(src.includes('text-white/45'), false);
  assert.equal(src.includes('text-white/30'), false);
  assert.equal(src.includes('text-blue-300'), false);
});

test('Staff Portal avoids broken /dashboard/fees 404 link and maintains readable login contrast', () => {
  const dash = fs.readFileSync(path.join(process.cwd(), 'src/components/dashboard/staff-self-service-dashboard.tsx'), 'utf8');
  assert.equal(dash.includes('href="/dashboard/fees"'), false, 'Broken /dashboard/fees link must not exist');
  assert.match(dash, /href="\/dashboard\/fee-management"/);

  const login = fs.readFileSync(path.join(process.cwd(), 'src/app/login/staff/page.tsx'), 'utf8');
  assert.equal(login.includes('text-white/15'), false);
  assert.equal(login.includes('text-white/20'), false);
  assert.equal(login.includes('text-white/25'), false);
});
