"use client";

import React, { useState, useEffect } from "react";
import { useData } from "@/context/data-context";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  Plus,
  Search,
  Sparkles,
  UserCheck,
  FileText,
  AlertCircle,
  Tag,
  Building,
} from "lucide-react";
import { DigitalDiaryEntry } from "@/lib/types";

const LOCAL_STORAGE_KEY = "sgpc_digital_diary_entries";

const DEFAULT_ENTRIES: DigitalDiaryEntry[] = [
  {
    id: "diary-1",
    branchId: "branch-main",
    branchName: "Sri Guru Ram Das Institute",
    class: "10th",
    section: "A",
    subject: "Mathematics",
    teacherId: "t-1",
    teacherName: "Prof. Gurpreet Singh",
    date: new Date().toISOString().split("T")[0],
    topicCovered: "Quadratic Equations - Derivation & Real roots verification",
    homeworkAssigned: "Solve Exercise 4.3 questions 1 to 8 in notebook. Submit on Monday.",
    submissionDeadline: new Date(Date.now() + 86400000 * 2).toISOString().split("T")[0],
    status: "published",
    attachments: ["quad_formulas.pdf"],
    remarks: "Students must show rough work for each step.",
    createdAt: new Date().toISOString(),
  },
  {
    id: "diary-2",
    branchId: "branch-main",
    branchName: "Sri Guru Ram Das Institute",
    class: "10th",
    section: "B",
    subject: "Science",
    teacherId: "t-2",
    teacherName: "Dr. Amandeep Kaur",
    date: new Date().toISOString().split("T")[0],
    topicCovered: "Light - Reflection through spherical mirrors and ray tracing",
    homeworkAssigned: "Draw ray diagrams for concave mirror with object at C, F, and infinity.",
    submissionDeadline: new Date(Date.now() + 86400000).toISOString().split("T")[0],
    status: "published",
    remarks: "Bring geometry scale and compass tomorrow.",
    createdAt: new Date().toISOString(),
  },
  {
    id: "diary-3",
    branchId: "branch-main",
    branchName: "Sri Guru Ram Das Institute",
    class: "12th",
    section: "Non-Med",
    subject: "Physics",
    teacherId: "t-3",
    teacherName: "S. Harpreet Singh",
    date: new Date().toISOString().split("T")[0],
    topicCovered: "Electromagnetic Induction - Faraday's Laws & Lenz's Law demo",
    homeworkAssigned: "Practice numerical problems from NCERT Chapter 6 (Q1 to Q12).",
    submissionDeadline: new Date(Date.now() + 86400000 * 3).toISOString().split("T")[0],
    status: "published",
    createdAt: new Date().toISOString(),
  },
];

