'use client';

import * as React from 'react';
import { addDoc, collection, onSnapshot, orderBy, query, serverTimestamp, updateDoc, doc, where } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { CheckCircle2, FileText, Loader2, Send, XCircle } from 'lucide-react';

type OfficeNote = {
  id: string;
  subject: string;
  body: string;
  priority: 'Normal' | 'Urgent' | 'Confidential';
  status: 'draft' | 'pending_approval' | 'approved' | 'rejected';
  createdBy: string;
  createdByName?: string;
  createdByEmail?: string;
  createdAt?: any;
  submittedAt?: any;
  secretaryComment?: string;
  decidedBy?: string;
  decidedAt?: any;
};

export function OfficeNotesPanel() {
  const db = useFirestore();
  const { currentUser, currentUserProfile, currentUserRole } = useData();
  const isSecretary = currentUserRole === 'executive' || currentUserProfile?.role === 'executive' || currentUserProfile?.role === 'assistant_director';
  const isAdmin = currentUserRole === 'admin' || currentUserProfile?.role === 'admin' || currentUserRole === 'superadmin' || currentUserProfile?.role === 'superadmin';
  const isHeadOffice = currentUserProfile?.role === 'head_office' || isAdmin;
  const canCreate = isHeadOffice || isAdmin || currentUserRole === 'branch' || currentUserProfile?.role === 'branch';
  const [notes, setNotes] = React.useState<OfficeNote[]>([]);
  const [subject, setSubject] = React.useState('');
  const [body, setBody] = React.useState('');
  const [priority, setPriority] = React.useState<'Normal' | 'Urgent' | 'Confidential'>('Normal');
  const [comments, setComments] = React.useState<Record<string, string>>({});
  const [busyId, setBusyId] = React.useState('');
  const [busyCreate, setBusyCreate] = React.useState(false);
  const [message, setMessage] = React.useState('');

  React.useEffect(() => {
    if (!db || !currentUser?.uid) return;
    const notesQuery = isSecretary || isAdmin
      ? query(collection(db, 'office_notes'), orderBy('createdAt', 'desc'))
      : query(collection(db, 'office_notes'), where('createdBy', '==', currentUser.uid));
    const unsubscribe = onSnapshot(notesQuery, snapshot => {
      setNotes(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as OfficeNote))
        .sort((a, b) => {
          const at = a.createdAt?.toMillis?.() || 0;
          const bt = b.createdAt?.toMillis?.() || 0;
          return bt - at;
        }));
    }, error => setMessage(error.message || 'Unable to load office notes.'));
    return unsubscribe;
  }, [db, currentUser?.uid, isSecretary]);

  const createNote = async (status: 'draft' | 'pending_approval') => {
    if (!db || !currentUser?.uid) return;
    if (!subject.trim() || !body.trim()) {
      setMessage('Enter both a subject and the office note content.');
      return;
    }
    setBusyCreate(true);
    setMessage('');
    try {
      await addDoc(collection(db, 'office_notes'), {
        subject: subject.trim(),
        body: body.trim(),
        priority,
        status,
        createdBy: currentUser.uid,
        createdByName: currentUserProfile?.displayName || currentUserProfile?.name || currentUser.email || 'Head Office',
        createdByEmail: currentUser.email || currentUserProfile?.email || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        ...(status === 'pending_approval' ? { submittedAt: serverTimestamp() } : {}),
      });
      setSubject('');
      setBody('');
      setPriority('Normal');
      setMessage(status === 'pending_approval' ? 'Office note sent to Secretary Education for approval.' : 'Office note saved as draft.');
    } catch (error: unknown) {
      setMessage((error instanceof Error ? error.message : String(error)) || 'Could not save the office note. Check access permissions.');
    } finally {
      setBusyCreate(false);
    }
  };

  const decide = async (note: OfficeNote, status: 'approved' | 'rejected') => {
    if (!db || !currentUser?.uid) return;
    setBusyId(note.id);
    setMessage('');
    try {
      await updateDoc(doc(db, 'office_notes', note.id), {
        status,
        secretaryComment: comments[note.id]?.trim() || '',
        decidedBy: currentUser.uid,
        decidedByName: currentUserProfile?.displayName || currentUser.email || 'Secretary Education',
        decidedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setMessage(status === 'approved' ? 'Office note approved.' : 'Office note returned / rejected with the recorded comment.');
    } catch (error: unknown) {
      setMessage((error instanceof Error ? error.message : String(error)) || 'Unable to update this office note.');
    } finally {
      setBusyId('');
    }
  };

  const pending = notes.filter(note => note.status === 'pending_approval');
  const visibleNotes = isSecretary ? pending : notes;

  return <div className="space-y-6">
    {canCreate && <Card className="rounded-2xl border-violet-500/20">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" /> Create Office Note</CardTitle>
        <CardDescription>Prepare an official note. Save it as a draft or move it to Secretary Education for approval.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1"><Label htmlFor="office-note-subject">Subject</Label><Input id="office-note-subject" value={subject} onChange={event => setSubject(event.target.value)} placeholder="Office note subject" maxLength={200} /></div>
        <div className="space-y-1"><Label htmlFor="office-note-body">Note / Proposal</Label><Textarea id="office-note-body" value={body} onChange={event => setBody(event.target.value)} placeholder="Write the background, facts, recommendation and approval requested..." rows={7} /></div>
        <div className="max-w-xs space-y-1"><Label>Priority</Label><Select value={priority} onValueChange={value => setPriority(value as typeof priority)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Normal">Normal</SelectItem><SelectItem value="Urgent">Urgent</SelectItem><SelectItem value="Confidential">Confidential</SelectItem></SelectContent></Select></div>
        <div className="flex flex-wrap gap-2 justify-end">
          <Button type="button" variant="outline" onClick={() => createNote('draft')} disabled={busyCreate}>{busyCreate ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}Save Draft</Button>
          <Button type="button" onClick={() => createNote('pending_approval')} disabled={busyCreate}><Send className="mr-2 h-4 w-4" />Move to Secretary for Approval</Button>
        </div>
      </CardContent>
    </Card>}

    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle>{isSecretary ? 'Office Notes Awaiting Secretary Education' : 'Office Notes & Approval Status'}</CardTitle>
        <CardDescription>{isSecretary ? 'Review submissions from Head Office, add a decision comment, and approve or return each note.' : 'Track drafts, submitted notes, and Secretary Education decisions.'}</CardDescription>
        {isSecretary && <div className="pt-1"><Badge variant="outline">{pending.length} pending approval</Badge></div>}
      </CardHeader>
      <CardContent className="space-y-4">
        {!visibleNotes.length && <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{isSecretary ? 'No office notes are waiting for approval.' : 'No office notes yet. Create a note above to begin.'}</p>}
        {visibleNotes.map(note => <div key={note.id} className="rounded-xl border p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1"><h3 className="font-bold">{note.subject}</h3><p className="text-xs text-muted-foreground">From {note.createdByName || note.createdByEmail || 'Head Office'} · {note.priority}</p></div>
            <Badge variant={note.status === 'approved' ? 'default' : note.status === 'rejected' ? 'destructive' : note.status === 'pending_approval' ? 'secondary' : 'outline'}>{note.status.replace('_', ' ')}</Badge>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-6">{note.body}</p>
          {note.secretaryComment && <div className="rounded-lg bg-muted/50 p-3 text-sm"><span className="font-semibold">Secretary comment:</span> {note.secretaryComment}</div>}
          {isSecretary && note.status === 'pending_approval' && <div className="space-y-2">
            <Label htmlFor={'office-note-comment-' + note.id}>Decision comment (optional)</Label>
            <Textarea id={'office-note-comment-' + note.id} rows={2} value={comments[note.id] || ''} onChange={event => setComments(previous => ({ ...previous, [note.id]: event.target.value }))} placeholder="Add instructions or reason for returning the note" />
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => decide(note, 'rejected')} disabled={busyId === note.id}><XCircle className="mr-2 h-4 w-4" />Return / Reject</Button>
              <Button type="button" onClick={() => decide(note, 'approved')} disabled={busyId === note.id}>{busyId === note.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}Approve Note</Button>
            </div>
          </div>}
        </div>)}
        {message && <p role="status" className="rounded-xl border bg-muted/40 p-3 text-sm">{message}</p>}
      </CardContent>
    </Card>
  </div>;
}
