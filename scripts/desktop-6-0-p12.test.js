const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const launcher = fs.readFileSync(path.join(root, 'src/components/desktop/desktop-portal-launcher.tsx'), 'utf8');
const registry = fs.readFileSync(path.join(root, 'src/lib/portal-registry.ts'), 'utf8');

const portals = [
  ['branch', '/login/branch', 'branch'],
  ['admin', '/login/admin', 'auditor'],
  ['principal', '/login/principal', 'principal'],
  ['staff', '/login/staff', 'staff'],
  ['executive', '/login/executive', 'secretary_education'],
  ['assistant-director', '/login/assistant-director', 'assistant_director'],
  ['head-office', '/login/head-office', 'head_office'],
  ['student', '/login/student', 'student'],
  ['developer', '/login/super-admin', 'developer'],
];

test('P12 launcher includes a route-matched entry for all nine canonical portals', () => {
  const matches = [...launcher.matchAll(/key: '([^']+)'[\s\S]*?loginPath: '([^']+)'/g)].map((match) => [match[1], match[2]]);
  assert.equal(matches.length, 9);
  for (const [key, route, canonicalId] of portals) {
    assert.ok(matches.some(([actualKey, actualRoute]) => actualKey === key && actualRoute === route), `missing portal card: ${key}`);
    assert.ok(registry.includes(`id: '${canonicalId}'`), `canonical portal is missing: ${canonicalId}`);
    const routeFile = route === '/login' ? 'src/app/login/page.tsx' : `src/app${route}/page.tsx`;
    assert.ok(fs.existsSync(path.join(root, routeFile)), `verified login route is missing: ${route}`);
  }
});

test('P12 portal number shortcuts continue to derive from launcher order and only navigate to login', () => {
  assert.match(launcher, /const DESKTOP_PORTALS = PORTALS\.map\(\(portal, index\) => \(\{ \.\.\.portal, index: index \+ 1 \}\)\)/);
  assert.match(launcher, /const PORTAL_SHORTCUT_RANGE = `1–\$\{DESKTOP_PORTALS\.length\}`/);
  assert.match(launcher, /router\.push\(portal\.loginPath\)/);
  assert.match(launcher, /Selection is ONLY navigation to the verified portal login page — never grants access automatically\./);
  assert.match(registry, /Unknown, suspended, or unassigned accounts receive access denied/);
});

test('P12 developer portal stays non-operational and cards remain usable with keyboard number shortcuts', () => {
  const developerStart = launcher.indexOf("key: 'developer'");
  const developerEnd = launcher.indexOf('\n  },', developerStart);
  const developer = launcher.slice(developerStart, developerEnd);
  assert.ok(developer.includes("loginPath: '/login/super-admin'"));
  assert.ok(developer.includes('no operational approval or posting authority'));
  assert.match(launcher, /if \(!e\.ctrlKey && !e\.metaKey && !e\.altKey && \/\^\[1-9\]\$\/\.test\(e\.key\)\)/);
  assert.match(launcher, /aria-label="Institutional Desktop Portals"/);
  assert.match(launcher, /type="button"[\s\S]*?onClick=\{\(\) => handleSelectPortal\(portal\)\}/);
});
