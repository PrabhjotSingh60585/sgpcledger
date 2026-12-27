import { getAdminDb } from '@/lib/firebase-admin';
import {
  BASKPS_ALIAS_SET,
  BASKPS_DEFAULT_WEBSITE_URL,
  BASKPS_PRIMARY_BRANCH_ID,
  BASKPS_PUBLIC_CONFIG_DOC,
  BASKPS_SCHOOL_NAME,
  BASKPS_SLUG,
  cleanText,
} from '@/lib/public-school-api';

/**
 * SGPC Ledger — Multi-School Website Engine Registry (Phase 15)
 *
 * Allows BASKPS to operate as the first live tenant while enabling future
 * SGPC institutions to onboard via configuration (`system_settings/school_website_registry`)
 * without duplicating API or CMS codebases.
 *
 * Security invariants:
 * - Never accepts branchId from untrusted public callers; always resolves server-side by slug.
 * - Never exposes internal credentials or private student/accounting collections.
 */

export interface SchoolWebsiteTenant {
  slug: string;
  schoolName: string;
  punjabiName: string;
  branchId: string;
  aliases: string[];
  defaultWebsiteUrl: string;
  cmsConfigDocId: string;
  cmsPath: string;
  enabled: boolean;
}

const STATIC_TENANTS: SchoolWebsiteTenant[] = [
  {
    slug: BASKPS_SLUG,
    schoolName: BASKPS_SCHOOL_NAME,
    punjabiName: 'ਬਾਬਾ ਅਜਾਪਾਲ ਸਿੰਘ ਖ਼ਾਲਸਾ ਪਬਲਿਕ ਸਕੂਲ, ਨਾਭਾ',
    branchId: BASKPS_PRIMARY_BRANCH_ID,
    aliases: Array.from(BASKPS_ALIAS_SET),
    defaultWebsiteUrl: BASKPS_DEFAULT_WEBSITE_URL,
    cmsConfigDocId: BASKPS_PUBLIC_CONFIG_DOC,
    cmsPath: '/dashboard/website-cms',
    enabled: true,
  },
];

export const SCHOOL_WEBSITE_REGISTRY_DOC = 'school_website_registry';

function normalizeSlug(raw: unknown): string {
  return cleanText(raw, 80)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeDynamicTenant(raw: unknown): SchoolWebsiteTenant | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const slug = normalizeSlug(r.slug);
  const branchId = cleanText(r.branchId, 120);
  const schoolName = cleanText(r.schoolName, 180);
  if (!slug || !branchId || !schoolName) return null;

  const aliases = Array.isArray(r.aliases)
    ? r.aliases.map((a) => cleanText(a, 120).toLowerCase()).filter(Boolean)
    : [];
  if (!aliases.includes(branchId.toLowerCase())) aliases.push(branchId.toLowerCase());

  const defaultWebsiteUrl = cleanText(r.defaultWebsiteUrl, 240);
  const safeUrl = /^https:\/\//i.test(defaultWebsiteUrl) ? defaultWebsiteUrl : '';
  const cmsConfigDocId =
    cleanText(r.cmsConfigDocId, 120).replace(/[^a-zA-Z0-9_-]/g, '') ||
    `public_website_${slug.replace(/-/g, '_')}`;

  return {
    slug,
    schoolName,
    punjabiName: cleanText(r.punjabiName, 200),
    branchId,
    aliases,
    defaultWebsiteUrl: safeUrl,
    cmsConfigDocId,
    cmsPath: `/dashboard/website-cms?school=${encodeURIComponent(slug)}`,
    enabled: r.enabled !== false,
  };
}

export async function listRegisteredSchoolTenants(): Promise<SchoolWebsiteTenant[]> {
  const bySlug = new Map<string, SchoolWebsiteTenant>();
  for (const t of STATIC_TENANTS) bySlug.set(t.slug, t);

  try {
    const db = getAdminDb();
    if (db) {
      const snap = await db.collection('system_settings').doc(SCHOOL_WEBSITE_REGISTRY_DOC).get();
      if (snap.exists) {
        const list = (snap.data()?.schools || []) as unknown[];
        for (const item of list) {
          const parsed = normalizeDynamicTenant(item);
          if (parsed && !bySlug.has(parsed.slug)) {
            bySlug.set(parsed.slug, parsed);
          }
        }
      }
    }
  } catch (err) {
    console.warn('[public-school-registry] dynamic registry read skipped:', err);
  }

  return Array.from(bySlug.values());
}

export async function resolveSchoolTenant(rawSlug: unknown): Promise<SchoolWebsiteTenant | null> {
  const slug = normalizeSlug(rawSlug);
  if (!slug) return null;
  const tenants = await listRegisteredSchoolTenants();
  const match = tenants.find((t) => t.slug === slug && t.enabled);
  return match || null;
}

export async function listAuthorizedSchoolTenants(
  userKeys: string[],
  isCentral: boolean
): Promise<SchoolWebsiteTenant[]> {
  const tenants = await listRegisteredSchoolTenants();
  if (isCentral) return tenants;
  const keySet = new Set(userKeys.map((k) => k.trim().toLowerCase()).filter(Boolean));
  return tenants.filter((t) => t.aliases.some((a) => keySet.has(a)));
}
