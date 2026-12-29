import { NextResponse } from 'next/server';
import {
  DEFAULT_CURTAIN_CONFIG,
  DEFAULT_FEE_DISPLAY_CONFIG,
  DEFAULT_STORY_CONFIG,
  DESIGN_PRESETS,
  type BaskpsClassCardConfig,
  type BaskpsCurtainConfig,
  type BaskpsDesignConfig,
  type BaskpsFeeDisplayConfig,
  type BaskpsStoryConfig,
} from '@/lib/baskps-cms-schema';
import { getAdminDb } from '@/lib/firebase-admin';
import { BABA_AJAPAL_ALIASES } from '@/lib/branch-alias-resolver';
import { FISCAL_MONTHS } from '@/lib/fee-calculation';

/**
 * SGPC Ledger — Secure Public School API Helper (BASKPS)
 *
 * Security invariants:
 * - Branch identity is strictly pinned server-side to BASKPS (never accepted from query/body).
 * - Never reads or exposes private collections (`students`, `fee_discounts`, `student_receipts`,
 *   `online_fee_payments`, `users`, etc.).
 * - Never fabricates or hardcodes fee amounts or class lists when ERP records are missing.
 */

export const BASKPS_SLUG = 'baba-ajapal-singh';
export const BASKPS_PRIMARY_BRANCH_ID = 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2';
export const BASKPS_SCHOOL_NAME = 'Baba Ajapal Singh Khalsa Public School, Nabha';
export const BASKPS_PUBLIC_CONFIG_DOC = 'public_website_baskps';
export const BASKPS_ALIAS_SET = new Set(BABA_AJAPAL_ALIASES.map((v) => v.toLowerCase()));

export function matchesBaskpsBranch(record: Record<string, unknown> | undefined | null): boolean {
  if (!record) return false;
  const candidates = [record.branchId, record.branchCode, record.institutionId, record.userId];
  return candidates.some((c) => c && BASKPS_ALIAS_SET.has(String(c).trim().toLowerCase()));
}

export function cleanText(value: unknown, max = 200): string {
  return String(value ?? '').trim().slice(0, max);
}

/**
 * Public readers must never expose the mutable CMS working copy. When editors
 * have saved a draft or submitted changes, serve the last immutable published
 * snapshot instead. Legacy documents without workflowStatus remain readable.
 */
export async function getBaskpsPublishedConfig(
  db = getAdminDb()
): Promise<Record<string, any>> {
  if (!db) return {};
  const currentSnap = await db.collection('system_settings').doc(BASKPS_PUBLIC_CONFIG_DOC).get();
  if (!currentSnap.exists) return {};
  const current = currentSnap.data() || {};
  const status = String(current.workflowStatus || 'published').trim().toLowerCase();
  if (status === 'withdrawn') {
    return {
      __withdrawn: true,
      workflowStatus: 'withdrawn',
      publishedVersion: Math.max(0, Math.floor(Number(current.publishedVersion || 0))),
    };
  }
  if (status === 'published') return current;

  const version = Math.max(0, Math.floor(Number(current.publishedVersion || 0)));
  if (version < 1) return {};
  const snapshot = await db.collection('system_settings')
    .doc(`${BASKPS_PUBLIC_CONFIG_DOC}_ver_${version}`).get();
  return snapshot.exists ? (snapshot.data() || {}) : {};
}

// ---------------------------------------------------------------------------
// CORS helper (explicit allow-list via BASKPS_ALLOWED_ORIGINS + safe defaults)
// ---------------------------------------------------------------------------
export const BASKPS_DEFAULT_WEBSITE_URL = 'https://baskps.vercel.app';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://baskps.vercel.app',
  'https://www.sgpcledger.org',
  'https://sgpcledger.org',
];

