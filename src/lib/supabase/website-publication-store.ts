/**
 * EduLedger — Supabase Store (Strictly Scoped to Website Publication Only)
 * ─────────────────────────────────────────────────────────────────────────────
 * Uses Supabase's PostgREST API directly via native `fetch` (no extra npm dependency).
 * NEVER used for accounting, payroll, fees, students, transport, inventory, or auth.
 *
 * Server-only environment variables:
 *   - SUPABASE_WEBSITE_URL (fallback: NEXT_PUBLIC_SUPABASE_URL)
 *   - SUPABASE_WEBSITE_SERVICE_ROLE_KEY (fallback: SUPABASE_SERVICE_ROLE_KEY)
 */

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
