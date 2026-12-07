const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rootDir = path.resolve(__dirname, '..');

function readRepo(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), 'utf8');
}

test('Wave A: 2050 UI reconciliation covers all 141 routes, 2048 surfaces, 3439 micro controls, and 77 tab triggers', () => {
  const recon = JSON.parse(readRepo('docs/sgpc-ledger-6.0-2050-reconciliation.json'));
  assert.equal(recon.routes.total, 141);
  assert.equal(recon.routes.existingInCheckout, 141);
  assert.equal(recon.surfaces2048.total, 2048);
  assert.equal(recon.microControls.total, 3439);
  assert.equal(recon.inspectedTabTriggers.total, 77);
  assert.ok(recon.discovery.totalCandidates >= 80000);
});

test('Wave B: Sovereign Navy 2050 tokens and navigation styles are scoped to @media screen and data-sgpc-desktop=1', () => {
  const tokens = readRepo('src/styles/desktop-tokens.css');
  const nav = readRepo('src/styles/desktop-navigation.css');
  const globals = readRepo('src/app/globals.css');
  const shell = readRepo('src/components/desktop/desktop-app-shell.tsx');

  assert.match(tokens, /@media screen/);
  assert.match(tokens, /html\[data-sgpc-desktop='1'\]/);
  assert.match(tokens, /--sgpc-chrome:\s*#102D50/);
  assert.match(tokens, /--sgpc-ribbon:\s*#173B66/);
  assert.match(tokens, /--sgpc-gold:\s*#D4A843/);
  assert.match(tokens, /--sgpc-workspace:\s*#F1F4F8/);

  assert.match(nav, /@media screen/);
  assert.match(nav, /html\[data-sgpc-desktop='1'\]/);
  assert.match(globals, /@import '\.\.\/styles\/desktop-tokens\.css';/);
  assert.match(globals, /@import '\.\.\/styles\/desktop-navigation\.css';/);

  assert.match(shell, /document\.documentElement\.dataset\.sgpcDesktop = '1'/);
  assert.match(shell, /delete document\.documentElement\.dataset\.sgpcDesktop/);
});

test('Wave C-D: DesktopLiveAnalytics uses semantic theme tokens without hardcoded white/dark-text assumptions', () => {
  const analytics = readRepo('src/components/dashboard/desktop-live-analytics.tsx');
  assert.match(analytics, /text-foreground/);
  assert.match(analytics, /text-muted-foreground/);
  assert.match(analytics, /bg-popover/);
  assert.doesNotMatch(analytics, /bg-white p-2/);
});

test('Infrastructure 6.0 includes interactive 3D Campus Map & GIS/BIM View', () => {
  const mapView = readRepo('src/components/infrastructure/campus-3d-map-view.tsx');
  const infraClient = readRepo('src/app/dashboard/infrastructure/infrastructure-client.tsx');

  assert.match(mapView, /3D Campus GIS &amp; Spatial Facility Map/);
  assert.match(mapView, /perspective:\s*'1100px'/);
  assert.match(mapView, /rotateX\(\$\{pitch\}deg\)\s*rotateZ\(\$\{yaw\}deg\)/);
  assert.match(infraClient, /Campus3dMapView/);
  assert.match(infraClient, /3D Map View/);
});
