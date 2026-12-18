'use client';

import * as React from 'react';
import { useFirestore } from '@/firebase';
import { collection, addDoc, query, where, getDocs } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  MessageSquare,
  Send,
  Loader2,
  CheckCircle2,
  HelpCircle,
  GraduationCap,
  ShieldCheck,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { format } from 'date-fns';
import { cleanFirestoreData } from '@/lib/utils';
import type { Student } from '@/lib/types';

export type StudentFeedbackTicket = {
  id: string;
  ticketNo: string;
  studentId: string;
  studentName: string;
  studentRollNo?: string;
  className?: string;
  branchId?: string;
  category: 'Academic & Curriculum' | 'Classroom Facilities' | 'Transport & Bus' | 'Library & Lab' | 'Sports & Extracurricular' | 'General Suggestion';
  priority: 'Normal' | 'Urgent';
  subject: string;
  description: string;
  status: 'Submitted' | 'Under Review' | 'Resolved';
  resolutionSummary?: string;
  createdAt: string;
};

interface StudentGrievancePortalProps {
  currentStudent: Student | null;
  userEmail?: string;
  userUid?: string;
}

export function StudentGrievancePortal({ currentStudent, userEmail, userUid }: StudentGrievancePortalProps) {
  const firestore = useFirestore();
  const { toast } = useToast();

  const [category, setCategory] = React.useState<StudentFeedbackTicket['category']>('Academic & Curriculum');
  const [priority, setPriority] = React.useState<'Normal' | 'Urgent'>('Normal');
  const [subject, setSubject] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [tickets, setTickets] = React.useState<StudentFeedbackTicket[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);

  const loadStudentTickets = React.useCallback(async () => {
    if (!firestore || !currentStudent) return;
    setIsLoading(true);
    try {
      const colRef = collection(firestore, 'student_grievances');
      const q = query(colRef, where('studentId', '==', currentStudent.id));
      const snap = await getDocs(q);
      const list: StudentFeedbackTicket[] = [];
      snap.forEach((doc) => {
        list.push({ id: doc.id, ...(doc.data() as any) });
      });
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      setTickets(list);
    } catch (err) {
      console.warn('Failed to load student grievances:', err);
    } finally {
      setIsLoading(false);
    }
  }, [firestore, currentStudent]);

  React.useEffect(() => {
    loadStudentTickets();
  }, [loadStudentTickets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStudent) {
      toast({ variant: 'destructive', title: 'Student Required', description: 'Please select a student record.' });
      return;
    }
    if (!subject.trim() || !description.trim()) {
      toast({ variant: 'destructive', title: 'Missing Information', description: 'Please provide both subject and details.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const ticketNo = `STU-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
      const payload: any = {
        ticketNo,
        studentId: currentStudent.id,
        studentName: currentStudent.name,
        category,
        priority,
        subject: subject.trim(),
        description: description.trim(),
        status: 'Submitted',
        createdAt: new Date().toISOString(),
      };
      if (currentStudent.rollNumber) payload.studentRollNo = currentStudent.rollNumber;
      if (currentStudent.className || currentStudent.classId) payload.className = currentStudent.className || currentStudent.classId;
      if (currentStudent.branchId) payload.branchId = currentStudent.branchId;

      await addDoc(collection(firestore, 'student_grievances'), cleanFirestoreData(payload));
      toast({
        title: 'Feedback Submitted 🎓',
        description: `Your ticket (${ticketNo}) has been submitted to institutional academic authorities.`,
      });

      setSubject('');
      setDescription('');
      loadStudentTickets();
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Submission Error', description: (err instanceof Error ? err.message : String(err)) || 'Failed to submit feedback.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pt-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-600/30">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-black uppercase tracking-tight text-slate-900 dark:text-white">
              Student & Parent Academic Grievances
            </h2>
            <p className="text-xs text-muted-foreground font-medium">
              Confidential academic concerns, classroom environment feedback, and school facility queries
            </p>
          </div>
        </div>
        <Badge variant="outline" className="border-indigo-300 text-indigo-700 bg-indigo-50 font-bold px-3 py-1">
          Confidential Student Channel
        </Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form Card */}
        <Card className="lg:col-span-6 rounded-3xl border-slate-200 dark:border-slate-800 shadow-md bg-white dark:bg-slate-900 overflow-hidden">
          <CardHeader className="bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 p-5">
            <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-indigo-600" /> Submit Student Concern / Suggestion
            </CardTitle>
            <CardDescription className="text-xs">
              For student: <b className="text-indigo-600">{currentStudent?.name || 'Selected Student'}</b> ({currentStudent?.className || 'Class'})
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Category</Label>
                  <Select value={category} onValueChange={(val: any) => setCategory(val)}>
                    <SelectTrigger className="h-10 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs font-bold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="Academic & Curriculum">Academic & Curriculum</SelectItem>
                      <SelectItem value="Classroom Facilities">Classroom Facilities</SelectItem>
                      <SelectItem value="Transport & Bus">Transport & Bus</SelectItem>
                      <SelectItem value="Library & Lab">Library & Lab</SelectItem>
                      <SelectItem value="Sports & Extracurricular">Sports & Extracurricular</SelectItem>
                      <SelectItem value="General Suggestion">General Suggestion</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Priority Level</Label>
                  <Select value={priority} onValueChange={(val: any) => setPriority(val)}>
                    <SelectTrigger className="h-10 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs font-bold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="Normal">Normal Inquiry</SelectItem>
                      <SelectItem value="Urgent">Urgent / Needs Action</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Subject / Heading</Label>
                <Input
                  placeholder="e.g. Science lab equipment / School bus route timing"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="h-10 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Detailed Description</Label>
                <Textarea
                  placeholder="Explain the suggestion, academic concern, or infrastructure issue..."
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="rounded-xl bg-slate-50 dark:bg-slate-800 text-xs resize-none"
                />
              </div>

              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider shadow-md flex items-center justify-center gap-2"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Submit Student Feedback
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Existing Submissions */}
        <Card className="lg:col-span-6 rounded-3xl border-slate-200 dark:border-slate-800 shadow-md bg-white dark:bg-slate-900 overflow-hidden">
          <CardHeader className="bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 p-5">
            <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-indigo-600" /> Submitted Tickets ({tickets.length})
              </span>
              {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            </CardTitle>
            <CardDescription className="text-xs">History of concerns raised for this student</CardDescription>
          </CardHeader>
          <CardContent className="p-5 max-h-[460px] overflow-y-auto space-y-3">
            {tickets.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground text-xs font-medium">
                <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2 opacity-50" />
                No grievances or issues reported for this student.
              </div>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold text-slate-500">{t.ticketNo}</span>
                    <Badge
                      className={
                        t.status === 'Resolved'
                          ? 'bg-emerald-600 text-white'
                          : t.status === 'Under Review'
                          ? 'bg-blue-600 text-white'
                          : 'bg-amber-600 text-white'
                      }
                    >
                      {t.status}
                    </Badge>
                  </div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-slate-100">{t.subject}</h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">{t.description}</p>
                  {t.resolutionSummary && (
                    <div className="mt-2 p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-[10px] text-emerald-800 dark:text-emerald-200 font-medium">
                      <b>Admin Resolution:</b> {t.resolutionSummary}
                    </div>
                  )}
                  <div className="flex items-center justify-between text-[9px] text-muted-foreground pt-1 border-t border-slate-200/50 dark:border-slate-700/50">
                    <span>{t.category}</span>
                    <span>{t.createdAt ? format(new Date(t.createdAt), 'dd MMM yyyy') : ''}</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
