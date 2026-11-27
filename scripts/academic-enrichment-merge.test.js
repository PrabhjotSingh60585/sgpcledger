/**
 * SGPC Ledger — Academic Enrichment & Services Merge Verification
 * Run with: node --test scripts/academic-enrichment-merge.test.js
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('Academic Enrichment & Services merged into Academic Management with pending features only', () => {
  const hubSrc = fs.readFileSync(path.join(ROOT, 'src/components/school-programs/school-programs-hub.tsx'), 'utf8');
  const commandSrc = fs.readFileSync(path.join(ROOT, 'src/components/academics/academic-command-centre.tsx'), 'utf8');
  const sidebarSrc = fs.readFileSync(path.join(ROOT, 'src/components/layout/sidebar.tsx'), 'utf8');

  // 1. Pending service list exports exact 9 pending modules without duplicating alumni or clubs
  const pendingMatch = hubSrc.match(/PENDING_ENRICHMENT_SERVICE_MODULES:\s*Module\[\]\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(pendingMatch, 'PENDING_ENRICHMENT_SERVICE_MODULES exported');
  const expectedPending = ['laboratory', 'sports', 'career', 'scholarships', 'discipline', 'lost_found', 'events', 'canteen', 'volunteering'];
  for (const mod of expectedPending) {
    assert.ok(pendingMatch[1].includes(`'${mod}'`), `Includes pending service '${mod}'`);
  }
  assert.ok(!pendingMatch[1].includes(`'alumni'`), 'Does not duplicate Alumni Desk');
  assert.ok(!pendingMatch[1].includes(`'clubs'`), 'Does not duplicate Enrichment Clubs');

  // 2. Promoted Campus & Student Services to its own main tab inside AcademicCommandCentre with pending services only
  assert.ok(commandSrc.includes('embeddedPendingServices'), 'AcademicCommandCentre embeds SchoolProgramsHub inside services main tab');
  assert.ok(commandSrc.includes("value: 'services'"), 'Campus & Student Services promoted to main tab in AcademicCommandCentre');

  // 3. Sidebar removes separate Academic Enrichment & Services item and routes pending services under Academic Management
  assert.ok(!sidebarSrc.includes('/dashboard/school-programs/academic-enrichment'), 'Separate duplicate sidebar route removed');
  assert.ok(sidebarSrc.includes('/dashboard/academics?tab=services&service=laboratory'), 'Pending service subItems routed under Academic Management Services main tab');
});
