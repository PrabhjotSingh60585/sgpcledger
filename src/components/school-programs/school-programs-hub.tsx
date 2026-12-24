'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import {
  GraduationCap,
  CalendarDays,
  Users,
  Layers,
  Sparkles,
  BarChart3,
  Clock,
  CheckCircle2,
  AlertCircle,
  Plus,
  RefreshCw,
  Search,
  Filter,
  Eye,
  FileSpreadsheet,
  Printer,
  ChevronRight,
  ShieldCheck,
  Building2,
  SlidersHorizontal,
  X,
  FileText,
  Activity,
  Award,
  BookOpen,
  Calendar,
  Utensils,
  HeartHandshake,
  Compass,
  Tag,
  HelpCircle,
  Check,
  Ban,
  ArrowRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

// --------------------------------------------------------------------------
// MODULE DEFINITIONS
// --------------------------------------------------------------------------
const modules = [
  ['laboratory', 'Laboratory Management', 'Practical experiments, apparatus, safety checks and science lab logs', 'ਵਿਗਿਆਨਕ ਪ੍ਰਯੋਗਸ਼ਾਲਾ'],
  ['sports', 'Sports & Physical Education', 'Athletic squads, tournament rosters, fixtures, and sports equipment', 'ਖੇਡਾਂ ਅਤੇ ਸਰੀਰਕ ਸਿੱਖਿਆ'],
  ['career', 'Career & Higher Ed Guidance', 'Stream counseling, aptitude logs, competitive exam mentoring', 'ਕੈਰੀਅਰ ਅਤੇ ਉੱਚ ਸਿੱਖਿਆ ਮਾਰਗਦਰਸ਼ਨ'],
  ['clubs', 'School Clubs & Societies', 'Robotics, literary, eco, art & cultural student clubs', 'ਸਕੂਲ ਕਲੱਬ ਅਤੇ ਸੁਸਾਇਟੀਆਂ'],
  ['events', 'School Events & Functions', 'Annual days, inter-school fests, religious programs & celebrations', 'ਸਕੂਲ ਸਮਾਗਮ ਅਤੇ ਸਮਾਰੋਹ'],
  ['canteen', 'School Canteen & Nutrition', 'Daily menus, dietary hygiene records, meal logs and vendor safety', 'ਕੰਟੀਨ ਅਤੇ ਪੋਸ਼ਣ ਪ੍ਰਬੰਧ'],
  ['volunteering', 'Community Service & Seva', 'Campus seva, community outreach, Gurmat youth drives & hours', 'ਸਮਾਜ ਸੇਵਾ ਅਤੇ ਵਲੰਟੀਅਰ ਕਾਰਜ'],
  ['scholarships', 'Student Scholarships', 'Fee waivers, merits, and financial assistance dockets', 'ਵਜ਼ੀਫ਼ੇ ਅਤੇ ਸਹਾਇਤਾ'],
  ['discipline', 'Student Pastoral & Discipline', 'Intervention cases, parent-teacher reviews & behavioral counseling', 'ਅਨੁਸ਼ਾਸਨ ਅਤੇ ਕੌਂਸਲਿੰਗ'],
  ['lost_found', 'Lost & Found Vault', 'Found items custodian ledger, claim verifications & student handovers', 'ਗੁਆਚਿਆ ਅਤੇ ਲੱਭਿਆ ਸਮਾਨ'],
  ['alumni', 'Alumni Network & Directory', 'Graduates registry, reunion events & institutional engagement', 'ਸਾਬਕਾ ਵਿਦਿਆਰਥੀ ਨੈੱਟਵਰਕ']
] as const;

type Module = typeof modules[number][0];

/** Pending Campus & Student Services modules not covered by AcademicEnrichmentHub / CampusAlumniHub. */
export const PENDING_ENRICHMENT_SERVICE_MODULES: Module[] = [
  'laboratory',
  'sports',
  'career',
  'scholarships',
  'discipline',
  'lost_found',
  'events',
  'canteen',
  'volunteering',
];

type RecordItem = {
  id: string;
  title: string;
  description: string;
  category: string;
  owner: string;
  date: string;
  status: string;
  branchId: string;
  createdAt?: string;
  details?: Record<string, string>;
};

