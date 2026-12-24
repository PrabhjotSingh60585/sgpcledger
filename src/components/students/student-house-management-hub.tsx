'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { collection, doc, onSnapshot, query, where, setDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  ShieldCheck,
  Plus,
  Trophy,
  Award,
  Users,
  Flame,
  Star,
  Download,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import type { StudentHouse, HousePointLog, Student } from '@/lib/types';

export function StudentHouseManagementHub() {
  const db = useFirestore();
  const { currentBranchId, currentUserProfile, currentUserRole, selectedUserIdForAdmin, students, updateStudent, employees } = useData();
  const { toast } = useToast();

  const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || 'main_branch';
  const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'superadmin';

  const [activeTab, setActiveTab] = React.useState<'leaderboard' | 'houses' | 'point_logs' | 'allocate'>('leaderboard');

  // Collections state
  const [houses, setHouses] = React.useState<StudentHouse[]>([]);
  const [pointLogs, setPointLogs] = React.useState<HousePointLog[]>([]);

  // Dialog states
  const [isNewHouseOpen, setIsNewHouseOpen] = React.useState(false);
  const [isAwardPointsOpen, setIsAwardPointsOpen] = React.useState(false);
  const [isBulkAllocateOpen, setIsBulkAllocateOpen] = React.useState(false);

  // Form states - House
  const [houseName, setHouseName] = React.useState('');
  const [houseCode, setHouseCode] = React.useState('');
  const [houseColor, setHouseColor] = React.useState('#e11d48');
  const [houseMasterId, setHouseMasterId] = React.useState('');
  const [houseMotto, setHouseMotto] = React.useState('Valour & Seva');

  // Form states - Points
  const [targetHouseId, setTargetHouseId] = React.useState('');
  const [awardStudentId, setAwardStudentId] = React.useState('');
  const [pointsAmount, setPointsAmount] = React.useState<number>(10);
  const [pointCategory, setPointCategory] = React.useState<'Sports' | 'Academics' | 'Discipline' | 'Cultural' | 'Gatka' | 'Divinity' | 'Other'>('Sports');
  const [pointReason, setPointReason] = React.useState('');

  // Subscribe to houses & points
  React.useEffect(() => {
    if (!db || !branchId) return;

    const houseQ = isAdmin && !selectedUserIdForAdmin
      ? collection(db, 'student_houses')
      : query(collection(db, 'student_houses'), where('branchId', '==', branchId));

    const pointQ = isAdmin && !selectedUserIdForAdmin
      ? collection(db, 'house_point_logs')
      : query(collection(db, 'house_point_logs'), where('branchId', '==', branchId));

    const unsubH = onSnapshot(houseQ, snap => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as StudentHouse));
      // Seed default 4 houses if none exist
      if (list.length === 0) {
        seedDefaultHouses();
      } else {
        setHouses(list);
      }
    });

    const unsubP = onSnapshot(pointQ, snap => {
      setPointLogs(snap.docs.map(d => ({ id: d.id, ...d.data() } as HousePointLog)));
    });

    return () => {
      unsubH();
      unsubP();
    };
  }, [db, branchId, isAdmin, selectedUserIdForAdmin]);

  // Seed default 4 historical SGPC houses
  const seedDefaultHouses = async () => {
    if (!db) return;
    const defaults = [
      { name: 'Baba Ajit Singh Ji House', code: 'AS', color: '#dc2626', motto: 'Bravery & Chardi Kala' },
      { name: 'Baba Jujhar Singh Ji House', code: 'JS', color: '#2563eb', motto: 'Truth & Determination' },
      { name: 'Baba Zorawar Singh Ji House', code: 'ZS', color: '#16a34a', motto: 'Faith & Steadfastness' },
      { name: 'Baba Fateh Singh Ji House', code: 'FS', color: '#d97706', motto: 'Wisdom & Integrity' },
    ];
    for (const d of defaults) {
      const id = `house-${d.code.toLowerCase()}-${Date.now()}`;
      await setDoc(doc(db, 'student_houses', id), {
        id,
        branchId,
        name: d.name,
        code: d.code,
        color: d.color,
        totalPoints: 0,
        motto: d.motto,
        createdAt: new Date().toISOString(),
      });
    }
  };

  // Create Custom House
  const handleCreateHouse = async () => {
    if (!houseName.trim() || !houseCode.trim()) {
      toast({ variant: 'destructive', title: 'Required Fields', description: 'Enter house name and abbreviation code.' });
      return;
    }
    if (!db) return;
    try {
      const id = `house-${Date.now()}`;
      const master = employees?.find(e => e.id === houseMasterId);
      const record: StudentHouse = {
        id,
        branchId,
        name: houseName.trim(),
        code: houseCode.trim().toUpperCase(),
        color: houseColor,
        houseMasterId: master?.id,
        houseMasterName: master?.name,
        totalPoints: 0,
        motto: houseMotto.trim(),
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'student_houses', id), record);
      toast({ title: 'Student House Created', description: record.name });
      setIsNewHouseOpen(false);
      setHouseName('');
      setHouseCode('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Award Points to House
  const handleAwardPoints = async () => {
    const matchedHouse = houses.find(h => h.id === targetHouseId);
    if (!matchedHouse) {
      toast({ variant: 'destructive', title: 'House Required', description: 'Please select a recipient house.' });
      return;
    }
    if (!pointReason.trim()) {
      toast({ variant: 'destructive', title: 'Reason Required', description: 'Please provide citation reason for points award.' });
      return;
    }
    if (!db) return;

    try {
      const id = `pt-${Date.now()}`;
      const matchedStudent = students?.find(s => s.id === awardStudentId);

      const record: HousePointLog = {
        id,
        branchId,
        houseId: matchedHouse.id,
        houseName: matchedHouse.name,
        studentId: matchedStudent?.id,
        studentName: matchedStudent?.name,
        points: Number(pointsAmount) || 0,
        category: pointCategory,
        reason: pointReason.trim(),
        awardedBy: currentUserProfile?.displayName || 'House Master',
        awardedByName: currentUserProfile?.displayName || 'House Master',
        date: new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString(),
      };

      await setDoc(doc(db, 'house_point_logs', id), record);
      await updateDoc(doc(db, 'student_houses', matchedHouse.id), {
        totalPoints: (matchedHouse.totalPoints || 0) + (Number(pointsAmount) || 0),
      });

      toast({
        title: 'Points Awarded! 🏆',
        description: `Awarded ${pointsAmount} pts to ${matchedHouse.name} for ${pointCategory}.`,
      });

      setIsAwardPointsOpen(false);
      setPointReason('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Allocate Student to House
  const handleAllocateStudentHouse = async (studentId: string, houseId: string) => {
    const h = houses.find(x => x.id === houseId);
    if (!h) return;
    try {
      await updateStudent(studentId, {
        houseId: h.id,
        houseName: h.name,
      });
      toast({ title: 'House Allocated', description: `Assigned to ${h.name}` });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Leaderboard ranking calculation
  const rankedHouses = React.useMemo(() => {
    return [...houses].sort((a, b) => (b.totalPoints || 0) - (a.totalPoints || 0));
  }, [houses]);

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="rounded-3xl border border-rose-500/20 bg-gradient-to-r from-slate-950 via-rose-950 to-slate-900 p-6 md:p-8 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Badge className="bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-bold">
              SGPC Ledger Inter-House Discipline &amp; Sports
            </Badge>
            <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold flex items-center gap-1">
              <Trophy className="h-3 w-3" /> Annual Trophy Shield
            </Badge>
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
            Student Houses &amp; Points Leaderboard
          </h1>
          <p className="text-xs md:text-sm text-white/80 max-w-2xl font-medium">
            Manage house rosters, house master appointments, and award disciplinary, academic, sports, Gatka, and Gurmat points.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            onClick={() => setIsAwardPointsOpen(true)}
            className="h-10 rounded-2xl bg-gradient-to-r from-rose-500 to-amber-600 hover:from-rose-600 hover:to-amber-700 text-white font-bold text-xs gap-2 shadow-lg"
          >
            <Trophy className="h-4 w-4" />
            <span>Award House Points</span>
          </Button>
          <Button
            onClick={() => setIsNewHouseOpen(true)}
            variant="outline"
            className="h-10 rounded-2xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-xs gap-2"
          >
            <Plus className="h-4 w-4" />
            <span>New House</span>
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-1.5 rounded-2xl shadow-sm overflow-x-auto">
          <TabsList className="bg-transparent h-auto w-full flex justify-start gap-1 p-0">
            <TabsTrigger value="leaderboard" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-rose-600 data-[state=active]:text-white">
              <Trophy className="w-4 h-4" /> Leaderboard Trophy
            </TabsTrigger>
            <TabsTrigger value="houses" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-rose-600 data-[state=active]:text-white">
              <ShieldCheck className="w-4 h-4" /> House Master Registry ({houses.length})
            </TabsTrigger>
            <TabsTrigger value="point_logs" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-rose-600 data-[state=active]:text-white">
              <Star className="w-4 h-4" /> Points Audit Logs ({pointLogs.length})
            </TabsTrigger>
            <TabsTrigger value="allocate" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-rose-600 data-[state=active]:text-white">
              <Users className="w-4 h-4" /> Student House Allocation
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: LEADERBOARD */}
        <TabsContent value="leaderboard" className="space-y-4 m-0">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {rankedHouses.map((house, idx) => {
              const studentCount = (students || []).filter(s => s.houseId === house.id).length;
              return (
                <Card key={house.id} className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden relative group">
                  <div className="h-2 w-full" style={{ backgroundColor: house.color || '#e11d48' }} />
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className="text-[10px] font-mono font-bold uppercase">
                        Rank #{idx + 1}
                      </Badge>
                      <span className="text-xl font-black" style={{ color: house.color || '#e11d48' }}>
                        {idx === 0 ? '👑 1st' : idx === 1 ? '🥈 2nd' : idx === 2 ? '🥉 3rd' : '4th'}
                      </span>
                    </div>
                    <CardTitle className="text-base font-black pt-1">{house.name}</CardTitle>
                    <CardDescription className="text-xs italic">&ldquo;{house.motto || 'Valour & Excellence'}&rdquo;</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500 uppercase">Total Score:</span>
                      <span className="text-2xl font-black text-slate-900">{house.totalPoints || 0} pts</span>
                    </div>
                    <div className="text-xs text-muted-foreground space-y-1">
                      <div className="flex justify-between">
                        <span>House Master:</span>
                        <span className="font-bold text-slate-800">{house.houseMasterName || 'Unassigned'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Enrolled Students:</span>
                        <span className="font-bold text-slate-800">{studentCount} Students</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* TAB 2: HOUSES */}
        <TabsContent value="houses" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black text-slate-900">House Master Registry</CardTitle>
                <CardDescription className="text-xs text-slate-500">Configure institutional houses, assign faculty in-charges, and track roster counts.</CardDescription>
              </div>
              <Button size="sm" onClick={() => setIsNewHouseOpen(true)} className="h-9 rounded-xl font-bold text-xs gap-2 bg-rose-600 text-white">
                <Plus className="h-3.5 w-3.5" /> New House
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Code</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">House Name</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">House Master</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Motto</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-center">Students</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right pr-6">Total Points</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {houses.map(h => {
                    const cnt = (students || []).filter(s => s.houseId === h.id).length;
                    return (
                      <TableRow key={h.id}>
                        <TableCell className="pl-6 font-mono font-bold text-xs">
                          <span className="px-2 py-1 rounded-md text-white font-black" style={{ backgroundColor: h.color || '#e11d48' }}>
                            {h.code}
                          </span>
                        </TableCell>
                        <TableCell className="font-bold text-xs text-slate-900">{h.name}</TableCell>
                        <TableCell className="text-xs font-semibold">{h.houseMasterName || 'Unassigned'}</TableCell>
                        <TableCell className="text-xs italic text-muted-foreground">{h.motto || '—'}</TableCell>
                        <TableCell className="text-center font-bold text-xs">{cnt}</TableCell>
                        <TableCell className="text-right pr-6 font-black text-xs text-rose-600">{h.totalPoints || 0} pts</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: POINT LOGS */}
        <TabsContent value="point_logs" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black text-slate-900">House Points Audit Trail</CardTitle>
                <CardDescription className="text-xs text-slate-500">Trace points awarded across competitions, sports, academic olympiads, and Gatka events.</CardDescription>
              </div>
              <Button size="sm" onClick={() => setIsAwardPointsOpen(true)} className="h-9 rounded-xl font-bold text-xs gap-2 bg-rose-600 text-white">
                <Trophy className="h-3.5 w-3.5" /> Award Points
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Date</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">House</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Category</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Candidate Citation</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Awarded By</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right pr-6">Points</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pointLogs.length === 0 ? (
                    <TableRow><TableCell colSpan={6} className="h-32 text-center text-slate-400 text-xs">No points awarded yet.</TableCell></TableRow>
                  ) : (
                    pointLogs.map(p => (
                      <TableRow key={p.id}>
                        <TableCell className="pl-6 font-mono text-xs">{p.date}</TableCell>
                        <TableCell className="font-bold text-xs">{p.houseName}</TableCell>
                        <TableCell className="text-xs"><Badge variant="outline">{p.category}</Badge></TableCell>
                        <TableCell className="text-xs">
                          <div className="font-semibold text-slate-800">{p.reason}</div>
                          {p.studentName && <div className="text-[10px] text-muted-foreground">Student: {p.studentName}</div>}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{p.awardedBy}</TableCell>
                        <TableCell className="text-right pr-6 font-black text-xs text-emerald-600">+{p.points} pts</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: ALLOCATION */}
        <TabsContent value="allocate" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6">
              <CardTitle className="text-base font-black text-slate-900">Student House Allocation Roster</CardTitle>
              <CardDescription className="text-xs text-slate-500">Assign students to their respective houses for co-curricular activities and sports tournaments.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Adm #</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Student Name</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Class &amp; Section</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Current House</TableHead>
                    <TableHead className="text-right pr-6 text-[10px] font-black uppercase">Assign House</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(students || []).slice(0, 50).map(s => (
                    <TableRow key={s.id}>
                      <TableCell className="pl-6 font-mono text-xs font-bold text-rose-600">{s.admissionNo}</TableCell>
                      <TableCell className="font-bold text-xs">{s.name}</TableCell>
                      <TableCell className="text-xs">{s.className || 'Class'} - {s.section || 'A'}</TableCell>
                      <TableCell className="text-xs">
                        {s.houseName ? (
                          <Badge className="bg-rose-50 text-rose-700 border-rose-200 font-bold" variant="outline">{s.houseName}</Badge>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">Unassigned</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right pr-6">
                        <Select value={s.houseId || ''} onValueChange={(val) => handleAllocateStudentHouse(s.id, val)}>
                          <SelectTrigger className="w-48 h-8 text-xs rounded-xl font-bold ml-auto"><SelectValue placeholder="Assign House" /></SelectTrigger>
                          <SelectContent className="rounded-xl">
                            {houses.map(h => (
                              <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* DIALOG: NEW HOUSE */}
      <Dialog open={isNewHouseOpen} onOpenChange={setIsNewHouseOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-black text-xl">Create Student House</DialogTitle>
            <DialogDescription className="text-xs">Add a new house to institutional co-curricular competition.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-[10px] font-black uppercase">House Name *</Label>
              <Input value={houseName} onChange={e => setHouseName(e.target.value)} placeholder="e.g. Baba Zorawar Singh Ji House" className="rounded-xl h-10 mt-1" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[10px] font-black uppercase">Abbreviation Code *</Label>
                <Input value={houseCode} onChange={e => setHouseCode(e.target.value)} placeholder="e.g. ZS" className="rounded-xl h-10 mt-1 font-mono uppercase" />
              </div>
              <div>
                <Label className="text-[10px] font-black uppercase">House Color</Label>
                <Input type="color" value={houseColor} onChange={e => setHouseColor(e.target.value)} className="rounded-xl h-10 mt-1 p-1 cursor-pointer" />
              </div>
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">House Master (Faculty)</Label>
              <Select value={houseMasterId} onValueChange={setHouseMasterId}>
                <SelectTrigger className="rounded-xl h-10 mt-1"><SelectValue placeholder="Select Faculty" /></SelectTrigger>
                <SelectContent className="rounded-xl max-h-56">
                  {(employees || []).map(e => (
                    <SelectItem key={e.id} value={e.id}>{e.name} ({e.designation})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">House Motto</Label>
              <Input value={houseMotto} onChange={e => setHouseMotto(e.target.value)} placeholder="e.g. Valour &amp; Truth" className="rounded-xl h-10 mt-1" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNewHouseOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleCreateHouse} className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold">Create House</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: AWARD POINTS */}
      <Dialog open={isAwardPointsOpen} onOpenChange={setIsAwardPointsOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-black text-xl">Award House Points</DialogTitle>
            <DialogDescription className="text-xs">Add scored points to house leaderboard for extracurricular excellence.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-[10px] font-black uppercase">Target House *</Label>
              <Select value={targetHouseId} onValueChange={setTargetHouseId}>
                <SelectTrigger className="rounded-xl h-10 mt-1 font-bold"><SelectValue placeholder="Select House" /></SelectTrigger>
                <SelectContent className="rounded-xl">
                  {houses.map(h => (
                    <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[10px] font-black uppercase">Category</Label>
                <Select value={pointCategory} onValueChange={(v: any) => setPointCategory(v)}>
                  <SelectTrigger className="rounded-xl h-10 mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="Sports">Sports &amp; Athletics</SelectItem>
                    <SelectItem value="Academics">Academics &amp; Quiz</SelectItem>
                    <SelectItem value="Discipline">Discipline &amp; Uniform</SelectItem>
                    <SelectItem value="Gatka">Gatka &amp; Martial Arts</SelectItem>
                    <SelectItem value="Divinity">Divinity &amp; Gurbani</SelectItem>
                    <SelectItem value="Cultural">Cultural &amp; Debate</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[10px] font-black uppercase">Points Amount *</Label>
                <Input type="number" min={1} value={pointsAmount} onChange={e => setPointsAmount(Number(e.target.value))} className="rounded-xl h-10 mt-1 font-black" />
              </div>
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Candidate (Optional)</Label>
              <Select value={awardStudentId} onValueChange={setAwardStudentId}>
                <SelectTrigger className="rounded-xl h-10 mt-1"><SelectValue placeholder="Select Student (Optional)" /></SelectTrigger>
                <SelectContent className="rounded-xl max-h-56">
                  {(students || []).slice(0, 100).map(s => (
                    <SelectItem key={s.id} value={s.id}>{s.name} ({s.admissionNo})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Citation / Reason *</Label>
              <Input value={pointReason} onChange={e => setPointReason(e.target.value)} placeholder="e.g. 1st Place in 100m Sprint" className="rounded-xl h-10 mt-1" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAwardPointsOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleAwardPoints} className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold">Award Points</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
