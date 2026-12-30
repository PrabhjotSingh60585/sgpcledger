import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getRequestPrincipal } from '@/lib/api-auth';
import {
  ALLOWED_DISCOUNT_PERCENTS,
  DEFAULT_CURTAIN_CONFIG,
  DEFAULT_FEE_DISPLAY_CONFIG,
  DEFAULT_STORY_CONFIG,
  DESIGN_PRESETS,
  clampNumber,
  sanitizeHexOrRgba,
  sanitizeHttpUrl,
  type BaskpsDesignPresetId,
} from '@/lib/baskps-cms-schema';
import {
  BASKPS_ALIAS_SET,
  BASKPS_DEFAULT_WEBSITE_URL,
  BASKPS_PRIMARY_BRANCH_ID,
  BASKPS_PUBLIC_CONFIG_DOC,
  BASKPS_SCHOOL_NAME,
  BASKPS_SLUG,
  cleanText,
} from '@/lib/public-school-api';
import {
  appendSupabaseRevision,
  getSupabaseWebsiteStatus,
  isSupabaseWebsiteConfigured,
  readSupabaseWebsiteConfig,
  upsertSupabaseWebsiteConfig,
} from '@/lib/supabase/website-publication-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type WorkflowStatus = 'draft' | 'scheduled' | 'published' | 'withdrawn';

const ALLOWED_WORKFLOW_STATUSES = new Set<WorkflowStatus>([
  'draft',
  'scheduled',
  'published',
  'withdrawn',
]);

async function authorizeWebsitePublisher(req: Request) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return {
      ok: false as const,
      response: NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 }),
    };
  }
  // Direct Submit-to-Publish: authorized BASKPS branch staff and central admins
  // can save drafts, submit directly to live, withdraw, or restore website versions.
  // Internal ERP approval workflows are completely unaffected.
  const isCentral = principal.isSuperAdmin || principal.isAdmin || ['developer', 'superadmin', 'super-admin'].includes(principal.role);
  const userKeys = [
    principal.uid,
    principal.authEmail,
    principal.profile?.branchId,
    principal.profile?.branchCode,
  ]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());
  const isBaskpsBranch = userKeys.some((k) => BASKPS_ALIAS_SET.has(k));

  if (!isCentral && !isBaskpsBranch) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { success: false, error: 'Only BASKPS branch staff or central administrators can manage this website publication.' },
        { status: 403 }
      ),
    };
  }
  return { ok: true as const, principal };
}

const DEFAULT_NAV_ITEMS = [
  { id: 'nav-home', labelEn: 'Home', labelPa: 'ਮੁੱਖ ਪੰਨਾ', href: '/', visible: true },
  { id: 'nav-about', labelEn: 'About', labelPa: 'ਸਾਡੇ ਬਾਰੇ', href: '#about', visible: true },
  { id: 'nav-academics', labelEn: 'Academics', labelPa: 'ਵਿਦਿਅਕ', href: '#academics', visible: true },
  { id: 'nav-admissions', labelEn: 'Admissions', labelPa: 'ਦਾਖਲੇ', href: '#admissions', visible: true },
  { id: 'nav-fees', labelEn: 'Fee Estimator', labelPa: 'ਫੀਸ ਅੰਦਾਜ਼ਾ', href: '#fees', visible: true },
  { id: 'nav-notices', labelEn: 'Notices', labelPa: 'ਸੂਚਨਾਵਾਂ', href: '#notices', visible: true },
  { id: 'nav-gallery', labelEn: 'Gallery', labelPa: 'ਗੈਲਰੀ', href: '#gallery', visible: true },
  { id: 'nav-contact', labelEn: 'Contact', labelPa: 'ਸੰਪਰਕ', href: '#contact', visible: true },
];

const DEFAULT_SECTIONS = [
  { id: 'home', label: 'Home Hero & Banners', visible: true },
  { id: 'about', label: 'About School', visible: true },
  { id: 'academics', label: 'Academics & Classes', visible: true },
  { id: 'admissions', label: 'Admissions', visible: true },
  { id: 'fees', label: 'Fee Estimator', visible: true },
  { id: 'campus', label: 'Campus & Facilities', visible: true },
  { id: 'notices', label: 'Notices & Circulars', visible: true },
  { id: 'gallery', label: 'Gallery & Media', visible: true },
  { id: 'contact', label: 'Contact & Map', visible: true },
];