export function DigitalDiaryHub() {
  const { currentUser, currentUserProfile } = useData();
  const { toast } = useToast();
  const [entries, setEntries] = useState<DigitalDiaryEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedClass, setSelectedClass] = useState("all");
  const [selectedSubject, setSelectedSubject] = useState("all");
  const [isAddOpen, setIsAddOpen] = useState(false);

  // New entry form state
  const [newEntry, setNewEntry] = useState<Partial<DigitalDiaryEntry>>({
    class: "10th",
    section: "A",
    subject: "Mathematics",
    topicCovered: "",
    homeworkAssigned: "",
    submissionDeadline: new Date(Date.now() + 86400000).toISOString().split("T")[0],
    remarks: "",
    status: "published",
  });

  useEffect(() => {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (stored) {
        setEntries(JSON.parse(stored));
      } else {
        setEntries(DEFAULT_ENTRIES);
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(DEFAULT_ENTRIES));
      }
    } catch {
      setEntries(DEFAULT_ENTRIES);
    }
  }, []);

  const saveEntries = (updated: DigitalDiaryEntry[]) => {
    setEntries(updated);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const handleCreateEntry = () => {
    if (!newEntry.topicCovered || !newEntry.homeworkAssigned) {
      toast({ variant: "destructive", title: "Missing Information", description: "Please enter the topic covered and homework assigned" });
      return;
    }

    const created: DigitalDiaryEntry = {
      id: `diary-${Date.now()}`,
      branchId: currentUserProfile?.branchId || "branch-main",
      branchName: currentUserProfile?.branchName || "SGPC Ledger Branch",
      class: newEntry.class || "10th",
      section: newEntry.section || "A",
      subject: newEntry.subject || "General",
      teacherId: currentUser?.uid || "staff-curr",
      teacherName: currentUserProfile?.displayName || currentUser?.displayName || "Faculty Member",
      date: new Date().toISOString().split("T")[0],
      topicCovered: newEntry.topicCovered || "",
      homeworkAssigned: newEntry.homeworkAssigned || "",
      submissionDeadline: newEntry.submissionDeadline,
      status: (newEntry.status as any) || "published",
      remarks: newEntry.remarks,
      createdAt: new Date().toISOString(),
    };

    const updated = [created, ...entries];
    saveEntries(updated);
    toast({ title: "Entry Published", description: "Digital Diary entry published to Branch & Staff Portal" });
    setIsAddOpen(false);
    setNewEntry({
      class: "10th",
      section: "A",
      subject: "Mathematics",
      topicCovered: "",
      homeworkAssigned: "",
      submissionDeadline: new Date(Date.now() + 86400000).toISOString().split("T")[0],
      remarks: "",
      status: "published",
    });
  };

  const filteredEntries = entries.filter((e) => {
    const matchesSearch =
      e.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.topicCovered.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.homeworkAssigned.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.teacherName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesClass = selectedClass === "all" || e.class === selectedClass;
    const matchesSub = selectedSubject === "all" || e.subject === selectedSubject;
    return matchesSearch && matchesClass && matchesSub;
  });

  const uniqueClasses = Array.from(new Set(entries.map((e) => e.class || e.className || e.classId).filter(Boolean))) as string[];
  const uniqueSubjects = Array.from(new Set(entries.map((e) => e.subject).filter(Boolean))) as string[];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col gap-4 rounded-xl border border-primary/20 bg-gradient-to-r from-emerald-950/40 via-background to-teal-950/30 p-6 shadow-sm backdrop-blur md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-400">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Digital Classroom Ledger</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Digital Diary & Daily Homework
          </h1>
          <p className="text-sm text-muted-foreground">
            Assign homework, document classroom lectures, track submission dates, and sync seamlessly across branch and staff portals.
          </p>
        </div>

        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
          <DialogTrigger asChild>
            <Button className="h-10 gap-2 bg-emerald-600 font-semibold text-white hover:bg-emerald-700 shadow-md">
              <Plus className="h-4 w-4" />
              <span>New Diary Entry</span>
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-emerald-500" />
                <span>Post Digital Diary & Homework</span>
              </DialogTitle>
              <DialogDescription>
                Assign daily lectures, syllabus progress, and home assignments to students.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-2">
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Class</label>
                  <Select
                    value={newEntry.class}
                    onValueChange={(val) => setNewEntry({ ...newEntry, class: val })}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Class" />
                    </SelectTrigger>
                    <SelectContent>
                      {["9th", "10th", "11th-Sci", "11th-Com", "12th-Sci", "12th-Arts"].map((c) => (
                        <SelectItem key={c} value={c}>
                          Class {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Section</label>
                  <Select
                    value={newEntry.section}
                    onValueChange={(val) => setNewEntry({ ...newEntry, section: val })}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Sec" />
                    </SelectTrigger>
                    <SelectContent>
                      {["A", "B", "C", "D", "General"].map((s) => (
                        <SelectItem key={s} value={s}>
                          Section {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Subject</label>
                  <Input
                    className="h-9"
                    value={newEntry.subject}
                    onChange={(e) => setNewEntry({ ...newEntry, subject: e.target.value })}
                    placeholder="e.g. Mathematics"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Classroom Lecture / Topic Covered today *
                </label>
                <Input
                  value={newEntry.topicCovered}
                  onChange={(e) => setNewEntry({ ...newEntry, topicCovered: e.target.value })}
                  placeholder="e.g., Chapter 4: Quadratic Equations - Derivation & Formulas"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Homework Assigned *
                </label>
                <Textarea
                  rows={3}
                  value={newEntry.homeworkAssigned}
                  onChange={(e) => setNewEntry({ ...newEntry, homeworkAssigned: e.target.value })}
                  placeholder="Detail the exercises, page numbers, essay questions, or projects..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Submission Deadline</label>
                  <Input
                    type="date"
                    className="h-9"
                    value={newEntry.submissionDeadline}
                    onChange={(e) => setNewEntry({ ...newEntry, submissionDeadline: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Publish Status</label>
                  <Select
                    value={newEntry.status}
                    onValueChange={(val: any) => setNewEntry({ ...newEntry, status: val })}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="published">Publish Immediately</SelectItem>
                      <SelectItem value="draft">Save as Draft</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Additional Instructions / Remarks (Optional)
                </label>
                <Input
                  value={newEntry.remarks}
                  onChange={(e) => setNewEntry({ ...newEntry, remarks: e.target.value })}
                  placeholder="e.g. Bring formula notebook; parent signature required"
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setIsAddOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleCreateEntry} className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                Publish Entry
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Filter and stats row */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card className="border-border/60 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Total Diary Entries</p>
              <h3 className="text-2xl font-bold mt-1">{entries.length}</h3>
            </div>
            <div className="rounded-full bg-emerald-500/10 p-2.5 text-emerald-400">
              <BookOpen className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/60 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Active Classes</p>
              <h3 className="text-2xl font-bold mt-1">{uniqueClasses.length}</h3>
            </div>
            <div className="rounded-full bg-blue-500/10 p-2.5 text-blue-400">
              <Building className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/60 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Subjects Monitored</p>
              <h3 className="text-2xl font-bold mt-1">{uniqueSubjects.length}</h3>
            </div>
            <div className="rounded-full bg-amber-500/10 p-2.5 text-amber-400">
              <Tag className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/60 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Pending Submissions</p>
              <h3 className="text-2xl font-bold mt-1 text-emerald-500">
                {entries.filter((e) => e.submissionDeadline && new Date(e.submissionDeadline) >= new Date()).length}
              </h3>
            </div>
            <div className="rounded-full bg-purple-500/10 p-2.5 text-purple-400">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-sm md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search diary by topic, homework, subject or teacher..."
            className="pl-9"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedClass} onValueChange={setSelectedClass}>
            <SelectTrigger className="w-[140px]">
              <Filter className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
              <SelectValue placeholder="All Classes" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Classes</SelectItem>
              {uniqueClasses.map((c) => (
                <SelectItem key={c} value={c}>
                  Class {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedSubject} onValueChange={setSelectedSubject}>
            <SelectTrigger className="w-[150px]">
              <Tag className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
              <SelectValue placeholder="All Subjects" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Subjects</SelectItem>
              {uniqueSubjects.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Diary Feed List */}
      <div className="space-y-4">
        {filteredEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-14 text-center">
            <BookOpen className="h-10 w-10 text-muted-foreground/60" />
            <h3 className="mt-3 text-lg font-semibold">No Diary Entries Found</h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm">
              No daily homework or lecture notes match your filter criteria. Click "New Diary Entry" to assign homework.
            </p>
          </div>
        ) : (
          filteredEntries.map((entry) => (
            <Card
              key={entry.id}
              className="border-border/70 hover:border-emerald-500/40 transition-all shadow-sm overflow-hidden"
            >
              <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-teal-400 to-primary" />
              <CardHeader className="pb-3 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-400 font-semibold">
                      Class {entry.class} - {entry.section}
                    </Badge>
                    <Badge variant="secondary" className="font-semibold">
                      {entry.subject}
                    </Badge>
                    <Badge variant="outline" className="text-xs text-muted-foreground">
                      <Calendar className="mr-1 h-3 w-3 inline" />
                      {entry.date}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2">
                    {entry.submissionDeadline && (
                      <span className="flex items-center gap-1 text-xs font-medium text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                        <Clock className="h-3 w-3" />
                        Due: {entry.submissionDeadline}
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground flex items-center gap-1 font-medium">
                      <UserCheck className="h-3 w-3" />
                      {entry.teacherName}
                    </span>
                  </div>
                </div>
                <CardTitle className="text-lg font-semibold mt-2 text-foreground flex items-center gap-2">
                  <FileText className="h-4 w-4 text-emerald-400" />
                  <span>Topic: {entry.topicCovered}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pb-4">
                <div className="rounded-lg bg-muted/40 p-3.5 border border-border/60">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-400/90 mb-1">
                    Homework / Home Assignment:
                  </div>
                  <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">
                    {entry.homeworkAssigned}
                  </p>
                </div>

                {entry.remarks && (
                  <div className="flex items-start gap-2 text-xs text-muted-foreground bg-secondary/30 p-2 rounded">
                    <AlertCircle className="h-3.5 w-3.5 text-blue-400 mt-0.5 flex-shrink-0" />
                    <span><strong>Note:</strong> {entry.remarks}</span>
                  </div>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
