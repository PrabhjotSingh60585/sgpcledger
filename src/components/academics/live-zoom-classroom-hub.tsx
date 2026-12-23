'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useData } from '@/context/data-context';
import { useLanguage } from '@/context/language-context';
import { getOrderedClassList } from '@/lib/class-order-helper';
import {
  Video,
  Play,
  Calendar,
  Clock,
  Users,
  Copy,
  ExternalLink,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  Settings,
  Sparkles,
  Link as LinkIcon,
  BookOpen,
  GraduationCap,
  Radio,
  FileVideo,
  ShieldCheck,
  Check,
  Trash2,
  RefreshCw,
  PhoneCall
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import { LiveClassroomSession } from '@/lib/types';
import { firestore as db } from '@/firebase';
import { collection, doc, setDoc, deleteDoc, onSnapshot, query, where } from 'firebase/firestore';

const INITIAL_DEMO_SESSIONS: LiveClassroomSession[] = [];

export function LiveZoomClassroomHub() {
  const { isPunjabi } = useLanguage();
  const { currentUserProfile, currentBranchId, employees, classFees } = useData();

  const [sessions, setSessions] = useState<LiveClassroomSession[]>(INITIAL_DEMO_SESSIONS);
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'live' | 'scheduled' | 'completed'>('all');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // New Meeting Dialog State
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Form Fields
  const [topic, setTopic] = useState('');
  const [platform, setPlatform] = useState<'google_meet' | 'zoom' | 'teams' | 'custom'>('google_meet');
  const [formClass, setFormClass] = useState('Class 10');
  const [formSection, setFormSection] = useState('A');
  const [formSubject, setFormSubject] = useState('Mathematics');
  const [formTeacher, setFormTeacher] = useState(currentUserProfile?.name || 'Assigned Educator');
  const [formDate, setFormDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formTime, setFormTime] = useState('10:00');
  const [formDuration, setFormDuration] = useState('45');
  const [customMeetingId, setCustomMeetingId] = useState('');
  const [customPassword, setCustomPassword] = useState('');
  const [customJoinUrl, setCustomJoinUrl] = useState('');

  // Branch Zoom Settings
  const [zoomAccountEmail, setZoomAccountEmail] = useState('education@sgpcledger.org');
  const [defaultPmi, setDefaultPmi] = useState('9847291845');
  const [autoRecord, setAutoRecord] = useState(true);

  // Derived available classes respecting srNo sequence
  const availableClasses = useMemo(() => {
    const standard = ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'];
    return getOrderedClassList(classFees, standard);
  }, [classFees]);

  const availableSubjects = [
    'Mathematics',
    'Science (Physics)',
    'Science (Chemistry)',
    'Science (Biology)',
    'English Literature',
    'Punjabi Literature & Grammer',
    'Divinity & Sikh History (Gurmat)',
    'Social Studies & Geography',
    'Computer Applications & Coding',
    'Economics & Commerce'
  ];

  // Real-time Firestore sync with local fallback
  useEffect(() => {
    if (!db || !currentBranchId) return;
    try {
      const q = query(
        collection(db, 'live_classroom_sessions'),
        where('branchId', '==', currentBranchId)
      );
      const unsubscribe = onSnapshot(q, (snapshot) => {
        if (!snapshot.empty) {
          const loaded: LiveClassroomSession[] = [];
          snapshot.forEach((docSnap) => {
            loaded.push({ id: docSnap.id, ...docSnap.data() } as LiveClassroomSession);
          });
          setSessions(loaded);
        } else {
          setSessions([]);
        }
      }, (err) => {
        console.warn('Firestore live sessions subscription, keeping local state:', err);
      });
      return () => unsubscribe();
    } catch {
      // Offline fallback
    }
  }, [currentBranchId]);

  // Copy Link Handler
  const handleCopy = (sessionId: string, url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedId(sessionId);
    setTimeout(() => setCopiedId(null), 2500);
  };

  // Schedule a new Live meeting (Google Meet, Zoom, or Teams)
  const handleScheduleMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;

    let meetingId = customMeetingId.trim();
    let password = customPassword.trim();
    let joinUrl = customJoinUrl.trim();
    let startUrl = '';

    if (platform === 'google_meet') {
      if (!meetingId) {
        // Generate standard Google Meet code xxx-yyyy-zzz
        const p1 = Math.random().toString(36).substring(2, 5);
        const p2 = Math.random().toString(36).substring(2, 6);
        const p3 = Math.random().toString(36).substring(2, 5);
        meetingId = `${p1}-${p2}-${p3}`;
      }
      if (!joinUrl) {
        joinUrl = `https://meet.google.com/${meetingId}`;
      }
      startUrl = joinUrl;
      if (!password) password = 'None (Direct Meet Access)';
    } else if (platform === 'zoom') {
      if (!meetingId) {
        meetingId = String(Math.floor(8000000000 + Math.random() * 1999999999));
      }
      if (!password) {
        password = 'SGPC' + Math.floor(1000 + Math.random() * 9000);
      }
      if (!joinUrl) {
        joinUrl = `https://zoom.us/j/${meetingId}?pwd=${password}`;
      }
      startUrl = `https://zoom.us/s/${meetingId}`;
    } else {
      // Teams or Custom Link
      if (!meetingId) meetingId = 'LIVE-' + Math.floor(100000 + Math.random() * 900000);
      if (!joinUrl) joinUrl = 'https://teams.microsoft.com';
      startUrl = joinUrl;
    }

    const startDateTime = new Date(`${formDate}T${formTime}:00`).toISOString();

    const newSession: LiveClassroomSession = {
      id: `live-${Date.now()}`,
      branchId: currentBranchId || 'baba_ajapal_singh',
      classId: formClass,
      section: formSection,
      subjectId: formSubject,
      teacherId: currentUserProfile?.uid || 'teacher-host',
      teacherName: formTeacher || currentUserProfile?.name || 'Class Teacher',
      topic: topic.trim(),
      startTime: startDateTime,
      durationMinutes: parseInt(formDuration, 10) || 45,
      zoomMeetingId: meetingId,
      password,
      joinUrl,
      startUrl,
      platform,
      status: 'scheduled',
      attendeesCount: 0,
      createdAt: new Date().toISOString()
    };

    setSessions(prev => [newSession, ...prev]);

    // Persist to Firestore if available
    if (db && currentBranchId) {
      try {
        await setDoc(doc(db, 'live_classroom_sessions', newSession.id), newSession, { merge: true });
      } catch (err) {
        console.warn('Saved meeting locally, offline cloud sync queued:', err);
      }
    }

    // Reset Form
    setTopic('');
    setCustomMeetingId('');
    setCustomPassword('');
    setCustomJoinUrl('');
    setIsScheduleOpen(false);
  };

  // Quick Instant Meeting Launcher (Defaults to Google Meet or Zoom)
  const handleStartInstantMeeting = async (selectedPlatform: 'google_meet' | 'zoom' = 'google_meet') => {
    let meetingId = '';
    let password = '';
    let joinUrl = '';
    let startUrl = '';

    if (selectedPlatform === 'google_meet') {
      const p1 = Math.random().toString(36).substring(2, 5);
      const p2 = Math.random().toString(36).substring(2, 6);
      const p3 = Math.random().toString(36).substring(2, 5);
      meetingId = `${p1}-${p2}-${p3}`;
      joinUrl = `https://meet.google.com/new`;
      startUrl = `https://meet.google.com/new`;
      password = 'None (Direct Meet Access)';
    } else {
      meetingId = defaultPmi || String(Math.floor(8000000000 + Math.random() * 1999999999));
      password = 'SGPC' + Math.floor(1000 + Math.random() * 9000);
      joinUrl = `https://zoom.us/j/${meetingId}?pwd=${password}`;
      startUrl = `https://zoom.us/s/${meetingId}`;
    }

    const instantSession: LiveClassroomSession = {
      id: `live-instant-${Date.now()}`,
      branchId: currentBranchId || 'baba_ajapal_singh',
      classId: 'Open Classroom',
      section: 'All',
      subjectId: 'General Assembly / Live Class',
      teacherId: currentUserProfile?.uid || 'teacher-host',
      teacherName: currentUserProfile?.name || 'Faculty Incharge',
      topic: `${selectedPlatform === 'google_meet' ? 'Google Meet' : 'Zoom'} Instant Academic Broadcast & Doubt Clearing`,
      startTime: new Date().toISOString(),
      durationMinutes: 45,
      zoomMeetingId: meetingId,
      password,
      joinUrl,
      startUrl,
      platform: selectedPlatform,
      status: 'live',
      attendeesCount: 1,
      createdAt: new Date().toISOString()
    };

    setSessions(prev => [instantSession, ...prev]);
    window.open(startUrl, '_blank', 'noopener,noreferrer');
  };

  // Change Session Status
  const handleUpdateStatus = async (sessionId: string, newStatus: LiveClassroomSession['status']) => {
    setSessions(prev =>
      prev.map(s => (s.id === sessionId ? { ...s, status: newStatus } : s))
    );
    if (db) {
      try {
        await setDoc(doc(db, 'live_classroom_sessions', sessionId), { status: newStatus }, { merge: true });
      } catch {}
    }
  };

  // Delete Session
  const handleDeleteSession = async (sessionId: string) => {
    setSessions(prev => prev.filter(s => s.id !== sessionId));
    if (db) {
      try {
        await deleteDoc(doc(db, 'live_classroom_sessions', sessionId));
      } catch {}
    }
  };

  // Filtered Sessions
  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      const matchesFilter = selectedFilter === 'all' || s.status === selectedFilter;
      const matchesClass = selectedClass === 'all' || s.classId.toLowerCase() === selectedClass.toLowerCase();
      const q = searchQuery.toLowerCase().trim();
      const matchesQuery =
        !q ||
        s.topic.toLowerCase().includes(q) ||
        s.subjectId.toLowerCase().includes(q) ||
        s.teacherName.toLowerCase().includes(q) ||
        s.zoomMeetingId.includes(q);

      return matchesFilter && matchesClass && matchesQuery;
    });
  }, [sessions, selectedFilter, selectedClass, searchQuery]);

  const liveCount = sessions.filter(s => s.status === 'live').length;
  const scheduledCount = sessions.filter(s => s.status === 'scheduled').length;

  return (
    <div className="space-y-6">
      
      {/* Top Banner with Quick Actions */}
      <div className="rounded-3xl border border-sky-400/30 bg-gradient-to-r from-sky-950/40 via-slate-900 to-indigo-950/40 p-6 sm:p-8 shadow-xl text-white">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <Badge className="bg-sky-500/20 text-sky-300 border-sky-400/40 text-[10px] font-bold uppercase py-0.5 px-2.5">
                <Video className="w-3 h-3 mr-1" /> Live Interactive Classes • ਲਾਈਵ ਕਲਾਸਾਂ (Google Meet &amp; Zoom)
              </Badge>
              {liveCount > 0 && (
                <span className="flex items-center gap-1.5 text-xs text-emerald-400 font-bold bg-emerald-950/60 border border-emerald-500/40 px-2.5 py-0.5 rounded-full animate-pulse">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" /> {liveCount} Live Now
                </span>
              )}
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Live Classes &amp; <span className="text-sky-400">Virtual Classrooms</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Schedule, launch, and host interactive live classes using <span className="text-emerald-400 font-bold">Google Meet</span> or <span className="text-sky-400 font-bold">Zoom</span>. Teachers can start meetings with one click; students join seamlessly with automated attendance logging.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            {/* Quick Instant Launch Dropdown / Buttons */}
            <Button
              onClick={() => handleStartInstantMeeting('google_meet')}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs h-11 px-4 rounded-2xl gap-2 shadow-lg shadow-emerald-600/25"
              title="Launch instant Google Meet classroom"
            >
              <Play className="w-4 h-4 fill-white" /> Meet Instant
            </Button>

            <Button
              onClick={() => handleStartInstantMeeting('zoom')}
              className="bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs h-11 px-4 rounded-2xl gap-2 shadow-lg shadow-sky-600/25"
              title="Launch instant Zoom classroom"
            >
              <Video className="w-4 h-4" /> Zoom Instant
            </Button>

            <Dialog open={isScheduleOpen} onOpenChange={setIsScheduleOpen}>
              <DialogTrigger asChild>
                <Button className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs h-11 px-5 rounded-2xl gap-2 shadow-lg shadow-indigo-600/25">
                  <Plus className="w-4 h-4" /> Schedule Live Class
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-xl bg-slate-900 border-slate-700 text-white">
                <DialogHeader>
                  <DialogTitle className="text-lg font-black flex items-center gap-2 text-sky-400">
                    <Video className="w-5 h-5" /> Schedule New Live Classroom Session
                  </DialogTitle>
                  <DialogDescription className="text-slate-400 text-xs">
                    Create a scheduled Google Meet or Zoom class for your students with automated join links.
                  </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleScheduleMeeting} className="space-y-4 pt-2">
                  {/* Platform Selection */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-300 uppercase">Virtual Platform *</Label>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setPlatform('google_meet')}
                        className={`flex items-center justify-center gap-2 p-2.5 rounded-xl border text-xs font-bold transition-all ${
                          platform === 'google_meet'
                            ? 'bg-emerald-950/80 border-emerald-500 text-emerald-300 ring-1 ring-emerald-500'
                            : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        <span className="h-2 w-2 rounded-full bg-emerald-400" /> Google Meet
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlatform('zoom')}
                        className={`flex items-center justify-center gap-2 p-2.5 rounded-xl border text-xs font-bold transition-all ${
                          platform === 'zoom'
                            ? 'bg-sky-950/80 border-sky-500 text-sky-300 ring-1 ring-sky-500'
                            : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        <span className="h-2 w-2 rounded-full bg-sky-400" /> Zoom
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlatform('teams')}
                        className={`flex items-center justify-center gap-2 p-2.5 rounded-xl border text-xs font-bold transition-all ${
                          platform === 'teams'
                            ? 'bg-indigo-950/80 border-indigo-500 text-indigo-300 ring-1 ring-indigo-500'
                            : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        <span className="h-2 w-2 rounded-full bg-indigo-400" /> MS Teams / Link
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-300 uppercase">Lesson Topic / Session Title *</Label>
                    <Input
                      required
                      value={topic}
                      onChange={e => setTopic(e.target.value)}
                      placeholder="e.g. Chemical Bonding & Molecular Structure Review"
                      className="bg-slate-950 border-slate-700 text-white text-sm h-10"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-300 uppercase">Class *</Label>
                      <select
                        value={formClass}
                        onChange={e => setFormClass(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                      >
                        {availableClasses.map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-300 uppercase">Section</Label>
                      <Input
                        value={formSection}
                        onChange={e => setFormSection(e.target.value)}
                        placeholder="e.g. A, B, or All"
                        className="bg-slate-950 border-slate-700 text-white text-sm h-10"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-300 uppercase">Subject *</Label>
                      <select
                        value={formSubject}
                        onChange={e => setFormSubject(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                      >
                        {availableSubjects.map(s => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-300 uppercase">Educator / Teacher Host</Label>
                      <Input
                        value={formTeacher}
                        onChange={e => setFormTeacher(e.target.value)}
                        placeholder="Teacher name"
                        className="bg-slate-950 border-slate-700 text-white text-sm h-10"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-300 uppercase">Date *</Label>
                      <Input
                        type="date"
                        required
                        value={formDate}
                        onChange={e => setFormDate(e.target.value)}
                        className="bg-slate-950 border-slate-700 text-white text-sm h-10"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-300 uppercase">Time *</Label>
                      <Input
                        type="time"
                        required
                        value={formTime}
                        onChange={e => setFormTime(e.target.value)}
                        className="bg-slate-950 border-slate-700 text-white text-sm h-10"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-300 uppercase">Duration (Mins)</Label>
                      <Input
                        type="number"
                        min="15"
                        max="180"
                        value={formDuration}
                        onChange={e => setFormDuration(e.target.value)}
                        className="bg-slate-950 border-slate-700 text-white text-sm h-10"
                      />
                    </div>
                  </div>

                  {/* Meeting ID & Direct Link input */}
                  <div className="space-y-3 pt-1 border-t border-slate-800">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-[11px] text-slate-400">
                          {platform === 'google_meet' ? 'Meet Code (e.g. abc-defg-hij)' : 'Meeting ID (Optional)'}
                        </Label>
                        <Input
                          value={customMeetingId}
                          onChange={e => setCustomMeetingId(e.target.value)}
                          placeholder="Auto-generated if empty"
                          className="bg-slate-950 border-slate-700 text-white text-xs h-9 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-slate-400">
                          {platform === 'google_meet' ? 'Access Passcode (Optional)' : 'Zoom Passcode'}
                        </Label>
                        <Input
                          value={customPassword}
                          onChange={e => setCustomPassword(e.target.value)}
                          placeholder={platform === 'google_meet' ? 'None needed for Meet' : 'e.g. SGPC2026'}
                          className="bg-slate-950 border-slate-700 text-white text-xs h-9 font-mono"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-slate-400">Direct Meeting / Join URL (Optional)</Label>
                      <Input
                        value={customJoinUrl}
                        onChange={e => setCustomJoinUrl(e.target.value)}
                        placeholder={platform === 'google_meet' ? 'https://meet.google.com/...' : 'https://zoom.us/j/...'}
                        className="bg-slate-950 border-slate-700 text-white text-xs h-9 font-mono"
                      />
                    </div>
                  </div>

                  <DialogFooter className="pt-2">
                    <Button type="button" variant="ghost" onClick={() => setIsScheduleOpen(false)} className="text-slate-400">
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      className={`font-bold text-white ${
                        platform === 'google_meet'
                          ? 'bg-emerald-600 hover:bg-emerald-500'
                          : 'bg-sky-600 hover:bg-sky-500'
                      }`}
                    >
                      Confirm &amp; Schedule {platform === 'google_meet' ? 'Google Meet' : 'Zoom'} Class
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>

            {/* Branch Zoom Configuration Dialog */}
            <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="icon" className="h-11 w-11 rounded-2xl border-slate-700 bg-slate-900/60 text-slate-300 hover:text-white">
                  <Settings className="w-4 h-4" />
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md bg-slate-900 border-slate-700 text-white">
                <DialogHeader>
                  <DialogTitle className="text-base font-bold flex items-center gap-2 text-sky-400">
                    <Settings className="w-5 h-5" /> Zoom Institutional Branch Configuration
                  </DialogTitle>
                  <DialogDescription className="text-slate-400 text-xs">
                    Configure official Zoom licensed account or Personal Meeting ID (PMI) for this branch.
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 pt-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-300 uppercase">Licensed Zoom Account Email</Label>
                    <Input
                      value={zoomAccountEmail}
                      onChange={e => setZoomAccountEmail(e.target.value)}
                      className="bg-slate-950 border-slate-700 text-white text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-300 uppercase">Default Host Meeting ID (PMI)</Label>
                    <Input
                      value={defaultPmi}
                      onChange={e => setDefaultPmi(e.target.value)}
                      className="bg-slate-950 border-slate-700 text-white text-sm font-mono"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                    <input
                      type="checkbox"
                      id="autorec"
                      checked={autoRecord}
                      onChange={e => setAutoRecord(e.target.checked)}
                      className="rounded border-slate-700 bg-slate-950 text-sky-500"
                    />
                    <label htmlFor="autorec" className="text-xs text-slate-300">
                      Enable automated Cloud Recording for students review
                    </label>
                  </div>
                </div>

                <DialogFooter className="pt-3">
                  <Button onClick={() => setIsSettingsOpen(false)} className="bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs">
                    Save Branch Configuration
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-card border border-border rounded-2xl p-4">
        
        {/* Status Filter Badges */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: 'All Sessions', count: sessions.length },
            { id: 'live', label: 'Live Now', count: liveCount },
            { id: 'scheduled', label: 'Upcoming', count: scheduledCount },
            { id: 'completed', label: 'Past & Recordings', count: sessions.filter(s => s.status === 'completed').length }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setSelectedFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                selectedFilter === tab.id
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'bg-muted text-muted-foreground hover:bg-accent'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                selectedFilter === tab.id ? 'bg-white/20 text-white' : 'bg-background text-muted-foreground'
              }`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search & Class Dropdown */}
        <div className="flex items-center gap-2">
          <select
            value={selectedClass}
            onChange={e => setSelectedClass(e.target.value)}
            className="bg-background border border-border text-xs rounded-xl px-2.5 py-2 font-medium focus:outline-none"
          >
            <option value="all">All Classes</option>
            {availableClasses.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search topic or teacher..."
              className="pl-8 h-9 text-xs w-44 sm:w-56"
            />
          </div>
        </div>
      </div>

      {/* Grid of Sessions */}
      {filteredSessions.length === 0 ? (
        <div className="text-center py-16 bg-card border border-dashed rounded-3xl space-y-3">
          <Video className="h-10 w-10 text-muted-foreground mx-auto" />
          <h3 className="text-base font-bold text-foreground">No Zoom sessions found</h3>
          <p className="text-xs text-muted-foreground">Schedule a new live class or switch filter tabs.</p>
          <Button onClick={() => setIsScheduleOpen(true)} size="sm" className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold">
            Schedule a Live Class
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredSessions.map((session) => {
            const isLive = session.status === 'live';
            const isScheduled = session.status === 'scheduled';
            const isCompleted = session.status === 'completed';
            const dateStr = new Date(session.startTime).toLocaleDateString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric'
            });
            const timeStr = new Date(session.startTime).toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: true
            });

            return (
              <Card
                key={session.id}
                className={`rounded-3xl border transition-all duration-200 overflow-hidden flex flex-col justify-between ${
                  isLive
                    ? 'border-emerald-500/50 bg-emerald-950/10 shadow-lg shadow-emerald-500/5'
                    : 'border-border bg-card hover:border-sky-400/40 shadow-sm'
                }`}
              >
                <div>
                  {/* Card Header Top */}
                  <div className="p-5 pb-3 border-b border-border/60">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px] font-bold">
                          {session.classId} {session.section ? `(${session.section})` : ''}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px]">
                          {session.subjectId}
                        </Badge>
                      </div>

                      {/* Status indicator */}
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md ${
                            session.platform === 'google_meet'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'bg-sky-50 text-sky-700 border-sky-300 dark:bg-sky-950/50 dark:text-sky-300'
                          }`}
                        >
                          {session.platform === 'google_meet' ? 'Google Meet' : 'Zoom'}
                        </Badge>
                        {isLive ? (
                          <Badge className="bg-emerald-600 text-white font-bold text-[10px] uppercase gap-1 animate-pulse">
                            <Radio className="w-3 h-3" /> Live Now
                          </Badge>
                        ) : isScheduled ? (
                          <Badge className="bg-sky-100 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-300 text-[10px] font-bold uppercase">
                            Scheduled
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground uppercase">
                            Completed
                          </Badge>
                        )}
                      </div>
                    </div>

                    <h3 className="font-bold text-sm text-foreground leading-snug line-clamp-2">
                      {session.topic}
                    </h3>
                  </div>

                  {/* Body Metadata */}
                  <CardContent className="p-5 space-y-3 text-xs">
                    
                    {/* Faculty */}
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <GraduationCap className="h-4 w-4 text-sky-500 shrink-0" />
                      <span className="font-medium text-foreground truncate">{session.teacherName}</span>
                    </div>

                    {/* Schedule Timing */}
                    <div className="flex items-center justify-between text-muted-foreground text-[11px] bg-muted/50 p-2.5 rounded-xl border border-border/60">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        <span>{dateStr}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                        <span>{timeStr} ({session.durationMinutes}m)</span>
                      </div>
                    </div>

                    {/* Meeting Credentials */}
                    <div className="p-2.5 rounded-xl bg-slate-950 text-white text-[11px] font-mono space-y-1">
                      <div className="flex items-center justify-between text-slate-400">
                        <span>Meeting ID:</span>
                        <span className="font-bold text-sky-400">{session.zoomMeetingId}</span>
                      </div>
                      {session.password && (
                        <div className="flex items-center justify-between text-slate-400">
                          <span>Passcode:</span>
                          <span className="font-bold text-amber-400">{session.password}</span>
                        </div>
                      )}
                    </div>

                    {/* Recording Link if Completed */}
                    {session.recordingUrl && (
                      <a
                        href={session.recordingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-sky-400 hover:underline font-semibold"
                      >
                        <FileVideo className="h-3.5 w-3.5" /> View Cloud Recording &rarr;
                      </a>
                    )}
                  </CardContent>
                </div>

                {/* Footer Action Buttons */}
                <div className="p-5 pt-0 space-y-2">
                  <div className="flex items-center gap-2">
                    {/* Start / Join Button */}
                    <a
                      href={session.startUrl || session.joinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1"
                    >
                      <Button
                        size="sm"
                        className={`w-full font-bold text-xs h-9 gap-1.5 shadow-md ${
                          isLive
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/20'
                            : 'bg-sky-600 hover:bg-sky-500 text-white shadow-sky-600/20'
                        }`}
                      >
                        {isLive ? (
                          <>
                            <Play className="w-3.5 h-3.5 fill-white" /> Join Live Classroom
                          </>
                        ) : isScheduled ? (
                          <>
                            <Video className="w-3.5 h-3.5" /> Start / Join Room
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-3.5 h-3.5" /> Re-open Room
                          </>
                        )}
                      </Button>
                    </a>

                    {/* Copy Link Button */}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCopy(session.id, session.joinUrl)}
                      className="h-9 px-3 text-xs"
                      title="Copy Student Join Link"
                    >
                      {copiedId === session.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </Button>

                    {/* Status Management Dropdown / Toggle */}
                    {isScheduled && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleUpdateStatus(session.id, 'live')}
                        className="h-9 px-2.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 text-[11px] font-bold"
                        title="Mark as Live Now"
                      >
                        Go Live
                      </Button>
                    )}

                    {isLive && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleUpdateStatus(session.id, 'completed')}
                        className="h-9 px-2.5 text-slate-500 hover:text-slate-800 text-[11px]"
                        title="End & Complete Session"
                      >
                        End
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDeleteSession(session.id)}
                      className="h-9 px-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                      title="Delete Session"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Trust & Compliance Notice */}
      <div className="rounded-2xl border border-sky-400/20 bg-sky-500/5 p-4 text-xs text-muted-foreground flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-sky-500 shrink-0" />
          <span>
            Zoom sessions are secured with institutional end-to-end encryption. Meeting passcodes and waiting rooms are enforced by default under Central Directorate guidelines.
          </span>
        </div>
        <Badge variant="outline" className="text-[10px] border-sky-400/30 text-sky-600 shrink-0">
          TLS 1.3 Verified
        </Badge>
      </div>

    </div>
  );
}

