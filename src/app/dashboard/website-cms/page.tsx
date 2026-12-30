'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Globe,
  Save,
  Plus,
  Trash2,
  Copy,
  CheckCircle2,
  ExternalLink,
  Megaphone,
  CalendarDays,
  Search,
  Loader2,
  RefreshCw,
  Image as ImageIcon,
  LayoutDashboard,
  Home,
  Navigation,
  ArrowUp,
  ArrowDown,
  Send,
  ShieldCheck,
  Clock,
  AlertTriangle,
  History,
  Palette,
  Film,
  GraduationCap,
  RotateCcw,
  FileText,
  Bell,
  Sparkles,
  Monitor,
  Award,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { AdmissionIntelligencePanel } from '@/components/website-cms/admission-intelligence-panel';
import { EnquiryCrmPanel } from '@/components/website-cms/enquiry-crm-panel';
import { EmergencyControlsPanel } from '@/components/website-cms/emergency-controls-panel';
import { MediaLibraryPanel } from '@/components/website-cms/media-library-panel';
import { FacebookDiscoveryStudio } from '@/components/website-cms/facebook-discovery-studio';
import { MediaLayoutStudio } from '@/components/website-cms/media-layout-studio';
import { MotionStudioPanel } from '@/components/website-cms/motion-studio-panel';
import { CampaignCentrePanel } from '@/components/website-cms/campaign-centre-panel';
import { AuditLogsPanel } from '@/components/website-cms/audit-logs-panel';
import { DynamicPagesPanel } from '@/components/website-cms/dynamic-pages-panel';
import { WebsiteQaPanel } from '@/components/website-cms/website-qa-panel';
import {
  LiveWebsiteControlsPanel,
  type HomeSectionItem,
  type SocialMediaItem,
} from '@/components/website-cms/live-website-controls-panel';
import {
  EMPTY_LEADERSHIP_MESSAGES,
  LeadershipAcademicsPanel,
  type AcademicDocItem,
  type LeadershipMessages,
} from '@/components/website-cms/leadership-academics-panel';
import { UniversalPublishingHub } from '@/components/website-cms/publish-to-website-button';
import { WebsitePublicationHub } from '@/components/website-cms/website-publication-hub';
import { NotificationCentrePanel } from '@/components/website-cms/notification-centre-panel';
import { AnalyticsFunnelPanel } from '@/components/website-cms/analytics-funnel-panel';
import { AutomationCentrePanel } from '@/components/website-cms/automation-centre-panel';
import { AiAssistantPanel } from '@/components/website-cms/ai-assistant-panel';
import { LivePreviewStudio } from '@/components/website-cms/live-preview-studio';
import { SchoolContentPanel } from '@/components/website-cms/school-content-panel';
import { NextSessionRatesPanel } from '@/components/website-cms/next-session-rates-panel';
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
import {
  CinematicStoryStudioPanel,
  ClassRailAndFeeDisplayPanel,
  RoyalCurtainPanel,
  VisualDesignStudioPanel,
} from '@/components/website-cms/baskps-30-studios';

type WorkflowStatus = 'draft' | 'scheduled' | 'published' | 'withdrawn';

interface BannerItem {
  id: string;
  headingEn: string;
  headingPa: string;
  descriptionEn: string;
  imageUrl: string;
  ctaLabel: string;
  ctaHref: string;
  active: boolean;
}

interface NoticeItem {
  id: string;
  title: string;
  titlePa?: string;
  summary: string;
  summaryPa?: string;
  category: string;
  attachmentUrl?: string | null;
  important?: boolean;
  published: boolean;
  publishedAt?: string;
  expiresAt?: string | null;
}

interface CalendarEventItem {
  id: string;
  title: string;
  date: string;
  category: string;
  description: string;
  published: boolean;
}

interface GalleryItem {
  id: string;
  album: string;
  captionEn: string;
  captionPa: string;
  imageUrl: string;
  featured: boolean;
  visible: boolean;
}

interface SectionItem {
  id: string;
  label: string;
  visible: boolean;
}

interface NavItem {
  id: string;
  labelEn: string;
  labelPa: string;
  href: string;
  visible: boolean;
}

interface HistoryEntry {
  id: string;
  at: string;
  by: string;
  status: string;
  action: string;
  version?: number;
}

interface WebsiteConfig {
  workflowStatus: WorkflowStatus;
  scheduledFor: string | null;
  reviewNotes: string;
  websiteUrl: string;
  allowedOrigins: string[];
  schoolName: string;
  punjabiName: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  affiliation: string;
  currentSession: string;
  admissionsOpen: boolean;
  admissionSession: string;
  admissionInstructionsEn: string;
  admissionInstructionsPa: string;
  feeEstimatorVisible: boolean;
  transportPublished: boolean;
  transportMinMonthly: number;
  transportMaxMonthly: number;
  home: {
    welcomeTitleEn: string;
    welcomeTitlePa: string;
    welcomeBodyEn: string;
    welcomeBodyPa: string;
    principalMessageEn: string;
    principalMessagePa: string;
    banners: BannerItem[];
  };
  sections: SectionItem[];
  navigation: NavItem[];
  footer: {
    managementLine: string;
    copyrightText: string;
    developerCredit: string;
  };
  seo: {
    metaTitle: string;
    metaDescription: string;
    keywords: string;
    canonicalUrl: string;
    ogImageUrl: string;
    allowIndexing: boolean;
  };
  gallery: GalleryItem[];
  socialMedia: SocialMediaItem[];
  homeSections: HomeSectionItem[];
  motionLevel: 'full' | 'reduced' | 'off';
  leadershipMessages: LeadershipMessages;
  academicDocs: AcademicDocItem[];
  notices: NoticeItem[];
  calendarEvents: CalendarEventItem[];
  publishedVersion: number;
  design: BaskpsDesignConfig;
  curtain: BaskpsCurtainConfig;
  story: BaskpsStoryConfig;
  classCards: BaskpsClassCardConfig[];
  feeDisplay: BaskpsFeeDisplayConfig;
  history: HistoryEntry[];
  updatedAt: string | null;
  updatedBy: string | null;
}

const DEFAULT_CONFIG: WebsiteConfig = {
  workflowStatus: 'published',
  scheduledFor: null,
  reviewNotes: '',
  websiteUrl: 'https://baskps.vercel.app',
  allowedOrigins: ['https://baskps.vercel.app'],
  schoolName: 'Baba Ajapal Singh Khalsa Public School, Nabha',
  punjabiName: 'ਬਾਬਾ ਅਜਾਪਾਲ ਸਿੰਘ ਖ਼ਾਲਸਾ ਪਬਲਿਕ ਸਕੂਲ, ਨਾਭਾ',
  city: 'Nabha',
  address: '',
  phone: '',
  email: '',
  affiliation: '',
  currentSession: '2027-28',
  admissionsOpen: false,
  admissionSession: '2027-28',
  admissionInstructionsEn: '',
  admissionInstructionsPa: '',
  feeEstimatorVisible: true,
  transportPublished: false,
  transportMinMonthly: 0,
  transportMaxMonthly: 0,
  home: {
    welcomeTitleEn: '',
    welcomeTitlePa: '',
    welcomeBodyEn: '',
    welcomeBodyPa: '',
    principalMessageEn: '',
    principalMessagePa: '',
    banners: [],
  },
  sections: [],
  navigation: [],
  footer: {
    managementLine: 'SGPC Ledger Managed Institution',
    copyrightText: '© Baba Ajapal Singh Khalsa Public School, Nabha',
    developerCredit: 'Powered by SGPC Ledger',
  },
  seo: { metaTitle: '', metaDescription: '', keywords: '', canonicalUrl: '', ogImageUrl: '', allowIndexing: true },
  gallery: [],
  socialMedia: [],
  homeSections: [],
  motionLevel: 'full',
  leadershipMessages: EMPTY_LEADERSHIP_MESSAGES,
  academicDocs: [],
  notices: [],
  calendarEvents: [],
  publishedVersion: 1,
  design: DESIGN_PRESETS.royal_glass.config,
  curtain: DEFAULT_CURTAIN_CONFIG,
  story: DEFAULT_STORY_CONFIG,
  classCards: [],
  feeDisplay: DEFAULT_FEE_DISPLAY_CONFIG,
  history: [],
  updatedAt: null,
  updatedBy: null,
};

