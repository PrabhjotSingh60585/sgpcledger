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
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, serverTimestamp, orderBy, query } from 'firebase/firestore';
import {
  GraduationCap, Users, Search, Plus, Edit, Trash2, Mail, Phone,
  MapPin, Calendar, Briefcase, Award, Heart, Star, Globe, Building,
  BookOpen, ChevronRight, Filter, Linkedin, Twitter, MessageCircle,
  Trophy, Sparkles, TrendingUp, Quote, ExternalLink, FileSpreadsheet,
  CheckCircle2, LayoutGrid, List,
} from 'lucide-react';
import * as XLSX from 'xlsx';

// ─── Types ───────────────────────────────────────────────────────────────────

type AlumniBatch = string; // e.g. '2020-21', '2019-20'
type AlumniStatus = 'Verified' | 'Pending' | 'Inactive';

interface AlumniProfile {
  id: string;
  fullName: string;
  fullNamePunjabi?: string;
  branchId?: string;
  branchName?: string;
  batch: AlumniBatch;
  graduationYear: number;
  className: string; // last class
  currentRole?: string;
  currentOrganization?: string;
  location?: string;
  email?: string;
  phone?: string;
  linkedin?: string;
  bio?: string;
  status: AlumniStatus;
  achievements?: string[];
  willingToMentor: boolean;
  contributionType?: 'Scholarship' | 'Guest Lecture' | 'Internship' | 'Donation' | 'None';
  profilePhoto?: string;
  tags?: string[];
  createdAt?: any;
}

