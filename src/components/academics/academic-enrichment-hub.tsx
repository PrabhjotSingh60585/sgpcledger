'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useFirestore } from '@/firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, serverTimestamp, query, where, orderBy } from 'firebase/firestore';
import {
  Trophy, Star, BookOpen, FlaskConical, Music, Palette, Globe, Dumbbell,
  Plus, Search, Edit, Trash2, Users, Calendar, MapPin, ChevronRight,
  Sparkles, Target, Award, Filter, RefreshCw, GraduationCap, Layers,
  CheckCircle2, Clock, Lightbulb, Mic, Code2, Heart,
} from 'lucide-react';

// ─── Types ──────────────────────────────────────────────────────────────────

type EnrichmentCategory =
  | 'Academic Clubs'
  | 'Science & Technology'
  | 'Arts & Culture'
  | 'Sports & Physical'
  | 'Olympiad & Competition'
  | 'Life Skills'
  | 'Community Service'
  | 'Digital & Coding';

type EnrichmentStatus = 'Active' | 'Upcoming' | 'Completed' | 'Suspended';

interface EnrichmentProgram {
  id: string;
  title: string;
  titlePunjabi?: string;
  category: EnrichmentCategory;
  description: string;
  coordinator: string;
  branchId?: string;
  targetClasses: string[];
  enrolledCount: number;
  maxCapacity: number;
  schedule: string;
  venue: string;
  startDate: string;
  endDate?: string;
  status: EnrichmentStatus;
  achievementsCount: number;
  tags: string[];
  createdAt?: any;
}