const PUBLIC_ENDPOINTS = [
  { method: 'GET', label: 'School Profile, Home, Nav, Footer, Gallery, Calendar & SEO', path: '/api/public/schools/baba-ajapal-singh' },
  { method: 'GET', label: 'Active Classes', path: '/api/public/schools/baba-ajapal-singh/classes?session=2027-28' },
  { method: 'GET', label: 'Fee Estimator (Class VIII)', path: '/api/public/schools/baba-ajapal-singh/fee-estimate?session=2027-28&class=VIII' },
  { method: 'GET', label: 'Published Notices', path: '/api/public/schools/baba-ajapal-singh/notices' },
  { method: 'POST', label: 'Submit Admission Enquiry', path: '/api/public/schools/baba-ajapal-singh/admission-enquiries' },
  { method: 'GET', label: 'Track Enquiry Status', path: '/api/public/schools/baba-ajapal-singh/admission-enquiries/status?ref=ENQ-2026-XXXXXX&phone=0000' },
];

const WORKFLOW_BADGE: Record<WorkflowStatus, { label: string; className: string }> = {
  draft: { label: 'Private Draft', className: 'bg-slate-200 text-slate-900' },
  scheduled: { label: 'Scheduled', className: 'bg-violet-100 text-violet-900 border border-violet-300' },
  published: { label: 'Published Live', className: 'bg-emerald-100 text-emerald-900 border border-emerald-300' },
  withdrawn: { label: 'Withdrawn', className: 'bg-rose-100 text-rose-900 border border-rose-300' },
};

function moveItem<T>(list: T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  return copy;
}

