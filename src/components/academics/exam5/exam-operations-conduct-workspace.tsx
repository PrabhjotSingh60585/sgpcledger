'use client';

import * as React from 'react';
import {
  AlertTriangle,
  BookCheck,
  CalendarClock,
  CheckCircle2,
  DoorOpen,
  Download,
  Printer,
  QrCode,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { exportDateSheetPdf } from '@/lib/academics/exam-pdf-engine';

interface ExamOperationsConductWorkspaceProps {
  exams: any[];
  activeExam: any;
  onSelectExam: (examId: string) => void;
  classStudents: any[];
  staffList: any[];
  rooms: any[];
  seatingPlans: any[];
  admitCards: any[];
  qrImages: Record<string, string>;
  timetableRows: any[];
  conductLogs: any[];
  incidents: any[];
  onSaveRoom: (room: { name: string; capacity: number; floor: string }) => Promise<void>;
  onGenerateSeating: (roomId: string, invigilator: string) => Promise<void>;
  onIssueAdmitCards: () => Promise<void>;
  onVerifyAdmitToken: (token: string) => Promise<any>;
  onSaveConductLog: (log: Record<string, unknown>) => Promise<void>;
  onSaveIncident: (inc: Record<string, unknown>) => Promise<void>;
  busy: boolean;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function ExamOperationsConductWorkspace({
  exams,
  activeExam,
  onSelectExam,
  classStudents,
  staffList,
  rooms,
  seatingPlans,
  admitCards,
  qrImages,
  timetableRows,
  conductLogs,
  incidents,
  onSaveRoom,
  onGenerateSeating,
  onIssueAdmitCards,
  onVerifyAdmitToken,
  onSaveConductLog,
  onSaveIncident,
  busy,
  onNotice,
  onError,
}: ExamOperationsConductWorkspaceProps) {
  const [subTab, setSubTab] = React.useState<'seating' | 'conduct' | 'admit'>('seating');
  const [roomForm, setRoomForm] = React.useState({ name: '', capacity: '30', floor: '' });
  const [dutyForm, setDutyForm] = React.useState({ roomId: '', invigilator: '' });
  const [scanToken, setScanToken] = React.useState('');
  const [scanResult, setScanResult] = React.useState<any>(null);
  const [scanBusy, setScanBusy] = React.useState(false);

  const [conductForm, setConductForm] = React.useState({
    roomName: '',
    invigilator: '',
    presentCount: '',
    absentCount: '',
    issuedBooklets: '',
    collectedBooklets: '',
    remarks: '',
  });
  const [incidentForm, setIncidentForm] = React.useState({
    category: 'Unfair Means',
    studentName: '',
    roomName: '',
    severity: 'Medium',
    description: '',
    actionTaken: '',
  });

  const handleRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cap = Number(roomForm.capacity);
    if (!roomForm.name.trim() || !Number.isInteger(cap) || cap < 1) {
      onError('Enter a valid room name and positive capacity.');
      return;
    }
    await onSaveRoom({ name: roomForm.name.trim(), capacity: cap, floor: roomForm.floor.trim() });
    setRoomForm({ name: '', capacity: '30', floor: '' });
  };

  const handleVerifyToken = async () => {
    if (!scanToken.trim()) {
      onError('Scan or paste an admit-card QR payload first.');
      return;
    }
    setScanBusy(true);
    try {
      const res = await onVerifyAdmitToken(scanToken.trim());
      setScanResult(res);
      setScanToken('');
    } finally {
      setScanBusy(false);
    }
  };

  const handleConductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeExam) {
      onError('Select an examination first.');
      return;
    }
    const issued = Number(conductForm.issuedBooklets || 0);
    const collected = Number(conductForm.collectedBooklets || 0);
    if (collected > issued) {
      onError('Collected answer booklets cannot exceed issued booklets.');
      return;
    }
    await onSaveConductLog({
      examId: activeExam.id,
      examName: activeExam.name,
      className: activeExam.className,
      subject: activeExam.subject,
      roomName: conductForm.roomName.trim() || 'Main Hall',
      invigilator: conductForm.invigilator.trim(),
      presentCount: Number(conductForm.presentCount || 0),
      absentCount: Number(conductForm.absentCount || 0),
      issuedBooklets: issued,
      collectedBooklets: collected,
      unusedBooklets: Math.max(0, issued - collected),
      remarks: conductForm.remarks.trim(),
    });
    setConductForm({
      roomName: '',
      invigilator: '',
      presentCount: '',
      absentCount: '',
      issuedBooklets: '',
      collectedBooklets: '',
      remarks: '',
    });
    onNotice('Examination conduct & answer-sheet custody log saved.');
  };

  const handleIncidentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeExam || !incidentForm.description.trim()) {
      onError('Select an examination and enter incident details.');
      return;
    }
    await onSaveIncident({
      examId: activeExam.id,
      examName: activeExam.name,
      className: activeExam.className,
      ...incidentForm,
      status: 'reported',
    });
    setIncidentForm({
      category: 'Unfair Means',
      studentName: '',
      roomName: '',
      severity: 'Medium',
      description: '',
      actionTaken: '',
    });
    onNotice('Examination incident recorded in audit log.');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-card p-3">
        <select
          aria-label="Operations Examination"
          className="rounded-lg border bg-background p-2 text-sm font-medium"
          value={activeExam?.id || ''}
          onChange={(e) => onSelectExam(e.target.value)}
        >
          <option value="">Select examination…</option>
          {exams.map((ex) => (
            <option key={ex.id} value={ex.id}>
              {ex.name} · {ex.className} · {ex.subject}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!timetableRows.length}
            onClick={() => void exportDateSheetPdf(timetableRows)}
          >
            <Download className="mr-1.5 h-3.5 w-3.5" /> Date Sheet PDF
          </Button>
          <Badge variant="secondary">
            <Users className="mr-1 h-3 w-3" /> Roster: {classStudents.length} students
          </Badge>
        </div>
      </div>

      <Tabs value={subTab} onValueChange={(v) => setSubTab(v as any)} className="space-y-4">
        <TabsList className="rounded-xl border bg-muted/50 p-1">
          <TabsTrigger value="seating" className="text-xs font-semibold">
            Rooms, Seating &amp; Invigilation
          </TabsTrigger>
          <TabsTrigger value="conduct" className="text-xs font-semibold">
            Exam Conduct, Booklets &amp; Incidents ({conductLogs.length + incidents.length})
          </TabsTrigger>
          <TabsTrigger value="admit" className="text-xs font-semibold">
            QR Admit Cards &amp; Gate Check ({admitCards.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="seating" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <DoorOpen className="h-4 w-4 text-primary" /> Examination Rooms
                </CardTitle>
                <CardDescription>Register room capacity before generating roll-number seating plans.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <form onSubmit={handleRoomSubmit} className="grid gap-2 sm:grid-cols-3">
                  <Input
                    required
                    placeholder="Room name"
                    value={roomForm.name}
                    onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                  />
                  <Input
                    required
                    type="number"
                    min="1"
                    placeholder="Capacity"
                    value={roomForm.capacity}
                    onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })}
                  />
                  <Input
                    placeholder="Floor / Block"
                    value={roomForm.floor}
                    onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })}
                  />
                  <Button disabled={busy} type="submit" className="sm:col-span-3">
                    Add Examination Room
                  </Button>
                </form>
                <div className="max-h-48 space-y-2 overflow-y-auto">
                  {rooms.map((r) => (
                    <div key={r.id} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                      <span>
                        <b>{r.name}</b> · {r.floor || 'Ground'}
                      </span>
                      <Badge>{r.capacity} seats</Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarClock className="h-4 w-4 text-primary" /> Seating &amp; Invigilation Duty
                </CardTitle>
                <CardDescription>
                  Allocates numbered seats by Roll Number and assigns invigilators from Staff Management.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <select
                  className="w-full rounded-lg border bg-background p-2 text-sm"
                  value={dutyForm.roomId}
                  onChange={(e) => setDutyForm({ ...dutyForm, roomId: e.target.value })}
                >
                  <option value="">Select room…</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} · {r.capacity} seats
                    </option>
                  ))}
                </select>
                {staffList.length > 0 ? (
                  <select
                    className="w-full rounded-lg border bg-background p-2 text-sm"
                    value={dutyForm.invigilator}
                    onChange={(e) => setDutyForm({ ...dutyForm, invigilator: e.target.value })}
                  >
                    <option value="">Select invigilator from Staff roster…</option>
                    {staffList.map((st, idx) => {
                      const name = st.name || st.fullName || st.displayName || `Staff ${idx + 1}`;
                      return (
                        <option key={st.id || idx} value={name}>
                          {name} {st.designation ? `(${st.designation})` : ''}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <Input
                    placeholder="Invigilator name / Staff ID"
                    value={dutyForm.invigilator}
                    onChange={(e) => setDutyForm({ ...dutyForm, invigilator: e.target.value })}
                  />
                )}
                <Button
                  disabled={busy || !activeExam || !dutyForm.roomId}
                  onClick={() => void onGenerateSeating(dutyForm.roomId, dutyForm.invigilator)}
                >
                  Generate Seating Plan
                </Button>
              </CardContent>
            </Card>
          </div>

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Saved Seating Plans ({seatingPlans.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {seatingPlans.map((p) => (
                <div key={p.id} className="rounded-xl border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-sm">
                      {p.examName} · {p.roomName}
                    </span>
                    <Badge>{p.seats?.length || 0} seats</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {p.examDate} · {p.className} · Invigilator: {p.invigilator || 'Unassigned'}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                    {(p.seats || []).map((seat: any) => (
                      <div key={seat.studentId} className="rounded border p-2 text-xs">
                        <span className="font-mono text-[11px] text-primary">{seat.seatNumber}</span>
                        <span className="block font-semibold truncate">{seat.studentName}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {!seatingPlans.length && (
                <p className="py-6 text-center text-sm text-muted-foreground">No seating plans created yet.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="conduct" className="grid gap-4 lg:grid-cols-2">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BookCheck className="h-4 w-4 text-primary" /> Attendance &amp; Answer-Sheet Custody
              </CardTitle>
              <CardDescription>
                Record room-wise present/absent counts and answer-booklet distribution &amp; collection.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={handleConductSubmit} className="grid gap-2.5 sm:grid-cols-2">
                <Input
                  placeholder="Room / Hall"
                  value={conductForm.roomName}
                  onChange={(e) => setConductForm({ ...conductForm, roomName: e.target.value })}
                />
                <Input
                  placeholder="Chief Invigilator"
                  value={conductForm.invigilator}
                  onChange={(e) => setConductForm({ ...conductForm, invigilator: e.target.value })}
                />
                <Input
                  type="number"
                  min="0"
                  placeholder="Present students"
                  value={conductForm.presentCount}
                  onChange={(e) => setConductForm({ ...conductForm, presentCount: e.target.value })}
                />
                <Input
                  type="number"
                  min="0"
                  placeholder="Absent students"
                  value={conductForm.absentCount}
                  onChange={(e) => setConductForm({ ...conductForm, absentCount: e.target.value })}
                />
                <Input
                  type="number"
                  min="0"
                  placeholder="Booklets issued"
                  value={conductForm.issuedBooklets}
                  onChange={(e) => setConductForm({ ...conductForm, issuedBooklets: e.target.value })}
                />
                <Input
                  type="number"
                  min="0"
                  placeholder="Booklets collected"
                  value={conductForm.collectedBooklets}
                  onChange={(e) => setConductForm({ ...conductForm, collectedBooklets: e.target.value })}
                />
                <Input
                  className="sm:col-span-2"
                  placeholder="Custody / seal remarks"
                  value={conductForm.remarks}
                  onChange={(e) => setConductForm({ ...conductForm, remarks: e.target.value })}
                />
                <Button type="submit" disabled={!activeExam || busy} className="sm:col-span-2">
                  Record Conduct &amp; Booklet Log
                </Button>
              </form>

              <div className="max-h-56 space-y-2 overflow-y-auto border-t pt-3">
                {conductLogs.map((log) => (
                  <div key={log.id} className="rounded-lg border p-2.5 text-xs">
                    <div className="flex justify-between font-bold">
                      <span>
                        {log.examName} · {log.roomName}
                      </span>
                      <Badge variant="outline">
                        Collected {log.collectedBooklets}/{log.issuedBooklets}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      Present: {log.presentCount} · Absent: {log.absentCount} · Invigilator: {log.invigilator || '—'}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-4 w-4 text-amber-500" /> Examination Incident Register
              </CardTitle>
              <CardDescription>
                Log unfair means, late arrivals, medical emergencies, or paper discrepancies.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={handleIncidentSubmit} className="grid gap-2.5 sm:grid-cols-2">
                <select
                  className="rounded-lg border bg-background p-2 text-sm"
                  value={incidentForm.category}
                  onChange={(e) => setIncidentForm({ ...incidentForm, category: e.target.value })}
                >
                  <option>Unfair Means</option>
                  <option>Late Arrival</option>
                  <option>Medical / Scribe</option>
                  <option>Paper Discrepancy</option>
                  <option>Other</option>
                </select>
                <select
                  className="rounded-lg border bg-background p-2 text-sm"
                  value={incidentForm.severity}
                  onChange={(e) => setIncidentForm({ ...incidentForm, severity: e.target.value })}
                >
                  <option>Low</option>
                  <option>Medium</option>
                  <option>High</option>
                </select>
                <Input
                  placeholder="Student name / Roll No."
                  value={incidentForm.studentName}
                  onChange={(e) => setIncidentForm({ ...incidentForm, studentName: e.target.value })}
                />
                <Input
                  placeholder="Room"
                  value={incidentForm.roomName}
                  onChange={(e) => setIncidentForm({ ...incidentForm, roomName: e.target.value })}
                />
                <textarea
                  required
                  className="min-h-16 rounded-lg border bg-background p-2 text-sm sm:col-span-2"
                  placeholder="Incident description…"
                  value={incidentForm.description}
                  onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })}
                />
                <Input
                  className="sm:col-span-2"
                  placeholder="Immediate action taken"
                  value={incidentForm.actionTaken}
                  onChange={(e) => setIncidentForm({ ...incidentForm, actionTaken: e.target.value })}
                />
                <Button type="submit" disabled={!activeExam || busy} className="sm:col-span-2">
                  Log Incident
                </Button>
              </form>

              <div className="max-h-56 space-y-2 overflow-y-auto border-t pt-3">
                {incidents.map((inc) => (
                  <div key={inc.id} className="rounded-lg border p-2.5 text-xs">
                    <div className="flex justify-between font-bold">
                      <span>
                        {inc.category} ({inc.severity})
                      </span>
                      <Badge variant={inc.severity === 'High' ? 'destructive' : 'secondary'}>
                        {inc.roomName || 'General'}
                      </Badge>
                    </div>
                    <p>{inc.description}</p>
                    {inc.studentName && <p className="text-muted-foreground">Student: {inc.studentName}</p>}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="admit" className="space-y-4">
          <Card className="rounded-2xl print:hidden">
            <CardHeader>
              <CardTitle className="text-base">QR Admit Card Issuance &amp; Gate Verification</CardTitle>
              <CardDescription>
                Issues cryptographically random QR admit cards with live Student Fee Clearance check.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button disabled={busy || !activeExam} onClick={() => void onIssueAdmitCards()}>
                  <QrCode className="mr-2 h-4 w-4" /> Issue QR Admit Cards
                </Button>
                <Button variant="outline" disabled={!Object.keys(qrImages).length} onClick={() => window.print()}>
                  <Printer className="mr-2 h-4 w-4" /> Print Batch
                </Button>
              </div>
              <div className="rounded-xl border p-3 space-y-2">
                <p className="text-xs font-bold">Staff QR Scanner / Token Verifier</p>
                <textarea
                  className="min-h-16 w-full rounded-lg border bg-background p-2 text-xs"
                  value={scanToken}
                  onChange={(e) => setScanToken(e.target.value)}
                  placeholder="Scan QR or paste 64-character token…"
                />
                <Button size="sm" disabled={scanBusy || !scanToken.trim()} onClick={() => void handleVerifyToken()}>
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                  {scanBusy ? 'Verifying…' : 'Verify & Check In'}
                </Button>
                {scanResult && (
                  <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-2.5 text-xs text-emerald-900">
                    <b>{scanResult.status}</b> — {scanResult.studentName} ({scanResult.className}) · {scanResult.examName}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <div id="admit-card-print" className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
            {admitCards
              .filter((c) => qrImages[c.id])
              .map((c) => (
                <div key={c.id} className="rounded-xl border-2 border-dashed p-4 text-center text-sm print:break-after-page">
                  <h2 className="font-black">S.G.P.C. INSTITUTION</h2>
                  <b>EXAMINATION ADMIT CARD</b>
                  <p>
                    {c.examName} · {c.examDate}
                  </p>
                  <p className="mt-2 text-left text-xs">
                    Student: {c.studentName}
                    <br />
                    Admission: {c.admissionNo || '—'} · Roll No.: {c.rollNo || '—'}
                    <br />
                    Class: {c.className} · Fee Status: {c.feeClearanceStatus || 'Checked'}
                  </p>
                  <img src={qrImages[c.id]} alt="Admit card QR code" className="mx-auto mt-3 h-32 w-32" />
                  <p className="break-all text-[9px] text-muted-foreground">{c.token}</p>
                </div>
              ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