interface AlumniTestimonial {
  id: string;
  alumniId: string;
  alumniName: string;
  batch: string;
  currentRole?: string;
  quote: string;
  createdAt?: any;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const CONTRIBUTION_CONFIG: Record<string, { color: string; bg: string }> = {
  Scholarship:    { color: 'text-indigo-700', bg: 'bg-indigo-50' },
  'Guest Lecture':{ color: 'text-violet-700', bg: 'bg-violet-50' },
  Internship:     { color: 'text-cyan-700',   bg: 'bg-cyan-50' },
  Donation:       { color: 'text-amber-700',  bg: 'bg-amber-50' },
  None:           { color: 'text-slate-500',  bg: 'bg-slate-50' },
};

const STATUS_CFG: Record<AlumniStatus, { className: string }> = {
  Verified: { className: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  Pending:  { className: 'bg-amber-100 text-amber-800 border-amber-200' },
  Inactive: { className: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const SAMPLE_ALUMNI: AlumniProfile[] = [
  {
    id: 'al1', fullName: 'Gurdeep Singh Sidhu', fullNamePunjabi: 'ਗੁਰਦੀਪ ਸਿੰਘ ਸਿੱਧੂ',
    branchId: '', branchName: 'Guru Nanak Dev Ji Sr. Sec. School, Ludhiana',
    batch: '2015-16', graduationYear: 2016, className: '12th (Science)',
    currentRole: 'Software Engineer', currentOrganization: 'Google India',
    location: 'Bangalore', email: 'gurdeep.sidhu@example.com',
    bio: 'SGPC Ledger schooling gave me a foundation rooted in values and academic rigor. Proud to give back to the community.',
    status: 'Verified', achievements: ['IIT JEE AIR 487', 'Google Pre-Placement Offer'],
    willingToMentor: true, contributionType: 'Guest Lecture',
    tags: ['Tech', 'IIT', 'Mentor'], createdAt: null,
  },
  {
    id: 'al2', fullName: 'Harjot Kaur Brar', fullNamePunjabi: 'ਹਰਜੋਤ ਕੌਰ ਬਰਾੜ',
    branchId: '', branchName: 'SGPC Ledger School, Amritsar',
    batch: '2018-19', graduationYear: 2019, className: '10th',
    currentRole: 'Medical Officer (MBBS)', currentOrganization: 'PGI Chandigarh',
    location: 'Chandigarh', email: 'harjot.brar@example.com',
    bio: 'The discipline and Gurmat teachings at our SGPC Ledger school shaped my commitment to serve humanity through medicine.',
    status: 'Verified', achievements: ['NEET AIR 1203', 'State Merit Scholarship'],
    willingToMentor: true, contributionType: 'Scholarship',
    tags: ['Medical', 'NEET', 'PGI', 'Mentor'], createdAt: null,
  },
  {
    id: 'al3', fullName: 'Prabhjot Singh Mann', fullNamePunjabi: 'ਪ੍ਰਭਜੋਤ ਸਿੰਘ ਮਾਨ',
    branchId: '', branchName: 'Khalsa High School, Moga',
    batch: '2020-21', graduationYear: 2021, className: '12th (Commerce)',
    currentRole: 'CA (Inter)', currentOrganization: 'Deloitte India',
    location: 'Delhi', bio: 'Commerce education at our school was the launchpad for my CA journey.',
    status: 'Verified', achievements: ['CA Inter All-India Rank 23'],
    willingToMentor: false, contributionType: 'Internship',
    tags: ['Finance', 'CA', 'Commerce'], createdAt: null,
  },
  {
    id: 'al4', fullName: 'Simranpreet Kaur Dhaliwal',
    branchId: '', branchName: 'SGPC Ledger Girls School, Patiala',
    batch: '2017-18', graduationYear: 2018, className: '12th (Arts)',
    currentRole: 'Civil Services Officer (IAS Probationer)', currentOrganization: 'Government of Punjab',
    location: 'Chandigarh', bio: 'Public service is the highest calling. SGPC instilled that in me from day one.',
    status: 'Verified', achievements: ['UPSC CSE 2023 Qualified', 'Punjab State Merit'],
    willingToMentor: true, contributionType: 'Guest Lecture',
    tags: ['IAS', 'UPSC', 'Public Service', 'Mentor'], createdAt: null,
  },
];

const SAMPLE_TESTIMONIALS: AlumniTestimonial[] = [
  {
    id: 'at1', alumniId: 'al1', alumniName: 'Gurdeep Singh Sidhu', batch: '2015-16',
    currentRole: 'Software Engineer, Google India',
    quote: 'The values, discipline, and academic culture at my SGPC Ledger school built the foundation for everything I achieved. I am forever grateful to my teachers who gave us more than just textbook knowledge.',
    createdAt: null,
  },
  {
    id: 'at2', alumniId: 'al2', alumniName: 'Harjot Kaur Brar', batch: '2018-19',
    currentRole: 'Medical Officer, PGI Chandigarh',
    quote: 'Sewa (service) was taught as a way of life at our school — not just a concept. That spirit drives every patient I treat today.',
    createdAt: null,
  },
  {
    id: 'at3', alumniId: 'al4', alumniName: 'Simranpreet Kaur Dhaliwal', batch: '2017-18',
    currentRole: 'IAS Probationer, Govt. of Punjab',
    quote: 'I credit my analytical thinking and ethical grounding entirely to my teachers at the SGPC Ledger school. These are the quiet building blocks behind every answer I wrote in the UPSC exam.',
    createdAt: null,
  },
];

// ─── Alumni Profile Card ──────────────────────────────────────────────────────

function AlumniCard({ alumni, isAdmin, onEdit, onDelete }: {
  alumni: AlumniProfile;
  isAdmin: boolean;
  onEdit: (a: AlumniProfile) => void;
  onDelete: (a: AlumniProfile) => void;
}) {
  const contribCfg = CONTRIBUTION_CONFIG[alumni.contributionType || 'None'];
  const statusCfg = STATUS_CFG[alumni.status];
  // Avatar initials
  const initials = alumni.fullName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const avatarColors = ['from-indigo-500 to-violet-600', 'from-emerald-500 to-teal-600', 'from-fuchsia-500 to-pink-600', 'from-amber-500 to-orange-600', 'from-cyan-500 to-blue-600'];
  const avatarGrad = avatarColors[alumni.fullName.charCodeAt(0) % avatarColors.length];

  return (
    <Card className="rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-lg transition-all duration-200 group overflow-hidden">
      {/* Top Accent Strip */}
      <div className={`h-1.5 bg-gradient-to-r ${avatarGrad} w-full`} />
      <CardContent className="p-5 space-y-4">
        {/* Avatar + Name + Status */}
        <div className="flex items-start gap-3">
          <div className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${avatarGrad} text-white text-sm font-black shadow-sm`} style={{ width: 52, height: 52 }}>
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-black text-sm text-slate-900 dark:text-slate-100 leading-tight">{alumni.fullName}</h3>
              <Badge className={`text-[9px] font-black uppercase border ${statusCfg.className}`}>{alumni.status}</Badge>
            </div>
            {alumni.fullNamePunjabi && <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">{alumni.fullNamePunjabi}</p>}
            <div className="flex items-center gap-1 mt-0.5 flex-wrap">
              <Badge variant="outline" className="text-[10px] font-bold text-slate-500 border-slate-200">Batch {alumni.batch}</Badge>
              <Badge variant="outline" className="text-[10px] font-bold text-slate-500 border-slate-200">{alumni.className}</Badge>
            </div>
          </div>
          {isAdmin && (
            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <button onClick={() => onEdit(alumni)} className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-700">
                <Edit className="h-3.5 w-3.5" />
              </button>
              <button onClick={() => onDelete(alumni)} className="p-1 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Current Position */}
        {(alumni.currentRole || alumni.currentOrganization) && (
          <div className="flex items-start gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800">
            <Briefcase className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
            <div>
              {alumni.currentRole && <p className="text-xs font-black text-slate-800 dark:text-slate-200">{alumni.currentRole}</p>}
              {alumni.currentOrganization && <p className="text-[11px] text-slate-500">{alumni.currentOrganization}</p>}
            </div>
          </div>
        )}

        {/* Branch & Location */}
        <div className="space-y-1.5 text-xs">
          {alumni.branchName && (
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
              <Building className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="line-clamp-1">{alumni.branchName}</span>
            </div>
          )}
          {alumni.location && (
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
              <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span>{alumni.location}</span>
            </div>
          )}
        </div>

        {/* Achievements */}
        {alumni.achievements && alumni.achievements.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {alumni.achievements.slice(0, 2).map(ach => (
              <div key={ach} className="flex items-center gap-1 text-[10px] font-bold bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300 px-2.5 py-1 rounded-full border border-amber-200 dark:border-amber-700">
                <Trophy className="h-2.5 w-2.5" />{ach}
              </div>
            ))}
            {alumni.achievements.length > 2 && <span className="text-[10px] text-slate-400 font-semibold self-center">+{alumni.achievements.length - 2} more</span>}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-700">
          <div className="flex items-center gap-2">
            {alumni.contributionType && alumni.contributionType !== 'None' && (
              <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${contribCfg.bg} ${contribCfg.color}`}>
                {alumni.contributionType}
              </span>
            )}
            {alumni.willingToMentor && (
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-violet-50 dark:bg-violet-900/20 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-700 flex items-center gap-1">
                <Heart className="h-2.5 w-2.5" />Mentor
              </span>
            )}
          </div>
          {alumni.email && (
            <a href={`mailto:${alumni.email}`} className="flex items-center gap-1 text-[10px] font-bold text-indigo-600 hover:text-indigo-800 transition-colors">
              <Mail className="h-3 w-3" />Contact
            </a>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Form Dialog ─────────────────────────────────────────────────────────────

function AlumniFormDialog({ open, onClose, alumni, onSaved }: {
  open: boolean; onClose: () => void; alumni?: AlumniProfile | null;
  onSaved: (a: Partial<AlumniProfile>) => void;
}) {
  const [form, setForm] = React.useState<Partial<AlumniProfile>>(alumni || {
    fullName: '', batch: '', graduationYear: new Date().getFullYear(), className: '',
    status: 'Pending', willingToMentor: false, contributionType: 'None',
  });
  React.useEffect(() => {
    setForm(alumni || {
      fullName: '', batch: '', graduationYear: new Date().getFullYear(), className: '',
      status: 'Pending', willingToMentor: false, contributionType: 'None',
    });
  }, [alumni, open]);
  const f = (k: keyof AlumniProfile, v: any) => setForm(p => ({ ...p, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-black text-lg">{alumni ? 'Edit Alumni Profile' : 'Register Alumni'}</DialogTitle>
          <DialogDescription>Add an SGPC Ledger school graduate to the alumni network.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Full Name *</Label>
              <Input value={form.fullName || ''} onChange={e => f('fullName', e.target.value)} placeholder="Name" className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">ਪੰਜਾਬੀ ਨਾਮ</Label>
              <Input value={form.fullNamePunjabi || ''} onChange={e => f('fullNamePunjabi', e.target.value)} placeholder="ਪੰਜਾਬੀ ਨਾਮ" className="rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Batch *</Label>
              <Input value={form.batch || ''} onChange={e => f('batch', e.target.value)} placeholder="e.g. 2020-21" className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Graduation Year</Label>
              <Input type="number" value={form.graduationYear || ''} onChange={e => f('graduationYear', Number(e.target.value))} className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Last Class</Label>
              <Input value={form.className || ''} onChange={e => f('className', e.target.value)} placeholder="e.g. 12th Science" className="rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Current Role</Label>
              <Input value={form.currentRole || ''} onChange={e => f('currentRole', e.target.value)} placeholder="e.g. Software Engineer" className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Organization</Label>
              <Input value={form.currentOrganization || ''} onChange={e => f('currentOrganization', e.target.value)} placeholder="e.g. Google India" className="rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Email</Label>
              <Input type="email" value={form.email || ''} onChange={e => f('email', e.target.value)} placeholder="alumni@email.com" className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Location</Label>
              <Input value={form.location || ''} onChange={e => f('location', e.target.value)} placeholder="City / State" className="rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Status</Label>
              <Select value={form.status || 'Pending'} onValueChange={v => f('status', v as AlumniStatus)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(['Verified', 'Pending', 'Inactive'] as AlumniStatus[]).map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Contribution Type</Label>
              <Select value={form.contributionType || 'None'} onValueChange={v => f('contributionType', v as any)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(['Scholarship', 'Guest Lecture', 'Internship', 'Donation', 'None']).map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Bio / Story</Label>
            <Textarea value={form.bio || ''} onChange={e => f('bio', e.target.value)} rows={3} className="rounded-xl resize-none" placeholder="A brief story about their journey..." />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="mentor" checked={!!form.willingToMentor} onChange={e => f('willingToMentor', e.target.checked)} className="rounded" />
            <Label htmlFor="mentor" className="text-xs font-bold">Willing to Mentor Current Students</Label>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} className="rounded-xl">Cancel</Button>
          <Button onClick={() => onSaved(form)} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold">
            {alumni ? 'Save Changes' : 'Register Alumni'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function CampusAlumniHub() {
  const { currentUserRole, currentBranchId } = useData();
  const db = useFirestore();
  const { toast } = useToast();

  const [alumni, setAlumni] = React.useState<AlumniProfile[]>(SAMPLE_ALUMNI);
  const [testimonials] = React.useState<AlumniTestimonial[]>(SAMPLE_TESTIMONIALS);
  const [loading, setLoading] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [batchFilter, setBatchFilter] = React.useState<string>('All');
  const [statusFilter, setStatusFilter] = React.useState<string>('All');
  const [mentorFilter, setMentorFilter] = React.useState(false);
  const [activeView, setActiveView] = React.useState<'directory' | 'testimonials' | 'mentors'>('directory');
  const [formOpen, setFormOpen] = React.useState(false);
  const [editAlumni, setEditAlumni] = React.useState<AlumniProfile | null>(null);

  const isAdmin = ['superadmin', 'admin', 'executive'].includes(currentUserRole);

  // Load from Firestore
  React.useEffect(() => {
    if (!db) return;
    setLoading(true);
    const q = query(collection(db, 'campus_alumni'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, snap => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() } as AlumniProfile));
      if (data.length > 0) setAlumni(data);
      setLoading(false);
    }, () => setLoading(false));
    return () => unsub();
  }, [db]);

  const handleSave = async (form: Partial<AlumniProfile>) => {
    if (!form.fullName) return toast({ title: 'Name required', variant: 'destructive' });
    try {
      if (editAlumni) {
        if (db && !editAlumni.id.startsWith('al')) {
          await updateDoc(doc(db, 'campus_alumni', editAlumni.id), { ...form, updatedAt: serverTimestamp() });
        } else {
          setAlumni(prev => prev.map(a => a.id === editAlumni.id ? { ...a, ...form } as AlumniProfile : a));
        }
        toast({ title: 'Alumni profile updated' });
      } else {
        const newA: AlumniProfile = { ...form, id: `al_${Date.now()}` } as AlumniProfile;
        if (db) {
          await addDoc(collection(db, 'campus_alumni'), { ...form, createdAt: serverTimestamp(), branchId: currentBranchId || '' });
        } else {
          setAlumni(prev => [newA, ...prev]);
        }
        toast({ title: 'Alumni registered successfully' });
      }
    } catch {
      toast({ title: 'Error saving profile', variant: 'destructive' });
    }
    setFormOpen(false);
    setEditAlumni(null);
  };

  const handleDelete = async (a: AlumniProfile) => {
    if (!confirm(`Remove ${a.fullName} from alumni directory?`)) return;
    if (db && !a.id.startsWith('al')) {
      await deleteDoc(doc(db, 'campus_alumni', a.id));
    } else {
      setAlumni(prev => prev.filter(x => x.id !== a.id));
    }
    toast({ title: 'Alumni removed' });
  };

  // Unique batches for filter
  const batches = React.useMemo(() => {
    const bs = Array.from(new Set(alumni.map(a => a.batch))).filter(Boolean).sort((a, b) => b.localeCompare(a));
    return bs;
  }, [alumni]);

  const filtered = React.useMemo(() => alumni.filter(a => {
    const matchSearch = !search || a.fullName.toLowerCase().includes(search.toLowerCase()) ||
      (a.currentRole || '').toLowerCase().includes(search.toLowerCase()) ||
      (a.currentOrganization || '').toLowerCase().includes(search.toLowerCase()) ||
      (a.location || '').toLowerCase().includes(search.toLowerCase());
    const matchBatch = batchFilter === 'All' || a.batch === batchFilter;
    const matchStatus = statusFilter === 'All' || a.status === statusFilter;
    const matchMentor = !mentorFilter || a.willingToMentor;
    return matchSearch && matchBatch && matchStatus && matchMentor;
  }), [alumni, search, batchFilter, statusFilter, mentorFilter]);

  const mentors = React.useMemo(() => alumni.filter(a => a.willingToMentor && a.status === 'Verified'), [alumni]);
  const verifiedCount = alumni.filter(a => a.status === 'Verified').length;
  const [directoryLayout, setDirectoryLayout] = React.useState<'cards' | 'table'>('cards');

  const handleExportAlumniExcel = () => {
    const rows = filtered.map((a, idx) => ({
      'Sr.No': idx + 1,
      'Full Name': a.fullName,
      'Batch': a.batch,
      'Graduation Year': a.graduationYear,
      'Class': a.className,
      'Current Role': a.currentRole || '',
      'Organization': a.currentOrganization || '',
      'Location': a.location || '',
      'Email': a.email || '',
      'Phone': a.phone || '',
      'Willing to Mentor': a.willingToMentor ? 'Yes' : 'No',
      'Contribution': a.contributionType || 'None',
      'Status': a.status,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Alumni Directory');
    XLSX.writeFile(wb, `SGPC_Alumni_Directory_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast({ title: 'Alumni Directory Exported', description: `Exported ${rows.length} alumni profiles to Excel.` });
  };

  const handleQuickVerify = async (a: AlumniProfile) => {
    await handleSave({ ...a, status: 'Verified' });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-900 to-emerald-900 p-6 md:p-8 text-white shadow-2xl border border-indigo-800/40">
        {/* Decorative pattern */}
        <div className="absolute top-0 right-0 w-96 h-full opacity-5">
          <svg viewBox="0 0 400 300" className="w-full h-full">
            <circle cx="300" cy="150" r="200" fill="none" stroke="white" strokeWidth="2" />
            <circle cx="300" cy="150" r="140" fill="none" stroke="white" strokeWidth="1" />
            <circle cx="300" cy="150" r="80" fill="none" stroke="white" strokeWidth="1" />
          </svg>
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-emerald-300">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20">
                <GraduationCap className="h-5 w-5" />
              </span>
              <span className="text-xs font-black uppercase tracking-[0.25em]">Campus Alumni Network</span>
              <Badge className="bg-emerald-500/20 text-emerald-200 border-emerald-400/30 text-[10px] font-black uppercase">ਪੁਰਾਣੇ ਵਿਦਿਆਰਥੀ</Badge>
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">Our Pride, Our Legacy</h1>
            <p className="max-w-2xl text-xs md:text-sm text-indigo-200 leading-relaxed">
              A living directory of SGPC Ledger graduates who carry the institution&apos;s values into every profession — connecting generations, sharing success, and giving back.
            </p>
          </div>
          <div className="flex flex-wrap gap-4">
            {[
              { label: 'Alumni Registered', value: alumni.length, icon: GraduationCap, color: 'text-indigo-300' },
              { label: 'Verified Profiles', value: verifiedCount, icon: Award, color: 'text-emerald-300' },
              { label: 'Willing to Mentor', value: mentors.length, icon: Heart, color: 'text-rose-300' },
            ].map(s => (
              <div key={s.label} className="flex items-center gap-3 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/10 px-4 py-3 min-w-[120px]">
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

      {/* View Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          {(['directory', 'mentors', 'testimonials'] as const).map(v => (
            <button
              key={v}
              onClick={() => setActiveView(v)}
              className={`px-4 py-2 text-xs font-black rounded-xl transition-all capitalize ${activeView === v ? 'bg-white dark:bg-slate-700 shadow-sm text-indigo-700 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
            >
              {v === 'directory' ? '📋 Directory' : v === 'mentors' ? '🌟 Mentors' : '💬 Testimonials'}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activeView === 'directory' && (
            <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setDirectoryLayout('cards')}
                className={`p-1.5 rounded-lg text-xs ${directoryLayout === 'cards' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-800'}`}
                title="Card View"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDirectoryLayout('table')}
                className={`p-1.5 rounded-lg text-xs ${directoryLayout === 'table' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-800'}`}
                title="Table View"
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <Button onClick={handleExportAlumniExcel} variant="outline" className="rounded-xl border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-bold text-xs h-9 px-3.5 gap-1.5">
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Export Excel
          </Button>
          {isAdmin && (
            <Button onClick={() => { setEditAlumni(null); setFormOpen(true); }} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs h-9 px-4">
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Register Alumni
            </Button>
          )}
        </div>
      </div>

      {/* Directory View */}
      {activeView === 'directory' && (
        <>
          {/* Search + Filters */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search alumni by name, role, organization, location..." className="pl-9 rounded-xl" />
            </div>
            <Select value={batchFilter} onValueChange={setBatchFilter}>
              <SelectTrigger className="rounded-xl w-full sm:w-40"><SelectValue placeholder="Batch" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Batches</SelectItem>
                {batches.map(b => <SelectItem key={b} value={b}>Batch {b}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="rounded-xl w-full sm:w-36"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Status</SelectItem>
                {(['Verified', 'Pending', 'Inactive'] as AlumniStatus[]).map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
            <button
              onClick={() => setMentorFilter(p => !p)}
              className={`flex items-center gap-1.5 text-xs font-black px-3 py-2 rounded-xl border transition-all whitespace-nowrap ${mentorFilter ? 'bg-violet-600 text-white border-violet-600' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
            >
              <Heart className="h-3.5 w-3.5" /> Mentors Only
            </button>
          </div>

          {/* Results */}
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-slate-500">Showing {filtered.length} of {alumni.length} alumni</p>
            {(search || batchFilter !== 'All' || statusFilter !== 'All' || mentorFilter) && (
              <button onClick={() => { setSearch(''); setBatchFilter('All'); setStatusFilter('All'); setMentorFilter(false); }} className="text-xs font-bold text-indigo-600 hover:text-indigo-800">Clear Filters</button>
            )}
          </div>

          {loading ? (
            <div className="text-center py-16 text-slate-400 text-sm">Loading alumni directory…</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 space-y-3">
              <GraduationCap className="h-12 w-12 text-slate-200 mx-auto" />
              <p className="text-slate-500 font-semibold">No alumni found</p>
              {isAdmin && <Button onClick={() => { setEditAlumni(null); setFormOpen(true); }} size="sm" className="rounded-xl"><Plus className="mr-1 h-3 w-3" />Register First Alumni</Button>}
            </div>
          ) : directoryLayout === 'table' ? (
            <Card className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                    <tr className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <th className="p-3 border-r border-slate-200 dark:border-slate-700">Alumni Name</th>
                      <th className="p-3 border-r border-slate-200 dark:border-slate-700">Batch & Class</th>
                      <th className="p-3 border-r border-slate-200 dark:border-slate-700">Role & Organization</th>
                      <th className="p-3 border-r border-slate-200 dark:border-slate-700">Contact / Location</th>
                      <th className="p-3 border-r border-slate-200 dark:border-slate-700">Status</th>
                      {isAdmin && <th className="p-3 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filtered.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="p-3 border-r border-slate-200 dark:border-slate-800 font-bold text-slate-900 dark:text-white">
                          <div>{a.fullName}</div>
                          {a.willingToMentor && <span className="text-[10px] font-bold text-violet-600">Mentor</span>}
                        </td>
                        <td className="p-3 border-r border-slate-200 dark:border-slate-800">
                          <div className="font-semibold">Batch {a.batch}</div>
                          <div className="text-[10px] text-slate-500">{a.className}</div>
                        </td>
                        <td className="p-3 border-r border-slate-200 dark:border-slate-800">
                          <div className="font-semibold">{a.currentRole || '—'}</div>
                          <div className="text-[10px] text-slate-500">{a.currentOrganization || ''}</div>
                        </td>
                        <td className="p-3 border-r border-slate-200 dark:border-slate-800 text-[11px]">
                          <div>{a.email || a.phone || '—'}</div>
                          <div className="text-[10px] text-slate-500">{a.location || ''}</div>
                        </td>
                        <td className="p-3 border-r border-slate-200 dark:border-slate-800">
                          <Badge className={`text-[9px] font-black border ${STATUS_CFG[a.status].className}`}>{a.status}</Badge>
                        </td>
                        {isAdmin && (
                          <td className="p-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {a.status !== 'Verified' && (
                                <Button size="sm" variant="outline" onClick={() => handleQuickVerify(a)} className="h-7 px-2 text-[10px] font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50">
                                  <CheckCircle2 className="h-3 w-3 mr-1" /> Verify
                                </Button>
                              )}
                              <Button size="sm" variant="outline" onClick={() => { setEditAlumni(a); setFormOpen(true); }} className="h-7 px-2 text-[10px] font-bold">
                                <Edit className="h-3 w-3" />
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => handleDelete(a)} className="h-7 px-2 text-[10px] font-bold text-rose-600 hover:bg-rose-50">
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filtered.map(a => (
                <AlumniCard key={a.id} alumni={a} isAdmin={isAdmin} onEdit={x => { setEditAlumni(x); setFormOpen(true); }} onDelete={handleDelete} />
              ))}
            </div>
          )}
        </>
      )}

      {/* Mentors View */}
      {activeView === 'mentors' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-violet-50 dark:bg-violet-900/20 border border-violet-200 dark:border-violet-700 p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-violet-600 text-white">
                <Heart className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-black text-sm text-violet-900 dark:text-violet-200">Alumni Mentorship Programme</h3>
                <p className="text-xs text-violet-700 dark:text-violet-300 mt-1 leading-relaxed">
                  Connect with verified SGPC Ledger alumni who have volunteered to guide current students in career planning, exam preparation, college selection, and professional development.
                </p>
              </div>
            </div>
          </div>

          {mentors.length === 0 ? (
            <div className="text-center py-16 text-slate-400">No mentors registered yet.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {mentors.map(a => (
                <Card key={a.id} className="rounded-3xl border border-violet-200 dark:border-violet-700 shadow-sm hover:shadow-md transition-all overflow-hidden">
                  <div className="h-1.5 bg-gradient-to-r from-violet-500 to-indigo-600" />
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white text-sm font-black">
                        {a.fullName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-black text-sm text-slate-900 dark:text-slate-100">{a.fullName}</p>
                        <p className="text-[11px] text-violet-600 dark:text-violet-400 font-semibold">Batch {a.batch}</p>
                      </div>
                      <Badge className="text-[9px] font-black bg-violet-100 text-violet-800 border-violet-200 uppercase">Mentor</Badge>
                    </div>
                    {(a.currentRole || a.currentOrganization) && (
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {a.currentRole}{a.currentOrganization ? ` · ${a.currentOrganization}` : ''}
                      </div>
                    )}
                    {a.bio && <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{a.bio}</p>}
                    {a.contributionType && a.contributionType !== 'None' && (
                      <div className={`inline-flex items-center gap-1 text-[10px] font-black px-2 py-1 rounded-full border ${CONTRIBUTION_CONFIG[a.contributionType]?.bg} ${CONTRIBUTION_CONFIG[a.contributionType]?.color}`}>
                        <Star className="h-2.5 w-2.5" />{a.contributionType}
                      </div>
                    )}
                    {a.email && (
                      <Button asChild size="sm" variant="outline" className="w-full rounded-xl text-xs font-bold text-violet-700 border-violet-200 hover:bg-violet-50">
                        <a href={`mailto:${a.email}`}><Mail className="mr-2 h-3.5 w-3.5" />Connect with Mentor</a>
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Testimonials View */}
      {activeView === 'testimonials' && (
        <div className="space-y-5">
          <div className="flex items-center gap-2">
            <Quote className="h-5 w-5 text-indigo-500" />
            <h2 className="text-base font-black text-slate-900 dark:text-slate-100">Words from Our Alumni</h2>
          </div>
          {testimonials.length === 0 ? (
            <div className="text-center py-16 text-slate-400">No testimonials recorded yet.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {testimonials.map(t => {
                const avatarColors = ['from-indigo-500 to-violet-600', 'from-emerald-500 to-teal-600', 'from-fuchsia-500 to-pink-600'];
                const grad = avatarColors[t.alumniName.charCodeAt(0) % avatarColors.length];
                const initials = t.alumniName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
                return (
                  <Card key={t.id} className="rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-all overflow-hidden">
                    <CardContent className="p-6 space-y-4">
                      <div className="flex justify-start">
                        <Quote className="h-8 w-8 text-indigo-200 dark:text-indigo-700" />
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed italic">&quot;{t.quote}&quot;</p>
                      <div className="flex items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-700">
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${grad} text-white text-xs font-black`}>
                          {initials}
                        </div>
                        <div>
                          <p className="font-black text-sm text-slate-900 dark:text-slate-100">{t.alumniName}</p>
                          <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">Batch {t.batch}</p>
                          {t.currentRole && <p className="text-[10px] text-slate-500">{t.currentRole}</p>}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      <AlumniFormDialog
        open={formOpen}
        onClose={() => { setFormOpen(false); setEditAlumni(null); }}
        alumni={editAlumni}
        onSaved={handleSave}
      />
    </div>
  );
}
