'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  BookOpen,
  ExternalLink,
  Plus,
  Trash2,
  UserCheck,
} from 'lucide-react';

export interface LeadershipMessages {
  presidentName: string;
  presidentPhotoUrl: string;
  presidentMessageEn: string;
  presidentMessagePa: string;
  secretaryName: string;
  secretaryPhotoUrl: string;
  secretaryMessageEn: string;
  secretaryMessagePa: string;
}

export type AcademicDocKind =
  | 'timetable'
  | 'syllabus'
  | 'datesheet'
  | 'results'
  | 'booklist'
  | 'circular';

export interface AcademicDocItem {
  id: string;
  kind: AcademicDocKind;
  className: string;
  session: string;
  titleEn: string;
  titlePa: string;
  fileUrl: string;
  visible: boolean;
}

export const EMPTY_LEADERSHIP_MESSAGES: LeadershipMessages = {
  presidentName: '',
  presidentPhotoUrl: '',
  presidentMessageEn: '',
  presidentMessagePa: '',
  secretaryName: '',
  secretaryPhotoUrl: '',
  secretaryMessageEn: '',
  secretaryMessagePa: '',
};

const DOC_KINDS: Array<{ value: AcademicDocKind; label: string }> = [
  { value: 'timetable', label: 'Class Timetable' },
  { value: 'syllabus', label: 'Syllabus PDF' },
  { value: 'datesheet', label: 'Exam Date Sheet' },
  { value: 'results', label: 'Result Sheet / Circular' },
  { value: 'booklist', label: 'Book List' },
  { value: 'circular', label: 'School Circular / Form' },
];

const CLASS_OPTIONS = [
  'All Classes',
  'Nursery',
  'LKG',
  'UKG',
  'Class I',
  'Class II',
  'Class III',
  'Class IV',
  'Class V',
  'Class VI',
  'Class VII',
  'Class VIII',
];

interface Props {
  leadership: LeadershipMessages;
  onLeadershipChange: (next: LeadershipMessages) => void;
  academicDocs: AcademicDocItem[];
  onAcademicDocsChange: (next: AcademicDocItem[]) => void;
}