export async function GET(req: Request) {
  const auth = await authorizeWebsitePublisher(req);
  if (!auth.ok) return auth.response;

  try {
    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
    }

    let raw: Record<string, any> = {};
    let storageBackend: 'supabase' | 'firestore' = 'firestore';
    let inquiries: Array<Record<string, any>> = [];
    let inquiryWarning: string | null = null;

    const supabaseStatus = getSupabaseWebsiteStatus();
    if (supabaseStatus.configured) {
      const sbRes = await readSupabaseWebsiteConfig(BASKPS_SLUG);
      if (sbRes.ok && sbRes.row?.config && Object.keys(sbRes.row.config).length > 0) {
        raw = sbRes.row.config;
        storageBackend = 'supabase';
      } else if (!sbRes.ok && sbRes.error) {
        console.warn('[GET /api/website-cms/baba-ajapal-singh] Supabase read fallback:', sbRes.error);
      }
    }

    const [cfgResult, inqResult] = await Promise.allSettled([
      storageBackend === 'supabase'
        ? Promise.resolve(null)
        : db.collection('system_settings').doc(BASKPS_PUBLIC_CONFIG_DOC).get(),
      db.collection('school_inquiries').where('branchId', '==', BASKPS_PRIMARY_BRANCH_ID).limit(200).get(),
    ]);

    if (storageBackend !== 'supabase') {
      if (cfgResult.status === 'rejected') {
        throw cfgResult.reason;
      }
      const cfgSnap = cfgResult.value;
      raw = cfgSnap && cfgSnap.exists ? cfgSnap.data() || {} : {};
    }

    if (inqResult.status === 'fulfilled') {
      inquiries = inqResult.value.docs.map((d) => d.data() || {});
    } else {
      inquiryWarning =
        inqResult.reason instanceof Error
          ? inqResult.reason.message
          : 'Could not load enquiry counts.';
      console.warn('[GET /api/website-cms/baba-ajapal-singh] Inquiries read skipped:', inqResult.reason);
    }
    const workflowStatus: WorkflowStatus = ALLOWED_WORKFLOW_STATUSES.has(raw.workflowStatus)
      ? raw.workflowStatus
      : 'published';

    const config = {
      workflowStatus,
      scheduledFor: raw.scheduledFor ? cleanText(raw.scheduledFor, 40) : null,
      reviewNotes: cleanText(raw.reviewNotes || '', 500),
      websiteUrl: cleanText(raw.websiteUrl || BASKPS_DEFAULT_WEBSITE_URL, 240),
      allowedOrigins: Array.isArray(raw.allowedOrigins) && raw.allowedOrigins.length > 0
        ? raw.allowedOrigins.map((o: unknown) => cleanText(o, 200)).filter(Boolean)
        : [BASKPS_DEFAULT_WEBSITE_URL],
      schoolName: cleanText(raw.schoolName || BASKPS_SCHOOL_NAME, 180),
      punjabiName: cleanText(raw.punjabiName || 'ਬਾਬਾ ਅਜਾਪਾਲ ਸਿੰਘ ਖ਼ਾਲਸਾ ਪਬਲਿਕ ਸਕੂਲ, ਨਾਭਾ', 180),
      city: cleanText(raw.city || 'Nabha', 100),
      address: cleanText(raw.address || '', 300),
      phone: cleanText(raw.phone || '', 40),
      email: cleanText(raw.email || '', 160),
      affiliation: cleanText(raw.affiliation || '', 120),
      currentSession: cleanText(raw.currentSession || '2027-28', 32),
      admissionsOpen: raw.admissionsOpen === true,
      admissionSession: cleanText(raw.admissionSession || '2027-28', 32),
      admissionInstructionsEn: cleanText(raw.admissionInstructionsEn || '', 1200),
      admissionInstructionsPa: cleanText(raw.admissionInstructionsPa || '', 1200),
      feeEstimatorVisible: raw.feeEstimatorVisible !== false,
      transportPublished: raw.transportPublished === true,
      transportMinMonthly: Number(raw.transportMinMonthly || 0),
      transportMaxMonthly: Number(raw.transportMaxMonthly || 0),
      home: {
        welcomeTitleEn: cleanText(raw.home?.welcomeTitleEn || '', 160),
        welcomeTitlePa: cleanText(raw.home?.welcomeTitlePa || '', 160),
        welcomeBodyEn: cleanText(raw.home?.welcomeBodyEn || '', 1200),
        welcomeBodyPa: cleanText(raw.home?.welcomeBodyPa || '', 1200),
        principalMessageEn: cleanText(raw.home?.principalMessageEn || '', 1200),
        principalMessagePa: cleanText(raw.home?.principalMessagePa || '', 1200),
        banners: Array.isArray(raw.home?.banners) ? raw.home.banners : [],
      },
      sections: Array.isArray(raw.sections) && raw.sections.length > 0 ? raw.sections : DEFAULT_SECTIONS,
      navigation: Array.isArray(raw.navigation) && raw.navigation.length > 0 ? raw.navigation : DEFAULT_NAV_ITEMS,
      footer: {
        managementLine: cleanText(raw.footer?.managementLine || 'SGPC Ledger Managed Institution', 200),
        copyrightText: cleanText(raw.footer?.copyrightText || '© Baba Ajapal Singh Khalsa Public School, Nabha', 200),
        developerCredit: cleanText(raw.footer?.developerCredit || 'Powered by SGPC Ledger', 120),
      },
      seo: {
        metaTitle: cleanText(raw.seo?.metaTitle || '', 120),
        metaDescription: cleanText(raw.seo?.metaDescription || '', 260),
        keywords: cleanText(raw.seo?.keywords || '', 260),
        canonicalUrl: cleanText(raw.seo?.canonicalUrl || '', 240),
        ogImageUrl: cleanText(raw.seo?.ogImageUrl || '', 300),
        allowIndexing: raw.seo?.allowIndexing !== false,
      },
      gallery: Array.isArray(raw.gallery) ? raw.gallery : [],
      socialMedia: Array.isArray(raw.socialMedia) ? raw.socialMedia : [],
      homeSections: Array.isArray(raw.homeSections) ? raw.homeSections : [],
      leadershipMessages: raw.leadershipMessages && typeof raw.leadershipMessages === 'object' ? raw.leadershipMessages : {},
      academicDocs: Array.isArray(raw.academicDocs) ? raw.academicDocs : [],
      motionLevel: raw.motionLevel === 'off' || raw.motionLevel === 'reduced' ? raw.motionLevel : 'full',
      notices: Array.isArray(raw.notices) ? raw.notices : [],
      calendarEvents: Array.isArray(raw.calendarEvents) ? raw.calendarEvents : [],
      history: Array.isArray(raw.history) ? raw.history : [],
      publishedVersion: Number(raw.publishedVersion || 1),
      design: raw.design && typeof raw.design === 'object' ? { ...(DESIGN_PRESETS?.royal_glass?.config || {}), ...raw.design } : (DESIGN_PRESETS?.royal_glass?.config || {}),
      curtain: raw.curtain && typeof raw.curtain === 'object' ? { ...DEFAULT_CURTAIN_CONFIG, ...raw.curtain } : DEFAULT_CURTAIN_CONFIG,
      story: raw.story && typeof raw.story === 'object' ? { ...DEFAULT_STORY_CONFIG, ...raw.story } : DEFAULT_STORY_CONFIG,
      classCards: Array.isArray(raw.classCards) ? raw.classCards : [],
      feeDisplay: raw.feeDisplay && typeof raw.feeDisplay === 'object' ? { ...DEFAULT_FEE_DISPLAY_CONFIG, ...raw.feeDisplay } : DEFAULT_FEE_DISPLAY_CONFIG,
      updatedAt: raw.updatedAt || null,
      updatedBy: raw.updatedBy || null,
    };

    const stats = {
      totalEnquiries: inquiries.length,
      newEnquiries: inquiries.filter((i) => String(i.status || 'New') === 'New').length,
      publishedNotices: config.notices.filter((n: any) => n?.published === true).length,
      draftNotices: config.notices.filter((n: any) => n?.published !== true).length,
      publishedEvents: config.calendarEvents.filter((e: any) => e?.published === true).length,
      activeBanners: config.home.banners.filter((b: any) => b?.active !== false).length,
      galleryCount: config.gallery.filter((g: any) => g?.visible !== false).length,
    };

    return NextResponse.json({
      success: true,
      slug: BASKPS_SLUG,
      branchId: BASKPS_PRIMARY_BRANCH_ID,
      storageBackend,
      supabase: supabaseStatus,
      config,
      stats,
      ...(inquiryWarning ? { warning: inquiryWarning } : {}),
    });
  } catch (err) {
    console.error('[GET /api/website-cms/baba-ajapal-singh]', err);
    const message = err instanceof Error ? err.message : String(err || 'Unknown error');
    const isQuota = /resource_exhausted|quota exceeded|too many requests/i.test(message);
    return NextResponse.json(
      {
        success: false,
        error: isQuota
          ? 'Firebase quota temporarily exhausted while loading website publication config. Retry in a moment.'
          : `Failed to load website publication config: ${message}`,
      },
      { status: isQuota ? 503 : 500 }
    );
  }
}

