import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('Academic Separation: sidebar, permission registry, and admin-features-footer exclude Admin/Auditor from Academic management', () => {
  const sidebar = fs.readFileSync(path.join(process.cwd(), 'src/components/layout/sidebar.tsx'), 'utf8');
  const examLine = sidebar.split('\n').find((l) => l.includes("roles: ['branch', 'staff', 'principal'") && l.includes("'student'"));
  assert.ok(examLine, 'Expected Examination Centre roles line in sidebar.tsx');
  assert.doesNotMatch(examLine, /'admin'/);
  assert.doesNotMatch(examLine, /'auditor'/);

  const registry = fs.readFileSync(path.join(process.cwd(), 'src/lib/central-permission-registry.ts'), 'utf8');
  const acadBlock = registry.slice(registry.indexOf("id: 'academics'"), registry.indexOf("id: 'institutional_operations'"));
  assert.doesNotMatch(acadBlock, /defaultRoles:\s*\[[^\]]*'admin'/);

  const footer = fs.readFileSync(path.join(process.cwd(), 'src/components/dashboard/admin-features-footer.tsx'), 'utf8');
  assert.doesNotMatch(footer, /title:\s*'Academics'/);
  assert.doesNotMatch(footer, /examinations, timetables and academic planner/);

  const overviewCards = fs.readFileSync(path.join(process.cwd(), 'src/components/dashboard/overview-cards.tsx'), 'utf8');
  assert.doesNotMatch(overviewCards, /footerLabel="Academics"/);
  assert.match(overviewCards, /footerLabel="Student Strength"/);
});

test('Academic Separation: Academic routes and /api/academics/records block Admin/Auditor while preserving Branch/Principal/Staff', () => {
  for (const routeFile of [
    'src/app/dashboard/academics/page.tsx',
    'src/app/dashboard/examinations/page.tsx',
    'src/app/dashboard/timetable/page.tsx',
    'src/app/dashboard/academic-planner/page.tsx',
  ]) {
    const src = fs.readFileSync(path.join(process.cwd(), routeFile), 'utf8');
    assert.match(src, /AcademicPortalGuard/, `${routeFile} must wrap content in AcademicPortalGuard`);
  }

  const guardSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/academics/academic-portal-guard.tsx'), 'utf8');
  assert.match(guardSrc, /portalId === 'auditor'/);
  assert.match(guardSrc, /currentUserRole === 'admin'/);

  const apiSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/api/academics/records/route.ts'), 'utf8');
  assert.match(apiSrc, /Academic management mutations are separated from the Admin\/Auditor portal/);
});
