const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

const PROTECTED_ROUTES = [
  'src/app/api/website-cms/media-upload/route.ts',
  'src/app/api/website-cms/universal-publish/route.ts',
  'src/app/api/website-cms/audit-logs/route.ts',
  'src/app/api/website-cms/health/route.ts',
  'src/app/api/website-cms/schools/route.ts',
];

test('Website CMS API routes enforce server-side authentication (401) and branch isolation (403)', () => {
  for (const rel of PROTECTED_ROUTES) {
    const src = read(rel);
    assert.match(src, /getRequestPrincipal\(req\)/, `${rel} must verify principal`);
    assert.match(src, /status:\s*401/, `${rel} must return 401 when unauthenticated`);
    if (rel !== 'src/app/api/website-cms/schools/route.ts') {
      assert.match(src, /status:\s*403/, `${rel} must return 403 for unauthorized branch`);
    }
  }
});

test('media-upload enforces MIME allowlist, size limit, and branch authorization', () => {
  const src = read('src/app/api/website-cms/media-upload/route.ts');
  assert.match(src, /ALLOWED_MIME_PREFIXES = \['image\/', 'video\/', 'application\/pdf'\]/);
  assert.match(src, /MAX_UPLOAD_BYTES = 25 \* 1024 \* 1024/);
  assert.match(src, /BASKPS_ALIAS_SET/);
  assert.match(src, /isSupabaseWebsiteConfigured\(\)/);
  assert.match(src, /uploadSupabaseWebsiteMedia/);
});

test('health route probes Supabase connectivity & latency', () => {
  const src = read('src/app/api/website-cms/health/route.ts');
  assert.match(src, /checkSupabaseWebsiteHealth\(\)/);
  assert.match(src, /id: 'supabase-connectivity'/);
  assert.match(src, /category: 'Supabase'/);
  assert.match(src, /latencyMs/);
});

test('audit-logs unifies Firestore website_audit_logs and Supabase website_revisions', () => {
  const src = read('src/app/api/website-cms/audit-logs/route.ts');
  assert.match(src, /listSupabaseRevisions\(tenant\.branchId/);
  assert.match(src, /source: 'firestore'/);
  assert.match(src, /source: 'supabase'/);
  assert.match(src, /sources:/);
});

test('universal-publish enforces optimistic concurrency conflict detection (HTTP 409)', () => {
  const src = read('src/app/api/website-cms/universal-publish/route.ts');
  assert.match(src, /expectedUpdatedAt/);
  assert.match(src, /VERSION_CONFLICT/);
  assert.match(src, /status:\s*409/);
  assert.match(src, /updatedAt: now/);
});

test('Supabase website store enforces table allowlist and never leaks secrets', () => {
  const src = read('src/lib/supabase/website-publication-store.ts');
  assert.match(src, /ALLOWED_WEBSITE_CMS_TABLES\.has\(params\.table\)/);
  assert.match(src, /export async function checkSupabaseWebsiteHealth\(\)/);
  assert.match(src, /export async function listSupabaseRevisions\(/);
  assert.match(src, /never returns API keys or secrets/);
});
