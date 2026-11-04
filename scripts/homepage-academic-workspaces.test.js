const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const homepage = fs.readFileSync(path.resolve('src/app/page.tsx'), 'utf8');

test('homepage academic cards open real dashboard workspaces', () => {
  const cards = [...homepage.matchAll(/\{ icon: \w+, title: '([^']+)',[\s\S]*?href: '([^']+)' \}/g)];
  assert.equal(cards.length, 12, 'all academic workspaces have a route');

  for (const [, title, href] of cards) {
    const route = href.split('?')[0];
    const routePage = path.resolve(`src/app${route}/page.tsx`);
    assert.ok(fs.existsSync(routePage), `${title} route exists: ${route}`);
  }

  assert.match(homepage, /className="academic-module-card group/);
  assert.doesNotMatch(homepage, /Academic features are presented through the SGPC Ledger platform vision/);
});

test('academic homepage visuals animate accessibly', () => {
  const css = fs.readFileSync(path.resolve('src/app/globals.css'), 'utf8');
  assert.match(css, /\.academic-home-section\s*\{/);
  assert.match(css, /@keyframes academic-card-enter/);
  assert.match(css, /@keyframes academic-glow-drift/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.academic-module-card/);
});

test('bulk academic creation authenticates writes and creates syllabus draft records', () => {
  const creator = fs.readFileSync(path.resolve('src/components/academics/batch-module-creator-hub.tsx'), 'utf8');
  assert.match(creator, /useAuth\(\)/);
  assert.match(creator, /Authorization: `Bearer \$\{token\}`/);
  assert.match(creator, /module: 'chapters'/);
  assert.match(creator, /status: 'draft'/);
  assert.match(creator, /module: 'batch_jobs'/);
  assert.match(creator, /if \(!response\.ok \|\| !result\.success\)/);
  assert.doesNotMatch(creator, /Asynchronous Job Worker Active/);
});
