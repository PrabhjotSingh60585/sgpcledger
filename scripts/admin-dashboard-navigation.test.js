const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const componentPath = path.join(root, 'src/components/dashboard/admin-institutional-control-centre.tsx');
const component = fs.readFileSync(componentPath, 'utf8');
const appRoot = path.join(root, 'src/app');

function routeExists(href) {
  const pathname = href.split('?')[0].replace(/\\/$/, '');
  if (!pathname.startsWith('/')) return false;
  if (pathname === '/') return fs.existsSync(path.join(appRoot, 'page.tsx'));
  const routeDir = path.join(appRoot, pathname.slice(1));
  return ['page.tsx', 'page.jsx', 'page.js', 'route.ts', 'route.js'].some((file) =>
    fs.existsSync(path.join(routeDir, file))
  );
}

test('all Admin dashboard module links resolve to an App Router page or route', () => {
  const hrefs = [...component.matchAll(/href:\s*'([^']+)'/g)].map((match) => match[1]);
  assert.ok(hrefs.length >= 20, 'Expected the complete institutional module directory');
  const missing = [...new Set(hrefs.filter((href) => !routeExists(href)))];
  assert.deepEqual(missing, [], `Missing dashboard destinations: ${missing.join(', ')}`);
});

test('all dashboard tab groups are represented by both navigation and content panels', () => {
  const tabs = ['overview', 'institution', 'finance', 'people', 'operations', 'governance', 'approvals', 'records'];
  for (const tab of tabs) {
    assert.match(component, new RegExp(`TabsTrigger value=["']${tab}["']`), `Missing trigger: ${tab}`);
    assert.match(component, new RegExp(`TabsContent value=["']${tab}["']`), `Missing panel: ${tab}`);
  }
});

test('approval and branch-record deep links map to their dedicated tabs', () => {
  assert.match(component, /requested === 'approvals'[\\s\\S]*setActiveTab\\('approvals'\\)/);
  assert.match(component, /requested === 'data-access'[\\s\\S]*setActiveTab\\('records'\\)/);
  assert.match(component, /setActiveTab\\('overview'\\)/);
});

test('institutional read desk remains separate from approval actions', () => {
  assert.match(component, /<AdminInstitutionalReadDesk\\s*\\/>/);
  assert.match(component, /<AdminMultiBranchApprovalsHub\\s*\\/>/);
});