export async function PUT(req: Request) {
  const auth = await authorizeWebsitePublisher(req);
  if (!auth.ok) return auth.response;

  try {
    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
    }

    const body = await req.json().catch(() => ({}));
    const docRef = db.collection('system_settings').doc(BASKPS_PUBLIC_CONFIG_DOC);
    const existingSnap = await docRef.get();
    const existingData = existingSnap.data() || {};
    const existingHistory: Array<Record<string, any>> = Array.isArray(existingData.history)
      ? existingData.history
      : [];
    const prevVersion = Number(existingData.publishedVersion || 0);

    // Direct Submit-to-Publish: no approval gate required.
    // Normalize any legacy 'pending_approval' / 'approved' client payloads to 'published'.
    const requestedStatus = String(body?.workflowStatus || 'draft');
    const workflowStatus: WorkflowStatus =
      requestedStatus === 'pending_approval' || requestedStatus === 'approved'
        ? 'published'
        : ALLOWED_WORKFLOW_STATUSES.has(requestedStatus as WorkflowStatus)
          ? (requestedStatus as WorkflowStatus)
          : 'draft';

    const transportMin = Math.max(0, Number(body?.transportMinMonthly || 0));
    const transportMax = Math.max(transportMin, Number(body?.transportMaxMonthly || 0));

    const notices = (Array.isArray(body?.notices) ? body.notices : [])
      .slice(0, 100)
      .map((n: any, idx: number) => ({
        id: cleanText(n?.id || `notice-${Date.now()}-${idx}`, 80),
        title: cleanText(n?.title, 200),
        titlePa: cleanText(n?.titlePa || '', 200),
        summary: cleanText(n?.summary, 1000),
        summaryPa: cleanText(n?.summaryPa || '', 1000),
        category: cleanText(n?.category || 'General', 60),
        attachmentUrl:
          typeof n?.attachmentUrl === 'string' && /^https?:\/\//i.test(n.attachmentUrl)
            ? cleanText(n.attachmentUrl, 400)
            : null,
        important: n?.important === true,
        published: n?.published === true,
        publishedAt: n?.publishedAt ? cleanText(n.publishedAt, 40) : new Date().toISOString(),
        expiresAt: n?.expiresAt ? cleanText(n.expiresAt, 40) : null,
      }))
      .filter((n: any) => n.title.length > 0);

    const calendarEvents = (Array.isArray(body?.calendarEvents) ? body.calendarEvents : [])
      .slice(0, 100)
      .map((ev: any, idx: number) => ({
        id: cleanText(ev?.id || `event-${Date.now()}-${idx}`, 80),
        title: cleanText(ev?.title, 180),
        date: cleanText(ev?.date, 32),
        category: cleanText(ev?.category || 'Academic', 40),
        description: cleanText(ev?.description, 500),
        published: ev?.published === true,
      }))
      .filter((ev: any) => ev.title.length > 0 && ev.date.length > 0);

    const banners = (Array.isArray(body?.home?.banners) ? body.home.banners : [])
      .slice(0, 12)
      .map((b: any, idx: number) => ({
        id: cleanText(b?.id || `banner-${Date.now()}-${idx}`, 80),
        headingEn: cleanText(b?.headingEn, 160),
        headingPa: cleanText(b?.headingPa || '', 160),
        descriptionEn: cleanText(b?.descriptionEn || '', 400),
        imageUrl: typeof b?.imageUrl === 'string' && /^https?:\/\//i.test(b.imageUrl) ? cleanText(b.imageUrl, 400) : '',
        ctaLabel: cleanText(b?.ctaLabel || '', 60),
        ctaHref: cleanText(b?.ctaHref || '', 200),
        active: b?.active !== false,
      }))
      .filter((b: any) => b.headingEn.length > 0 || b.imageUrl.length > 0);

    const gallery = (Array.isArray(body?.gallery) ? body.gallery : [])
      .slice(0, 100)
      .map((g: any, idx: number) => ({
        id: cleanText(g?.id || `media-${Date.now()}-${idx}`, 80),
        album: cleanText(g?.album || 'Campus', 80),
        captionEn: cleanText(g?.captionEn || '', 200),
        captionPa: cleanText(g?.captionPa || '', 200),
        imageUrl: typeof g?.imageUrl === 'string' && /^https?:\/\//i.test(g.imageUrl) ? cleanText(g.imageUrl, 400) : '',
        featured: g?.featured === true,
        visible: g?.visible !== false,
      }))
      .filter((g: any) => g.imageUrl.length > 0);

    const sections = (Array.isArray(body?.sections) && body.sections.length > 0 ? body.sections : DEFAULT_SECTIONS)
      .slice(0, 20)
      .map((s: any) => ({
        id: cleanText(s?.id, 40),
        label: cleanText(s?.label, 80),
        visible: s?.visible !== false,
      }))
      .filter((s: any) => s.id.length > 0);

    const navigation = (Array.isArray(body?.navigation) && body.navigation.length > 0 ? body.navigation : DEFAULT_NAV_ITEMS)
      .slice(0, 16)
      .map((n: any, idx: number) => ({
        id: cleanText(n?.id || `nav-${idx}`, 40),
        labelEn: cleanText(n?.labelEn, 60),
        labelPa: cleanText(n?.labelPa || '', 60),
        href: cleanText(n?.href || '/', 200),
        visible: n?.visible !== false,
      }))
      .filter((n: any) => n.labelEn.length > 0);

    const now = new Date().toISOString();
    const updatedBy =
      auth.principal.profile?.displayName ||
      auth.principal.profile?.name ||
      auth.principal.authEmail ||
      auth.principal.uid;

    const actionLabel = cleanText(
      body?.actionLabel ||
        (workflowStatus === 'published'
          ? 'Submitted & Published Live'
          : workflowStatus === 'withdrawn'
            ? 'Withdrawn from Public Website'
            : `Saved (${workflowStatus})`),
      120
    );
    const nextVersion = workflowStatus === 'published' ? prevVersion + 1 : Math.max(1, prevVersion);
    const historyEntry = {
      id: `hist-${Date.now()}`,
      at: now,
      by: updatedBy,
      status: workflowStatus,
      action: actionLabel,
      version: nextVersion,
    };
    const history = [historyEntry, ...existingHistory].slice(0, 50);

    // Sanitize BASKPS 3.0 Visual Design Studio tokens (no arbitrary CSS/JS)
    const rawPreset = String(body?.design?.preset || 'royal_glass') as BaskpsDesignPresetId;
    const presetBase = DESIGN_PRESETS[rawPreset]?.config || DESIGN_PRESETS.royal_glass.config;
    const design = {
      preset: DESIGN_PRESETS[rawPreset] ? rawPreset : 'royal_glass',
      themeMode: ['light', 'dark', 'auto'].includes(body?.design?.themeMode) ? body.design.themeMode : presetBase.themeMode,
      glassOpacity: clampNumber(body?.design?.glassOpacity, 0.05, 0.95, presetBase.glassOpacity),
      blurPx: clampNumber(body?.design?.blurPx, 0, 32, presetBase.blurPx),
      cardRadiusPx: clampNumber(body?.design?.cardRadiusPx, 8, 32, presetBase.cardRadiusPx),
      shadowDepth: ['soft', 'medium', 'deep'].includes(body?.design?.shadowDepth) ? body.design.shadowDepth : presetBase.shadowDepth,
      accentColor: sanitizeHexOrRgba(body?.design?.accentColor, presetBase.accentColor),
      borderColor: sanitizeHexOrRgba(body?.design?.borderColor, presetBase.borderColor),
      respectReducedMotion: body?.design?.respectReducedMotion !== false,
    };

    const curtain = {
      enabled: body?.curtain?.enabled !== false,
      durationMs: clampNumber(body?.curtain?.durationMs, 600, 5000, DEFAULT_CURTAIN_CONFIG.durationMs),
      oncePerSession: body?.curtain?.oncePerSession !== false,
      allowSkip: body?.curtain?.allowSkip !== false,
      welcomeTextEn: cleanText(body?.curtain?.welcomeTextEn || DEFAULT_CURTAIN_CONFIG.welcomeTextEn, 160),
      welcomeTextPa: cleanText(body?.curtain?.welcomeTextPa || DEFAULT_CURTAIN_CONFIG.welcomeTextPa, 160),
      logoUrl: sanitizeHttpUrl(body?.curtain?.logoUrl),
    };

    const rawScenes = Array.isArray(body?.story?.scenes) ? body.story.scenes : DEFAULT_STORY_CONFIG.scenes;
    const story = {
      enabled: body?.story?.enabled !== false,
      titleEn: cleanText(body?.story?.titleEn || DEFAULT_STORY_CONFIG.titleEn, 120),
      titlePa: cleanText(body?.story?.titlePa || DEFAULT_STORY_CONFIG.titlePa, 120),
      videoUrl: sanitizeHttpUrl(body?.story?.videoUrl),
      posterUrl: sanitizeHttpUrl(body?.story?.posterUrl),
      scrollDurationVh: clampNumber(body?.story?.scrollDurationVh, 200, 800, DEFAULT_STORY_CONFIG.scrollDurationVh),
      scrollSyncVideo: body?.story?.scrollSyncVideo !== false,
      mutedAutoplay: body?.story?.mutedAutoplay !== false,
      loopVideo: body?.story?.loopVideo !== false,
      scenes: rawScenes.slice(0, 10).map((s: any, idx: number) => ({
        id: cleanText(s?.id || `scene-${idx + 1}`, 40),
        ghostNumeral: cleanText(s?.ghostNumeral || String(idx + 1).padStart(2, '0'), 6),
        titleEn: cleanText(s?.titleEn || '', 80),
        titlePa: cleanText(s?.titlePa || '', 80),
        descriptionEn: cleanText(s?.descriptionEn || '', 300),
        descriptionPa: cleanText(s?.descriptionPa || '', 300),
        bgColor: sanitizeHexOrRgba(s?.bgColor, '#0b192c'),
        imageUrl: sanitizeHttpUrl(s?.imageUrl),
        mobileImageUrl: sanitizeHttpUrl(s?.mobileImageUrl),
        videoUrl: sanitizeHttpUrl(s?.videoUrl),
        textPosition: ['left', 'center', 'right'].includes(s?.textPosition) ? s.textPosition : 'left',
        active: s?.active !== false,
      })),
    };

    const classCards = (Array.isArray(body?.classCards) ? body.classCards : []).slice(0, 20).map((c: any, idx: number) => ({
      id: cleanText(c?.id || `class-card-${idx + 1}`, 50),
      classCode: cleanText(c?.classCode || '', 30),
      stage: cleanText(c?.stage || 'School', 40),
      titleEn: cleanText(c?.titleEn || '', 80),
      titlePa: cleanText(c?.titlePa || '', 80),
      descriptionEn: cleanText(c?.descriptionEn || '', 300),
      descriptionPa: cleanText(c?.descriptionPa || '', 300),
      imageUrl: sanitizeHttpUrl(c?.imageUrl),
      linkToFeeEstimator: c?.linkToFeeEstimator !== false,
      visible: c?.visible !== false,
    })).filter((c: any) => c.classCode.length > 0 || c.titleEn.length > 0);

    const rawDiscounts: number[] = Array.isArray(body?.feeDisplay?.enabledDiscountPercents)
      ? body.feeDisplay.enabledDiscountPercents.map(Number)
      : [...DEFAULT_FEE_DISPLAY_CONFIG.enabledDiscountPercents];
    const allowedSet = new Set<number>(ALLOWED_DISCOUNT_PERCENTS);
    const feeDisplay = {
      showFeeEstimator: body?.feeDisplay?.showFeeEstimator !== false,
      showTransportRange: body?.feeDisplay?.showTransportRange !== false,
      enabledDiscountPercents: Array.from(new Set(rawDiscounts.filter((n) => allowedSet.has(n)))).sort((a, b) => a - b),
      discountNoteEn: cleanText(body?.feeDisplay?.discountNoteEn || DEFAULT_FEE_DISPLAY_CONFIG.discountNoteEn, 400),
      discountNotePa: cleanText(body?.feeDisplay?.discountNotePa || DEFAULT_FEE_DISPLAY_CONFIG.discountNotePa, 400),
      disclaimerEn: cleanText(body?.feeDisplay?.disclaimerEn || DEFAULT_FEE_DISPLAY_CONFIG.disclaimerEn, 300),
      disclaimerPa: cleanText(body?.feeDisplay?.disclaimerPa || DEFAULT_FEE_DISPLAY_CONFIG.disclaimerPa, 300),
    };

    const payload = {
      slug: BASKPS_SLUG,
      branchId: BASKPS_PRIMARY_BRANCH_ID,
      workflowStatus,
      scheduledFor: body?.scheduledFor ? cleanText(body.scheduledFor, 40) : null,
      reviewNotes: cleanText(body?.reviewNotes || '', 500),
      websiteUrl:
        typeof body?.websiteUrl === 'string' && /^https?:\/\//i.test(body.websiteUrl.trim())
          ? cleanText(body.websiteUrl.trim(), 240)
          : BASKPS_DEFAULT_WEBSITE_URL,
      allowedOrigins: (Array.isArray(body?.allowedOrigins) ? body.allowedOrigins : [BASKPS_DEFAULT_WEBSITE_URL])
        .map((o: unknown) => cleanText(o, 200))
        .filter((o: string) => /^https?:\/\//i.test(o))
        .slice(0, 10),
      schoolName: cleanText(body?.schoolName || BASKPS_SCHOOL_NAME, 180),
      punjabiName: cleanText(body?.punjabiName || '', 180),
      city: cleanText(body?.city || 'Nabha', 100),
      address: cleanText(body?.address || '', 300),
      phone: cleanText(body?.phone || '', 40),
      email: cleanText(body?.email || '', 160),
      affiliation: cleanText(body?.affiliation || '', 120),
      currentSession: cleanText(body?.currentSession || '2027-28', 32),
      admissionsOpen: body?.admissionsOpen === true,
      admissionSession: cleanText(body?.admissionSession || '2027-28', 32),
      admissionInstructionsEn: cleanText(body?.admissionInstructionsEn || '', 1200),
      admissionInstructionsPa: cleanText(body?.admissionInstructionsPa || '', 1200),
      feeEstimatorVisible: body?.feeEstimatorVisible !== false,
      transportPublished: body?.transportPublished === true,
      transportMinMonthly: transportMin,
      transportMaxMonthly: transportMax,
      home: {
        welcomeTitleEn: cleanText(body?.home?.welcomeTitleEn || '', 160),
        welcomeTitlePa: cleanText(body?.home?.welcomeTitlePa || '', 160),
        welcomeBodyEn: cleanText(body?.home?.welcomeBodyEn || '', 1200),
        welcomeBodyPa: cleanText(body?.home?.welcomeBodyPa || '', 1200),
        principalMessageEn: cleanText(body?.home?.principalMessageEn || '', 1200),
        principalMessagePa: cleanText(body?.home?.principalMessagePa || '', 1200),
        banners,
      },
      sections,
      navigation,
      footer: {
        managementLine: cleanText(body?.footer?.managementLine || 'SGPC Ledger Managed Institution', 200),
        copyrightText: cleanText(body?.footer?.copyrightText || '© Baba Ajapal Singh Khalsa Public School, Nabha', 200),
        developerCredit: cleanText(body?.footer?.developerCredit || 'Powered by SGPC Ledger', 120),
      },
      seo: {
        metaTitle: cleanText(body?.seo?.metaTitle || '', 120),
        metaDescription: cleanText(body?.seo?.metaDescription || '', 260),
        keywords: cleanText(body?.seo?.keywords || '', 260),
        canonicalUrl: cleanText(body?.seo?.canonicalUrl || '', 240),
        ogImageUrl: cleanText(body?.seo?.ogImageUrl || '', 300),
        allowIndexing: body?.seo?.allowIndexing !== false,
      },
      gallery,
      socialMedia: (Array.isArray(body?.socialMedia) ? body.socialMedia : [])
        .slice(0, 40)
        .map((s: any, idx: number) => {
          const url = sanitizeHttpUrl(s?.url);
          const ALLOWED_P = new Set(['facebook', 'instagram', 'youtube', 'video', 'image']);
          const plat = ALLOWED_P.has(String(s?.platform)) ? String(s.platform) : 'video';
          return {
            id: cleanText(s?.id || `social-${idx + 1}`, 80),
            platform: plat,
            url,
            posterUrl: sanitizeHttpUrl(s?.posterUrl),
            titleEn: cleanText(s?.titleEn || 'School Highlight', 140),
            titlePa: cleanText(s?.titlePa || '', 140),
            category: cleanText(s?.category || 'campus', 40),
            visible: s?.visible !== false,
            featured: s?.featured === true,
          };
        })
        .filter((s: any) => s.url.startsWith('https://')),
      homeSections: (Array.isArray(body?.homeSections) ? body.homeSections : [])
        .slice(0, 30)
        .map((sec: any, idx: number) => {
          const ALLOWED_BG = new Set(['light', 'ivory-alt', 'emerald', 'obsidian', 'cinema']);
          const ALLOWED_ANIM = new Set(['fade-up', 'reveal-left', 'reveal-right', 'zoom-soft', 'none']);
          const m = sec?.media && typeof sec.media === 'object' ? sec.media : null;
          return {
            id: cleanText(sec?.id || `sec-${idx + 1}`, 60),
            order: Math.max(1, Math.min(50, Number(sec?.order || idx + 1))),
            visible: sec?.visible !== false,
            background: ALLOWED_BG.has(String(sec?.background)) ? String(sec.background) : 'light',
            animation: ALLOWED_ANIM.has(String(sec?.animation)) ? String(sec.animation) : 'fade-up',
            headingEn: cleanText(sec?.headingEn || '', 180),
            headingPa: cleanText(sec?.headingPa || '', 180),
            descriptionEn: cleanText(sec?.descriptionEn || '', 600),
            descriptionPa: cleanText(sec?.descriptionPa || '', 600),
            media: m
              ? {
                  type: m.type === 'video' ? 'video' : 'image',
                  ratio: cleanText(m.ratio || 'card', 24),
                  desktopUrl: sanitizeHttpUrl(m.desktopUrl),
                  mobileUrl: sanitizeHttpUrl(m.mobileUrl),
                  posterUrl: sanitizeHttpUrl(m.posterUrl),
                  focalPoint: cleanText(m.focalPoint || 'center center', 32),
                  fit: m.fit === 'contain' ? 'contain' : 'cover',
                  approved: m.approved === true,
                }
              : undefined,
          };
        })
        .filter((sec: any) => sec.id.length > 0),
      motionLevel: body?.motionLevel === 'off' || body?.motionLevel === 'reduced' ? body.motionLevel : 'full',
      leadershipMessages: {
        presidentName: cleanText(body?.leadershipMessages?.presidentName || '', 140),
        presidentPhotoUrl: sanitizeHttpUrl(body?.leadershipMessages?.presidentPhotoUrl),
        presidentMessageEn: cleanText(body?.leadershipMessages?.presidentMessageEn || '', 1800),
        presidentMessagePa: cleanText(body?.leadershipMessages?.presidentMessagePa || '', 1800),
        secretaryName: cleanText(body?.leadershipMessages?.secretaryName || '', 140),
        secretaryPhotoUrl: sanitizeHttpUrl(body?.leadershipMessages?.secretaryPhotoUrl),
        secretaryMessageEn: cleanText(body?.leadershipMessages?.secretaryMessageEn || '', 1800),
        secretaryMessagePa: cleanText(body?.leadershipMessages?.secretaryMessagePa || '', 1800),
      },
      academicDocs: (Array.isArray(body?.academicDocs) ? body.academicDocs : [])
        .slice(0, 100)
        .map((d: any, idx: number) => {
          const ALLOWED_K = new Set(['timetable', 'syllabus', 'datesheet', 'results', 'booklist', 'circular']);
          const kind = ALLOWED_K.has(String(d?.kind)) ? String(d.kind) : 'syllabus';
          return {
            id: cleanText(d?.id || `doc-${idx + 1}`, 80),
            kind,
            className: cleanText(d?.className || 'All Classes', 40),
            session: cleanText(d?.session || '2027-28', 24),
            titleEn: cleanText(d?.titleEn || '', 160),
            titlePa: cleanText(d?.titlePa || '', 160),
            fileUrl: sanitizeHttpUrl(d?.fileUrl),
            visible: d?.visible !== false,
          };
        })
        .filter((d: any) => d.titleEn.length > 0 && d.fileUrl.startsWith('https://')),
      notices,
      calendarEvents,
      design,
      curtain,
      story,
      classCards,
      feeDisplay,
      publishedVersion: nextVersion,
      history,
      updatedAt: now,
      updatedBy,
    };

    // Atomic publication: never silently swallow snapshot write errors.
    // When publishing, write both the immutable version snapshot and main config
    // in one Firestore batch so the last known good live version stays safe on failure.
    const batch = db.batch();
    batch.set(docRef, payload, { merge: true });
    if (workflowStatus === 'published') {
      const snapshotRef = db
        .collection('system_settings')
        .doc(`${BASKPS_PUBLIC_CONFIG_DOC}_ver_${nextVersion}`);
      batch.set(snapshotRef, { ...payload, snapshotVersion: nextVersion, snapshotAt: now });
    }
    await batch.commit();

    let supabaseSync: { ok: boolean; error?: string } | null = null;
    if (isSupabaseWebsiteConfigured()) {
      supabaseSync = await upsertSupabaseWebsiteConfig({
        slug: BASKPS_SLUG,
        branchId: BASKPS_PRIMARY_BRANCH_ID,
        workflowStatus,
        publishedVersion: nextVersion,
        config: payload,
        updatedBy,
        updatedAt: now,
      });
      await appendSupabaseRevision({
        branchId: BASKPS_PRIMARY_BRANCH_ID,
        entityType: 'website_publication',
        entityId: BASKPS_SLUG,
        versionNumber: nextVersion,
        action: workflowStatus === 'published' ? 'publish' : 'save_draft',
        snapshot: payload,
        createdBy: updatedBy,
      });
    }

    return NextResponse.json({
      success: true,
      publicationId: historyEntry.id,
      publishedVersion: nextVersion,
      config: payload,
      ...(supabaseSync ? { supabaseSync } : {}),
    });
  } catch (err) {
    console.error('[PUT /api/website-cms/baba-ajapal-singh]', err);
    return NextResponse.json({ success: false, error: 'Failed to save website publication config.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await authorizeWebsitePublisher(req);
  if (!auth.ok) return auth.response;

  try {
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

    const body = await req.json().catch(() => ({}));
    if (body?.action === 'withdraw') {
      const now = new Date().toISOString();
      const withdrawnBy =
        auth.principal.profile?.displayName ||
        auth.principal.profile?.name ||
        auth.principal.authEmail ||
        auth.principal.uid;
      const mainRef = db.collection('system_settings').doc(BASKPS_PUBLIC_CONFIG_DOC);
      const current = (await mainRef.get()).data() || {};
      const existingHistory: Array<Record<string, any>> = Array.isArray(current.history) ? current.history : [];
      const nextHistory = [
        {
          id: `hist-${Date.now()}`,
          at: now,
          by: withdrawnBy,
          status: 'withdrawn',
          action: 'Withdrawn from Public Website',
          version: Number(current.publishedVersion || 1),
        },
        ...existingHistory,
      ].slice(0, 50);
      const finalPayload = {
        ...current,
        workflowStatus: 'withdrawn',
        history: nextHistory,
        updatedAt: now,
        updatedBy: withdrawnBy,
      };
      await mainRef.set(finalPayload, { merge: true });
      if (isSupabaseWebsiteConfigured()) {
        await upsertSupabaseWebsiteConfig({
          slug: BASKPS_SLUG,
          branchId: BASKPS_PRIMARY_BRANCH_ID,
          workflowStatus: 'withdrawn',
          publishedVersion: Number(current.publishedVersion || 1),
          config: finalPayload,
          updatedBy: withdrawnBy,
          updatedAt: now,
        });
        await appendSupabaseRevision({
          branchId: BASKPS_PRIMARY_BRANCH_ID,
          entityType: 'website_publication',
          entityId: BASKPS_SLUG,
          versionNumber: Number(current.publishedVersion || 1),
          action: 'withdraw',
          snapshot: finalPayload,
          createdBy: withdrawnBy,
        });
      }
      return NextResponse.json({ success: true, config: finalPayload });
    }
    if (body?.action === 'rollback') {
      const targetVersion = Number(body?.version);
      if (!Number.isFinite(targetVersion) || targetVersion < 1) {
        return NextResponse.json({ success: false, error: 'Valid version number is required.' }, { status: 400 });
      }
      const snap = await db
        .collection('system_settings')
        .doc(`${BASKPS_PUBLIC_CONFIG_DOC}_ver_${targetVersion}`)
        .get();
      if (!snap.exists) {
        return NextResponse.json({ success: false, error: `Snapshot v${targetVersion} not found.` }, { status: 404 });
      }
      const restored = snap.data() || {};
      const now = new Date().toISOString();
      const restoredBy =
        auth.principal.profile?.displayName ||
        auth.principal.profile?.name ||
        auth.principal.authEmail ||
        auth.principal.uid;

      const mainRef = db.collection('system_settings').doc(BASKPS_PUBLIC_CONFIG_DOC);
      const current = (await mainRef.get()).data() || {};
      const existingHistory: Array<Record<string, any>> = Array.isArray(current.history) ? current.history : [];
      const nextHistory = [
        {
          id: `hist-${Date.now()}`,
          at: now,
          by: restoredBy,
          status: 'published',
          action: `Rolled back to v${targetVersion}`,
          version: targetVersion,
        },
        ...existingHistory,
      ].slice(0, 50);

      const finalPayload = {
        ...restored,
        publishedVersion: targetVersion,
        workflowStatus: 'published',
        history: nextHistory,
        updatedAt: now,
        updatedBy: restoredBy,
      };
      await mainRef.set(finalPayload, { merge: true });
      if (isSupabaseWebsiteConfigured()) {
        await upsertSupabaseWebsiteConfig({
          slug: BASKPS_SLUG,
          branchId: BASKPS_PRIMARY_BRANCH_ID,
          workflowStatus: 'published',
          publishedVersion: targetVersion,
          config: finalPayload,
          updatedBy: restoredBy,
          updatedAt: now,
        });
        await appendSupabaseRevision({
          branchId: BASKPS_PRIMARY_BRANCH_ID,
          entityType: 'website_publication',
          entityId: BASKPS_SLUG,
          versionNumber: targetVersion,
          action: 'rollback',
          snapshot: finalPayload,
          createdBy: restoredBy,
        });
      }
      return NextResponse.json({ success: true, config: finalPayload });
    }

    return NextResponse.json({ success: false, error: 'Unsupported action.' }, { status: 400 });
  } catch (err) {
    console.error('[POST /api/website-cms/baba-ajapal-singh]', err);
    return NextResponse.json({ success: false, error: 'Action failed.' }, { status: 500 });
  }
}