const fields: Record<Module, { key: string; label: string; placeholder?: string; type?: string }[]> = {
  laboratory: [
    { key: 'labRoom', label: 'Lab Room / Facility', placeholder: 'e.g. Physics Lab 2, Chemistry Lab A' },
    { key: 'equipmentId', label: 'Apparatus / Equipment Ref', placeholder: 'e.g. Digital Spectrometer #04' },
    { key: 'experiment', label: 'Experiment / Practical Title', placeholder: 'e.g. Verification of Ohm Law' },
    { key: 'className', label: 'Target Class & Section', placeholder: 'e.g. Class 11-A (Medical/Non-Med)' },
    { key: 'safetyCheck', label: 'Safety Protocols & Acid Hood Status', placeholder: 'e.g. Verified & Acid Hood operational' }
  ],
  sports: [
    { key: 'sport', label: 'Sport / Discipline', placeholder: 'e.g. Hockey, Gatka, Football, Athletics' },
    { key: 'team', label: 'Squad / Team Division', placeholder: 'e.g. Under-17 Boys Senior Team' },
    { key: 'competition', label: 'Tournament / Event Name', placeholder: 'e.g. SGPC Ledger Zonal Khalsa Games' },
    { key: 'venue', label: 'Venue / Stadium', placeholder: 'e.g. Anandpur Sahib Sports Ground' },
    { key: 'result', label: 'Outcome / Match Standing', placeholder: 'e.g. Gold Medalist / Semi-Finalist' }
  ],
  career: [
    { key: 'studentId', label: 'Student ID / Roll No', placeholder: 'e.g. STU-2026-089' },
    { key: 'stream', label: 'Academic Stream / Interest', placeholder: 'e.g. Commerce / Humanities / Defense' },
    { key: 'careerPath', label: 'Target Career / Aspirations', placeholder: 'e.g. NDA, Chartered Accountancy, UPSC' },
    { key: 'sessionType', label: 'Guidance Format', placeholder: 'e.g. 1-on-1 Counseling / Stream Diagnostic' },
    { key: 'followUp', label: 'Follow-up Action Plan', placeholder: 'e.g. Mock test series + Parent briefing' }
  ],
  clubs: [
    { key: 'clubName', label: 'Club / Society Name', placeholder: 'e.g. Khalsa Robotics Club, Eco Club' },
    { key: 'memberId', label: 'Lead Student / Secretary', placeholder: 'e.g. Amrit Kaur (Grade 12)' },
    { key: 'activity', label: 'Project / Initiative', placeholder: 'e.g. Tree Plantation Drive, Inter-House Debate' },
    { key: 'coordinator', label: 'Faculty Advisor', placeholder: 'e.g. S. Harpreet Singh (PGT Punjabi)' },
    { key: 'meetingDate', label: 'Assembly / Meeting Cadence', placeholder: 'e.g. Every Friday 6th Period' }
  ],
  events: [
    { key: 'venue', label: 'Venue / Location', placeholder: 'e.g. Central Auditorium / Main Stadium' },
    { key: 'participants', label: 'Estimated Participants / Audience', placeholder: 'e.g. 850 Students & 200 Parents' },
    { key: 'eventType', label: 'Event Classification', placeholder: 'e.g. Gurmat Samagam / Annual Athletics Meet' },
    { key: 'rehearsalDate', label: 'Dress Rehearsal Schedule', placeholder: 'e.g. 24 Nov 2026 10:00 AM' },
    { key: 'approvalRef', label: 'Executive Sanction Reference', placeholder: 'e.g. SGPC-EVT-2026-904' }
  ],
  canteen: [
    { key: 'menu', label: 'Nutrition Menu / Meal Plan', placeholder: 'e.g. Fresh Seasonal Fruit, Dal-Roti, Kheer' },
    { key: 'mealDate', label: 'Service Date', placeholder: 'YYYY-MM-DD' },
    { key: 'foodSafety', label: 'Hygiene & Quality Inspection Audit', placeholder: 'e.g. Passed FSSAI Standards 100%' },
    { key: 'quantity', label: 'Meal Portions Prepared', placeholder: 'e.g. 450 Daily Plates' },
    { key: 'supplier', label: 'Dairy / Grocery Vendor Ref', placeholder: 'e.g. Verka Cooperative Society' }
  ],
  volunteering: [
    { key: 'activity', label: 'Seva / Outreach Initiative', placeholder: 'e.g. Nagar Kirtan Water Seva, Hospital Visit' },
    { key: 'participant', label: 'Student Volunteer Group / Batch', placeholder: 'e.g. NSS Batch Grade 11 & 12' },
    { key: 'hours', label: 'Total Contribution Hours', placeholder: 'e.g. 18' },
    { key: 'location', label: 'Seva Venue / Community Site', placeholder: 'e.g. Sri Darbar Sahib Campus' },
    { key: 'certificateRef', label: 'Merit Citation / Certificate ID', placeholder: 'e.g. SEVA-CERT-2026-112' }
  ],
  scholarships: [
    { key: 'studentId', label: 'Student ID', placeholder: 'e.g. STU-2026-104' },
    { key: 'scheme', label: 'Scholarship Scheme', placeholder: 'e.g. SGPC Ledger Sikligar Sikh Merit Assistance' },
    { key: 'eligibility', label: 'Eligibility Criterion', placeholder: 'e.g. 92% Aggregate + Need-Based' },
    { key: 'awardAmount', label: 'Sanctioned Amount (₹)', placeholder: 'e.g. 25000' },
    { key: 'decision', label: 'Trust Decision / Board Minute', placeholder: 'e.g. Approved in Trust Resolution #14' }
  ],
  discipline: [
    { key: 'studentId', label: 'Student ID', placeholder: 'e.g. STU-2026-218' },
    { key: 'incidentDate', label: 'Date of Observation', placeholder: 'YYYY-MM-DD' },
    { key: 'intervention', label: 'Pastoral / Counseling Steps', placeholder: 'e.g. Remedial mentorship + Mentor follow-up' },
    { key: 'guardianNotified', label: 'Parent / Guardian Consultation', placeholder: 'e.g. In-person meeting completed' },
    { key: 'reviewDate', label: 'Next Scheduled Review Date', placeholder: 'YYYY-MM-DD' }
  ],
  lost_found: [
    { key: 'itemType', label: 'Article Description', placeholder: 'e.g. Casio Scientific Calculator in blue pouch' },
    { key: 'foundAt', label: 'Discovery Location', placeholder: 'e.g. Room 204 near Biology Lab' },
    { key: 'claimant', label: 'Claimant Student / Staff', placeholder: 'e.g. Simranjeet Singh (Grade 9)' },
    { key: 'verification', label: 'Identity Proof Provided', placeholder: 'e.g. ID card matched + Serial verification' },
    { key: 'handoverDate', label: 'Discharge / Handover Date', placeholder: 'YYYY-MM-DD' }
  ],
  alumni: [
    { key: 'graduationYear', label: 'Graduating Class Year', placeholder: 'e.g. Class of 2021' },
    { key: 'contactConsent', label: 'Contact Consent / Verified Mobile', placeholder: 'e.g. Yes (+91 98765-XXXXX)' },
    { key: 'profession', label: 'Current Designation / Organization', placeholder: 'e.g. Civil Engineer, PWD Punjab' },
    { key: 'city', label: 'Current City / Overseas Residency', placeholder: 'e.g. Chandigarh / Toronto' },
    { key: 'event', label: 'Alumni Forum / Homecoming', placeholder: 'e.g. Silver Jubilee Gala 2026' }
  ]
};