function isOriginAllowed(origin: string | null): boolean {
  if (!origin) return false;
  const envOrigins = (process.env.BASKPS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowList = new Set([...DEFAULT_ALLOWED_ORIGINS, ...envOrigins]);
  if (allowList.has(origin)) return true;
  if (/^http:\/\/localhost(:\d+)?$/.test(origin)) return true;
  return false;
}

export function buildPublicHeaders(req: Request, cacheControl = 'public, s-maxage=15, stale-while-revalidate=60'): Record<string, string> {
  const origin = req.headers.get('origin');
  const envOrigins = (process.env.BASKPS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const headers: Record<string, string> = {
    'Cache-Control': cacheControl,
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Max-Age': '86400',
  };
  // Never reflect an untrusted Origin. Requests without an Origin header do
  // not need CORS permission; browsers enforce the allow-list for cross-origin
  // requests. The default website origins remain allowed by isOriginAllowed().
  if (origin && isOriginAllowed(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function publicJson(req: Request, data: unknown, status = 200, cacheControl?: string) {
  return NextResponse.json(data, {
    status,
    headers: buildPublicHeaders(req, cacheControl ?? (status >= 400 ? 'no-store' : undefined)),
  });
}

export function publicOptions(req: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: buildPublicHeaders(req, 'no-store'),
  });
}

/**
 * Strict CORS headers for authenticated Student/Parent Portal cross-origin calls
 * (e.g. https://baskps.vercel.app/portal.html -> /api/auth/student-access).
 * Reuses `isOriginAllowed()` — never reflects untrusted origins and never uses `*`.
 */
export function buildStudentPortalCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin');
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store, max-age=0',
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, Accept',
    'Access-Control-Max-Age': '86400',
  };
  if (origin && isOriginAllowed(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

// ---------------------------------------------------------------------------
// Lightweight in-memory sliding-window rate limiter
// ---------------------------------------------------------------------------
const rateBuckets = new Map<string, number[]>();

export function getRequestClientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

export function checkRateLimit(bucketKey: string, limit: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (rateBuckets.get(bucketKey) || []).filter((ts) => ts > cutoff);
  if (recent.length >= limit) {
    const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
    rateBuckets.set(bucketKey, recent);
    return { allowed: false, retryAfterSec };
  }
  recent.push(now);
  rateBuckets.set(bucketKey, recent);
  if (rateBuckets.size > 5000) {
    // Prevent unbounded memory growth on long-lived instances
    for (const [k, arr] of rateBuckets.entries()) {
      if (arr.every((ts) => ts <= cutoff)) rateBuckets.delete(k);
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

// ---------------------------------------------------------------------------
// Public Data Readers (explicit field allow-lists; ZERO private data)
// ---------------------------------------------------------------------------
export interface PublicSchoolProfile {
  slug: string;
  schoolName: string;
  punjabiName: string | null;
  city: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  affiliation: string | null;
  currentSession: string | null;
  admissionsOpen: boolean;
  admissionSession: string | null;
  transportPublished: boolean;
  transportMonthlyRange: { min: number; max: number } | null;
  seo: {
    metaTitle: string | null;
    metaDescription: string | null;
    keywords: string | null;
    canonicalUrl: string | null;
    ogImageUrl: string | null;
    allowIndexing: boolean;
  };
  home: {
    welcomeTitleEn: string | null;
    welcomeTitlePa: string | null;
    welcomeBodyEn: string | null;
    welcomeBodyPa: string | null;
    principalMessageEn: string | null;
    principalMessagePa: string | null;
    banners: Array<{
      id: string;
      headingEn: string;
      headingPa: string;
      descriptionEn: string;
      imageUrl: string;
      ctaLabel: string;
      ctaHref: string;
    }>;
  };
  sections: Array<{ id: string; label: string; visible: boolean }>;
  navigation: Array<{ id: string; labelEn: string; labelPa: string; href: string }>;
  footer: {
    managementLine: string;
    copyrightText: string;
    developerCredit: string;
  };
  gallery: Array<{
    id: string;
    album: string;
    captionEn: string;
    captionPa: string;
    imageUrl: string;
    featured: boolean;
  }>;
  socialMedia: Array<{
    id: string;
    platform: 'facebook' | 'instagram' | 'youtube' | 'video' | 'image';
    url: string;
    posterUrl: string;
    titleEn: string;
    titlePa: string;
    category: string;
    featured: boolean;
  }>;
  leadershipMessages: {
    presidentName: string | null;
    presidentPhotoUrl: string | null;
    presidentMessageEn: string | null;
    presidentMessagePa: string | null;
    secretaryName: string | null;
    secretaryPhotoUrl: string | null;
    secretaryMessageEn: string | null;
    secretaryMessagePa: string | null;
  };
  academicDocs: Array<{
    id: string;
    kind: 'timetable' | 'syllabus' | 'datesheet' | 'results' | 'booklist' | 'circular';
    className: string;
    session: string;
    titleEn: string;
    titlePa: string;
    fileUrl: string;
  }>;
  calendarEvents: Array<{
    id: string;
    title: string;
    date: string;
    category: string;
    description: string;
  }>;
  design: BaskpsDesignConfig;
  curtain: BaskpsCurtainConfig;
  story: BaskpsStoryConfig;
  storyChapters: Array<{
    id: string;
    eyebrowEn: string;
    eyebrowPa?: string;
    shortLabel?: string;
    shortLabelPa?: string;
    titleEn: string;
    titlePa?: string;
    descriptionEn?: string;
    descriptionPa?: string;
    ctaLabelEn?: string;
    ctaLabelPa?: string;
    ctaHref?: string;
    imageUrl?: string;
    enabled?: boolean;
  }>;
  homeSections: Array<{
    id: string;
    order: number;
    visible: boolean;
    background: 'light' | 'ivory-alt' | 'emerald' | 'obsidian' | 'cinema';
    animation: 'fade-up' | 'reveal-left' | 'reveal-right' | 'zoom-soft' | 'none';
    headingEn?: string;
    headingPa?: string;
    descriptionEn?: string;
    descriptionPa?: string;
    media?: {
      type: 'image' | 'video';
      ratio: string;
      desktopUrl: string;
      mobileUrl: string;
      posterUrl: string;
      focalPoint: string;
      fit: 'cover' | 'contain';
      approved: boolean;
    };
  }>;
  motionLevel: 'full' | 'reduced' | 'off';
  classCards: BaskpsClassCardConfig[];
  feeDisplay: BaskpsFeeDisplayConfig;
  publishedVersion: number;
  withdrawn?: boolean;
  dataSource: 'erp';
  updatedAt: string | null;
}

export async function getPublishedBaskpsProfile(): Promise<PublicSchoolProfile> {
  const db = getAdminDb();
  let config: Record<string, any> = {};
  let branchData: Record<string, any> = {};

  if (db) {
    const [publishedConfig, branchSnap] = await Promise.all([
      getBaskpsPublishedConfig(db),
      db.collection('branches').doc(BASKPS_PRIMARY_BRANCH_ID).get(),
    ]);
    config = publishedConfig;
    if (branchSnap.exists) branchData = branchSnap.data() || {};
  }

  if (config.__withdrawn === true) {
    return {
      slug: BASKPS_SLUG,
      schoolName: cleanText(branchData.schoolName || branchData.name || BASKPS_SCHOOL_NAME, 180),
      punjabiName: null,
      city: cleanText(branchData.city || 'Nabha', 100),
      address: null,
      phone: null,
      email: null,
      affiliation: null,
      currentSession: '2027-28',
      admissionsOpen: false,
      admissionSession: '2027-28',
      transportPublished: false,
      transportMonthlyRange: null,
      seo: { metaTitle: null, metaDescription: null, keywords: null, canonicalUrl: null, ogImageUrl: null, allowIndexing: false },
      home: { welcomeTitleEn: null, welcomeTitlePa: null, welcomeBodyEn: null, welcomeBodyPa: null, principalMessageEn: null, principalMessagePa: null, banners: [] },
      navigation: [],
      sections: [],
      footer: { managementLine: 'SGPC Ledger Managed Institution', copyrightText: `© ${BASKPS_SCHOOL_NAME}`, developerCredit: 'Powered by SGPC Ledger' },
      gallery: [],
      socialMedia: [],
      leadershipMessages: {
        presidentName: null,
        presidentPhotoUrl: null,
        presidentMessageEn: null,
        presidentMessagePa: null,
        secretaryName: null,
        secretaryPhotoUrl: null,
        secretaryMessageEn: null,
        secretaryMessagePa: null,
      },
      academicDocs: [],
      calendarEvents: [],
      design: DESIGN_PRESETS.royal_glass.config,
      curtain: DEFAULT_CURTAIN_CONFIG,
      story: DEFAULT_STORY_CONFIG,
      storyChapters: [],
      homeSections: [],
      motionLevel: 'full',
      classCards: [],
      feeDisplay: DEFAULT_FEE_DISPLAY_CONFIG,
      publishedVersion: Number(config.publishedVersion || 0),
      withdrawn: true,
      dataSource: 'erp',
      updatedAt: null,
    };
  }

  const transportPublished = config.transportPublished === true;
  const minT = Number(config.transportMinMonthly ?? 0);
  const maxT = Number(config.transportMaxMonthly ?? 0);
  const transportMonthlyRange =
    transportPublished && minT > 0 && maxT >= minT ? { min: minT, max: maxT } : null;

  const rawEvents: Array<Record<string, any>> = Array.isArray(config.calendarEvents) ? config.calendarEvents : [];
  const calendarEvents = rawEvents
    .filter((ev) => ev && ev.published === true && ev.title && ev.date)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .slice(0, 40)
    .map((ev, idx) => ({
      id: cleanText(ev.id || `event-${idx + 1}`, 80),
      title: cleanText(ev.title, 180),
      date: cleanText(ev.date, 32),
      category: cleanText(ev.category || 'Academic', 40),
      description: cleanText(ev.description || '', 500),
    }));

  return {
    slug: BASKPS_SLUG,
    schoolName: cleanText(config.schoolName || branchData.schoolName || branchData.name || BASKPS_SCHOOL_NAME, 180),
    punjabiName: config.punjabiName ? cleanText(config.punjabiName, 180) : null,
    city: cleanText(config.city || branchData.city || 'Nabha', 100),
    address: config.address || branchData.address ? cleanText(config.address || branchData.address, 300) : null,
    phone: config.phone || branchData.phone ? cleanText(config.phone || branchData.phone, 40) : null,
    email: config.email || branchData.contactEmail ? cleanText(config.email || branchData.contactEmail, 160) : null,
    affiliation: config.affiliation ? cleanText(config.affiliation, 120) : null,
    currentSession: config.currentSession ? cleanText(config.currentSession, 32) : null,
    admissionsOpen: config.admissionsOpen === true,
    admissionSession: config.admissionSession ? cleanText(config.admissionSession, 32) : null,
    transportPublished: Boolean(transportMonthlyRange),
    transportMonthlyRange,
    seo: {
      metaTitle: config.seo?.metaTitle ? cleanText(config.seo.metaTitle, 120) : null,
      metaDescription: config.seo?.metaDescription ? cleanText(config.seo.metaDescription, 260) : null,
      keywords: config.seo?.keywords ? cleanText(config.seo.keywords, 260) : null,
      canonicalUrl: config.seo?.canonicalUrl ? cleanText(config.seo.canonicalUrl, 240) : null,
      ogImageUrl: config.seo?.ogImageUrl ? cleanText(config.seo.ogImageUrl, 300) : null,
      allowIndexing: config.seo?.allowIndexing !== false,
    },
    home: {
      welcomeTitleEn: config.home?.welcomeTitleEn ? cleanText(config.home.welcomeTitleEn, 160) : null,
      welcomeTitlePa: config.home?.welcomeTitlePa ? cleanText(config.home.welcomeTitlePa, 160) : null,
      welcomeBodyEn: config.home?.welcomeBodyEn ? cleanText(config.home.welcomeBodyEn, 1200) : null,
      welcomeBodyPa: config.home?.welcomeBodyPa ? cleanText(config.home.welcomeBodyPa, 1200) : null,
      principalMessageEn: config.home?.principalMessageEn ? cleanText(config.home.principalMessageEn, 1200) : null,
      principalMessagePa: config.home?.principalMessagePa ? cleanText(config.home.principalMessagePa, 1200) : null,
      banners: (Array.isArray(config.home?.banners) ? config.home.banners : [])
        .filter((b: any) => b && b.active !== false)
        .map((b: any, idx: number) => ({
          id: cleanText(b.id || `banner-${idx + 1}`, 80),
          headingEn: cleanText(b.headingEn || '', 160),
          headingPa: cleanText(b.headingPa || '', 160),
          descriptionEn: cleanText(b.descriptionEn || '', 400),
          imageUrl: typeof b.imageUrl === 'string' && /^https?:\/\//i.test(b.imageUrl) ? cleanText(b.imageUrl, 400) : '',
          ctaLabel: cleanText(b.ctaLabel || '', 60),
          ctaHref: cleanText(b.ctaHref || '', 200),
        })),
    },
    sections: Array.isArray(config.sections) ? config.sections : [],
    navigation: (Array.isArray(config.navigation) ? config.navigation : [])
      .filter((n: any) => n && n.visible !== false)
      .map((n: any, idx: number) => ({
        id: cleanText(n.id || `nav-${idx + 1}`, 40),
        labelEn: cleanText(n.labelEn || '', 60),
        labelPa: cleanText(n.labelPa || '', 60),
        href: cleanText(n.href || '/', 200),
      })),
    footer: {
      managementLine: cleanText(config.footer?.managementLine || 'SGPC Ledger Managed Institution', 200),
      copyrightText: cleanText(config.footer?.copyrightText || `© ${BASKPS_SCHOOL_NAME}`, 200),
      developerCredit: cleanText(config.footer?.developerCredit || 'Powered by SGPC Ledger', 120),
    },
    gallery: (Array.isArray(config.gallery) ? config.gallery : [])
      .filter((g: any) => g && g.visible !== false && typeof g.imageUrl === 'string' && /^https?:\/\//i.test(g.imageUrl))
      .map((g: any, idx: number) => ({
        id: cleanText(g.id || `media-${idx + 1}`, 80),
        album: cleanText(g.album || 'Campus', 80),
        captionEn: cleanText(g.captionEn || '', 200),
        captionPa: cleanText(g.captionPa || '', 200),
        imageUrl: cleanText(g.imageUrl, 400),
        featured: g.featured === true,
      })),
    socialMedia: (Array.isArray(config.socialMedia) ? config.socialMedia : [])
      .filter((s: any) => s && s.visible !== false && typeof s.url === 'string' && /^https:\/\//i.test(s.url.trim()))
      .slice(0, 40)
      .map((s: any, idx: number) => {
        const ALLOWED_P = new Set(['facebook', 'instagram', 'youtube', 'video', 'image']);
        const p = ALLOWED_P.has(String(s.platform)) ? s.platform : 'video';
        return {
          id: cleanText(s.id || `social-${idx + 1}`, 80),
          platform: p as 'facebook' | 'instagram' | 'youtube' | 'video' | 'image',
          url: cleanText(s.url.trim(), 500),
          posterUrl: typeof s.posterUrl === 'string' && /^https:\/\//i.test(s.posterUrl.trim()) ? cleanText(s.posterUrl.trim(), 400) : '',
          titleEn: cleanText(s.titleEn || 'School Media', 140),
          titlePa: cleanText(s.titlePa || '', 140),
          category: cleanText(s.category || 'campus', 40),
          featured: s.featured === true,
        };
      }),
    leadershipMessages: {
      presidentName: config.leadershipMessages?.presidentName ? cleanText(config.leadershipMessages.presidentName, 140) : null,
      presidentPhotoUrl: typeof config.leadershipMessages?.presidentPhotoUrl === 'string' && /^https:\/\//i.test(config.leadershipMessages.presidentPhotoUrl.trim()) ? cleanText(config.leadershipMessages.presidentPhotoUrl.trim(), 400) : null,
      presidentMessageEn: config.leadershipMessages?.presidentMessageEn ? cleanText(config.leadershipMessages.presidentMessageEn, 1800) : null,
      presidentMessagePa: config.leadershipMessages?.presidentMessagePa ? cleanText(config.leadershipMessages.presidentMessagePa, 1800) : null,
      secretaryName: config.leadershipMessages?.secretaryName ? cleanText(config.leadershipMessages.secretaryName, 140) : null,
      secretaryPhotoUrl: typeof config.leadershipMessages?.secretaryPhotoUrl === 'string' && /^https:\/\//i.test(config.leadershipMessages.secretaryPhotoUrl.trim()) ? cleanText(config.leadershipMessages.secretaryPhotoUrl.trim(), 400) : null,
      secretaryMessageEn: config.leadershipMessages?.secretaryMessageEn ? cleanText(config.leadershipMessages.secretaryMessageEn, 1800) : null,
      secretaryMessagePa: config.leadershipMessages?.secretaryMessagePa ? cleanText(config.leadershipMessages.secretaryMessagePa, 1800) : null,
    },
    academicDocs: (Array.isArray(config.academicDocs) ? config.academicDocs : [])
      .filter((d: any) => d && d.visible !== false && typeof d.fileUrl === 'string' && /^https:\/\//i.test(d.fileUrl.trim()))
      .slice(0, 100)
      .map((d: any, idx: number) => {
        const ALLOWED_K = new Set(['timetable', 'syllabus', 'datesheet', 'results', 'booklist', 'circular']);
        const k = ALLOWED_K.has(String(d.kind)) ? d.kind : 'syllabus';
        return {
          id: cleanText(d.id || `doc-${idx + 1}`, 80),
          kind: k as 'timetable' | 'syllabus' | 'datesheet' | 'results' | 'booklist' | 'circular',
          className: cleanText(d.className || 'All Classes', 40),
          session: cleanText(d.session || '2027-28', 24),
          titleEn: cleanText(d.titleEn || 'Document', 160),
          titlePa: cleanText(d.titlePa || '', 160),
          fileUrl: cleanText(d.fileUrl.trim(), 500),
        };
      }),
    calendarEvents,
    design: config.design && typeof config.design === 'object' ? { ...DESIGN_PRESETS.royal_glass.config, ...config.design } : DESIGN_PRESETS.royal_glass.config,
    curtain: config.curtain && typeof config.curtain === 'object' ? { ...DEFAULT_CURTAIN_CONFIG, ...config.curtain } : DEFAULT_CURTAIN_CONFIG,
    story: config.story && typeof config.story === 'object' ? { ...DEFAULT_STORY_CONFIG, ...config.story } : DEFAULT_STORY_CONFIG,
    storyChapters: (Array.isArray(config.storyChapters) ? config.storyChapters : [])
      .filter((c: any) => c && c.enabled !== false && (c.titleEn || c.title))
      .map((c: any, idx: number) => ({
        id: cleanText(c.id || `chapter-${idx + 1}`, 60),
        eyebrowEn: cleanText(c.eyebrowEn || c.eyebrow || `Chapter ${String(idx + 1).padStart(2, '0')}`, 80),
        eyebrowPa: cleanText(c.eyebrowPa || '', 80) || undefined,
        shortLabel: cleanText(c.shortLabel || '', 28) || undefined,
        shortLabelPa: cleanText(c.shortLabelPa || '', 28) || undefined,
        titleEn: cleanText(c.titleEn || c.title || '', 160),
        titlePa: cleanText(c.titlePa || '', 160) || undefined,
        descriptionEn: cleanText(c.descriptionEn || c.description || '', 420) || undefined,
        descriptionPa: cleanText(c.descriptionPa || '', 420) || undefined,
        ctaLabelEn: cleanText(c.ctaLabelEn || c.ctaLabel || 'Explore →', 60),
        ctaLabelPa: cleanText(c.ctaLabelPa || '', 60) || undefined,
        ctaHref: cleanText(c.ctaHref || '/admissions', 240),
        imageUrl: cleanText(c.imageUrl || c.image || '', 400) || undefined,
        enabled: c.enabled !== false,
      })),
    homeSections: (Array.isArray(config.homeSections) ? config.homeSections : [])
      .filter((s: any) => s && typeof s.id === 'string' && s.id.trim())
      .slice(0, 30)
      .map((s: any, idx: number) => {
        const ALLOWED_BG = new Set(['light', 'ivory-alt', 'emerald', 'obsidian', 'cinema']);
        const ALLOWED_ANIM = new Set(['fade-up', 'reveal-left', 'reveal-right', 'zoom-soft', 'none']);
        const bg = ALLOWED_BG.has(String(s.background)) ? s.background : 'light';
        const anim = ALLOWED_ANIM.has(String(s.animation)) ? s.animation : 'fade-up';
        const m = s.media && typeof s.media === 'object' ? s.media : null;
        const isApproved = Boolean(m && m.approved === true);
        const safeHttps = (v: unknown) =>
          typeof v === 'string' && /^https:\/\//i.test(v.trim()) ? cleanText(v, 400) : '';
        return {
          id: cleanText(s.id, 60),
          order: Math.max(1, Math.min(50, Number(s.order || idx + 1))),
          visible: s.visible !== false,
          background: bg as 'light' | 'ivory-alt' | 'emerald' | 'obsidian' | 'cinema',
          animation: anim as 'fade-up' | 'reveal-left' | 'reveal-right' | 'zoom-soft' | 'none',
          headingEn: s.headingEn ? cleanText(s.headingEn, 180) : undefined,
          headingPa: s.headingPa ? cleanText(s.headingPa, 180) : undefined,
          descriptionEn: s.descriptionEn ? cleanText(s.descriptionEn, 600) : undefined,
          descriptionPa: s.descriptionPa ? cleanText(s.descriptionPa, 600) : undefined,
          media: m
            ? {
                type: m.type === 'video' ? ('video' as const) : ('image' as const),
                ratio: cleanText(m.ratio || 'card', 24),
                desktopUrl: isApproved ? safeHttps(m.desktopUrl) : '',
                mobileUrl: isApproved ? safeHttps(m.mobileUrl) : '',
                posterUrl: isApproved ? safeHttps(m.posterUrl) : '',
                focalPoint: cleanText(m.focalPoint || 'center center', 32),
                fit: m.fit === 'contain' ? ('contain' as const) : ('cover' as const),
                approved: isApproved,
              }
            : undefined,
        };
      }),
    motionLevel: (config.motionLevel === 'off' || config.motionLevel === 'reduced' ? config.motionLevel : 'full') as 'full' | 'reduced' | 'off',
    classCards: (Array.isArray(config.classCards) ? config.classCards : []).filter((c: any) => c && c.visible !== false),
    feeDisplay: config.feeDisplay && typeof config.feeDisplay === 'object' ? { ...DEFAULT_FEE_DISPLAY_CONFIG, ...config.feeDisplay } : DEFAULT_FEE_DISPLAY_CONFIG,
    publishedVersion: Number(config.publishedVersion || 1),
    dataSource: 'erp',
    updatedAt: config.updatedAt || branchData.updatedAt || null,
  };
}

export interface PublicClassItem {
  id: string;
  name: string;
  section: string | null;
  session: string | null;
  admissionsOpen: boolean;
}

export async function getPublishedBaskpsClasses(requestedSession?: string | null): Promise<{
  classes: PublicClassItem[];
  dataAvailable: boolean;
  session: string | null;
  updatedAt: string | null;
}> {
  const db = getAdminDb();
  if (!db) {
    return { classes: [], dataAvailable: false, session: requestedSession || null, updatedAt: null };
  }

  const snap = await db.collection('classes').limit(200).get();
  const sessionFilter = cleanText(requestedSession, 32).toLowerCase();
  let latestUpdatedAt: string | null = null;

  const classes: PublicClassItem[] = snap.docs
    .map((d) => ({ id: d.id, ...(d.data() || {}) } as Record<string, any>))
    .filter((c) => matchesBaskpsBranch(c) && c.isActive !== false && c.status !== 'inactive')
    .filter((c) => {
      if (!sessionFilter) return true;
      const docSession = String(c.session || c.academicYear || '').trim().toLowerCase();
      return !docSession || docSession === sessionFilter;
    })
    .map((c) => {
      const upd = typeof c.updatedAt === 'string' ? c.updatedAt : null;
      if (upd && (!latestUpdatedAt || upd > latestUpdatedAt)) latestUpdatedAt = upd;
      return {
        id: String(c.id),
        name: cleanText(c.name || c.className || c.title || c.id, 80),
        section: c.section ? cleanText(c.section, 20) : null,
        session: c.session || c.academicYear ? cleanText(c.session || c.academicYear, 32) : null,
        admissionsOpen: c.admissionsOpen !== false,
      };
    });

  return {
    classes,
    dataAvailable: classes.length > 0,
    session: requestedSession ? cleanText(requestedSession, 32) : null,
    updatedAt: latestUpdatedAt,
  };
}

export interface PublicFeeHeadEstimate {
  name: string;
  frequency: 'monthly' | 'annual' | 'one_time' | 'other';
  amount: number;
  annualEquivalent: number;
}

export interface PublicFeeEstimateResult {
  slug: string;
  session: string | null;
  classRequested: string;
  classMatched: string | null;
  dataAvailable: boolean;
  message: string | null;
  heads: PublicFeeHeadEstimate[];
  estimatedMonthlyTotal: number;
  estimatedOneTimeTotal: number;
  estimatedRecurringAnnualTotal: number;
  estimatedAnnualTotal: number;
  transportFeePublished: boolean;
  transportMonthlyRange: { min: number; max: number } | null;
  updatedAt: string | null;
}

function isPubliclyApprovedFeeRecord(record: Record<string, any>): boolean {
  const statusValue = record.approvalStatus ?? record.workflowStatus ?? record.status;
  const status = String(statusValue ?? '').trim().toLowerCase();
  if (['draft', 'pending', 'submitted', 'rejected', 'cancelled', 'inactive', 'archived'].includes(status)) return false;
  if (status) return ['approved', 'published', 'active'].includes(status);
  return record.isApproved === true || record.approved === true || record.isPublished === true || record.published === true;
}

function matchesRequestedFeeSession(record: Record<string, any>, requestedSession: string | null): boolean {
  if (!requestedSession) return true;
  const recordSession = String(record.session || record.academicSession || record.academicYear || '').trim().toLowerCase();
  return recordSession === requestedSession.toLowerCase();
}

function normalizeClassToken(val: unknown): string {
  return String(val ?? '')
    .toLowerCase()
    .replace(/\bclass\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export async function calculatePublicFeeEstimate(
  classQuery: string,
  requestedSession?: string | null
): Promise<PublicFeeEstimateResult> {
  const cleanClass = cleanText(classQuery, 80);
  const cleanSession = requestedSession ? cleanText(requestedSession, 32) : null;

  const emptyResult = (message: string): PublicFeeEstimateResult => ({
    slug: BASKPS_SLUG,
    session: cleanSession,
    classRequested: cleanClass,
    classMatched: null,
    dataAvailable: false,
    message,
    heads: [],
    estimatedMonthlyTotal: 0,
    estimatedOneTimeTotal: 0,
    estimatedRecurringAnnualTotal: 0,
    estimatedAnnualTotal: 0,
    transportFeePublished: false,
    transportMonthlyRange: null,
    updatedAt: null,
  });

  if (!cleanClass) {
    return emptyResult('Query parameter "class" is required (e.g., ?class=VIII).');
  }

  const db = getAdminDb();
  if (!db) {
    return emptyResult('ERP fee service is temporarily unavailable.');
  }

  const targetToken = normalizeClassToken(cleanClass);

  const [structSnap, classFeesSnap, publicConfig] = await Promise.all([
    db.collection('fee_structures').limit(250).get(),
    db.collection('class_fees').limit(250).get(),
    getBaskpsPublishedConfig(db),
  ]);

  // 1. Match approved class fee structure from `fee_structures` scoped strictly to BASKPS
  const matchingStructures = structSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() || {}) } as Record<string, any>))
    .filter((s) => matchesBaskpsBranch(s) && isPubliclyApprovedFeeRecord(s))
    .filter((s) => {
      if (!matchesRequestedFeeSession(s, cleanSession)) return false;
      const tokens = [s.classId, s.className, s.name].map(normalizeClassToken);
      return tokens.includes(targetToken);
    })
    .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));

  // 2. Fallback to `class_fees` scoped strictly to BASKPS
  const matchingClassFees = classFeesSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() || {}) } as Record<string, any>))
    .filter((cf) => matchesBaskpsBranch(cf) && isPubliclyApprovedFeeRecord(cf))
    .filter((cf) => {
      if (!matchesRequestedFeeSession(cf, cleanSession)) return false;
      const tokens = [cf.classId, cf.className, cf.name, cf.id].map(normalizeClassToken);
      return tokens.includes(targetToken);
    })
    .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));

  if (matchingStructures.length === 0 && matchingClassFees.length === 0) {
    return emptyResult(
      `No approved ERP fee structure is currently published for class "${cleanClass}"${cleanSession ? ` (session ${cleanSession})` : ''}.`
    );
  }

  const heads: PublicFeeHeadEstimate[] = [];
  let estimatedMonthlyTotal = 0;
  let estimatedOneTimeTotal = 0;
  let estimatedRecurringAnnualTotal = 0;
  let estimatedAnnualTotal = 0;
  let classMatched: string | null = null;
  let updatedAt: string | null = null;

  if (matchingStructures.length > 0) {
    const struct = matchingStructures[0];
    classMatched = cleanText(struct.className || struct.name || cleanClass, 80);
    updatedAt = typeof struct.updatedAt === 'string' ? struct.updatedAt : null;

    const rawItems: Array<Record<string, any>> = Array.isArray(struct.feeHeads)
      ? struct.feeHeads
      : Array.isArray(struct.heads)
      ? struct.heads
      : Array.isArray(struct.components)
      ? struct.components
      : [];

    for (const item of rawItems) {
      const name = cleanText(item.name || item.headName || item.title || 'Fee Head', 120);
      const amount = Number(item.amount ?? item.monthlyAmount ?? item.feeAmount ?? 0);
      if (!Number.isFinite(amount) || amount <= 0) continue;

      const freqRaw = String(item.frequency || item.type || '').toLowerCase();
      let frequency: PublicFeeHeadEstimate['frequency'] = 'other';
      let annualEquivalent = amount;

      if (freqRaw.includes('month')) {
        frequency = 'monthly';
        annualEquivalent = amount * FISCAL_MONTHS.length;
        estimatedMonthlyTotal += amount;
        estimatedRecurringAnnualTotal += annualEquivalent;
      } else if (freqRaw.includes('annual') || freqRaw.includes('year')) {
        frequency = 'annual';
        annualEquivalent = amount;
        estimatedRecurringAnnualTotal += amount;
      } else if (freqRaw.includes('admis') || freqRaw.includes('one')) {
        frequency = 'one_time';
        annualEquivalent = amount;
        estimatedOneTimeTotal += amount;
      } else {
        estimatedRecurringAnnualTotal += amount;
      }

      estimatedAnnualTotal += annualEquivalent;
      heads.push({ name, frequency, amount, annualEquivalent });
    }
  } else if (matchingClassFees.length > 0) {
    const cf = matchingClassFees[0];
    classMatched = cleanText(cf.className || cf.name || cleanClass, 80);
    updatedAt = typeof cf.updatedAt === 'string' ? cf.updatedAt : null;

    const monthlyTuition = Number(cf.tuitionFee ?? cf.monthlyFee ?? 0);
    const annualFee = Number(cf.annualFee ?? cf.annualCharges ?? 0);
    const admissionFee = Number(cf.admissionFee ?? 0);

    if (monthlyTuition > 0) {
      heads.push({
        name: 'Tuition Fee',
        frequency: 'monthly',
        amount: monthlyTuition,
        annualEquivalent: monthlyTuition * FISCAL_MONTHS.length,
      });
      estimatedMonthlyTotal += monthlyTuition;
      estimatedRecurringAnnualTotal += monthlyTuition * FISCAL_MONTHS.length;
      estimatedAnnualTotal += monthlyTuition * FISCAL_MONTHS.length;
    }
    if (annualFee > 0) {
      heads.push({
        name: 'Annual Charges',
        frequency: 'annual',
        amount: annualFee,
        annualEquivalent: annualFee,
      });
      estimatedRecurringAnnualTotal += annualFee;
      estimatedAnnualTotal += annualFee;
    }
    if (admissionFee > 0) {
      heads.push({
        name: 'Admission Fee',
        frequency: 'one_time',
        amount: admissionFee,
        annualEquivalent: admissionFee,
      });
      estimatedOneTimeTotal += admissionFee;
      estimatedAnnualTotal += admissionFee;
    }
  }

  const transportPublished = publicConfig.transportPublished === true;
  const minT = Number(publicConfig.transportMinMonthly ?? 0);
  const maxT = Number(publicConfig.transportMaxMonthly ?? 0);
  const transportMonthlyRange =
    transportPublished && minT > 0 && maxT >= minT ? { min: minT, max: maxT } : null;

  return {
    slug: BASKPS_SLUG,
    session: cleanSession,
    classRequested: cleanClass,
    classMatched,
    dataAvailable: heads.length > 0,
    message:
      heads.length > 0
        ? 'Indicative public estimate based on approved ERP fee structure. Individual concessions are not included.'
        : 'Fee structure found but contains no positive published fee heads.',
    heads,
    estimatedMonthlyTotal,
    estimatedOneTimeTotal,
    estimatedRecurringAnnualTotal,
    estimatedAnnualTotal,
    transportFeePublished: Boolean(transportMonthlyRange),
    transportMonthlyRange,
    updatedAt,
  };
}

