/**
 * EduLedger / SGPC Ledger — Supabase Store (Strictly Scoped to Website CMS Only)
 * ─────────────────────────────────────────────────────────────────────────────
 * Uses Supabase's PostgREST & Storage REST APIs directly via native `fetch`
 * (zero extra npm dependencies).
 * NEVER used for accounting, payroll, fees, students, transport, inventory, or auth.
 *
 * Server-only environment variables:
 *   - SUPABASE_WEBSITE_URL (fallback: NEXT_PUBLIC_SUPABASE_URL)
 *   - SUPABASE_WEBSITE_SERVICE_ROLE_KEY (fallback: SUPABASE_SERVICE_ROLE_KEY)
 */

export const WEBSITE_MEDIA_BUCKET = 'website-media';

export const ALLOWED_WEBSITE_CMS_TABLES = new Set([
  'website_publications',
  'website_settings',
  'website_content_blocks',
  'website_notices',
  'website_media_assets',
  'website_enquiries',
  'website_sync_logs',
  'website_feedback',
  'website_admissions',
  'website_revisions',
  'pages',
  'page_sections',
  'navigation_menus',
  'news',
  'gallery',
  'achievements',
  'seo_metadata',
  'publication_logs',
] as const);

export type AllowedWebsiteCmsTable =
  | 'website_publications'
  | 'website_settings'
  | 'website_content_blocks'
  | 'website_notices'
  | 'website_media_assets'
  | 'website_enquiries'
  | 'website_sync_logs'
  | 'website_feedback'
  | 'website_admissions'
  | 'website_revisions'
  | 'pages'
  | 'page_sections'
  | 'navigation_menus'
  | 'news'
  | 'gallery'
  | 'achievements'
  | 'seo_metadata'
  | 'publication_logs';

export interface SupabaseWebsitePublicationRow {
  slug: string;
  branch_id: string;
  workflow_status: string;
  published_version: number;
  config: Record<string, any>;
  updated_by: string | null;
  updated_at: string;
}

export interface SupabaseWebsiteStatus {
  configured: boolean;
  host: string | null;
  table: 'website_publications';
  bucket: typeof WEBSITE_MEDIA_BUCKET;
  scope: 'website_publication_only';
}

function getSupabaseCredentials(): { url: string; serviceRoleKey: string } | null {
  const url = String(
    process.env.SUPABASE_WEBSITE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || ''
  )
    .trim()
    .replace(/\/+$/, '');
  const serviceRoleKey = String(
    process.env.SUPABASE_WEBSITE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  ).trim();

  if (!url || !serviceRoleKey || !/^https?:\/\//i.test(url)) {
    return null;
  }
  return { url, serviceRoleKey };
}

export function isSupabaseWebsiteConfigured(): boolean {
  return getSupabaseCredentials() !== null;
}

/**
 * Returns safe, non-sensitive status metadata (never returns API keys or secrets).
 */
export function getSupabaseWebsiteStatus(): SupabaseWebsiteStatus {
  const creds = getSupabaseCredentials();
  let host: string | null = null;
  if (creds) {
    try {
      host = new URL(creds.url).host;
    } catch {
      host = null;
    }
  }
  return {
    configured: Boolean(creds),
    host,
    table: 'website_publications',
    bucket: WEBSITE_MEDIA_BUCKET,
    scope: 'website_publication_only',
  };
}

