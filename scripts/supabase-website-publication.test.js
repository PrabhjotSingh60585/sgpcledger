const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTsModule(relPath) {
  const fullPath = path.join(__dirname, '..', relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const store = loadTsModule('src/lib/supabase/website-publication-store.ts');

test('1. Supabase website publication store fails closed gracefully when env vars are missing', async () => {
  const savedUrl = process.env.SUPABASE_WEBSITE_URL;
  const savedKey = process.env.SUPABASE_WEBSITE_SERVICE_ROLE_KEY;
  const savedPubUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const savedSvcKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_WEBSITE_URL;
  delete process.env.SUPABASE_WEBSITE_SERVICE_ROLE_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    assert.equal(store.isSupabaseWebsiteConfigured(), false);
    const status = store.getSupabaseWebsiteStatus();
    assert.equal(status.configured, false);
    assert.equal(status.scope, 'website_publication_only');
    assert.equal(status.table, 'website_publications');
    assert.equal('serviceRoleKey' in status, false);

    const readRes = await store.readSupabaseWebsiteConfig('baba-ajapal-singh');
    assert.equal(readRes.ok, false);
    assert.equal(readRes.row, null);
  } finally {
    if (savedUrl !== undefined) process.env.SUPABASE_WEBSITE_URL = savedUrl;
    if (savedKey !== undefined) process.env.SUPABASE_WEBSITE_SERVICE_ROLE_KEY = savedKey;
    if (savedPubUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = savedPubUrl;
    if (savedSvcKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = savedSvcKey;
  }
});

test('2. SQL migration enables RLS and allows public reads only when published', () => {
  const sql = fs.readFileSync(
    path.join(__dirname, '..', 'supabase', 'migrations', '20261228_website_publications.sql'),
    'utf8'
  );
  assert.match(sql, /create table if not exists public\.website_publications/i);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /using \(workflow_status = 'published'\)/i);
  assert.match(sql, /to service_role/i);
});

test('3. Website CMS route wires Supabase strictly for website publication', () => {
  const route = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'app', 'api', 'website-cms', 'baba-ajapal-singh', 'route.ts'),
    'utf8'
  );
  assert.match(route, /website-publication-store/);
  assert.match(route, /readSupabaseWebsiteConfig/);
  assert.match(route, /upsertSupabaseWebsiteConfig/);
  assert.match(route, /appendSupabaseRevision/);
  assert.match(route, /storageBackend/);
});

test('4. Supabase CMS allowlist strictly blocks ERP tables', async () => {
  const denied = await store.upsertSupabaseCmsRow({
    table: 'salaries',
    row: { id: 'bad' },
  });
  assert.equal(denied.ok, false);
  assert.match(denied.error, /not allowed/i);

  const mediaRoute = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'app', 'api', 'website-cms', 'media-upload', 'route.ts'),
    'utf8'
  );
  assert.match(mediaRoute, /uploadSupabaseWebsiteMedia/);
  assert.match(mediaRoute, /WEBSITE_MEDIA_BUCKET/);
});
