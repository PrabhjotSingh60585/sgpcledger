/**
 * SGPC Ledger — Universal Website Publishing Engine (Website CMS 2.0)
 *
 * Central adapter, destination map, sensitivity guard, and 3-scenario
 * detector (existing | partial | standalone) shared by every eligible
 * SGPC Ledger ERP module and the Website Control & Content Studio.
 */

export type PublishModuleKey =
  | 'events'
  | 'notices'
  | 'gallery'
  | 'admissions'
  | 'academics'
  | 'examination'
  | 'timetable'
  | 'staff'
  | 'sports'
  | 'infrastructure'
  | 'library'
  | 'students'
  | 'publications'
  | 'website';

export type PublishStatus =
  | 'draft'
  | 'incomplete'
  | 'pending_approval'
  | 'scheduled'
  | 'published'
  | 'unpublished'
  | 'failed';

export type PublishScenario = 'existing' | 'partial' | 'standalone';

export interface ModulePublishAdapter {
  key: PublishModuleKey;
  label: string;
  defaultDestination: string;
  defaultSection: string;
  defaultCategory: string;
  allowedDestinations: Array<{ path: string; label: string }>;
  requiredFields: Array<'titleEn' | 'summaryEn' | 'mediaUrl'>;
}

export const MODULE_PUBLISH_ADAPTERS: Record<PublishModuleKey, ModulePublishAdapter> = {
  events: {
    key: 'events',
    label: 'Events Management',
    defaultDestination: '/notices#calendar',
    defaultSection: 'events',
    defaultCategory: 'Event',
    allowedDestinations: [
      { path: '/notices#calendar', label: 'News → Events Calendar' },
      { path: '/#sec-events', label: 'Homepage → Events' },
      { path: '/gallery#videos', label: 'Gallery → Events Media' },
    ],
    requiredFields: ['titleEn', 'summaryEn'],
  },
  notices: {
    key: 'notices',
    label: 'Notices & Circulars',
    defaultDestination: '/notices#latest',
    defaultSection: 'news',
    defaultCategory: 'Circular',
    allowedDestinations: [
      { path: '/notices#latest', label: 'News → Latest Notices' },
      { path: '/#sec-news', label: 'Homepage → Announcements' },
      { path: '/downloads#circulars', label: 'Downloads → Circulars' },
    ],
    requiredFields: ['titleEn', 'summaryEn'],
  },
  gallery: {
    key: 'gallery',
    label: 'Gallery & Media',
    defaultDestination: '/gallery#photos',
    defaultSection: 'gallery',
    defaultCategory: 'Campus',
    allowedDestinations: [
      { path: '/gallery#photos', label: 'Gallery → Photo Gallery' },
      { path: '/gallery#videos', label: 'Gallery → Video Gallery' },
      { path: '/#sec-gallery', label: 'Homepage → Media Showcase' },
    ],
    requiredFields: ['titleEn', 'mediaUrl'],
  },
  admissions: {
    key: 'admissions',
    label: 'Admission Management',
    defaultDestination: '/admissions',
    defaultSection: 'admissions',
    defaultCategory: 'Admissions',
    allowedDestinations: [
      { path: '/admissions', label: 'Admissions → Overview' },
      { path: '/admissions#enquiry', label: 'Admissions → Enquiry' },
      { path: '/#sec-admissions', label: 'Homepage → Admissions' },
    ],
    requiredFields: ['titleEn', 'summaryEn'],
  },
  academics: {
    key: 'academics',
    label: 'Academic Management',
    defaultDestination: '/academics.html',
    defaultSection: 'learning-experience',
    defaultCategory: 'Academics',
    allowedDestinations: [
      { path: '/academics.html', label: 'Academics → Overview' },
      { path: '/academics.html#curriculum', label: 'Academics → Curriculum' },
      { path: '/academics/pre-primary/nursery', label: 'Academics → Nursery Wing' },
    ],
    requiredFields: ['titleEn', 'summaryEn'],
  },
  examination: {
    key: 'examination',
    label: 'Examination & Results',
    defaultDestination: '/academics.html?tab=results#services-hub-section',
    defaultSection: 'academics',
    defaultCategory: 'Examination',
    allowedDestinations: [
      { path: '/academics.html?tab=results#services-hub-section', label: 'Academics → Results Hub' },
      { path: '/notices#latest', label: 'News → Exam Notices' },
      { path: '/downloads', label: 'Downloads → Date Sheets' },
    ],
    requiredFields: ['titleEn', 'summaryEn'],
  },
  timetable: {
    key: 'timetable',
    label: 'Timetable',
    defaultDestination: '/academics.html?tab=timetable#services-hub-section',
    defaultSection: 'academics',
    defaultCategory: 'Timetable',
    allowedDestinations: [
      { path: '/academics.html?tab=timetable#services-hub-section', label: 'Academics → Timetable' },
      { path: '/downloads', label: 'Downloads → Schedules' },
    ],
    requiredFields: ['titleEn'],
  },
  staff: {
    key: 'staff',
    label: 'Staff Management',
    defaultDestination: '/faculty',
    defaultSection: 'school-identity',
    defaultCategory: 'Faculty',
    allowedDestinations: [
      { path: '/faculty', label: 'About Us → Faculty & Staff' },
      { path: '/about#principal', label: 'About Us → Leadership' },
    ],
    requiredFields: ['titleEn', 'summaryEn'],
  },
  sports: {
    key: 'sports',
    label: 'Sports Management',
    defaultDestination: '/campus#sports',
    defaultSection: 'sports',
    defaultCategory: 'Sports',
    allowedDestinations: [
      { path: '/campus#sports', label: 'Campus Life → Sports' },
      { path: '/#sec-sports', label: 'Homepage → Sports' },
    ],
    requiredFields: ['titleEn', 'summaryEn'],
  },
  infrastructure: {
    key: 'infrastructure',
    label: 'Infrastructure & Labs',
    defaultDestination: '/campus#labs',
    defaultSection: 'facilities',
    defaultCategory: 'Facilities',
    allowedDestinations: [
      { path: '/campus#labs', label: 'Campus Life → Labs & Campus' },
      { path: '/#sec-facilities', label: 'Homepage → Facilities' },
    ],
    requiredFields: ['titleEn', 'summaryEn'],
  },
  library: {
    key: 'library',
    label: 'Library Management',
    defaultDestination: '/campus#library',
    defaultSection: 'facilities',
    defaultCategory: 'Library',
    allowedDestinations: [
      { path: '/campus#library', label: 'Campus Life → Library' },
    ],
    requiredFields: ['titleEn', 'summaryEn'],
  },
  students: {
    key: 'students',
    label: 'Student Achievements',
    defaultDestination: '/community',
    defaultSection: 'achievements',
    defaultCategory: 'Achievement',
    allowedDestinations: [
      { path: '/community', label: 'Community → Star Students' },
      { path: '/#sec-achievements', label: 'Homepage → Achievements' },
    ],
    requiredFields: ['titleEn', 'summaryEn'],
  },
  publications: {
    key: 'publications',
    label: 'Publication Centre',
    defaultDestination: '/downloads',
    defaultSection: 'news',
    defaultCategory: 'Publication',
    allowedDestinations: [
      { path: '/downloads', label: 'Downloads → Publications' },
      { path: '/notices#latest', label: 'News → Announcements' },
    ],
    requiredFields: ['titleEn', 'summaryEn'],
  },
  website: {
    key: 'website',
    label: 'Website Standalone',
    defaultDestination: '/',
    defaultSection: 'news',
    defaultCategory: 'General',
    allowedDestinations: [
      { path: '/', label: 'Homepage' },
      { path: '/about', label: 'About Us' },
      { path: '/notices#latest', label: 'Notices & News' },
      { path: '/gallery#photos', label: 'Gallery' },
      { path: '/downloads', label: 'Downloads' },
    ],
    requiredFields: ['titleEn', 'summaryEn'],
  },
};