export function SchoolProgramsHub({
  embeddedPendingServices = false,
  initialModule,
}: {
  embeddedPendingServices?: boolean;
  initialModule?: string;
} = {}) {
  const { currentUser, currentBranchId, currentUserProfile, currentUserRole, getEntityName } = useData();
  const { toast } = useToast();
  const { isPunjabi } = useLanguage();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const routeGroup = pathname?.match(/^\/dashboard\/school-programs\/([a-z-]+)$/)?.[1];

  const groups: Record<string, { title: string; paTitle: string; subtitle: string; icon: any; gradient: string; badge: string; tabs: Module[] }> = {
    'academic-enrichment': {
      title: 'Academic Enrichment & Laboratory',
      paTitle: 'ਅਕਾਦਮਿਕ ਸੰਪੰਨਤਾ ਅਤੇ ਪ੍ਰਯੋਗਸ਼ਾਲਾਵਾਂ',
      subtitle: 'Manage specialized science laboratories, athletic teams, career guidance counseling, and student clubs with branch-authoritative records.',
      icon: GraduationCap,
      gradient: 'from-violet-950 via-fuchsia-900 to-indigo-950 border-fuchsia-800/40',
      badge: 'Academic Hub',
      tabs: ['laboratory', 'sports', 'career', 'clubs']
    },
    'campus-events': {
      title: 'Campus Life & Event Management',
      paTitle: 'ਕੈਂਪਸ ਪ੍ਰੋਗਰਾਮ ਅਤੇ ਸਮਾਗਮ ਪ੍ਰਬੰਧਨ',
      subtitle: 'Coordinate institutional functions, annual sports meets, Gurmat youth seva drives, and school canteen nutrition standards.',
      icon: CalendarDays,
      gradient: 'from-slate-950 via-indigo-950 to-blue-950 border-indigo-800/40',
      badge: 'Campus Operations',
      tabs: ['events', 'canteen', 'volunteering', 'alumni']
    },
    'student-services': {
      title: 'Student Services & Pastoral Care',
      paTitle: 'ਵਿਦਿਆਰਥੀ ਸੇਵਾਵਾਂ ਅਤੇ ਅਨੁਸ਼ਾਸਨ',
      subtitle: 'Oversee student scholarships, behavioral counseling records, pastoral care interventions, and the lost & found custody vault.',
      icon: Users,
      gradient: 'from-emerald-950 via-teal-900 to-slate-950 border-teal-800/40',
      badge: 'Student Welfare',
      tabs: ['scholarships', 'discipline', 'lost_found']
    },
    'alumni-relations': {
      title: 'Alumni Network & Directory',
      paTitle: 'ਸਾਬਕਾ ਵਿਦਿਆਰਥੀ ਨੈੱਟਵਰਕ',
      subtitle: 'Maintain authoritative institutional alumni directory, professional mentorship rosters, and reunion participation registries.',
      icon: BookOpen,
      gradient: 'from-amber-950 via-orange-950 to-slate-950 border-amber-800/40',
      badge: 'Alumni Relations',
      tabs: ['alumni']
    }
  };

  const group = embeddedPendingServices
    ? {
        title: 'Campus & Student Services (Operational Registers)',
        paTitle: 'ਕੈਂਪਸ ਅਤੇ ਵਿਦਿਆਰਥੀ ਸੇਵਾਵਾਂ',
        subtitle: 'Pending operational registers merged into Academic Management — Laboratories, Sports Fixtures, Career Guidance, Scholarships, Discipline, Lost & Found, Events, Canteen & Seva.',
        icon: GraduationCap,
        gradient: 'from-violet-950 via-fuchsia-900 to-indigo-950 border-fuchsia-800/40',
        badge: 'Academic Services',
        tabs: PENDING_ENRICHMENT_SERVICE_MODULES,
      }
    : routeGroup
      ? groups[routeGroup]
      : undefined;
  const standalone = Boolean(group);

  // Top Tabs: overview, create, register, approvals, reports
  const [activeMainTab, setActiveMainTab] = React.useState<'overview' | 'create' | 'register' | 'approvals' | 'reports'>('overview');
  const [module, setModule] = React.useState<Module>(() =>
    initialModule && modules.some(m => m[0] === initialModule) ? (initialModule as Module) : 'laboratory'
  );

  // Sync module from URL query (?module= or ?service=) or default to first in group
  React.useEffect(() => {
    const requested = searchParams?.get('service') || searchParams?.get('module') || initialModule;
    const allowedTabs = group?.tabs || (modules.map(m => m[0]) as Module[]);
    const target = requested && allowedTabs.includes(requested as Module) ? requested : allowedTabs[0];
    if (target && modules.some(m => m[0] === target)) {
      setModule(target as Module);
    }
  }, [searchParams, routeGroup, initialModule, embeddedPendingServices]);

  const [branchId, setBranchId] = React.useState(String(currentBranchId || currentUserProfile?.branchId || currentUserProfile?.branchCode || (currentUserProfile as any)?.branch || ''));
  
  React.useEffect(() => {
    const resolvedBranch = String(currentBranchId || currentUserProfile?.branchId || currentUserProfile?.branchCode || (currentUserProfile as any)?.branch || (currentUser as any)?.branch || '');
    if (resolvedBranch && resolvedBranch !== branchId) {
      setBranchId(resolvedBranch);
    }
  }, [currentBranchId, currentUserProfile, currentUser, branchId]);
  const [records, setRecords] = React.useState<RecordItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  // Search & Filter
  const [searchQuery, setSearchQuery] = React.useState('');
  const [filterStatus, setFilterStatus] = React.useState<string>('all');
  const [selectedRecordForView, setSelectedRecordForView] = React.useState<RecordItem | null>(null);

  // Approval Dialog & Reason
  const [actionItem, setActionItem] = React.useState<{ item: RecordItem; action: string } | null>(null);
  const [actionReason, setActionReason] = React.useState('');
  const [actionSubmitting, setActionSubmitting] = React.useState(false);

  // Form State
  const [details, setDetails] = React.useState<Record<string, string>>({});
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [category, setCategory] = React.useState('');
  const [owner, setOwner] = React.useState('');
  const [date, setDate] = React.useState(new Date().toISOString().split('T')[0]);

  const canApprove = ['principal', 'branch_head', 'branch_admin', 'admin', 'executive', 'secretary_education', 'assistant_director', 'superadmin', 'developer'].includes(
    String(currentUserRole || '').toLowerCase()
  );
  const central = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office', 'superadmin', 'super-admin', 'developer'].includes(
    String(currentUserRole || '').toLowerCase()
  );

  const token = React.useCallback(async () => {
    if (!currentUser) return null;
    try {
      return await currentUser.getIdToken();
    } catch {
      return null;
    }
  }, [currentUser]);

  const load = React.useCallback(async () => {
    if (!currentUser) return;
    const effectiveBranch = branchId.trim() || String(currentBranchId || currentUserProfile?.branchId || (currentUserProfile as any)?.branch || 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2');
    if (!effectiveBranch) {
      setRecords([]);
      return;
    }
    setLoading(true);
    try {
      const t = await token();
      if (!t) return;
      const params = new URLSearchParams({ module, branchId: effectiveBranch });
      const r = await fetch('/api/school-programs?' + params, {
        headers: { Authorization: 'Bearer ' + t },
        cache: 'no-store'
      });
      const j = await r.json();
      if (!r.ok) {
        console.warn('[SchoolProgramsHub] Failed to fetch records:', j.error);
        setRecords([]);
        return;
      }
      setRecords(j.records || []);
    } catch (e: unknown) {
      console.warn('[SchoolProgramsHub] Fetch error:', (e instanceof Error ? e.message : String(e)));
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [module, branchId, currentBranchId, currentUserProfile, currentUser, token]);

  React.useEffect(() => {
    load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || title.trim().length < 3) {
      toast({ title: 'Title required', description: 'Title must contain at least 3 characters', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const t = await token();
      const r = await fetch('/api/school-programs', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
        body: JSON.stringify({ module, branchId, title, description, category, owner, date, details })
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Failed to save');

      setTitle('');
      setDescription('');
      setCategory('');
      setOwner('');
      setDate(new Date().toISOString().split('T')[0]);
      setDetails({});

      toast({
        title: 'Record Registered Successfully',
        description: `New entry created in ${modules.find(m => m[0] === module)?.[1]}.`
      });
      setActiveMainTab('register');
      await load();
    } catch (e: unknown) {
      toast({ title: 'Save Failed', description: (e instanceof Error ? e.message : String(e)), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }

  async function executeStatusUpdate() {
    if (!actionItem) return;
    if (actionReason.trim().length < 8) {
      toast({
        title: 'Action Reason Required',
        description: 'Provide an audit reason of at least 8 characters before updating status.',
        variant: 'destructive'
      });
      return;
    }
    setActionSubmitting(true);
    try {
      const t = await token();
      const r = await fetch('/api/school-programs', {
        method: 'PATCH',
        headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          module,
          id: actionItem.item.id,
          status: actionItem.action,
          reason: actionReason.trim()
        })
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Failed to update');

      toast({
        title: 'Status Updated',
        description: `Record marked as ${actionItem.action.replace('_', ' ')}.`
      });
      setActionItem(null);
      setActionReason('');
      await load();
    } catch (e: unknown) {
      toast({ title: 'Update Failed', description: (e instanceof Error ? e.message : String(e)), variant: 'destructive' });
    } finally {
      setActionSubmitting(false);
    }
  }

  const selectedDef = modules.find(x => x[0] === module)!;

  // Filtered records
  const filteredRecords = React.useMemo(() => {
    return records.filter(item => {
      const matchesSearch =
        searchQuery.trim() === '' ||
        item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.owner && item.owner.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (item.category && item.category.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesStatus = filterStatus === 'all' || item.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [records, searchQuery, filterStatus]);

  const pendingApprovals = React.useMemo(() => records.filter(r => r.status === 'pending_approval'), [records]);

  const counts = {
    total: records.length,
    pending: pendingApprovals.length,
    inProgress: records.filter(r => r.status === 'in_progress' || r.status === 'open').length,
    completed: records.filter(r => r.status === 'completed' || r.status === 'approved').length
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
      case 'approved':
        return <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-300 font-bold">Approved / Done</Badge>;
      case 'pending_approval':
        return <Badge className="bg-amber-500/10 text-amber-600 border-amber-300 font-bold">Awaiting Sanction</Badge>;
      case 'in_progress':
        return <Badge className="bg-sky-500/10 text-sky-600 border-sky-300 font-bold">In Execution</Badge>;
      case 'rejected':
      case 'cancelled':
        return <Badge className="bg-rose-500/10 text-rose-600 border-rose-300 font-bold">Rejected / Void</Badge>;
      default:
        return <Badge className="bg-slate-100 text-slate-700 font-bold">{status}</Badge>;
    }
  };

  const currentGroup = group || {
    title: 'School Programs & Campus Services',
    paTitle: 'ਸਕੂਲ ਪ੍ਰੋਗਰਾਮ ਅਤੇ ਕੈਂਪਸ ਸੇਵਾਵਾਂ',
    subtitle: 'Institutional services, labs, athletics, guidance, events and community seva hub.',
    icon: GraduationCap,
    gradient: 'from-violet-950 via-fuchsia-900 to-indigo-950 border-fuchsia-800/40',
    badge: 'Campus Services',
    tabs: modules.map(m => m[0]) as Module[]
  };

  const HeaderIcon = currentGroup.icon;

  return (
    <div className={embeddedPendingServices ? 'space-y-5' : 'mx-auto w-full max-w-[1800px] space-y-6 p-4 pb-16 md:p-8'}>
      {/* 1. EXECUTIVE COMMAND HEADER (Skipped in embedded Academic Management tab to avoid duplicate headers) */}
      {!embeddedPendingServices && (
      <div className={`relative overflow-hidden rounded-3xl bg-gradient-to-r ${currentGroup.gradient} p-6 md:p-8 text-white shadow-2xl border`}>
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-fuchsia-300">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white shadow-inner">
                <HeaderIcon className="h-5 w-5" />
              </span>
              <span className="text-xs font-black uppercase tracking-[0.25em]">
                {isPunjabi ? currentGroup.paTitle : currentGroup.title}
              </span>
              <Badge className="bg-white/15 text-white border-white/20 text-[10px] font-black uppercase tracking-wider">
                {currentGroup.badge}
              </Badge>
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight text-white">
              {selectedDef[1]}
            </h1>
            <p className="max-w-3xl text-xs md:text-sm text-slate-300 leading-relaxed">
              {selectedDef[2]} · {isPunjabi ? selectedDef[3] : getEntityName(branchId) || 'Active Campus'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={() => setActiveMainTab('create')}
              className="rounded-2xl bg-white text-slate-900 hover:bg-slate-100 font-black text-xs h-10 px-4 shadow-lg"
            >
              <Plus className="mr-2 h-4 w-4 text-fuchsia-600" /> New {selectedDef[1]} Docket
            </Button>
            <Button
              variant="outline"
              onClick={() => load()}
              className="rounded-2xl border-white/20 bg-white/10 text-white hover:bg-white/20 font-bold text-xs h-10 px-4"
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </Button>
          </div>
        </div>

        {/* Central Branch Filter Selector if authorized */}
        {central && (
          <div className="relative z-10 mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center gap-3 text-xs">
            <span className="font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-fuchsia-300" /> Active Campus / Branch:
            </span>
            <Input
              value={branchId}
              onChange={e => setBranchId(e.target.value)}
              placeholder="Enter Branch Code (e.g. 104, BABA-AJAY)"
              className="h-8 max-w-xs rounded-xl bg-white/10 border-white/20 text-white placeholder:text-slate-400 text-xs font-mono"
            />
            <Button
              size="sm"
              onClick={() => load()}
              className="h-8 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold"
            >
              Filter Campus
            </Button>
          </div>
        )}
      </div>
      )}

      {/* 2. SUB-MODULE CHIPS / SELECTOR */}
      <div className="rounded-2xl bg-slate-100/90 dark:bg-slate-800/90 p-2 border border-slate-200/80 dark:border-slate-700/80 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
          {currentGroup.tabs.map(k => {
            const def = modules.find(m => m[0] === k)!;
            const isSel = module === k;
            return (
              <button
                key={k}
                onClick={() => {
                  setModule(k);
                  setDetails({});
                  if (embeddedPendingServices) {
                    const params = new URLSearchParams(searchParams?.toString() || '');
                    params.set('tab', 'services');
                    params.set('service', k);
                    router.replace(`/dashboard/academics?${params.toString()}`);
                  } else {
                    router.push(`${pathname}?module=${k}`);
                  }
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all shadow-xs ${
                  isSel
                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <Layers className={`h-3.5 w-3.5 ${isSel ? 'text-fuchsia-200' : 'text-slate-400'}`} />
                <span>{def[1]}</span>
                {isSel && (
                  <span className="ml-1 px-1.5 py-0.2 rounded-full bg-white/20 text-[10px]">
                    {counts.total}
                  </span>
                )}
              </button>
            );
          })}
          </div>
          {embeddedPendingServices && (
            <div className="flex items-center gap-2 pr-1">
              <Button
                type="button"
                size="sm"
                onClick={() => setActiveMainTab('create')}
                className="h-8 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold gap-1"
              >
                <Plus className="h-3.5 w-3.5 text-fuchsia-400" /> New {selectedDef[1]}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => load()}
                className="h-8 rounded-xl text-xs font-bold gap-1 bg-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* 3. MAIN WORKFLOW TABS LIST (Matches Academic Command Centre style) */}
      <Tabs value={activeMainTab} onValueChange={(val: any) => setActiveMainTab(val)} className="space-y-6">
        <TabsList className="h-auto w-full min-w-full bg-slate-100/90 dark:bg-slate-800/90 p-2 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 backdrop-blur-md shadow-sm">
          {[
            { value: 'overview', label: 'Operational Overview', icon: BarChart3, color: 'indigo' },
            { value: 'register', label: 'Authorized Register', icon: FileSpreadsheet, color: 'emerald' },
            { value: 'create', label: 'New Docket Entry', icon: Plus, color: 'fuchsia' },
            { value: 'approvals', label: `Sanctions (${counts.pending})`, icon: ShieldCheck, color: 'amber' },
            { value: 'reports', label: 'Audit & Reports', icon: FileText, color: 'blue' }
          ].map(tab => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              className={`flex items-center justify-center gap-1.5 h-11 px-2.5 rounded-xl text-xs font-black transition-all data-[state=active]:shadow-md truncate ${
                tab.color === 'indigo'
                  ? 'data-[state=active]:bg-indigo-600 data-[state=active]:text-white'
                  : tab.color === 'emerald'
                  ? 'data-[state=active]:bg-emerald-600 data-[state=active]:text-white'
                  : tab.color === 'fuchsia'
                  ? 'data-[state=active]:bg-fuchsia-600 data-[state=active]:text-white'
                  : tab.color === 'amber'
                  ? 'data-[state=active]:bg-amber-600 data-[state=active]:text-white'
                  : 'data-[state=active]:bg-blue-600 data-[state=active]:text-white'
              }`}
            >
              <tab.icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        {/* ------------------------------------------------------------- */}
        {/* TAB 1: OPERATIONAL OVERVIEW                                   */}
        {/* ------------------------------------------------------------- */}
        <TabsContent value="overview" className="space-y-6 m-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="rounded-2xl border-slate-200 shadow-xs hover:shadow-md transition-shadow">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Active Dockets</p>
                  <p className="text-3xl font-black text-slate-900 mt-1">{counts.total}</p>
                  <p className="text-xs text-indigo-600 font-semibold mt-1">Logged in {selectedDef[1]}</p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600">
                  <FileText className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-slate-200 shadow-xs hover:shadow-md transition-shadow">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Pending Sanction</p>
                  <p className="text-3xl font-black text-amber-600 mt-1">{counts.pending}</p>
                  <p className="text-xs text-amber-600 font-semibold mt-1">
                    {counts.pending > 0 ? 'Requires authority review' : 'Zero approval backlog'}
                  </p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-amber-50 flex items-center justify-center text-amber-600">
                  <ShieldCheck className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-slate-200 shadow-xs hover:shadow-md transition-shadow">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">In Execution</p>
                  <p className="text-3xl font-black text-sky-600 mt-1">{counts.inProgress}</p>
                  <p className="text-xs text-sky-600 font-semibold mt-1">Active field operations</p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-sky-50 flex items-center justify-center text-sky-600">
                  <Clock className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-slate-200 shadow-xs hover:shadow-md transition-shadow">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Sanctioned & Completed</p>
                  <p className="text-3xl font-black text-emerald-600 mt-1">{counts.completed}</p>
                  <p className="text-xs text-emerald-600 font-semibold mt-1">Verified audit records</p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Quick Actions & Recent Stream */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="rounded-3xl border-slate-200 shadow-sm p-6 col-span-1 lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between border-b pb-3">
                <div>
                  <h3 className="text-base font-black text-slate-900">Recent {selectedDef[1]} Activity</h3>
                  <p className="text-xs text-slate-500">Authoritative audit ledger of logged dockets</p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setActiveMainTab('register')}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-700"
                >
                  View Full Register →
                </Button>
              </div>

              {loading ? (
                <div className="py-12 text-center text-slate-400 text-xs">Loading operational activity…</div>
              ) : records.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  No records logged for {selectedDef[1]} in this campus. Click &quot;New Docket Entry&quot; to begin.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {records.slice(0, 5).map(r => (
                    <div key={r.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{r.title}</p>
                        <p className="text-[11px] text-slate-500">
                          {r.category || 'General'} · In charge: {r.owner || 'N/A'} · {r.date || 'No date'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {getStatusBadge(r.status)}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setSelectedRecordForView(r)}
                          className="h-8 w-8 p-0"
                        >
                          <Eye className="h-4 w-4 text-slate-500" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Quick Helper Panel */}
            <Card className="rounded-3xl border-slate-200 shadow-sm p-6 space-y-4">
              <h3 className="text-base font-black text-slate-900">Program Guidelines</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Records created in this module are cryptographically scoped to branch <strong>{branchId || 'Central'}</strong>. All actions are tracked in the SGPC Ledger institutional audit ledger.
              </p>
              <div className="rounded-2xl bg-indigo-50/80 p-4 space-y-2 border border-indigo-100 text-xs">
                <p className="font-bold text-indigo-950 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-indigo-600" />
                  Dual-Control Sanction Policy
                </p>
                <p className="text-indigo-900/80 text-[11px] leading-relaxed">
                  Entries in sensitive modules like Scholarships, Discipline, and Major Events require branch-head or central directorate sanction before being marked complete.
                </p>
              </div>

              <div className="pt-2">
                <Button
                  onClick={() => setActiveMainTab('create')}
                  className="w-full rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs h-10"
                >
                  <Plus className="mr-2 h-4 w-4" /> Add Record Now
                </Button>
              </div>
            </Card>
          </div>
        </TabsContent>

        {/* ------------------------------------------------------------- */}
        {/* TAB 2: AUTHORIZED REGISTER                                    */}
        {/* ------------------------------------------------------------- */}
        <TabsContent value="register" className="space-y-6 m-0">
          <Card className="rounded-3xl border-slate-200 shadow-sm">
            <CardHeader className="p-6 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                  {selectedDef[1]} Master Register
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Comprehensive audit ledger for {selectedDef[1]} records. Filter, verify details, and track sanctions.
                </CardDescription>
              </div>

              {/* Filter & Search Bar */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative w-64">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Search by title, owner, or topic…"
                    className="h-9 pl-8 rounded-xl text-xs bg-slate-50 border-slate-200"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <Select value={filterStatus} onValueChange={setFilterStatus}>
                  <SelectTrigger className="h-9 w-40 rounded-xl text-xs bg-slate-50 border-slate-200">
                    <SelectValue placeholder="All Status" />
                  </SelectTrigger>
                  <SelectContent className="text-xs rounded-xl">
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="pending_approval">Awaiting Sanction</SelectItem>
                    <SelectItem value="in_progress">In Execution</SelectItem>
                    <SelectItem value="completed">Completed / Approved</SelectItem>
                    <SelectItem value="rejected">Rejected / Cancelled</SelectItem>
                  </SelectContent>
                </Select>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => window.print()}
                  className="h-9 rounded-xl text-xs font-bold gap-1.5"
                >
                  <Printer className="h-3.5 w-3.5 text-slate-600" /> Print
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {loading ? (
                <div className="py-20 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
                  <RefreshCw className="h-6 w-6 animate-spin text-indigo-600" />
                  Loading {selectedDef[1]} entries…
                </div>
              ) : filteredRecords.length === 0 ? (
                <div className="py-20 text-center text-slate-400 text-xs">
                  No matching records found. Clear filters or add a new entry.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                        <th className="py-3 px-4">Title & Description</th>
                        <th className="py-3 px-4">Activity Category</th>
                        <th className="py-3 px-4">In Charge</th>
                        <th className="py-3 px-4">Scheduled Date</th>
                        <th className="py-3 px-4">Specific Attributes</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {filteredRecords.map(item => (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 max-w-xs">
                            <p className="font-bold text-slate-900">{item.title}</p>
                            {item.description && (
                              <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{item.description}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[10px] font-semibold">
                              {item.category || 'General'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{item.owner || '—'}</td>
                          <td className="py-3 px-4 text-slate-600 whitespace-nowrap font-mono text-[11px]">
                            {item.date || '—'}
                          </td>
                          <td className="py-3 px-4 max-w-sm">
                            {item.details && Object.keys(item.details).length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {Object.entries(item.details)
                                  .slice(0, 2)
                                  .map(([k, v]) => (
                                    <span
                                      key={k}
                                      className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700"
                                    >
                                      <strong>{fields[module].find(f => f.key === k)?.label || k}:</strong> {v}
                                    </span>
                                  ))}
                                {Object.keys(item.details).length > 2 && (
                                  <span className="text-[10px] text-indigo-600 font-bold self-center">
                                    +{Object.keys(item.details).length - 2} more
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">{getStatusBadge(item.status)}</td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setSelectedRecordForView(item)}
                                className="h-7 px-2 text-[10px] font-bold rounded-lg"
                              >
                                View
                              </Button>
                              {!['completed', 'cancelled', 'rejected'].includes(item.status) && (
                                <>
                                  {item.status === 'pending_approval' ? (
                                    canApprove && (
                                      <Button
                                        size="sm"
                                        onClick={() => setActionItem({ item, action: 'approved' })}
                                        className="h-7 px-2 text-[10px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                                      >
                                        Approve
                                      </Button>
                                    )
                                  ) : (
                                    <Button
                                      size="sm"
                                      onClick={() => setActionItem({ item, action: 'completed' })}
                                      className="h-7 px-2 text-[10px] font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white"
                                    >
                                      Mark Done
                                    </Button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ------------------------------------------------------------- */}
        {/* TAB 3: NEW DOCKET ENTRY                                       */}
        {/* ------------------------------------------------------------- */}
        <TabsContent value="create" className="space-y-6 m-0">
          <Card className="rounded-3xl border-slate-200 shadow-sm max-w-4xl mx-auto">
            <CardHeader className="p-6 border-b border-slate-100">
              <CardTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
                <Plus className="h-5 w-5 text-fuchsia-600" />
                Create New {selectedDef[1]} Docket
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Register a new institutional record for {selectedDef[1]} under Campus {getEntityName(branchId) || branchId}.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-6">
              <form onSubmit={create} className="space-y-5">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5 md:col-span-2">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Docket Title <span className="text-rose-500">*</span>
                    </label>
                    <Input
                      required
                      minLength={3}
                      maxLength={160}
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      placeholder="e.g. Annual Physics Practical Examination 2026 / Zonal Football Tournament"
                      className="rounded-xl h-10 text-xs font-medium"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Activity Category</label>
                    <Input
                      value={category}
                      onChange={e => setCategory(e.target.value)}
                      placeholder="e.g. Senior Wing / Inter-School / CBSE Practical"
                      className="rounded-xl h-10 text-xs font-medium"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Faculty / Coordinator</label>
                    <Input
                      value={owner}
                      onChange={e => setOwner(e.target.value)}
                      placeholder="Name of teacher or officer in charge"
                      className="rounded-xl h-10 text-xs font-medium"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Execution Date</label>
                    <Input
                      type="date"
                      value={date}
                      onChange={e => setDate(e.target.value)}
                      className="rounded-xl h-10 text-xs font-medium"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Campus Authority Scope</label>
                    <Input
                      disabled
                      value={getEntityName(branchId) || branchId || 'Active Campus'}
                      className="rounded-xl h-10 text-xs bg-slate-50 font-bold text-slate-600"
                    />
                  </div>
                </div>

                {/* Specific Module Attribute Fields */}
                <div className="border-t border-slate-100 pt-5 space-y-4">
                  <h4 className="text-xs font-black uppercase tracking-wider text-fuchsia-700 flex items-center gap-1.5">
                    <SlidersHorizontal className="h-4 w-4" />
                    Specialized {selectedDef[1]} Attributes
                  </h4>
                  <div className="grid gap-4 md:grid-cols-2">
                    {fields[module].map(f => (
                      <div key={f.key} className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-700">{f.label}</label>
                        <Input
                          maxLength={300}
                          value={details[f.key] || ''}
                          onChange={e => setDetails(prev => ({ ...prev, [f.key]: e.target.value }))}
                          placeholder={f.placeholder || f.label}
                          className="rounded-xl h-10 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Remarks, Log & Minutes</label>
                  <Textarea
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder="Enter complete observation notes, instructions, resolutions or meeting minutes…"
                    maxLength={2000}
                    rows={4}
                    className="rounded-xl text-xs"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setActiveMainTab('register')}
                    className="rounded-xl text-xs h-10 px-4 font-bold"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={saving || !branchId}
                    className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-10 px-6 font-black shadow-md"
                  >
                    {saving ? 'Registering Docket…' : 'Register & Commit Docket'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ------------------------------------------------------------- */}
        {/* TAB 4: APPROVALS & SANCTIONS                                  */}
        {/* ------------------------------------------------------------- */}
        <TabsContent value="approvals" className="space-y-6 m-0">
          <Card className="rounded-3xl border-slate-200 shadow-sm">
            <CardHeader className="p-6 border-b border-slate-100">
              <CardTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-amber-600" />
                Sanctions & Approval Bench
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Authoritative dual-control workflow for {selectedDef[1]}. Verify pending submissions before approving.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-6">
              {pendingApprovals.length === 0 ? (
                <div className="py-16 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
                  <CheckCircle2 className="h-8 w-8 text-emerald-500 opacity-60" />
                  <p className="font-bold text-slate-700">No Pending Approvals</p>
                  <p className="text-slate-400">All submissions in {selectedDef[1]} have been reviewed and sanctioned.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingApprovals.map(item => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-amber-200/80 bg-amber-50/30 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-black text-slate-900">{item.title}</h4>
                          <Badge className="bg-amber-500/10 text-amber-700 border-amber-300 font-bold text-[10px]">
                            Awaiting Sanction
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-600">
                          Category: <strong>{item.category || 'General'}</strong> · Coordinated by: <strong>{item.owner || 'N/A'}</strong> · Date: {item.date || 'N/A'}
                        </p>
                        {item.description && (
                          <p className="text-xs text-slate-500 mt-1 max-w-2xl">{item.description}</p>
                        )}
                        {item.details && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {Object.entries(item.details).map(([k, v]) => (
                              <span
                                key={k}
                                className="inline-flex items-center px-2 py-0.5 rounded-md bg-white border border-amber-200 text-[10px] text-slate-700"
                              >
                                <strong>{fields[module].find(f => f.key === k)?.label || k}:</strong> {v}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedRecordForView(item)}
                          className="rounded-xl text-xs font-bold h-9"
                        >
                          Inspect Docket
                        </Button>
                        {canApprove && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setActionItem({ item, action: 'rejected' })}
                              className="rounded-xl text-xs font-bold h-9 border-rose-300 text-rose-700 hover:bg-rose-50"
                            >
                              Reject
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => setActionItem({ item, action: 'approved' })}
                              className="rounded-xl text-xs font-black h-9 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                            >
                              Approve & Sanction
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ------------------------------------------------------------- */}
        {/* TAB 5: AUDIT & REPORTS                                        */}
        {/* ------------------------------------------------------------- */}
        <TabsContent value="reports" className="space-y-6 m-0">
          <Card className="rounded-3xl border-slate-200 shadow-sm p-6 space-y-6">
            <div className="flex items-center justify-between border-b pb-4">
              <div>
                <h3 className="text-lg font-black text-slate-900">{selectedDef[1]} Program Performance Dossier</h3>
                <p className="text-xs text-slate-500">
                  Audit compliance report for campus {getEntityName(branchId) || branchId}.
                </p>
              </div>
              <Button onClick={() => window.print()} className="rounded-2xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white h-10 px-4">
                <Printer className="mr-2 h-4 w-4" /> Print Authoritative Statement
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl border p-4 bg-slate-50/50 space-y-1">
                <p className="text-[11px] font-bold text-slate-500 uppercase">Total Activity Volume</p>
                <p className="text-2xl font-black text-slate-900">{counts.total} Dockets</p>
                <p className="text-[11px] text-slate-400">Institutional record book</p>
              </div>
              <div className="rounded-2xl border p-4 bg-slate-50/50 space-y-1">
                <p className="text-[11px] font-bold text-slate-500 uppercase">Sanction Clearance Rate</p>
                <p className="text-2xl font-black text-emerald-600">
                  {counts.total > 0 ? Math.round((counts.completed / counts.total) * 100) : 100}%
                </p>
                <p className="text-[11px] text-slate-400">Completed vs Logged</p>
              </div>
              <div className="rounded-2xl border p-4 bg-slate-50/50 space-y-1">
                <p className="text-[11px] font-bold text-slate-500 uppercase">Pending Governance Backlog</p>
                <p className="text-2xl font-black text-amber-600">{counts.pending}</p>
                <p className="text-[11px] text-slate-400">Awaiting directorate approval</p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 p-5 space-y-3">
              <h4 className="text-sm font-black text-slate-900">Official Directorate Seal & Attestation</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                This document certifies that the extracurricular, laboratory, sports and campus services logs for {selectedDef[1]} conform to SGPC Ledger institutional governance standards and CBSE/PSEB educational directives.
              </p>
              <div className="pt-6 grid grid-cols-2 gap-8 text-center text-xs text-slate-600 border-t border-dashed mt-4">
                <div>
                  <div className="h-10"></div>
                  <p className="font-bold text-slate-900">Principal / Branch Head</p>
                  <p className="text-[10px] text-slate-400">Signature & Institutional Stamp</p>
                </div>
                <div>
                  <div className="h-10"></div>
                  <p className="font-bold text-slate-900">Directorate of Education, SGPC Ledger</p>
                  <p className="text-[10px] text-slate-400">Internal Audit Verification</p>
                </div>
              </div>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ------------------------------------------------------------- */}
      {/* DIALOG: VIEW DOCKET DETAILS                                   */}
      {/* ------------------------------------------------------------- */}
      <Dialog open={Boolean(selectedRecordForView)} onOpenChange={open => !open && setSelectedRecordForView(null)}>
        <DialogContent className="max-w-2xl rounded-3xl p-6">
          <DialogHeader className="border-b pb-3">
            <div className="flex items-center justify-between gap-3">
              <DialogTitle className="text-base font-black text-slate-900">
                {selectedRecordForView?.title}
              </DialogTitle>
              {selectedRecordForView && getStatusBadge(selectedRecordForView.status)}
            </div>
            <DialogDescription className="text-xs text-slate-500">
              Module: {selectedDef[1]} · Docket Ref: {selectedRecordForView?.id}
            </DialogDescription>
          </DialogHeader>

          {selectedRecordForView && (
            <div className="space-y-4 py-2 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-2xl border">
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">Activity Category</p>
                  <p className="font-bold text-slate-800 mt-0.5">{selectedRecordForView.category || '—'}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">Faculty / In Charge</p>
                  <p className="font-bold text-slate-800 mt-0.5">{selectedRecordForView.owner || '—'}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">Scheduled Date</p>
                  <p className="font-bold text-slate-800 mt-0.5">{selectedRecordForView.date || '—'}</p>
                </div>
              </div>

              {selectedRecordForView.details && Object.keys(selectedRecordForView.details).length > 0 && (
                <div className="space-y-2">
                  <p className="font-bold text-slate-900 text-xs">Specialized Parameters</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {Object.entries(selectedRecordForView.details).map(([k, v]) => (
                      <div key={k} className="p-2.5 rounded-xl border border-slate-100 bg-white">
                        <p className="text-[10px] font-bold text-slate-400">
                          {fields[module].find(f => f.key === k)?.label || k}
                        </p>
                        <p className="font-semibold text-slate-800 mt-0.5">{v}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedRecordForView.description && (
                <div className="space-y-1">
                  <p className="font-bold text-slate-900 text-xs">Minutes & Narrative Notes</p>
                  <p className="text-slate-600 p-3 rounded-xl bg-slate-50 leading-relaxed">
                    {selectedRecordForView.description}
                  </p>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="border-t pt-3 flex justify-end">
            <Button
              onClick={() => setSelectedRecordForView(null)}
              className="rounded-xl text-xs h-9 px-5 font-bold"
            >
              Close Docket
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------- */}
      {/* DIALOG: ACTION / REASON CONFIRMATION                         */}
      {/* ------------------------------------------------------------- */}
      <Dialog open={Boolean(actionItem)} onOpenChange={open => !open && setActionItem(null)}>
        <DialogContent className="max-w-md rounded-3xl p-6 space-y-4">
          <DialogHeader>
            <DialogTitle className="text-base font-black text-slate-900 capitalize">
              Confirm Status: {actionItem?.action.replace('_', ' ')}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Provide an audit remark for updating &quot;{actionItem?.item.title}&quot;.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 text-xs">
            <label className="font-bold text-slate-700">Audit Justification / Remarks (Minimum 8 characters)</label>
            <Textarea
              value={actionReason}
              onChange={e => setActionReason(e.target.value)}
              placeholder="Enter official sanction remark or reason for state transition…"
              rows={3}
              className="rounded-xl text-xs"
            />
          </div>

          <DialogFooter className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setActionItem(null)}
              className="rounded-xl text-xs h-9 px-4 font-bold"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={actionSubmitting || actionReason.trim().length < 8}
              onClick={executeStatusUpdate}
              className="rounded-xl text-xs h-9 px-5 font-black bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {actionSubmitting ? 'Submitting…' : 'Confirm Action'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
