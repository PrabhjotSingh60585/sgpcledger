/**
 * Server-only push client: SGPC Ledger -> Standalone BASKPS Website CMS (/api/cms/*)
 * Reads strictly server-side env vars:
 *   - BASKPS_CMS_BASE_URL (default: https://baskps.vercel.app)
 *   - WEBSITE_CMS_ADMIN_TOKEN (same 24+ char secret configured on BASKPS Vercel)
 * Never import this module in client components.
 */

export type BaskpsPushTarget =
  | 'content'
  | 'notices'
  | 'media'
  | 'pages'
  | 'school-content'
  | 'settings';

export interface BaskpsPushResult {
  ok: boolean;
  configured: boolean;
  status: number;
  data?: unknown;
  error?: string;
}

const ALLOWED_TARGETS = new Set<BaskpsPushTarget>([
  'content',
  'notices',
  'media',
  'pages',
  'school-content',
  'settings',
]);

export function getBaskpsPushConfig() {
  const baseUrl = String(process.env.BASKPS_CMS_BASE_URL || 'https://baskps.vercel.app')
    .trim()
    .replace(/\/+$/, '');
  const token = String(process.env.WEBSITE_CMS_ADMIN_TOKEN || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '');
  return {
    baseUrl,
    token,
    configured: Boolean(baseUrl && token.length >= 24),
  };
}

export async function pushToBaskpsCms(
  target: BaskpsPushTarget,
  payload: Record<string, unknown>
): Promise<BaskpsPushResult> {
  if (!ALLOWED_TARGETS.has(target)) {
    return { ok: false, configured: true, status: 400, error: `Invalid target: ${target}` };
  }

  const cfg = getBaskpsPushConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      configured: false,
      status: 503,
      error:
        'WEBSITE_CMS_ADMIN_TOKEN (24+ chars) is not configured in SGPC Ledger server environment variables.',
    };
  }

  try {
    const res = await fetch(`${cfg.baseUrl}/api/cms/${target}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${cfg.token}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        status: res.status,
        data,
        error:
          (data && typeof data === 'object' && 'error' in data && String((data as any).error)) ||
          `BASKPS CMS returned HTTP ${res.status}`,
      };
    }

    return { ok: true, configured: true, status: res.status, data };
  } catch (err: any) {
    return {
      ok: false,
      configured: true,
      status: 502,
      error: err?.message || 'Network error pushing to BASKPS CMS.',
    };
  }
}

export const pushContentBlock = (payload: Record<string, unknown>) =>
  pushToBaskpsCms('content', payload);
export const pushNotice = (payload: Record<string, unknown>) =>
  pushToBaskpsCms('notices', payload);
export const pushMediaAsset = (payload: Record<string, unknown>) =>
  pushToBaskpsCms('media', payload);
export const pushPage = (payload: Record<string, unknown>) =>
  pushToBaskpsCms('pages', payload);
export const pushSchoolContent = (payload: Record<string, unknown>) =>
  pushToBaskpsCms('school-content', payload);
export const pushSetting = (payload: Record<string, unknown>) =>
  pushToBaskpsCms('settings', payload);