export interface UniversalPublishDraft {
  module: PublishModuleKey;
  sourceRecordId?: string | null;
  titleEn: string;
  titlePa?: string;
  summaryEn: string;
  summaryPa?: string;
  bodyEn?: string;
  bodyPa?: string;
  category?: string;
  destinationPath?: string;
  mediaUrl?: string;
  seoTitle?: string;
  seoDescription?: string;
  scheduledFor?: string | null;
}

const SENSITIVE_FIELD_BLOCKLIST = new Set([
  'password',
  'passcode',
  'accesscode',
  'aadhaar',
  'aadhar',
  'pan',
  'bankaccount',
  'ifsc',
  'salary',
  'netpay',
  'grosspay',
  'fatherphone',
  'motherphone',
  'emergencycontact',
  'homeaddress',
  'dob',
  'medicalnotes',
]);

export function stripSensitiveFields(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input || {})) {
    const token = k.toLowerCase().replace(/[^a-z]/g, '');
    if (SENSITIVE_FIELD_BLOCKLIST.has(token)) continue;
    out[k] = v;
  }
  return out;
}

export function detectPublishScenario(draft: UniversalPublishDraft): {
  scenario: PublishScenario;
  missingFields: string[];
} {
  const adapter = MODULE_PUBLISH_ADAPTERS[draft.module] || MODULE_PUBLISH_ADAPTERS.website;
  const hasSource = Boolean(draft.sourceRecordId && String(draft.sourceRecordId).trim());
  const missingFields: string[] = [];

  for (const field of adapter.requiredFields) {
    const val = String(draft[field] ?? '').trim();
    if (!val) missingFields.push(field);
  }

  if (!hasSource) {
    return { scenario: 'standalone', missingFields };
  }
  return {
    scenario: missingFields.length > 0 ? 'partial' : 'existing',
    missingFields,
  };
}

export function buildPublicationKey(branchId: string, module: PublishModuleKey, sourceRecordId?: string | null): string {
  const src = String(sourceRecordId || '').trim();
  if (!src) return `${branchId}::${module}::standalone::${Date.now()}`;
  const cleanSrc = src.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return `${branchId}__${module}__${cleanSrc}`;
}

export function sanitizeHttpsOrRelative(value: unknown, max = 500): string {
  const s = String(value ?? '').trim().slice(0, max);
  if (!s) return '';
  return /^(https:\/\/|\/)/i.test(s) ? s : '';
}