export function LeadershipAcademicsPanel({
  leadership,
  onLeadershipChange,
  academicDocs,
  onAcademicDocsChange,
}: Props) {
  const [kind, setKind] = React.useState<AcademicDocKind>('timetable');
  const [className, setClassName] = React.useState('All Classes');
  const [session, setSession] = React.useState('2027-28');
  const [titleEn, setTitleEn] = React.useState('');
  const [titlePa, setTitlePa] = React.useState('');
  const [fileUrl, setFileUrl] = React.useState('');

  function addDoc() {
    const cleanUrl = fileUrl.trim();
    if (!/^https:\/\//i.test(cleanUrl) || !titleEn.trim()) return;
    const item: AcademicDocItem = {
      id: `doc-${Date.now()}`,
      kind,
      className,
      session: session.trim() || '2027-28',
      titleEn: titleEn.trim(),
      titlePa: titlePa.trim(),
      fileUrl: cleanUrl,
      visible: true,
    };
    onAcademicDocsChange([item, ...academicDocs]);
    setTitleEn('');
    setTitlePa('');
    setFileUrl('');
  }

  return (
    <div className="space-y-5">
      {/* 1. President's & Secretary Education's Messages */}
      <Card className="rounded-2xl border-sky-200 dark:border-sky-900">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#0056a3]" /> Leadership Messages (President &amp; Secretary Education)
          </CardTitle>
          <CardDescription className="text-xs">
            Publish official bilingual messages for the About Us page directly from SGPC Ledger. Principal’s Message is also editable in Website Designer → Home &amp; Curtain.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 lg:grid-cols-2">
          {/* President */}
          <div className="space-y-3 rounded-xl border p-4 bg-slate-50/70 dark:bg-slate-900/40">
            <p className="text-xs font-black uppercase tracking-wide text-[#0056a3]">President’s Message</p>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">President Name &amp; Designation</Label>
              <Input
                value={leadership.presidentName}
                onChange={(e) => onLeadershipChange({ ...leadership, presidentName: e.target.value })}
                placeholder="e.g. Hon'ble President, S.G.P.C."
                className="text-xs bg-white dark:bg-slate-950"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Photograph URL (https://, optional)</Label>
              <Input
                value={leadership.presidentPhotoUrl}
                onChange={(e) => onLeadershipChange({ ...leadership, presidentPhotoUrl: e.target.value })}
                placeholder="https://..."
                className="text-xs bg-white dark:bg-slate-950"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Message (English)</Label>
              <Textarea
                rows={3}
                value={leadership.presidentMessageEn}
                onChange={(e) => onLeadershipChange({ ...leadership, presidentMessageEn: e.target.value })}
                className="text-xs bg-white dark:bg-slate-950"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Message (ਪੰਜਾਬੀ)</Label>
              <Textarea
                rows={3}
                value={leadership.presidentMessagePa}
                onChange={(e) => onLeadershipChange({ ...leadership, presidentMessagePa: e.target.value })}
                className="text-xs bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          {/* Secretary Education */}
          <div className="space-y-3 rounded-xl border p-4 bg-slate-50/70 dark:bg-slate-900/40">
            <p className="text-xs font-black uppercase tracking-wide text-[#0056a3]">Secretary Education’s Message</p>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Secretary Name &amp; Designation</Label>
              <Input
                value={leadership.secretaryName}
                onChange={(e) => onLeadershipChange({ ...leadership, secretaryName: e.target.value })}
                placeholder="e.g. Secretary Education, S.G.P.C."
                className="text-xs bg-white dark:bg-slate-950"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Photograph URL (https://, optional)</Label>
              <Input
                value={leadership.secretaryPhotoUrl}
                onChange={(e) => onLeadershipChange({ ...leadership, secretaryPhotoUrl: e.target.value })}
                placeholder="https://..."
                className="text-xs bg-white dark:bg-slate-950"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Message (English)</Label>
              <Textarea
                rows={3}
                value={leadership.secretaryMessageEn}
                onChange={(e) => onLeadershipChange({ ...leadership, secretaryMessageEn: e.target.value })}
                className="text-xs bg-white dark:bg-slate-950"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Message (ਪੰਜਾਬੀ)</Label>
              <Textarea
                rows={3}
                value={leadership.secretaryMessagePa}
                onChange={(e) => onLeadershipChange({ ...leadership, secretaryMessagePa: e.target.value })}
                className="text-xs bg-white dark:bg-slate-950"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Timetables, Syllabus, Date Sheets, Book Lists & Circulars */}
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#0056a3]" /> Timetables, Syllabus &amp; Academic Downloads ({academicDocs.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Publish verified class timetables, syllabus PDFs, exam date sheets, result circulars, and book lists directly to the public website.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 rounded-xl border bg-slate-50 dark:bg-slate-900/60 p-3.5">
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Document Type</Label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as AcademicDocKind)}
                className="w-full h-9 rounded-md border border-input bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                {DOC_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>{k.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Class</Label>
              <select
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                {CLASS_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Session</Label>
              <Input
                value={session}
                onChange={(e) => setSession(e.target.value)}
                placeholder="2027-28"
                className="text-xs bg-white dark:bg-slate-950"
              />
            </div>
            <Input
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              placeholder="Title (English) *"
              className="text-xs bg-white dark:bg-slate-950"
            />
            <Input
              value={titlePa}
              onChange={(e) => setTitlePa(e.target.value)}
              placeholder="Title (ਪੰਜਾਬੀ)"
              className="text-xs bg-white dark:bg-slate-950"
            />
            <Input
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
              placeholder="PDF / Drive / File URL (https://) *"
              className="text-xs bg-white dark:bg-slate-950"
            />
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={addDoc}
                disabled={!titleEn.trim() || !/^https:\/\//i.test(fileUrl.trim())}
                className="h-8 gap-1 bg-[#0056a3] text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Document
              </Button>
            </div>
          </div>

          {academicDocs.length === 0 ? (
            <p className="text-xs text-muted-foreground py-3 text-center border border-dashed rounded-xl">
              No timetables, syllabus PDFs, or academic downloads published yet.
            </p>
          ) : (
            <div className="space-y-2">
              {academicDocs.map((doc, idx) => (
                <div key={doc.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border p-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px] uppercase font-bold">{doc.kind}</Badge>
                      <Badge variant="secondary" className="text-[10px]">{doc.className}</Badge>
                      <Badge variant="outline" className="text-[10px]">{doc.session}</Badge>
                      <span className="text-xs font-bold truncate">{doc.titleEn}</span>
                    </div>
                    <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] text-sky-700 dark:text-sky-400 hover:underline truncate max-w-full">
                      {doc.fileUrl} <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold">
                      <Switch
                        checked={doc.visible}
                        onCheckedChange={(v) => onAcademicDocsChange(academicDocs.map((d, i) => (i === idx ? { ...d, visible: v } : d)))}
                      />
                      Visible
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-rose-600"
                      onClick={() => onAcademicDocsChange(academicDocs.filter((_, i) => i !== idx))}
                      aria-label="Remove document"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