interface EnrichmentAchievement {
  id: string;
  programId: string;
  programTitle: string;
  studentName: string;
  branchId?: string;
  achievement: string;
  level: 'School' | 'District' | 'State' | 'National' | 'International';
  date: string;
  position?: string;
  createdAt?: any;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const CATEGORY_CONFIG: Record<EnrichmentCategory, { icon: React.ComponentType<any>; color: string; bg: string; border: string }> = {
  'Academic Clubs':        { icon: BookOpen,    color: 'text-indigo-600',  bg: 'bg-indigo-50',   border: 'border-indigo-200' },
  'Science & Technology':  { icon: FlaskConical, color: 'text-cyan-600',   bg: 'bg-cyan-50',     border: 'border-cyan-200' },
  'Arts & Culture':        { icon: Palette,      color: 'text-fuchsia-600', bg: 'bg-fuchsia-50',  border: 'border-fuchsia-200' },
  'Sports & Physical':     { icon: Dumbbell,     color: 'text-orange-600',  bg: 'bg-orange-50',   border: 'border-orange-200' },
  'Olympiad & Competition':{ icon: Trophy,        color: 'text-amber-600',   bg: 'bg-amber-50',    border: 'border-amber-200' },
  'Life Skills':           { icon: Lightbulb,    color: 'text-emerald-600', bg: 'bg-emerald-50',  border: 'border-emerald-200' },
  'Community Service':     { icon: Heart,        color: 'text-rose-600',    bg: 'bg-rose-50',     border: 'border-rose-200' },
  'Digital & Coding':      { icon: Code2,        color: 'text-blue-600',    bg: 'bg-blue-50',     border: 'border-blue-200' },
};

const STATUS_CONFIG: Record<EnrichmentStatus, { label: string; className: string }> = {
  Active:    { label: 'Active',    className: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  Upcoming:  { label: 'Upcoming',  className: 'bg-blue-100 text-blue-800 border-blue-200' },
  Completed: { label: 'Completed', className: 'bg-slate-100 text-slate-700 border-slate-200' },
  Suspended: { label: 'Suspended', className: 'bg-rose-100 text-rose-800 border-rose-200' },
};

const LEVEL_CONFIG: Record<string, string> = {
  School:        'bg-slate-100 text-slate-700',
  District:      'bg-blue-100 text-blue-700',
  State:         'bg-violet-100 text-violet-700',
  National:      'bg-amber-100 text-amber-800',
  International: 'bg-emerald-100 text-emerald-800',
};

const SAMPLE_PROGRAMS: EnrichmentProgram[] = [
  {
    id: 'ep1', title: 'Science Olympiad Club', titlePunjabi: 'ਵਿਗਿਆਨ ਓਲੰਪੀਆਡ ਕਲੱਬ',
    category: 'Olympiad & Competition', description: 'Prepares students for NSEP, NSEC, NSEA and state-level science olympiads with weekly mock tests and lab practicals.',
    coordinator: 'Dr. Sukhbir Singh', branchId: '', targetClasses: ['9', '10', '11', '12'],
    enrolledCount: 34, maxCapacity: 40, schedule: 'Mon & Wed, 3:00–4:30 PM',
    venue: 'Physics Lab', startDate: '2026-07-15', status: 'Active',
    achievementsCount: 7, tags: ['NSEP', 'Physics', 'Chemistry', 'Biology'],
    createdAt: null,
  },
  {
    id: 'ep2', title: 'Gurmat Sangeet Academy', titlePunjabi: 'ਗੁਰਮਤਿ ਸੰਗੀਤ ਅਕਾਡਮੀ',
    category: 'Arts & Culture', description: 'Classical Sikh devotional music instruction — Raag-based kirtan, tabla, and harmonium for all interested students.',
    coordinator: 'Bhai Harjinder Singh', branchId: '', targetClasses: ['6', '7', '8', '9', '10', '11', '12'],
    enrolledCount: 28, maxCapacity: 35, schedule: 'Tue & Thu, 2:30–4:00 PM',
    venue: 'Music Room', startDate: '2026-07-01', status: 'Active',
    achievementsCount: 12, tags: ['Kirtan', 'Tabla', 'Classical', 'Punjabi Heritage'],
    createdAt: null,
  },
  {
    id: 'ep3', title: 'Digital Literacy & Coding Lab', titlePunjabi: 'ਡਿਜੀਟਲ ਸਾਖਰਤਾ ਲੈਬ',
    category: 'Digital & Coding', description: 'Hands-on Python programming, web development basics, and digital citizenship for the modern era.',
    coordinator: 'Mrs. Manpreet Kaur', branchId: '', targetClasses: ['8', '9', '10'],
    enrolledCount: 22, maxCapacity: 30, schedule: 'Fri, 3:00–5:00 PM',
    venue: 'Computer Lab', startDate: '2026-08-01', status: 'Active',
    achievementsCount: 3, tags: ['Python', 'Web Dev', 'AI Basics'],
    createdAt: null,
  },
];

const SAMPLE_ACHIEVEMENTS: EnrichmentAchievement[] = [
  {
    id: 'ea1', programId: 'ep1', programTitle: 'Science Olympiad Club',
    studentName: 'Gurpreet Singh', achievement: '1st Place — District Science Olympiad (Physics)', level: 'District',
    date: '2026-10-15', position: 'Gold Medal', createdAt: null,
  },
  {
    id: 'ea2', programId: 'ep2', programTitle: 'Gurmat Sangeet Academy',
    studentName: 'Harmanpreet Kaur', achievement: 'State Level Gurmat Sangeet Competition — 2nd Place', level: 'State',
    date: '2026-11-01', position: 'Silver', createdAt: null,
  },
  {
    id: 'ea3', programId: 'ep1', programTitle: 'Science Olympiad Club',
    studentName: 'Prabh Deep Singh', achievement: 'National Science Olympiad Qualifier', level: 'National',
    date: '2026-10-30', position: 'Qualified', createdAt: null,
  },
];

// ─── Program Form ─────────────────────────────────────────────────────────────

function ProgramFormDialog({
  open, onClose, program, onSaved,
}: {
  open: boolean;
  onClose: () => void;
  program?: EnrichmentProgram | null;
  onSaved: (p: Partial<EnrichmentProgram>) => void;
}) {
  const [form, setForm] = React.useState<Partial<EnrichmentProgram>>(
    program || {
      title: '', category: 'Academic Clubs', description: '', coordinator: '',
      targetClasses: [], enrolledCount: 0, maxCapacity: 30,
      schedule: '', venue: '', startDate: '', status: 'Active',
      achievementsCount: 0, tags: [],
    }
  );
  React.useEffect(() => {
    setForm(program || {
      title: '', category: 'Academic Clubs', description: '', coordinator: '',
      targetClasses: [], enrolledCount: 0, maxCapacity: 30,
      schedule: '', venue: '', startDate: '', status: 'Active',
      achievementsCount: 0, tags: [],
    });
  }, [program, open]);
  const f = (k: keyof EnrichmentProgram, v: any) => setForm(p => ({ ...p, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-black text-lg">{program ? 'Edit Program' : 'Add Enrichment Program'}</DialogTitle>
          <DialogDescription>Fill in the details to register an academic enrichment activity.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Program Title *</Label>
              <Input value={form.title || ''} onChange={e => f('title', e.target.value)} placeholder="e.g. Science Olympiad Club" className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Title (Punjabi)</Label>
              <Input value={form.titlePunjabi || ''} onChange={e => f('titlePunjabi', e.target.value)} placeholder="ਪੰਜਾਬੀ ਨਾਮ" className="rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Category *</Label>
              <Select value={form.category || 'Academic Clubs'} onValueChange={v => f('category', v)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.keys(CATEGORY_CONFIG).map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Status</Label>
              <Select value={form.status || 'Active'} onValueChange={v => f('status', v as EnrichmentStatus)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(['Active', 'Upcoming', 'Completed', 'Suspended'] as EnrichmentStatus[]).map(s => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Description</Label>
            <Textarea value={form.description || ''} onChange={e => f('description', e.target.value)} rows={3} className="rounded-xl resize-none" placeholder="Describe the program goals and activities..." />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Coordinator</Label>
              <Input value={form.coordinator || ''} onChange={e => f('coordinator', e.target.value)} placeholder="Teacher name" className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Venue</Label>
              <Input value={form.venue || ''} onChange={e => f('venue', e.target.value)} placeholder="e.g. Physics Lab" className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Max Capacity</Label>
              <Input type="number" min={1} value={form.maxCapacity || 30} onChange={e => f('maxCapacity', Number(e.target.value))} className="rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Schedule</Label>
              <Input value={form.schedule || ''} onChange={e => f('schedule', e.target.value)} placeholder="e.g. Mon & Wed, 3:00–4:30 PM" className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Start Date</Label>
              <Input type="date" value={form.startDate || ''} onChange={e => f('startDate', e.target.value)} className="rounded-xl" />
            </div>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} className="rounded-xl">Cancel</Button>
          <Button onClick={() => onSaved(form)} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold">
            {program ? 'Save Changes' : 'Add Program'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function AcademicEnrichmentHub() {
  const { currentUserRole, currentBranchId } = useData();
  const db = useFirestore();
  const { toast } = useToast();

  const [programs, setPrograms] = React.useState<EnrichmentProgram[]>(SAMPLE_PROGRAMS);
  const [achievements, setAchievements] = React.useState<EnrichmentAchievement[]>(SAMPLE_ACHIEVEMENTS);
  const [loading, setLoading] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('All');
  const [statusFilter, setStatusFilter] = React.useState<string>('All');
  const [activeView, setActiveView] = React.useState<'programs' | 'achievements'>('programs');
  const [formOpen, setFormOpen] = React.useState(false);
  const [editProgram, setEditProgram] = React.useState<EnrichmentProgram | null>(null);

  const isAdmin = ['superadmin', 'admin', 'executive'].includes(currentUserRole);

  // Load from Firestore
  React.useEffect(() => {
    if (!db) return;
    setLoading(true);
    const q = query(collection(db, 'academic_enrichment'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, snap => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() } as EnrichmentProgram));
      if (data.length > 0) setPrograms(data);
      setLoading(false);
    }, () => setLoading(false));
    return () => unsub();
  }, [db]);

  React.useEffect(() => {
    if (!db) return;
    const q = query(collection(db, 'enrichment_achievements'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, snap => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() } as EnrichmentAchievement));
      if (data.length > 0) setAchievements(data);
    });
    return () => unsub();
  }, [db]);

  const handleSaveProgram = async (form: Partial<EnrichmentProgram>) => {
    if (!form.title) return toast({ title: 'Title required', variant: 'destructive' });
    try {
      if (editProgram) {
        if (db && !editProgram.id.startsWith('ep')) {
          await updateDoc(doc(db, 'academic_enrichment', editProgram.id), { ...form, updatedAt: serverTimestamp() });
        } else {
          setPrograms(prev => prev.map(p => p.id === editProgram.id ? { ...p, ...form } as EnrichmentProgram : p));
        }
        toast({ title: 'Program updated successfully' });
      } else {
        const newProg: EnrichmentProgram = { ...form, id: `ep_${Date.now()}`, achievementsCount: 0, enrolledCount: 0 } as EnrichmentProgram;
        if (db) {
          await addDoc(collection(db, 'academic_enrichment'), { ...form, createdAt: serverTimestamp(), branchId: currentBranchId || '' });
        } else {
          setPrograms(prev => [newProg, ...prev]);
        }
        toast({ title: 'Program added successfully' });
      }
    } catch {
      toast({ title: 'Error saving program', variant: 'destructive' });
    }
    setFormOpen(false);
    setEditProgram(null);
  };

  const handleDelete = async (p: EnrichmentProgram) => {
    if (!confirm(`Delete "${p.title}"?`)) return;
    if (db && !p.id.startsWith('ep')) {
      await deleteDoc(doc(db, 'academic_enrichment', p.id));
    } else {
      setPrograms(prev => prev.filter(x => x.id !== p.id));
    }
    toast({ title: 'Program removed' });
  };

  // Filtered
  const filtered = React.useMemo(() => programs.filter(p => {
    const matchSearch = !search || p.title.toLowerCase().includes(search.toLowerCase()) || p.coordinator.toLowerCase().includes(search.toLowerCase());
    const matchCat = categoryFilter === 'All' || p.category === categoryFilter;
    const matchStatus = statusFilter === 'All' || p.status === statusFilter;
    return matchSearch && matchCat && matchStatus;
  }), [programs, search, categoryFilter, statusFilter]);

  // Stats
  const totalEnrolled = programs.reduce((s, p) => s + (p.enrolledCount || 0), 0);
  const activePrograms = programs.filter(p => p.status === 'Active').length;
  const totalAchievements = achievements.length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-violet-900 to-fuchsia-900 p-6 md:p-8 text-white shadow-2xl border border-indigo-800/40">
        <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(circle at 20% 50%, white 1px, transparent 1px), radial-gradient(circle at 80% 20%, white 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-indigo-300">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
                <Sparkles className="h-5 w-5" />
              </span>
              <span className="text-xs font-black uppercase tracking-[0.25em]">Academic Enrichment Centre</span>
              <Badge className="bg-indigo-500/20 text-indigo-200 border-indigo-400/30 text-[10px] font-black uppercase">ਸਮਰਿੱਧੀ ਕੇਂਦਰ</Badge>
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">Beyond the Classroom</h1>
            <p className="max-w-2xl text-xs md:text-sm text-indigo-200 leading-relaxed">
              Clubs, olympiads, arts, sports, and life-skills programs that ignite student potential across all SGPC Ledger institutions.
            </p>
          </div>
          <div className="flex flex-wrap gap-4">
            {[
              { label: 'Active Programs', value: activePrograms, icon: Trophy, color: 'text-amber-300' },
              { label: 'Total Enrolled', value: totalEnrolled, icon: Users, color: 'text-emerald-300' },
              { label: 'Achievements', value: totalAchievements, icon: Award, color: 'text-fuchsia-300' },
            ].map(s => (
              <div key={s.label} className="flex items-center gap-3 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/10 px-4 py-3 min-w-[110px]">
                <s.icon className={`h-6 w-6 ${s.color} shrink-0`} />
                <div>
                  <p className="text-xl font-black text-white">{s.value}</p>
                  <p className="text-[10px] font-semibold text-white/60 uppercase tracking-wide">{s.label}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* View Toggle + Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          {(['programs', 'achievements'] as const).map(v => (
            <button
              key={v}
              onClick={() => setActiveView(v)}
              className={`px-4 py-2 text-xs font-black rounded-xl transition-all capitalize ${activeView === v ? 'bg-white dark:bg-slate-700 shadow-sm text-indigo-700 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
            >
              {v === 'programs' ? '📋 Programs' : '🏆 Achievements'}
            </button>
          ))}
        </div>
        {isAdmin && activeView === 'programs' && (
          <Button onClick={() => { setEditProgram(null); setFormOpen(true); }} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs h-9 px-4">
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Program
          </Button>
        )}
      </div>

      {activeView === 'programs' && (
        <>
          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search programs or coordinators..." className="pl-9 rounded-xl" />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="rounded-xl w-full sm:w-48"><Filter className="mr-2 h-4 w-4" /><SelectValue placeholder="Category" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Categories</SelectItem>
                {Object.keys(CATEGORY_CONFIG).map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="rounded-xl w-full sm:w-40"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Status</SelectItem>
                {(['Active', 'Upcoming', 'Completed', 'Suspended'] as EnrichmentStatus[]).map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* Category Quick Filters */}
          <div className="flex flex-wrap gap-2">
            {Object.entries(CATEGORY_CONFIG).map(([cat, cfg]) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(categoryFilter === cat ? 'All' : cat)}
                className={`flex items-center gap-1.5 text-[11px] font-black px-3 py-1.5 rounded-full border transition-all ${categoryFilter === cat ? `${cfg.bg} ${cfg.color} ${cfg.border} shadow-sm` : 'bg-slate-50 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'}`}
              >
                <cfg.icon className="h-3 w-3" />{cat}
              </button>
            ))}
          </div>

          {/* Programs Grid */}
          {loading ? (
            <div className="text-center py-16 text-slate-400 text-sm">Loading programs…</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 space-y-3">
              <Sparkles className="h-12 w-12 text-slate-200 mx-auto" />
              <p className="text-slate-500 font-semibold">No programs found</p>
              {isAdmin && <Button onClick={() => { setEditProgram(null); setFormOpen(true); }} className="rounded-xl" size="sm"><Plus className="mr-1 h-3 w-3" />Add First Program</Button>}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filtered.map(prog => {
                const cfg = CATEGORY_CONFIG[prog.category] || CATEGORY_CONFIG['Academic Clubs'];
                const sCfg = STATUS_CONFIG[prog.status] || STATUS_CONFIG['Active'];
                const fillPct = prog.maxCapacity > 0 ? Math.min(100, Math.round((prog.enrolledCount / prog.maxCapacity) * 100)) : 0;
                const Icon = cfg.icon;
                return (
                  <Card key={prog.id} className={`rounded-3xl border-2 ${cfg.border} shadow-sm hover:shadow-md transition-all group overflow-hidden`}>
                    <CardHeader className={`${cfg.bg} pb-3 pt-5 px-5`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className={`flex h-10 w-10 items-center justify-center rounded-2xl bg-white shadow-sm ${cfg.color}`}>
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="flex gap-1.5 items-center">
                          <Badge className={`text-[10px] font-black uppercase border ${sCfg.className}`}>{sCfg.label}</Badge>
                          {isAdmin && (
                            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button onClick={() => { setEditProgram(prog); setFormOpen(true); }} className="p-1 rounded-lg hover:bg-white/50 text-slate-500 hover:text-slate-800">
                                <Edit className="h-3.5 w-3.5" />
                              </button>
                              <button onClick={() => handleDelete(prog)} className="p-1 rounded-lg hover:bg-white/50 text-rose-400 hover:text-rose-600">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="mt-3">
                        <CardTitle className="text-sm font-black text-slate-900 leading-tight">{prog.title}</CardTitle>
                        {prog.titlePunjabi && <p className={`text-[11px] font-semibold mt-0.5 ${cfg.color}`}>{prog.titlePunjabi}</p>}
                        <Badge variant="outline" className={`mt-1.5 text-[10px] font-bold ${cfg.color} ${cfg.border} ${cfg.bg}`}>{prog.category}</Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="p-5 space-y-4">
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">{prog.description}</p>

                      <div className="space-y-2 text-xs">
                        <div className="flex items-center gap-2 text-slate-600">
                          <Users className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="font-semibold">{prog.coordinator}</span>
                        </div>
                        <div className="flex items-center gap-2 text-slate-600">
                          <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span>{prog.schedule}</span>
                        </div>
                        <div className="flex items-center gap-2 text-slate-600">
                          <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span>{prog.venue}</span>
                        </div>
                      </div>

                      {/* Enrollment Bar */}
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-bold text-slate-500">
                          <span>Enrolled: {prog.enrolledCount} / {prog.maxCapacity}</span>
                          <span className={fillPct >= 90 ? 'text-rose-600' : fillPct >= 70 ? 'text-amber-600' : 'text-emerald-600'}>{fillPct}% full</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${fillPct >= 90 ? 'bg-rose-500' : fillPct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                      </div>

                      {/* Tags & Achievements */}
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex flex-wrap gap-1">
                          {(prog.tags || []).slice(0, 2).map(t => (
                            <span key={t} className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-semibold">{t}</span>
                          ))}
                          {(prog.tags || []).length > 2 && <span className="text-[10px] text-slate-400 font-semibold">+{prog.tags.length - 2}</span>}
                        </div>
                        {prog.achievementsCount > 0 && (
                          <div className="flex items-center gap-1 text-amber-600">
                            <Trophy className="h-3 w-3" />
                            <span className="text-[10px] font-black">{prog.achievementsCount} wins</span>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {activeView === 'achievements' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-slate-900 dark:text-slate-100">🏆 Student Achievements Hall of Fame</h2>
            <Badge className="bg-amber-50 text-amber-800 border-amber-200 font-black">{achievements.length} Records</Badge>
          </div>
          {achievements.length === 0 ? (
            <div className="text-center py-16 text-slate-400">No achievements recorded yet.</div>
          ) : (
            <div className="space-y-3">
              {achievements.map(a => (
                <div key={a.id} className="flex items-center gap-4 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:shadow-md transition-shadow">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                    <Trophy className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-sm text-slate-900 dark:text-slate-100">{a.studentName}</span>
                      <Badge className={`text-[10px] font-black uppercase border ${LEVEL_CONFIG[a.level] || 'bg-slate-100 text-slate-700'}`}>{a.level}</Badge>
                      {a.position && <Badge variant="outline" className="text-[10px] font-bold text-amber-700 border-amber-200 bg-amber-50">{a.position}</Badge>}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{a.achievement}</p>
                    <p className="text-[11px] text-indigo-600 font-semibold mt-0.5">{a.programTitle} · {a.date}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ProgramFormDialog
        open={formOpen}
        onClose={() => { setFormOpen(false); setEditProgram(null); }}
        program={editProgram}
        onSaved={handleSaveProgram}
      />
    </div>
  );
}
