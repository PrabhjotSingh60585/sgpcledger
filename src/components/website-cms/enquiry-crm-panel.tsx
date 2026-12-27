'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { AlertTriangle, Download, Loader2, MessageSquarePlus, RefreshCw, Users } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  ENQUIRY_CRM_STAGES,
  ENQUIRY_CRM_STAGE_LABELS,
  type EnquiryCrmStage,
} from '@/lib/school-admissions-intelligence';

interface CrmEnquiry {
  id: string;
  inquiryNo: string;
  studentName: string;
  parentName: string;
  phone: string;
  classApplyingFor: string;
  session: string | null;
  crmStage: EnquiryCrmStage;
  nextFollowUpAt: string | null;
  isOverdue: boolean;
  utmSource: string | null;
  utmCampaign: string | null;
  createdAt: string;
  communicationLogCount: number;
}

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

export function EnquiryCrmPanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const { toast } = useToast();
  const [enquiries, setEnquiries] = React.useState<CrmEnquiry[]>([]);
  const [stageCounts, setStageCounts] = React.useState<Record<string, number>>({});
  const [overdueCount, setOverdueCount] = React.useState(0);
  const [filterStage, setFilterStage] = React.useState<string>('all');
  const [loading, setLoading] = React.useState(false);
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/enquiry-crm?school=${encodeURIComponent(schoolSlug)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Load failed');
      setEnquiries(Array.isArray(data.enquiries) ? data.enquiries : []);
      setStageCounts(data.stageCounts || {});
      setOverdueCount(Number(data.overdueCount || 0));
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Enquiry CRM Load Failed',
        description: err instanceof Error ? err.message : 'Unable to load enquiries.',
      });
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, schoolSlug, toast]);

  React.useEffect(() => {
    load();
  }, [load]);

  const updateEnquiry = async (inquiryId: string, patch: Record<string, unknown>) => {
    setUpdatingId(inquiryId);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await fetch('/api/website-cms/enquiry-crm', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ schoolSlug, inquiryId, ...patch }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Update failed');
      await load();
      toast({ title: 'Enquiry Updated' });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: err instanceof Error ? err.message : 'Unable to update enquiry.',
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const addNote = (id: string) => {
    const note = window.prompt('Add follow-up note for this enquiry:');
    if (!note || !note.trim()) return;
    updateEnquiry(id, { note: note.trim() });
  };

  const exportCsv = () => {
    const rows = [
      ['Inquiry No', 'Student', 'Parent', 'Phone', 'Class', 'Session', 'Stage', 'Next Follow-Up', 'UTM Source', 'UTM Campaign', 'Created'],
      ...filtered.map((e) => [
        e.inquiryNo, e.studentName, e.parentName, e.phone, e.classApplyingFor,
        e.session || '', ENQUIRY_CRM_STAGE_LABELS[e.crmStage] || e.crmStage,
        e.nextFollowUpAt || '', e.utmSource || '', e.utmCampaign || '', e.createdAt,
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${schoolSlug}-enquiries-crm.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = filterStage === 'all'
    ? enquiries
    : enquiries.filter((e) => e.crmStage === filterStage);

  return (
    <Card className="rounded-2xl">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            8-Stage Admission Enquiry CRM
            {overdueCount > 0 && (
              <Badge variant="destructive" className="text-[10px] gap-1">
                <AlertTriangle className="w-3 h-3" /> {overdueCount} Overdue
              </Badge>
            )}
          </CardTitle>
          <CardDescription>
            Live branch-isolated view of <code>school_inquiries</code> with pipeline tracking, follow-up dates, notes, UTM source &amp; CSV export.
          </CardDescription>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={filtered.length === 0}>
            <Download className="w-3.5 h-3.5 mr-1" /> Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant={filterStage === 'all' ? 'default' : 'outline'}
            className="h-7 text-[11px]"
            onClick={() => setFilterStage('all')}
          >
            All ({enquiries.length})
          </Button>
          {ENQUIRY_CRM_STAGES.map((stage) => (
            <Button
              key={stage}
              size="sm"
              variant={filterStage === stage ? 'default' : 'outline'}
              className="h-7 text-[11px]"
              onClick={() => setFilterStage(stage)}
            >
              {ENQUIRY_CRM_STAGE_LABELS[stage]} ({stageCounts[stage] || 0})
            </Button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            {loading ? 'Loading enquiries…' : 'No enquiries in this pipeline stage yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-2">Ref / Student</th>
                  <th className="py-2 px-2">Parent / Phone</th>
                  <th className="py-2 px-2">Class</th>
                  <th className="py-2 px-2">Stage</th>
                  <th className="py-2 px-2">Follow-Up</th>
                  <th className="py-2 px-2">Source</th>
                  <th className="py-2 pl-2">Log</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((e) => (
                  <tr key={e.id} className="border-b last:border-0">
                    <td className="py-2 pr-2">
                      <div className="font-bold text-slate-900">{e.studentName}</div>
                      <div className="text-[10px] font-mono text-muted-foreground">{e.inquiryNo}</div>
                    </td>
                    <td className="py-2 px-2">
                      <div>{e.parentName}</div>
                      <div className="text-[11px] font-mono text-muted-foreground">{e.phone}</div>
                    </td>
                    <td className="py-2 px-2 font-semibold">{e.classApplyingFor}</td>
                    <td className="py-2 px-2">
                      <select
                        className="h-8 rounded-md border bg-background px-2 text-xs"
                        value={e.crmStage}
                        disabled={updatingId === e.id}
                        onChange={(ev) => updateEnquiry(e.id, { crmStage: ev.target.value })}
                      >
                        {ENQUIRY_CRM_STAGES.map((st) => (
                          <option key={st} value={st}>{ENQUIRY_CRM_STAGE_LABELS[st]}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-2">
                      <Input
                        type="date"
                        className={`h-8 w-36 text-xs ${e.isOverdue ? 'border-rose-500 text-rose-700 font-bold' : ''}`}
                        value={e.nextFollowUpAt ? e.nextFollowUpAt.slice(0, 10) : ''}
                        disabled={updatingId === e.id}
                        onChange={(ev) => updateEnquiry(e.id, { nextFollowUpAt: ev.target.value })}
                      />
                    </td>
                    <td className="py-2 px-2 text-[11px] text-muted-foreground">
                      {e.utmSource ? `${e.utmSource}${e.utmCampaign ? ` / ${e.utmCampaign}` : ''}` : 'Direct'}
                    </td>
                    <td className="py-2 pl-2">
                      <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => addNote(e.id)} disabled={updatingId === e.id}>
                        {updatingId === e.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <><MessageSquarePlus className="w-3 h-3 mr-1" /> {e.communicationLogCount}</>
                        )}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