export async function readSupabaseWebsiteConfig(
  slug: string
): Promise<{ ok: boolean; row: SupabaseWebsitePublicationRow | null; error?: string }> {
  const creds = getSupabaseCredentials();
  if (!creds) {
    return { ok: false, row: null, error: 'Supabase website publication env vars not configured.' };
  }

  try {
    const endpoint = `${creds.url}/rest/v1/website_publications?slug=eq.${encodeURIComponent(slug)}&select=*&limit=1`;
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: creds.serviceRoleKey,
        Authorization: `Bearer ${creds.serviceRoleKey}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, row: null, error: `Supabase HTTP ${res.status}: ${text.slice(0, 200)}` };
    }

    const rows = (await res.json()) as SupabaseWebsitePublicationRow[];
    return { ok: true, row: Array.isArray(rows) && rows.length > 0 ? rows[0] : null };
  } catch (err) {
    return {
      ok: false,
      row: null,
      error: err instanceof Error ? err.message : 'Supabase read failed.',
    };
  }
}

export async function upsertSupabaseWebsiteConfig(params: {
  slug: string;
  branchId: string;
  workflowStatus: string;
  publishedVersion: number;
  config: Record<string, any>;
  updatedBy: string;
  updatedAt?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const creds = getSupabaseCredentials();
  if (!creds) {
    return { ok: false, error: 'Supabase website publication env vars not configured.' };
  }

  const row: SupabaseWebsitePublicationRow = {
    slug: params.slug,
    branch_id: params.branchId,
    workflow_status: params.workflowStatus,
    published_version: Number(params.publishedVersion || 1),
    config: params.config,
    updated_by: params.updatedBy || null,
    updated_at: params.updatedAt || new Date().toISOString(),
  };

  try {
    const endpoint = `${creds.url}/rest/v1/website_publications?on_conflict=slug`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: creds.serviceRoleKey,
        Authorization: `Bearer ${creds.serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(row),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, error: `Supabase HTTP ${res.status}: ${text.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Supabase write failed.',
    };
  }
}

/**
 * Appends an immutable revision snapshot to `public.website_revisions`.
 */
export async function appendSupabaseRevision(params: {
  branchId: string;
  entityType: string;
  entityId: string;
  versionNumber: number;
  action: string;
  snapshot: Record<string, any>;
  createdBy: string;
}): Promise<{ ok: boolean; error?: string }> {
  const creds = getSupabaseCredentials();
  if (!creds) {
    return { ok: false, error: 'Supabase website publication env vars not configured.' };
  }

  try {
    const res = await fetch(`${creds.url}/rest/v1/website_revisions`, {
      method: 'POST',
      headers: {
        apikey: creds.serviceRoleKey,
        Authorization: `Bearer ${creds.serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        branch_id: params.branchId,
        entity_type: params.entityType,
        entity_id: params.entityId,
        version_number: Number(params.versionNumber || 1),
        action: params.action,
        snapshot: params.snapshot,
        created_by: params.createdBy,
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, error: `Supabase HTTP ${res.status}: ${text.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Supabase revision insert failed.',
    };
  }
}

/**
 * Inserts or upserts rows into an allowlisted Website CMS table only.
 */
export async function upsertSupabaseCmsRow(params: {
  table: AllowedWebsiteCmsTable;
  row: Record<string, any>;
  onConflict?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!ALLOWED_WEBSITE_CMS_TABLES.has(params.table)) {
    return { ok: false, error: `Table "${params.table}" is not allowed for Website CMS access.` };
  }
  const creds = getSupabaseCredentials();
  if (!creds) {
    return { ok: false, error: 'Supabase website publication env vars not configured.' };
  }

  try {
    const conflictQuery = params.onConflict
      ? `?on_conflict=${encodeURIComponent(params.onConflict)}`
      : '';
    const res = await fetch(`${creds.url}/rest/v1/${params.table}${conflictQuery}`, {
      method: 'POST',
      headers: {
        apikey: creds.serviceRoleKey,
        Authorization: `Bearer ${creds.serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(params.row),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, error: `Supabase HTTP ${res.status}: ${text.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Supabase CMS write failed.',
    };
  }
}

/**
 * Uploads an image/video/document binary to Supabase Storage (`website-media` bucket)
 * and returns its public CDN URL. Strictly server-side via service_role.
 */
export async function uploadSupabaseWebsiteMedia(params: {
  storagePath: string;
  body: Buffer | Uint8Array;
  contentType: string;
  upsert?: boolean;
}): Promise<{ ok: boolean; publicUrl?: string; storagePath?: string; error?: string }> {
  const creds = getSupabaseCredentials();
  if (!creds) {
    return { ok: false, error: 'Supabase website publication env vars not configured.' };
  }

  const safePath = params.storagePath
    .replace(/^\/+/, '')
    .replace(/\.\./g, '')
    .replace(/[^a-zA-Z0-9/_\-.]/g, '_');

  if (!safePath) {
    return { ok: false, error: 'Invalid storage path.' };
  }

  try {
    const endpoint = `${creds.url}/storage/v1/object/${WEBSITE_MEDIA_BUCKET}/${safePath}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: creds.serviceRoleKey,
        Authorization: `Bearer ${creds.serviceRoleKey}`,
        'Content-Type': params.contentType || 'application/octet-stream',
        'x-upsert': params.upsert ? 'true' : 'false',
      },
      body: Buffer.from(params.body),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, error: `Supabase Storage HTTP ${res.status}: ${text.slice(0, 200)}` };
    }

    const publicUrl = `${creds.url}/storage/v1/object/public/${WEBSITE_MEDIA_BUCKET}/${safePath}`;
    return { ok: true, publicUrl, storagePath: safePath };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Supabase Storage upload failed.',
    };
  }
}