export default function WebsiteCmsPage() {
  const { currentUser, currentUserRole } = useData();
  const { toast } = useToast();
  const canApprove = ['admin', 'superadmin', 'super-admin', 'developer'].includes(String(currentUserRole || '').toLowerCase());

  const [config, setConfig] = React.useState<WebsiteConfig>(DEFAULT_CONFIG);
  const [hubMode, setHubMode] = React.useState<'publication' | 'legacy'>('publication');
  const [activeTab, setActiveTab] = React.useState<string>('dashboard');
  const [navQuery, setNavQuery] = React.useState<string>('');
  const [recentTabs, setRecentTabs] = React.useState<string[]>([]);
  const [autoSavedAt, setAutoSavedAt] = React.useState<string | null>(null);
  const [recoveryDraft, setRecoveryDraft] = React.useState<{ savedAt: string; config: WebsiteConfig } | null>(null);
  const autosaveSkipRef = React.useRef(true);
  const [stats, setStats] = React.useState({
    totalEnquiries: 0,
    newEnquiries: 0,
    publishedNotices: 0,
    draftNotices: 0,
    publishedEvents: 0,
    activeBanners: 0,
    galleryCount: 0,
  });
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');

  // Track recently used CMS modules
  React.useEffect(() => {
    try {
      const saved = localStorage.getItem('baskps_cms_recent_tabs_v1');
      if (saved) setRecentTabs(JSON.parse(saved));
    } catch { /* ignore */ }
  }, []);

  React.useEffect(() => {
    if (!activeTab) return;
    setRecentTabs((prev) => {
      const next = [activeTab, ...prev.filter((x) => x !== activeTab)].slice(0, 4);
      try { localStorage.setItem('baskps_cms_recent_tabs_v1', JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, [activeTab]);

  // Add Notice
  const [newNoticeTitle, setNewNoticeTitle] = React.useState('');
  const [newNoticeTitlePa, setNewNoticeTitlePa] = React.useState('');
  const [newNoticeSummary, setNewNoticeSummary] = React.useState('');
  const [newNoticeCategory, setNewNoticeCategory] = React.useState('General');
  const [newNoticeAttachment, setNewNoticeAttachment] = React.useState('');
  const [newNoticeExpiry, setNewNoticeExpiry] = React.useState('');

  // Add Banner
  const [newBannerEn, setNewBannerEn] = React.useState('');
  const [newBannerPa, setNewBannerPa] = React.useState('');
  const [newBannerImg, setNewBannerImg] = React.useState('');
  const [newBannerCta, setNewBannerCta] = React.useState('Apply Now');
  const [newBannerHref, setNewBannerHref] = React.useState('#admissions');

  // Add Gallery
  const [newMediaUrl, setNewMediaUrl] = React.useState('');
  const [newMediaAlbum, setNewMediaAlbum] = React.useState('Campus');
  const [newMediaCapEn, setNewMediaCapEn] = React.useState('');
  const [newMediaCapPa, setNewMediaCapPa] = React.useState('');

  // Add Calendar Event
  const [newEventTitle, setNewEventTitle] = React.useState('');
  const [newEventDate, setNewEventDate] = React.useState('');
  const [newEventCategory, setNewEventCategory] = React.useState('Academic');
  const [newEventDesc, setNewEventDesc] = React.useState('');

  // Add Nav Item
  const [newNavEn, setNewNavEn] = React.useState('');
  const [newNavPa, setNewNavPa] = React.useState('');
  const [newNavHref, setNewNavHref] = React.useState('');

  const [testResult, setTestResult] = React.useState('');
  const [authorizedSchools, setAuthorizedSchools] = React.useState<Array<{ slug: string; schoolName: string }>>([
    { slug: 'baba-ajapal-singh', schoolName: 'Baba Ajapal Singh Khalsa Public School, Nabha' },
  ]);
  const [activeSchoolSlug, setActiveSchoolSlug] = React.useState('baba-ajapal-singh');

  // Check for local recovery draft when CMS finishes initial load
  React.useEffect(() => {
    if (loading || error) return;
    const key = `baskps_cms_autosave_${activeSchoolSlug || 'baba-ajapal-singh'}`;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.savedAt && parsed?.config && parsed.savedAt !== config.updatedAt) {
          setRecoveryDraft({ savedAt: parsed.savedAt, config: parsed.config });
        }
      }
    } catch { /* ignore */ }
    autosaveSkipRef.current = false;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, activeSchoolSlug]);

  // Debounced reliable local draft autosave (never writes to live DB automatically)
  React.useEffect(() => {
    if (loading || error || autosaveSkipRef.current) return;
    const key = `baskps_cms_autosave_${activeSchoolSlug || 'baba-ajapal-singh'}`;
    const timer = window.setTimeout(() => {
      try {
        const ts = new Date().toISOString();
        localStorage.setItem(key, JSON.stringify({ savedAt: ts, config }));
        setAutoSavedAt(ts);
      } catch { /* quota/storage unavailable */ }
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [config, loading, error, activeSchoolSlug]);

  const getAuthToken = React.useCallback(
    async (forceRefresh = false): Promise<string | null> => {
      try {
        if (currentUser && typeof currentUser.getIdToken === 'function') {
          return await currentUser.getIdToken(forceRefresh);
        }
        const { getAuth } = await import('firebase/auth');
        const liveUser = getAuth().currentUser;
        if (liveUser && typeof liveUser.getIdToken === 'function') {
          return await liveUser.getIdToken(forceRefresh);
        }
      } catch {
        // fall through to null
      }
      return null;
    },
    [currentUser]
  );

  const fetchWithCmsAuth = React.useCallback(
    async (url: string, init: RequestInit = {}) => {
      let token = await getAuthToken(false);
      if (!token) {
        token = await getAuthToken(true);
      }
      if (!token) {
        throw new Error('Your session could not be verified. Please sign in again.');
      }
      const makeHeaders = (t: string) => ({
        ...(init.headers || {}),
        Authorization: `Bearer ${t}`,
      });
      let res = await fetch(url, { ...init, headers: makeHeaders(token), cache: 'no-store' });
      if (res.status === 401) {
        const refreshed = await getAuthToken(true);
        if (refreshed && refreshed !== token) {
          res = await fetch(url, { ...init, headers: makeHeaders(refreshed), cache: 'no-store' });
        }
      }
      return res;
    },
    [getAuthToken]
  );

  React.useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchWithCmsAuth('/api/website-cms/schools');
        const data = await res.json();
        if (!cancelled && res.ok && data?.success && Array.isArray(data.schools) && data.schools.length > 0) {
          setAuthorizedSchools(data.schools.map((s: { slug: string; schoolName: string }) => ({ slug: s.slug, schoolName: s.schoolName })));
        }
      } catch {
        // non-blocking fallback to default tenant
      }
    })();
    return () => { cancelled = true; };
  }, [currentUser, fetchWithCmsAuth]);

  const loadConfig = React.useCallback(async () => {
    if (!currentUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetchWithCmsAuth('/api/website-cms/baba-ajapal-singh');
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      setConfig({ ...DEFAULT_CONFIG, ...(data.config || {}) });
      if (data.stats) setStats(data.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load website configuration.');
    } finally {
      setLoading(false);
    }
  }, [currentUser, fetchWithCmsAuth]);

  React.useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const saveWithWorkflow = async (nextStatus?: WorkflowStatus, actionLabel?: string) => {
    if (!currentUser) return;
    setSaving(true);
    try {
      const payload = {
        ...config,
        workflowStatus: nextStatus ?? config.workflowStatus,
        actionLabel: actionLabel ?? `Saved (${nextStatus ?? config.workflowStatus})`,
      };
      const res = await fetchWithCmsAuth('/api/website-cms/baba-ajapal-singh', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      setConfig({ ...DEFAULT_CONFIG, ...(data.config || {}) });
      if ((nextStatus ?? config.workflowStatus) === 'published') {
        void fetchWithCmsAuth('/api/website-cms/push-to-baskps', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            target: 'settings',
            payload: {
              settingKey: 'sgpc_ledger_sync',
              isPublic: true,
              value: {
                syncedAt: new Date().toISOString(),
                schoolSlug: activeSchoolSlug,
                workflowStatus: 'published',
                admissionsOpen: Boolean(config.admissionsOpen),
              },
            },
          }),
        }).catch(() => { /* non-blocking bridge sync */ });
      }
      toast({
        title: actionLabel || 'Saved Successfully',
        description: `Status: ${WORKFLOW_BADGE[(data.config?.workflowStatus as WorkflowStatus) || 'published'].label}`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err instanceof Error ? err.message : 'Could not save website config.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleWithdraw = async () => {
    if (!currentUser) return;
    setSaving(true);
    try {
      const res = await fetchWithCmsAuth('/api/website-cms/baba-ajapal-singh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'withdraw' }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      setConfig({ ...DEFAULT_CONFIG, ...(data.config || {}) });
      toast({ title: 'Withdrawn from Public Website', description: 'You can restore or submit again anytime.' });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Withdraw Failed',
        description: err instanceof Error ? err.message : 'Unable to withdraw website content.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRollback = async (version: number) => {
    if (!currentUser) return;
    setSaving(true);
    try {
      const res = await fetchWithCmsAuth('/api/website-cms/baba-ajapal-singh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'rollback', version }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      setConfig({ ...DEFAULT_CONFIG, ...(data.config || {}) });
      toast({ title: `Rolled back to v${version}`, description: 'Live website configuration restored cleanly.' });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Rollback Failed',
        description: err instanceof Error ? err.message : 'Unable to restore version.',
      });
    } finally {
      setSaving(false);
    }
  };

  const copyUrl = (path: string) => {
    const url = typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
    void navigator.clipboard.writeText(url);
    toast({ title: 'Copied', description: url });
  };

  const testEndpoint = async (path: string) => {
    try {
      const res = await fetch(path, { cache: 'no-store' });
      const json = await res.json();
      setTestResult(`HTTP ${res.status} — ${path}\n${JSON.stringify(json, null, 2)}`);
    } catch (err) {
      setTestResult(`Error testing ${path}: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const seoChecks = [
    { label: 'Meta Title', ok: config.seo.metaTitle.trim().length >= 10 },
    { label: 'Meta Description', ok: config.seo.metaDescription.trim().length >= 30 },
    { label: 'Canonical URL', ok: /^https?:\/\//i.test(config.seo.canonicalUrl) },
    { label: 'OG Sharing Image', ok: /^https?:\/\//i.test(config.seo.ogImageUrl) },
    { label: 'Punjabi School Name (Gurmukhi)', ok: config.punjabiName.trim().length > 0 },
    { label: 'Public Contact Phone & Email', ok: Boolean(config.phone.trim() && config.email.trim()) },
  ];

  const badge = WORKFLOW_BADGE[config.workflowStatus] || WORKFLOW_BADGE.published;

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-sky-600" />
      </div>
    );
  }

  if (hubMode === 'publication') {
    return (
      <WebsitePublicationHub
        schoolSlug={activeSchoolSlug}
        getAuthToken={getAuthToken}
        onOpenLegacy={() => setHubMode('legacy')}
      />
    );
  }

  const cmsNavGroups = [
    {
      label: 'Website Control Centre',
      items: [
        { value: 'dashboard', label: 'Overview & Health', icon: LayoutDashboard },
      ],
    },
    {
      label: 'Website Designer',
      items: [
        { value: 'preview', label: 'Live Preview Studio', icon: Monitor },
        { value: 'sections_social', label: 'Sections & Social Media', icon: Sparkles },
        { value: 'design', label: 'Visual Theme Designer', icon: Palette },
        { value: 'story', label: 'Homepage & Scenes', icon: Film },
        { value: 'home', label: 'Home & Curtain', icon: Home },
        { value: 'navigation', label: 'Header & Footer', icon: Navigation },
      ],
    },
    {
      label: 'Content Management',
      items: [
        { value: 'pages', label: 'All Pages', icon: FileText },
        { value: 'leadership_docs', label: 'Leadership & Academic Docs', icon: Award, count: (config.academicDocs || []).length },
        { value: 'profile', label: 'Admissions & Profile', icon: Globe },
        { value: 'classes_fees', label: 'Class Rail & Fees', icon: GraduationCap },
        { value: 'highlights', label: 'FAQ & Milestones', icon: Award },
      ],
    },
    {
      label: 'Media Studio',
      items: [
        { value: 'gallery', label: 'Media Library', icon: ImageIcon, count: config.gallery.length },
      ],
    },
    {
      label: 'Publication Centre',
      items: [
        { value: 'universal_publish', label: 'Universal Publishing', icon: Send },
        { value: 'notices', label: 'Notices & Circulars', icon: Megaphone, count: config.notices.length },
        { value: 'calendar', label: 'Events Calendar', icon: CalendarDays, count: config.calendarEvents.length },
        { value: 'comms', label: 'Comms & Alerts', icon: Bell },
      ],
    },
    {
      label: 'SEO & Administration',
      items: [
        { value: 'seo', label: 'SEO & EN/PA', icon: Search },
        { value: 'intelligence', label: 'Intelligence & AI', icon: Sparkles },
        { value: 'api', label: 'QA, Live API & Logs', icon: CheckCircle2 },
      ],
    },
  ];

  return (
    <div className="space-y-5 max-w-[1440px] mx-auto">
      {/* Header & Publication Workflow Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border bg-white dark:bg-slate-900 p-5 shadow-sm">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Globe className="w-5 h-5 text-[#0056a3]" />
            <h1 className="text-xl font-black tracking-tight">Website Control &amp; Content Studio</h1>
            <Badge className={badge.className}>{badge.label}</Badge>
            <Badge variant="outline" className="text-[10px]">v{config.publishedVersion}</Badge>
            <Badge variant="outline" className="text-[10px]">EN / ਪੰ</Badge>
          </div>
          {authorizedSchools.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Label htmlFor="cms-school-select" className="text-[11px] font-bold text-muted-foreground">Active School:</Label>
              <select
                id="cms-school-select"
                value={activeSchoolSlug}
                onChange={(e) => setActiveSchoolSlug(e.target.value)}
                className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs font-semibold shadow-sm"
              >
                {authorizedSchools.map((s) => (
                  <option key={s.slug} value={s.slug}>{s.schoolName}</option>
                ))}
              </select>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Direct SGPC Ledger → BASKPS Website 2.0 publishing (Save Draft stays private · Submit &amp; Publish goes live immediately · Withdraw unpublishes).
            {config.updatedAt && ` Last updated: ${new Date(config.updatedAt).toLocaleString()}${config.updatedBy ? ` by ${config.updatedBy}` : ''}.`}
            {autoSavedAt && <span className="ml-2 text-emerald-700 font-semibold">· Auto-saved {new Date(autoSavedAt).toLocaleTimeString()}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {config.websiteUrl && (
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 text-xs font-bold">
              <a href={config.websiteUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="w-3.5 h-3.5" /> Open Live Site
              </a>
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => void loadConfig()} className="h-9 gap-1.5 text-xs font-bold">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </Button>
          <Button variant="outline" size="sm" disabled={saving || Boolean(error)} onClick={() => void saveWithWorkflow('draft', 'Saved Private Draft')} className="h-9 gap-1.5 text-xs font-bold">
            <Save className="w-3.5 h-3.5" /> Save Draft
          </Button>
          <Button variant="outline" size="sm" disabled={saving || Boolean(error) || config.workflowStatus === 'withdrawn'} onClick={() => void handleWithdraw()} className="h-9 gap-1.5 text-xs font-bold border-rose-300 text-rose-800">
            <AlertTriangle className="w-3.5 h-3.5" /> Withdraw
          </Button>
          <Button size="sm" disabled={saving || Boolean(error)} onClick={() => void saveWithWorkflow('published', 'Submitted & Published Live')} className="h-9 gap-1.5 bg-[#0056a3] hover:bg-[#004482] text-white text-xs font-bold">
            <Send className="w-3.5 h-3.5" /> {saving ? 'Publishing…' : 'Publish Live'}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900">
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="rounded-xl"><CardHeader className="p-3"><CardDescription className="text-[11px]">Enquiries</CardDescription><CardTitle className="text-xl">{stats.totalEnquiries}</CardTitle></CardHeader></Card>
        <Card className="rounded-xl"><CardHeader className="p-3"><CardDescription className="text-[11px]">New Pending</CardDescription><CardTitle className="text-xl text-amber-600">{stats.newEnquiries}</CardTitle></CardHeader></Card>
        <Card className="rounded-xl"><CardHeader className="p-3"><CardDescription className="text-[11px]">Published Notices</CardDescription><CardTitle className="text-xl text-emerald-700">{config.notices.filter((n) => n.published).length}</CardTitle></CardHeader></Card>
        <Card className="rounded-xl"><CardHeader className="p-3"><CardDescription className="text-[11px]">Active Banners</CardDescription><CardTitle className="text-xl text-sky-700">{config.home.banners.filter((b) => b.active).length}</CardTitle></CardHeader></Card>
        <Card className="rounded-xl"><CardHeader className="p-3"><CardDescription className="text-[11px]">Media Assets</CardDescription><CardTitle className="text-xl text-indigo-700">{config.gallery.filter((g) => g.visible).length}</CardTitle></CardHeader></Card>
        <Card className="rounded-xl"><CardHeader className="p-3"><CardDescription className="text-[11px]">SEO Readiness</CardDescription><CardTitle className="text-xl">{seoChecks.filter((c) => c.ok).length}/{seoChecks.length}</CardTitle></CardHeader></Card>
      </div>

      {/* Local Draft Recovery Banner (only shown if a newer unsaved local snapshot exists) */}
      {recoveryDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-950">
          <span>
            <strong>Unsaved local draft found</strong> from {new Date(recoveryDraft.savedAt).toLocaleString()}. Restore it or discard to keep the saved server version.
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              className="h-7 text-xs bg-amber-700 hover:bg-amber-800 text-white"
              onClick={() => {
                setConfig(recoveryDraft.config);
                setRecoveryDraft(null);
                toast({ title: 'Draft Restored', description: 'Unsaved local draft restored into the editor.' });
              }}
            >
              Restore Draft
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => {
                try { localStorage.removeItem(`baskps_cms_autosave_${activeSchoolSlug || 'baba-ajapal-singh'}`); } catch { /* ignore */ }
                setRecoveryDraft(null);
              }}
            >
              Discard
            </Button>
          </div>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="grid gap-5 lg:grid-cols-[248px_minmax(0,1fr)] items-start">
        {/* 6-Area Enterprise CMS Sidebar */}
        <aside className="rounded-2xl border bg-white dark:bg-slate-900 p-3 shadow-sm lg:sticky lg:top-4 space-y-4">
          <div className="px-2 pt-1 pb-2 border-b space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2 top-2 text-muted-foreground" />
              <Input
                value={navQuery}
                onChange={(e) => setNavQuery(e.target.value)}
                placeholder="Search CMS modules…"
                aria-label="Search CMS modules"
                className="h-7 pl-7 text-xs"
              />
            </div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Quick Actions</p>
            <div className="grid grid-cols-2 gap-1.5">
              <Button type="button" variant="secondary" size="sm" className="h-7 text-[11px] font-bold justify-start" onClick={() => setActiveTab('preview')}>Preview</Button>
              <Button type="button" variant="secondary" size="sm" className="h-7 text-[11px] font-bold justify-start" onClick={() => setActiveTab('sections_social')}>Social &amp; Media</Button>
              <Button type="button" variant="secondary" size="sm" className="h-7 text-[11px] font-bold justify-start" onClick={() => setActiveTab('story')}>Scenes</Button>
              <Button type="button" variant="secondary" size="sm" className="h-7 text-[11px] font-bold justify-start" onClick={() => setActiveTab('pages')}>Pages</Button>
            </div>
            {recentTabs.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {recentTabs.map((rt) => (
                  <button
                    key={rt}
                    type="button"
                    onClick={() => setActiveTab(rt)}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-muted-foreground capitalize"
                  >
                    {rt.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>
            )}
          </div>

          <nav aria-label="Website CMS sections" className="space-y-3.5 max-h-[65vh] overflow-y-auto pr-0.5">
            {cmsNavGroups
              .map((group) => ({
                ...group,
                items: navQuery.trim()
                  ? group.items.filter((it) => it.label.toLowerCase().includes(navQuery.trim().toLowerCase()))
                  : group.items,
              }))
              .filter((group) => group.items.length > 0)
              .map((group) => (
              <div key={group.label} className="space-y-1">
                <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setActiveTab(item.value)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                          isActive
                            ? 'bg-[#0056a3] text-white shadow-sm'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {typeof item.count === 'number' && (
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${isActive ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-muted-foreground'}`}>
                            {item.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </aside>

        {/* Main CMS Workspace Column */}
        <div className="min-w-0 space-y-4">

        {/* TAB: UNIVERSAL PUBLISHING HUB */}
        <TabsContent value="universal_publish" className="space-y-4">
          <UniversalPublishingHub
            schoolSlug={activeSchoolSlug}
            websiteUrl={config.websiteUrl}
            getAuthToken={getAuthToken}
          />
        </TabsContent>

        {/* TAB: LEADERSHIP MESSAGES, TIMETABLES & SYLLABUS */}
        <TabsContent value="leadership_docs" className="space-y-4">
          <LeadershipAcademicsPanel
            leadership={config.leadershipMessages || EMPTY_LEADERSHIP_MESSAGES}
            onLeadershipChange={(next) => setConfig({ ...config, leadershipMessages: next })}
            academicDocs={config.academicDocs || []}
            onAcademicDocsChange={(next) => setConfig({ ...config, academicDocs: next })}
          />
        </TabsContent>

        {/* TAB: LIVE SECTIONS, MOTION & SOCIAL MEDIA GALLERY */}
        <TabsContent value="sections_social" className="space-y-4">
          <LiveWebsiteControlsPanel
            motionLevel={config.motionLevel || 'full'}
            onMotionLevelChange={(next) => setConfig({ ...config, motionLevel: next })}
            socialMedia={config.socialMedia || []}
            onSocialMediaChange={(next) => setConfig({ ...config, socialMedia: next })}
            homeSections={config.homeSections || []}
            onHomeSectionsChange={(next) => setConfig({ ...config, homeSections: next })}
          />
        </TabsContent>

        {/* TAB: LIVE PREVIEW STUDIO */}
        <TabsContent value="preview" className="space-y-4">
          <LivePreviewStudio
            websiteUrl={config.websiteUrl}
            workflowStatus={config.workflowStatus}
            publishedVersion={config.publishedVersion}
            seoPassed={seoChecks.filter((c) => c.ok).length}
            seoTotal={seoChecks.length}
            publishedNotices={config.notices.filter((n) => n.published).length}
            activeBanners={config.home.banners.filter((b) => b.active).length}
            visibleGallery={config.gallery.filter((g) => g.visible).length}
            saving={saving}
            onPublish={() => void saveWithWorkflow('published', 'Submitted & Published Live from Preview')}
          />
        </TabsContent>

        {/* TAB 1: DASHBOARD & WORKFLOW HISTORY */}
        <TabsContent value="dashboard" className="space-y-4">
          <EmergencyControlsPanel
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
          <AuditLogsPanel
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
          <Card className="rounded-2xl border-sky-200 dark:border-sky-900">
            <CardHeader>
              <CardTitle className="text-base flex items-center justify-between flex-wrap gap-2">
                <span className="flex items-center gap-2"><Globe className="w-4 h-4 text-[#0056a3]" /> Connected BASKPS Website</span>
                <Badge className="bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px]">CORS Configured</Badge>
              </CardTitle>
              <CardDescription className="text-xs">
                Connect your live school website URL so SGPC Ledger allows API calls and links directly to it.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Live Website URL</Label>
                <Input
                  value={config.websiteUrl}
                  onChange={(e) => setConfig({ ...config, websiteUrl: e.target.value })}
                  placeholder="https://baskps.vercel.app"
                  className="text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Allowed CORS Origins (comma-separated)</Label>
                <Input
                  value={(config.allowedOrigins || []).join(', ')}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      allowedOrigins: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="https://baskps.vercel.app"
                  className="text-xs font-mono"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2 pt-1">
                <Button
                  size="sm"
                  className="h-8 text-xs font-bold bg-[#0056a3] hover:bg-[#004482] text-white gap-1.5"
                  disabled={saving || Boolean(error)}
                  onClick={() => void saveWithWorkflow(config.workflowStatus, 'Updated Website Connection URL')}
                >
                  <Save className="w-3.5 h-3.5" /> Save Website Connection
                </Button>
                {/^https?:\/\//i.test(config.websiteUrl) && (
                  <a href={config.websiteUrl} target="_blank" rel="noopener noreferrer">
                    <Button size="sm" variant="outline" className="h-8 text-xs font-bold gap-1.5">
                      <ExternalLink className="w-3.5 h-3.5" /> Open Website
                    </Button>
                  </a>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-8 text-xs font-bold gap-1.5"
                  onClick={() => void testEndpoint('/api/public/schools/baba-ajapal-singh/notices')}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Test Notices API
                </Button>
              </div>
              {testResult && (
                <pre className="sm:col-span-2 max-h-56 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] text-emerald-300 font-mono">
                  {testResult}
                </pre>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Publication Controls (Direct Submit-to-Publish)</CardTitle>
              <CardDescription className="text-xs">Save Draft (private) · Submit &amp; Publish (live immediately, no approval needed) · Withdraw</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Schedule Publication (Optional)</Label>
                <Input type="datetime-local" value={config.scheduledFor || ''} onChange={(e) => setConfig({ ...config, scheduledFor: e.target.value || null })} className="text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Review / Correction Notes</Label>
                <Textarea value={config.reviewNotes} onChange={(e) => setConfig({ ...config, reviewNotes: e.target.value })} rows={2} placeholder="Notes for editor or approver..." className="text-xs" />
              </div>
              <div className="flex flex-wrap gap-2">
                {config.scheduledFor && (
                  <Button size="sm" variant="outline" onClick={() => void saveWithWorkflow('scheduled', `Scheduled for ${config.scheduledFor}`)} className="text-xs gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> Mark Scheduled
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => void handleWithdraw()} disabled={saving} className="text-xs gap-1.5 border-rose-300 text-rose-700">
                  <AlertTriangle className="w-3.5 h-3.5" /> Withdraw from Public Site
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><History className="w-4 h-4" /> Publication History</CardTitle>
              <CardDescription className="text-xs">Recent CMS saves, submissions, and approvals.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 max-h-64 overflow-y-auto">
              {config.history.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">No publication history recorded yet.</p>
              ) : (
                config.history.slice(0, 15).map((h) => (
                  <div key={h.id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs">
                    <div>
                      <div className="font-bold">{h.action}</div>
                      <div className="text-[10px] text-muted-foreground">{h.by} · {new Date(h.at).toLocaleString()}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {h.version && h.status === 'published' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={saving}
                          onClick={() => void handleRollback(h.version!)}
                          className="h-6 px-2 text-[10px] gap-1"
                        >
                          <RotateCcw className="w-3 h-3" /> v{h.version}
                        </Button>
                      )}
                      <Badge variant="outline" className="text-[10px] capitalize">{h.status.replace('_', ' ')}</Badge>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
          </div>
        </TabsContent>

        {/* BASKPS 3.0 STUDIOS */}
        <TabsContent value="design">
          <VisualDesignStudioPanel
            design={config.design}
            onChange={(design) => setConfig((prev) => ({ ...prev, design }))}
          />
        </TabsContent>

        <TabsContent value="story">
          <CinematicStoryStudioPanel
            story={config.story}
            onChange={(story) => setConfig((prev) => ({ ...prev, story }))}
          />
        </TabsContent>

        <TabsContent value="classes_fees" className="space-y-4">
          <NextSessionRatesPanel
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
          <AdmissionIntelligencePanel
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
          <EnquiryCrmPanel
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
          <ClassRailAndFeeDisplayPanel
            classCards={config.classCards}
            feeDisplay={config.feeDisplay}
            onChangeClasses={(classCards) => setConfig((prev) => ({ ...prev, classCards }))}
            onChangeFeeDisplay={(feeDisplay) => setConfig((prev) => ({ ...prev, feeDisplay }))}
          />
        </TabsContent>

        {/* TAB 2: HOME & SECTIONS */}
        <TabsContent value="home" className="space-y-4">
          <CampaignCentrePanel
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
          <RoyalCurtainPanel
            curtain={config.curtain}
            onChange={(curtain) => setConfig((prev) => ({ ...prev, curtain }))}
          />
          <Card className="rounded-2xl">
            <CardHeader><CardTitle className="text-base">Welcome &amp; Principal Message (EN / Punjabi)</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1"><Label className="text-xs font-bold">Welcome Heading (English)</Label><Input value={config.home.welcomeTitleEn} onChange={(e) => setConfig({ ...config, home: { ...config.home, welcomeTitleEn: e.target.value } })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Welcome Heading (ਪੰਜਾਬੀ)</Label><Input value={config.home.welcomeTitlePa} onChange={(e) => setConfig({ ...config, home: { ...config.home, welcomeTitlePa: e.target.value } })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Welcome Body (English)</Label><Textarea rows={2} value={config.home.welcomeBodyEn} onChange={(e) => setConfig({ ...config, home: { ...config.home, welcomeBodyEn: e.target.value } })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Welcome Body (ਪੰਜਾਬੀ)</Label><Textarea rows={2} value={config.home.welcomeBodyPa} onChange={(e) => setConfig({ ...config, home: { ...config.home, welcomeBodyPa: e.target.value } })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Principal Message (English)</Label><Textarea rows={2} value={config.home.principalMessageEn} onChange={(e) => setConfig({ ...config, home: { ...config.home, principalMessageEn: e.target.value } })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Principal Message (ਪੰਜਾਬੀ)</Label><Textarea rows={2} value={config.home.principalMessagePa} onChange={(e) => setConfig({ ...config, home: { ...config.home, principalMessagePa: e.target.value } })} /></div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader><CardTitle className="text-base">Homepage Banners</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <Input placeholder="Heading (EN)" value={newBannerEn} onChange={(e) => setNewBannerEn(e.target.value)} className="text-xs" />
                <Input placeholder="Heading (ਪੰਜਾਬੀ)" value={newBannerPa} onChange={(e) => setNewBannerPa(e.target.value)} className="text-xs" />
                <Input placeholder="Image URL (https://...)" value={newBannerImg} onChange={(e) => setNewBannerImg(e.target.value)} className="text-xs" />
                <Input placeholder="Button Label" value={newBannerCta} onChange={(e) => setNewBannerCta(e.target.value)} className="text-xs" />
                <Button size="sm" onClick={() => {
                  if (!newBannerEn.trim() && !newBannerImg.trim()) return;
                  setConfig((prev) => ({
                    ...prev,
                    home: {
                      ...prev.home,
                      banners: [...prev.home.banners, { id: `banner-${Date.now()}`, headingEn: newBannerEn.trim(), headingPa: newBannerPa.trim(), descriptionEn: '', imageUrl: newBannerImg.trim(), ctaLabel: newBannerCta.trim(), ctaHref: newBannerHref.trim() || '#admissions', active: true }],
                    },
                  }));
                  setNewBannerEn(''); setNewBannerPa(''); setNewBannerImg('');
                }} className="text-xs gap-1"><Plus className="w-3.5 h-3.5" /> Add Banner</Button>
              </div>
              {config.home.banners.map((b, idx) => (
                <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 text-xs">
                  <div className="min-w-0">
                    <span className="font-bold">{b.headingEn || b.imageUrl}</span>
                    {b.headingPa && <span className="ml-2 text-muted-foreground">{b.headingPa}</span>}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setConfig((p) => ({ ...p, home: { ...p.home, banners: moveItem(p.home.banners, idx, -1) } }))}><ArrowUp className="w-3 h-3" /></Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setConfig((p) => ({ ...p, home: { ...p.home, banners: moveItem(p.home.banners, idx, 1) } }))}><ArrowDown className="w-3 h-3" /></Button>
                    <Switch checked={b.active} onCheckedChange={(checked) => setConfig((p) => ({ ...p, home: { ...p.home, banners: p.home.banners.map((x) => (x.id === b.id ? { ...x, active: checked } : x)) } }))} />
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-rose-600" onClick={() => setConfig((p) => ({ ...p, home: { ...p.home, banners: p.home.banners.filter((x) => x.id !== b.id) } }))}><Trash2 className="w-3.5 h-3.5" /></Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader><CardTitle className="text-base">Page Section Order &amp; Visibility</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {config.sections.map((s, idx) => (
                <div key={s.id} className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs">
                  <span className="font-bold">{s.label}</span>
                  <div className="flex items-center gap-1">
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setConfig((p) => ({ ...p, sections: moveItem(p.sections, idx, -1) }))}><ArrowUp className="w-3 h-3" /></Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setConfig((p) => ({ ...p, sections: moveItem(p.sections, idx, 1) }))}><ArrowDown className="w-3 h-3" /></Button>
                    <Switch checked={s.visible} onCheckedChange={(checked) => setConfig((p) => ({ ...p, sections: p.sections.map((x) => (x.id === s.id ? { ...x, visible: checked } : x)) }))} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: ADMISSIONS & PROFILE */}
        <TabsContent value="profile">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Approved School Profile &amp; Admission Settings</CardTitle>
              <CardDescription className="text-xs">Live classes &amp; fee structures come automatically from ERP records.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1"><Label className="text-xs font-bold">School Name (English)</Label><Input value={config.schoolName} onChange={(e) => setConfig({ ...config, schoolName: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">School Name (ਪੰਜਾਬੀ)</Label><Input value={config.punjabiName} onChange={(e) => setConfig({ ...config, punjabiName: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">City</Label><Input value={config.city} onChange={(e) => setConfig({ ...config, city: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Affiliation</Label><Input value={config.affiliation} onChange={(e) => setConfig({ ...config, affiliation: e.target.value })} /></div>
              <div className="space-y-1 sm:col-span-2"><Label className="text-xs font-bold">Full Address</Label><Input value={config.address} onChange={(e) => setConfig({ ...config, address: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Public Phone</Label><Input value={config.phone} onChange={(e) => setConfig({ ...config, phone: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Public Email</Label><Input value={config.email} onChange={(e) => setConfig({ ...config, email: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Current Academic Session</Label><Input value={config.currentSession} onChange={(e) => setConfig({ ...config, currentSession: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Admission Session</Label><Input value={config.admissionSession} onChange={(e) => setConfig({ ...config, admissionSession: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Admission Instructions (EN)</Label><Textarea rows={2} value={config.admissionInstructionsEn} onChange={(e) => setConfig({ ...config, admissionInstructionsEn: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Admission Instructions (ਪੰਜਾਬੀ)</Label><Textarea rows={2} value={config.admissionInstructionsPa} onChange={(e) => setConfig({ ...config, admissionInstructionsPa: e.target.value })} /></div>
              <div className="flex items-center justify-between rounded-xl border p-3"><span className="text-xs font-bold">Admissions Open</span><Switch checked={config.admissionsOpen} onCheckedChange={(checked) => setConfig({ ...config, admissionsOpen: checked })} /></div>
              <div className="flex items-center justify-between rounded-xl border p-3"><span className="text-xs font-bold">Show Fee Estimator</span><Switch checked={config.feeEstimatorVisible} onCheckedChange={(checked) => setConfig({ ...config, feeEstimatorVisible: checked })} /></div>
              <div className="flex items-center justify-between rounded-xl border p-3 sm:col-span-2"><span className="text-xs font-bold">Publish Transport Monthly Fee Range</span><Switch checked={config.transportPublished} onCheckedChange={(checked) => setConfig({ ...config, transportPublished: checked })} /></div>
              {config.transportPublished && (
                <>
                  <div className="space-y-1"><Label className="text-xs font-bold">Min Monthly Transport (₹)</Label><Input type="number" value={config.transportMinMonthly} onChange={(e) => setConfig({ ...config, transportMinMonthly: Number(e.target.value) || 0 })} /></div>
                  <div className="space-y-1"><Label className="text-xs font-bold">Max Monthly Transport (₹)</Label><Input type="number" value={config.transportMaxMonthly} onChange={(e) => setConfig({ ...config, transportMaxMonthly: Number(e.target.value) || 0 })} /></div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: NOTICES */}
        <TabsContent value="notices" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader><CardTitle className="text-base">Add Public Notice / Circular</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <Input placeholder="Title (EN) *" value={newNoticeTitle} onChange={(e) => setNewNoticeTitle(e.target.value)} className="text-xs" />
                <Input placeholder="Title (ਪੰਜਾਬੀ)" value={newNoticeTitlePa} onChange={(e) => setNewNoticeTitlePa(e.target.value)} className="text-xs" />
                <Input placeholder="Category (Admissions/Exams/General)" value={newNoticeCategory} onChange={(e) => setNewNoticeCategory(e.target.value)} className="text-xs" />
              </div>
              <Textarea placeholder="Notice summary / circular text..." value={newNoticeSummary} onChange={(e) => setNewNoticeSummary(e.target.value)} rows={2} className="text-xs" />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Input placeholder="PDF Attachment URL (https://...)" value={newNoticeAttachment} onChange={(e) => setNewNoticeAttachment(e.target.value)} className="h-8 w-64 text-xs" />
                  <Input type="date" value={newNoticeExpiry} onChange={(e) => setNewNoticeExpiry(e.target.value)} className="h-8 w-40 text-xs" />
                </div>
                <Button size="sm" onClick={() => {
                  if (!newNoticeTitle.trim()) return;
                  setConfig((prev) => ({
                    ...prev,
                    notices: [{ id: `notice-${Date.now()}`, title: newNoticeTitle.trim(), titlePa: newNoticeTitlePa.trim(), summary: newNoticeSummary.trim(), category: newNoticeCategory.trim() || 'General', attachmentUrl: newNoticeAttachment.trim() || null, published: true, publishedAt: new Date().toISOString(), expiresAt: newNoticeExpiry || null }, ...prev.notices],
                  }));
                  setNewNoticeTitle(''); setNewNoticeTitlePa(''); setNewNoticeSummary(''); setNewNoticeAttachment(''); setNewNoticeExpiry('');
                }} className="gap-1.5 text-xs"><Plus className="w-3.5 h-3.5" /> Add Notice</Button>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardContent className="p-4 space-y-2">
              {config.notices.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">No notices created yet.</p>
              ) : (
                config.notices.map((n) => (
                  <div key={n.id} className="flex items-start justify-between gap-3 rounded-xl border p-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold">{n.title}</span>
                        <Badge variant="outline" className="text-[10px]">{n.category}</Badge>
                        <Badge variant={n.published ? 'default' : 'secondary'} className="text-[10px]">{n.published ? 'Published' : 'Draft'}</Badge>
                      </div>
                      {n.summary && <p className="text-[11px] text-muted-foreground">{n.summary}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch checked={n.published} onCheckedChange={(checked) => setConfig((prev) => ({ ...prev, notices: prev.notices.map((item) => (item.id === n.id ? { ...item, published: checked } : item)) }))} />
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-rose-600" onClick={() => setConfig((prev) => ({ ...prev, notices: prev.notices.filter((i) => i.id !== n.id) }))}><Trash2 className="w-3.5 h-3.5" /></Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: GALLERY */}
        <TabsContent value="gallery" className="space-y-4">
          <FacebookDiscoveryStudio
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
          <MediaLayoutStudio sampleCount={Math.max(1, config.gallery.length)} />
          <MotionStudioPanel />
          <MediaLibraryPanel
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
          <Card className="rounded-2xl">
            <CardHeader><CardTitle className="text-base">Add Gallery Photograph</CardTitle></CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-5">
              <Input placeholder="Image URL (https://...) *" value={newMediaUrl} onChange={(e) => setNewMediaUrl(e.target.value)} className="sm:col-span-2 text-xs" />
              <Input placeholder="Album (Campus/Events)" value={newMediaAlbum} onChange={(e) => setNewMediaAlbum(e.target.value)} className="text-xs" />
              <Input placeholder="Caption (EN)" value={newMediaCapEn} onChange={(e) => setNewMediaCapEn(e.target.value)} className="text-xs" />
              <Button size="sm" onClick={() => {
                if (!/^https?:\/\//i.test(newMediaUrl.trim())) {
                  toast({ variant: 'destructive', title: 'Invalid URL', description: 'Use a valid https:// image URL.' });
                  return;
                }
                setConfig((p) => ({
                  ...p,
                  gallery: [...p.gallery, { id: `media-${Date.now()}`, album: newMediaAlbum.trim() || 'Campus', captionEn: newMediaCapEn.trim(), captionPa: newMediaCapPa.trim(), imageUrl: newMediaUrl.trim(), featured: false, visible: true }],
                }));
                setNewMediaUrl(''); setNewMediaCapEn(''); setNewMediaCapPa('');
              }} className="text-xs gap-1"><Plus className="w-3.5 h-3.5" /> Add Photo</Button>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardContent className="p-4 space-y-2">
              {config.gallery.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">No gallery items added yet.</p>
              ) : (
                config.gallery.map((g) => (
                  <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 text-xs">
                    <div className="min-w-0">
                      <span className="font-bold">{g.captionEn || g.album}</span>
                      <Badge variant="outline" className="ml-2 text-[10px]">{g.album}</Badge>
                      <div className="truncate text-[10px] text-muted-foreground">{g.imageUrl}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Switch checked={g.visible} onCheckedChange={(checked) => setConfig((p) => ({ ...p, gallery: p.gallery.map((x) => (x.id === g.id ? { ...x, visible: checked } : x)) }))} />
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-rose-600" onClick={() => setConfig((p) => ({ ...p, gallery: p.gallery.filter((x) => x.id !== g.id) }))}><Trash2 className="w-3.5 h-3.5" /></Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 6: HEADER & FOOTER */}
        <TabsContent value="navigation" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader><CardTitle className="text-base">Header Navigation Links (EN / ਪੰਜਾਬੀ)</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-4">
                <Input placeholder="Label (EN)" value={newNavEn} onChange={(e) => setNewNavEn(e.target.value)} className="text-xs" />
                <Input placeholder="Label (ਪੰਜਾਬੀ)" value={newNavPa} onChange={(e) => setNewNavPa(e.target.value)} className="text-xs" />
                <Input placeholder="Link (#section or https://)" value={newNavHref} onChange={(e) => setNewNavHref(e.target.value)} className="text-xs" />
                <Button size="sm" onClick={() => {
                  if (!newNavEn.trim() || !newNavHref.trim()) return;
                  setConfig((p) => ({ ...p, navigation: [...p.navigation, { id: `nav-${Date.now()}`, labelEn: newNavEn.trim(), labelPa: newNavPa.trim(), href: newNavHref.trim(), visible: true }] }));
                  setNewNavEn(''); setNewNavPa(''); setNewNavHref('');
                }} className="text-xs gap-1"><Plus className="w-3.5 h-3.5" /> Add Link</Button>
              </div>
              {config.navigation.map((n, idx) => (
                <div key={n.id} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs">
                  <span><b>{n.labelEn}</b> {n.labelPa && `· ${n.labelPa}`} <code className="ml-2 text-muted-foreground">{n.href}</code></span>
                  <div className="flex items-center gap-1">
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setConfig((p) => ({ ...p, navigation: moveItem(p.navigation, idx, -1) }))}><ArrowUp className="w-3 h-3" /></Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setConfig((p) => ({ ...p, navigation: moveItem(p.navigation, idx, 1) }))}><ArrowDown className="w-3 h-3" /></Button>
                    <Switch checked={n.visible} onCheckedChange={(checked) => setConfig((p) => ({ ...p, navigation: p.navigation.map((x) => (x.id === n.id ? { ...x, visible: checked } : x)) }))} />
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-rose-600" onClick={() => setConfig((p) => ({ ...p, navigation: p.navigation.filter((x) => x.id !== n.id) }))}><Trash2 className="w-3.5 h-3.5" /></Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader><CardTitle className="text-base">Footer Details</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1"><Label className="text-xs font-bold">Management Line</Label><Input value={config.footer.managementLine} onChange={(e) => setConfig({ ...config, footer: { ...config.footer, managementLine: e.target.value } })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Copyright</Label><Input value={config.footer.copyrightText} onChange={(e) => setConfig({ ...config, footer: { ...config.footer, copyrightText: e.target.value } })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Credit</Label><Input value={config.footer.developerCredit} onChange={(e) => setConfig({ ...config, footer: { ...config.footer, developerCredit: e.target.value } })} /></div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 7: CALENDAR */}
        <TabsContent value="calendar" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader><CardTitle className="text-base">Add School Calendar Event</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <Input placeholder="Event title *" value={newEventTitle} onChange={(e) => setNewEventTitle(e.target.value)} className="text-xs" />
                <Input type="date" value={newEventDate} onChange={(e) => setNewEventDate(e.target.value)} className="text-xs" />
                <Input placeholder="Category (Academic / Holiday)" value={newEventCategory} onChange={(e) => setNewEventCategory(e.target.value)} className="text-xs" />
              </div>
              <div className="flex gap-2">
                <Input placeholder="Short description..." value={newEventDesc} onChange={(e) => setNewEventDesc(e.target.value)} className="flex-1 text-xs" />
                <Button size="sm" onClick={() => {
                  if (!newEventTitle.trim() || !newEventDate) return;
                  setConfig((prev) => ({ ...prev, calendarEvents: [...prev.calendarEvents, { id: `event-${Date.now()}`, title: newEventTitle.trim(), date: newEventDate, category: newEventCategory.trim() || 'Academic', description: newEventDesc.trim(), published: true }] }));
                  setNewEventTitle(''); setNewEventDate(''); setNewEventDesc('');
                }} className="gap-1.5 text-xs"><Plus className="w-3.5 h-3.5" /> Add Event</Button>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardContent className="p-4 space-y-2">
              {config.calendarEvents.map((ev) => (
                <div key={ev.id} className="flex items-start justify-between gap-3 rounded-xl border p-3">
                  <div>
                    <div className="flex items-center gap-2"><span className="text-xs font-bold">{ev.title}</span><Badge variant="outline" className="text-[10px] font-mono">{ev.date}</Badge></div>
                    {ev.description && <p className="text-[11px] text-muted-foreground">{ev.description}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch checked={ev.published} onCheckedChange={(checked) => setConfig((prev) => ({ ...prev, calendarEvents: prev.calendarEvents.map((i) => (i.id === ev.id ? { ...i, published: checked } : i)) }))} />
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-rose-600" onClick={() => setConfig((prev) => ({ ...prev, calendarEvents: prev.calendarEvents.filter((i) => i.id !== ev.id) }))}><Trash2 className="w-3.5 h-3.5" /></Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB: DYNAMIC PAGES */}
        <TabsContent value="pages" className="space-y-4">
          <DynamicPagesPanel
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
        </TabsContent>

        {/* TAB: FAQ, TIMELINE & ACHIEVEMENTS */}
        <TabsContent value="highlights" className="space-y-4">
          <SchoolContentPanel
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
        </TabsContent>

        {/* TAB: COMMUNICATION & NOTIFICATION CENTRE */}
        <TabsContent value="comms" className="space-y-4">
          <NotificationCentrePanel
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
        </TabsContent>

        {/* TAB: INTELLIGENCE, AUTOMATION & AI */}
        <TabsContent value="intelligence" className="space-y-4">
          <AiAssistantPanel
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
          <AnalyticsFunnelPanel
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
          <AutomationCentrePanel
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
        </TabsContent>

        {/* TAB 8: SEO & EN/PA CHECKLIST */}
        <TabsContent value="seo" className="grid gap-4 lg:grid-cols-2">
          <Card className="rounded-2xl">
            <CardHeader><CardTitle className="text-base">SEO &amp; Google Publication Settings</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1"><Label className="text-xs font-bold">Meta Title</Label><Input value={config.seo.metaTitle} onChange={(e) => setConfig({ ...config, seo: { ...config.seo, metaTitle: e.target.value } })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Meta Description</Label><Textarea rows={3} value={config.seo.metaDescription} onChange={(e) => setConfig({ ...config, seo: { ...config.seo, metaDescription: e.target.value } })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Keywords</Label><Input value={config.seo.keywords} onChange={(e) => setConfig({ ...config, seo: { ...config.seo, keywords: e.target.value } })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Canonical URL</Label><Input value={config.seo.canonicalUrl} onChange={(e) => setConfig({ ...config, seo: { ...config.seo, canonicalUrl: e.target.value } })} placeholder="https://..." /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">OG Image URL</Label><Input value={config.seo.ogImageUrl} onChange={(e) => setConfig({ ...config, seo: { ...config.seo, ogImageUrl: e.target.value } })} placeholder="https://..." /></div>
              <div className="flex items-center justify-between rounded-xl border p-3"><span className="text-xs font-bold">Allow Search Engine Indexing</span><Switch checked={config.seo.allowIndexing} onCheckedChange={(checked) => setConfig({ ...config, seo: { ...config.seo, allowIndexing: checked } })} /></div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader><CardTitle className="text-base">Publication &amp; EN/PA Readiness Checklist</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {seoChecks.map((c) => (
                <div key={c.label} className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs">
                  <span className="font-medium">{c.label}</span>
                  <Badge variant={c.ok ? 'default' : 'outline'} className={c.ok ? 'bg-emerald-600 text-white text-[10px]' : 'text-amber-700 border-amber-300 text-[10px]'}>
                    {c.ok ? 'Complete' : 'Incomplete'}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 9: QA & LIVE API */}
        <TabsContent value="api" className="space-y-4">
          <WebsiteQaPanel
            schoolSlug={activeSchoolSlug}
            getAuthToken={getAuthToken}
          />
          <Card className="rounded-2xl">
            <CardHeader><CardTitle className="text-base">Connected BASKPS Public API Endpoints</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {PUBLIC_ENDPOINTS.map((ep) => (
                <div key={ep.path} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2"><Badge variant={ep.method === 'POST' ? 'default' : 'outline'} className="font-mono text-[10px]">{ep.method}</Badge><span className="font-bold">{ep.label}</span></div>
                    <code className="block truncate font-mono text-[11px] text-muted-foreground">{ep.path}</code>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1" onClick={() => copyUrl(ep.path)}><Copy className="w-3 h-3" /> Copy</Button>
                    {ep.method === 'GET' && <Button size="sm" variant="secondary" className="h-7 text-[11px] gap-1" onClick={() => void testEndpoint(ep.path)}><ExternalLink className="w-3 h-3" /> Test</Button>}
                  </div>
                </div>
              ))}
              {testResult && <pre className="mt-3 max-h-80 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] text-emerald-300 font-mono">{testResult}</pre>}
            </CardContent>
          </Card>
        </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