export interface PublicNoticeItem {
  id: string;
  title: string;
  titlePa: string | null;
  summary: string;
  summaryPa: string | null;
  category: string;
  important: boolean;
  attachmentUrl: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
}

export async function getPublishedBaskpsNotices(limit = 20): Promise<{
  notices: PublicNoticeItem[];
  dataAvailable: boolean;
  updatedAt: string | null;
}> {
  const db = getAdminDb();
  if (!db) return { notices: [], dataAvailable: false, updatedAt: null };

  const data = await getBaskpsPublishedConfig(db);
  if (Object.keys(data).length === 0) return { notices: [], dataAvailable: false, updatedAt: null };
  const rawNotices: Array<Record<string, any>> = Array.isArray(data.notices) ? data.notices : [];
  // Compare YYYY-MM-DD inclusively so a notice expiring today stays visible all day
  const todayYmd = new Date().toISOString().slice(0, 10);

  const notices: PublicNoticeItem[] = rawNotices
    .filter((n) => n && n.published === true && n.title)
    .filter((n) => {
      if (!n.expiresAt) return true;
      const exp = String(n.expiresAt).trim().slice(0, 10);
      return !/^\d{4}-\d{2}-\d{2}$/.test(exp) || exp >= todayYmd;
    })
    .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')))
    .slice(0, Math.max(1, Math.min(50, limit)))
    .map((n, idx) => ({
      id: cleanText(n.id || `notice-${idx + 1}`, 80),
      title: cleanText(n.title, 200),
      titlePa: n.titlePa ? cleanText(n.titlePa, 200) : null,
      summary: cleanText(n.summary || n.body || '', 1000),
      summaryPa: n.summaryPa ? cleanText(n.summaryPa, 1000) : null,
      category: cleanText(n.category || 'General', 60),
      important: n.important === true,
      attachmentUrl: typeof n.attachmentUrl === 'string' && /^https?:\/\//i.test(n.attachmentUrl) ? cleanText(n.attachmentUrl, 400) : null,
      publishedAt: typeof n.publishedAt === 'string' ? n.publishedAt : null,
      expiresAt: typeof n.expiresAt === 'string' ? n.expiresAt : null,
    }));

  return {
    notices,
    dataAvailable: notices.length > 0,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
  };
}