export interface SupabaseRevisionRecord {
  id: string;
  branch_id: string;
  entity_type: string;
  entity_id: string;
  version_number: number;
  action: string;
  created_by: string | null;
  created_at: string;
}

/**
 * Lightweight connectivity & latency check against the scoped Website CMS Supabase table.
 */
export async function checkSupabaseWebsiteHealth(): Promise<{
  ok: boolean;
  configured: boolean;
  latencyMs: number;
  host: string | null;
  error?: string;
}> {
  const status = getSupabaseWebsiteStatus();
  const creds = getSupabaseCredentials();
  if (!creds) {
    return {
      ok: false,
      configured: false,
      latencyMs: 0,
      host: null,
      error: 'Supabase website CMS environment variables are not configured.',
    };
  }
  const started = Date.now();
  try {
    const res = await fetch(`${creds.url}/rest/v1/website_publications?select=slug&limit=1`, {
      method: 'GET',
      headers: {
        apikey: creds.serviceRoleKey,
        Authorization: `Bearer ${creds.serviceRoleKey}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        ok: false,
        configured: true,
        latencyMs,
        host: status.host,
        error: `Supabase HTTP ${res.status}: ${text.slice(0, 160)}`,
      };
    }
    return { ok: true, configured: true, latencyMs, host: status.host };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      latencyMs: Date.now() - started,
      host: status.host,
      error: err instanceof Error ? err.message : 'Supabase health probe failed.',
    };
  }
}

/**
 * Reads recent immutable revision entries from `public.website_revisions` for a branch.
 */
export async function listSupabaseRevisions(
  branchId: string,
  limit = 50
): Promise<{ ok: boolean; rows: SupabaseRevisionRecord[]; error?: string }> {
  const creds = getSupabaseCredentials();
  if (!creds) {
    return { ok: false, rows: [], error: 'Supabase not configured.' };
  }
  try {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const endpoint = `${creds.url}/rest/v1/website_revisions?branch_id=eq.${encodeURIComponent(branchId)}&select=id,branch_id,entity_type,entity_id,version_number,action,created_by,created_at&order=created_at.desc&limit=${safeLimit}`;
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: creds.serviceRoleKey,
        Authorization: `Bearer ${creds.serviceRoleKey}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, rows: [], error: `Supabase HTTP ${res.status}: ${text.slice(0, 160)}` };
    }
    const rows = (await res.json()) as SupabaseRevisionRecord[];
    return { ok: true, rows: Array.isArray(rows) ? rows : [] };
  } catch (err) {
    return {
      ok: false,
      rows: [],
      error: err instanceof Error ? err.message : 'Failed to list Supabase revisions.',
    };
  }
}
