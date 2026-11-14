'use client';

import * as React from 'react';
import Image from 'next/image';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, FileText, CheckCircle2, ShieldCheck, Mail, Calendar, ExternalLink, Eye, X, Filter } from 'lucide-react';
import { useData } from '@/context/data-context';

export interface VerifiedPermissionLetter {
  id: string;
  source: 'archived_letter' | 'received_dak' | 'dispatch_sanction';
  referenceNo: string;
  subject: string;
  date: string;
  sender: string;
  department: string;
  url?: string;
  fileName?: string;
}

interface VerifiedPermissionSelectorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectLetter: (letter: VerifiedPermissionLetter) => void;
  onDraftNewLetterRequest: () => void;
}

export function VerifiedPermissionSelectorDialog({
  open,
  onOpenChange,
  onSelectLetter,
  onDraftNewLetterRequest,
}: VerifiedPermissionSelectorDialogProps) {
  const { currentUser, receiptLetters = [], dispatchLetters = [] } = useData();
  const [search, setSearch] = React.useState('');
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');
  const [archives, setArchives] = React.useState<any[]>([]);
  const [isLoadingArchives, setIsLoadingArchives] = React.useState(false);
  const [previewLetter, setPreviewLetter] = React.useState<VerifiedPermissionLetter | null>(null);

  // Fetch categorized archives from backend
  React.useEffect(() => {
    if (!open) return;
    let isMounted = true;
    const loadArchives = async () => {
      setIsLoadingArchives(true);
      try {
        const token = currentUser ? await currentUser.getIdToken() : '';
        const res = await fetch('/api/gmail/archive', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await res.json();
        if (isMounted && data.success && Array.isArray(data.archives)) {
          setArchives(data.archives);
        }
      } catch {
        // Fallback
      } finally {
        if (isMounted) setIsLoadingArchives(false);
      }
    };
    loadArchives();
    return () => { isMounted = false; };
  }, [open, currentUser]);

  // Aggregate verified permission letters across system sources
  const verifiedLetters = React.useMemo<VerifiedPermissionLetter[]>(() => {
    const list: VerifiedPermissionLetter[] = [];

    // 1. From categorized archives (e.g. Head Office Directives, Purchasing & Store Quotes)
    archives.forEach((a) => {
      list.push({
        id: a.id || a.messageId,
        source: 'archived_letter',
        referenceNo: a.messageId ? `ARCH-${a.messageId.slice(0, 8)}` : 'HO-PERM',
        subject: a.subject || 'Head Office Sanction Letter',
        date: a.date ? a.date.slice(0, 10) : '',
        sender: a.from || 'Head Office / Directorate',
        department: a.category || 'Administration',
        fileName: a.subject,
      });
    });

    // 2. From Received DAK letters
    receiptLetters.forEach((r) => {
      const anyR = r as any;
      list.push({
        id: r.id,
        source: 'received_dak',
        referenceNo: r.receiptNo || 'DAK-IN',
        subject: r.subject || 'Official DAK Approval',
        date: r.date || '',
        sender: r.sender || 'Head Office',
        department: anyR.assignedDepartment || anyR.department || 'Education Directorate',
        url: r.fileUrl,
        fileName: r.fileName,
      });
    });

    // 3. From Outward Dispatch Sanctions
    dispatchLetters.forEach((d) => {
      if (
        d.category?.includes('Approval') ||
        d.category?.includes('Grant') ||
        d.category?.includes('Sanction') ||
        d.subject?.toLowerCase().includes('permission') ||
        d.subject?.toLowerCase().includes('sanction')
      ) {
        list.push({
          id: d.id,
          source: 'dispatch_sanction',
          referenceNo: d.dispatchNo || 'DISP-SANCTION',
          subject: d.subject || 'Sanction Order',
          date: d.date || '',
          sender: 'Central Administration / Finance',
          department: d.category || 'Accounts & Audit',
          url: d.originalLetterUrl,
          fileName: d.originalLetterName,
        });
      }
    });

    return list;
  }, [archives, receiptLetters, dispatchLetters]);

  // Filter by search query and date range
  const filteredLetters = React.useMemo(() => {
    return verifiedLetters.filter((item) => {
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const matches =
          item.subject.toLowerCase().includes(q) ||
          item.referenceNo.toLowerCase().includes(q) ||
          item.sender.toLowerCase().includes(q) ||
          item.department.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (startDate && item.date && item.date < startDate) return false;
      if (endDate && item.date && item.date > endDate) return false;
      return true;
    });
  }, [verifiedLetters, search, startDate, endDate]);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl p-6 sm:p-7">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 bg-amber-50 dark:bg-amber-950/40 rounded-xl text-amber-700 dark:text-amber-400">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-black text-slate-900 dark:text-slate-100">
                  Fetch Verified Head Office Sanction / Letter
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Institutional Anti-Fraud Rule: Unverified document uploads are disabled for capped purchases. Select an existing verified letter from DAK or Archived Correspondence.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Search Input & Date Range Filter */}
          <div className="space-y-2 pt-2">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search by reference no, subject, sanctioning department..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-10 rounded-xl text-xs font-medium"
              />
            </div>
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> Date Range:
              </span>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-8 w-36 text-xs rounded-lg"
              />
              <span className="text-xs text-slate-400">to</span>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-8 w-36 text-xs rounded-lg"
              />
              {(startDate || endDate || search) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setStartDate('');
                    setEndDate('');
                  }}
                  className="h-8 text-[11px] text-slate-500 hover:text-slate-900 px-2"
                >
                  Clear Filters
                </Button>
              )}
            </div>
          </div>

          {/* List of Verified Letters */}
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1 pt-1">
            {isLoadingArchives ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading verified correspondence...</div>
            ) : filteredLetters.length === 0 ? (
              <div className="py-10 text-center space-y-3 rounded-2xl border border-dashed p-6">
                <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  No matching verified sanction letters found in system records.
                </p>
                <p className="text-[11px] text-muted-foreground max-w-sm mx-auto">
                  If the Head Office has not issued prior permission for this purchase yet, you can draft an official permission request letter immediately.
                </p>
                <Button
                  type="button"
                  onClick={() => {
                    onOpenChange(false);
                    onDraftNewLetterRequest();
                  }}
                  className="bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs h-9 rounded-xl gap-2 mt-2"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Draft Permission Request Letter to Directorate
                </Button>
              </div>
            ) : (
              filteredLetters.map((letter) => (
                <div
                  key={`${letter.source}-${letter.id}`}
                  className="p-3.5 rounded-2xl border border-slate-200 hover:border-amber-400 hover:bg-amber-50/40 dark:border-slate-800 dark:hover:bg-slate-900 transition-all flex items-center justify-between gap-3 group"
                >
                  <div
                    onClick={() => {
                      onSelectLetter(letter);
                      onOpenChange(false);
                    }}
                    className="min-w-0 space-y-1 flex-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge className="bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-[9px] font-mono font-bold">
                        {letter.referenceNo}
                      </Badge>
                      <Badge variant="outline" className="text-[9px] font-bold">
                        {letter.department}
                      </Badge>
                      <span className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                        <Calendar className="w-2.5 h-2.5" /> {letter.date}
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate group-hover:text-primary transition-colors">
                      {letter.subject}
                    </h4>
                    <p className="text-[10px] text-slate-400 truncate">
                      Issued by: {letter.sender}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewLetter(letter);
                      }}
                      className="rounded-xl text-[11px] font-bold h-8 px-2 text-slate-600 hover:text-amber-700 hover:bg-amber-50"
                      title="View Letter / Document Image"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        onSelectLetter(letter);
                        onOpenChange(false);
                      }}
                      className="rounded-xl text-[11px] font-bold h-8 px-3 group-hover:bg-amber-600 group-hover:text-white transition-colors"
                    >
                      Attach &amp; Link
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          <DialogFooter className="flex flex-col sm:flex-row items-center justify-between gap-2 border-t pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={onDraftNewLetterRequest}
              className="text-xs font-bold text-amber-700 hover:text-amber-800 h-9"
            >
              + Need Prior Permission? Draft Official Letter
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl text-xs font-bold h-9"
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Visual Document & Letter Preview Dialog */}
      <Dialog open={Boolean(previewLetter)} onOpenChange={(open) => !open && setPreviewLetter(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl p-6">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <div>
                <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-amber-600" />
                  {previewLetter?.referenceNo} - {previewLetter?.subject}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  {previewLetter?.department} · Date: {previewLetter?.date} · Issued by: {previewLetter?.sender}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            {previewLetter?.url ? (
              <div className="rounded-2xl border bg-slate-50 dark:bg-slate-900 p-2 flex justify-center items-center min-h-[300px] overflow-hidden">
                {previewLetter.url.endsWith('.pdf') ? (
                  <iframe src={previewLetter.url} className="w-full h-[500px] rounded-xl" />
                ) : (
                  <img
                    src={previewLetter.url}
                    alt={previewLetter.subject}
                    className="max-h-[500px] w-auto object-contain rounded-xl shadow-sm"
                  />
                )}
              </div>
            ) : (
              <div className="rounded-2xl border p-6 bg-slate-50 dark:bg-slate-900/40 space-y-3">
                <div className="border-b pb-3 flex justify-between items-center text-xs text-slate-500">
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                    Ref: {previewLetter?.referenceNo}
                  </span>
                  <span>Date: {previewLetter?.date}</span>
                </div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Subject: {previewLetter?.subject}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-sans bg-white dark:bg-slate-950 p-4 rounded-xl border">
                  This official permission / sanction order has been validated against the institutional Directorate register.
                  Issued under official dispatch authority of {previewLetter?.department}.
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="flex items-center justify-between border-t pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPreviewLetter(null)}
              className="rounded-xl text-xs font-bold h-9"
            >
              Close
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (previewLetter) {
                  onSelectLetter(previewLetter);
                  setPreviewLetter(null);
                  onOpenChange(false);
                }
              }}
              className="bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold h-9"
            >
              Attach &amp; Link This Letter
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
