'use client';

import * as React from 'react';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useData } from '@/context/data-context';
import { resolvePortalId } from '@/lib/portal-registry';
import {
  HEAD_OFFICE_DEPARTMENTS,
  getAllowedSidebarSections,
  type HeadOfficeDepartmentId,
} from '@/lib/head-office-department-service';
import {
  appendOfficeNote,
  forwardOfficeFile,
  type OfficeFileRecord,
} from '@/lib/office-file-workflow-service';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  Building2,
  FileText,
  Send,
  ShieldCheck,
  Users,
  Wallet,
  ClipboardList,
  PenLine,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export function HeadOfficeDashboardClient() {
  const router = useRouter();
  const { toast } = useToast();
  const { currentUserProfile, branches = [] } = useData();

  const isHeadOffice = resolvePortalId(currentUserProfile?.role) === 'head_office';

  React.useEffect(() => {
    if (currentUserProfile && !isHeadOffice) {
      toast({
        title: 'Access restricted',
        description: 'The Head Office Secretariat Portal requires a Head Office role.',
        variant: 'destructive',
      });
      router.replace('/dashboard');
    }
  }, [currentUserProfile, isHeadOffice, router, toast]);

  const [assignedDepartments] = useState<HeadOfficeDepartmentId[]>([
    'accounts',
    'amla_establishment',
    'academic',
    'dispatch',
    'development',
    'general_admin',
  ]);

  const allowedSections = useMemo(
    () => getAllowedSidebarSections(assignedDepartments),
    [assignedDepartments]
  );

  const [officeFiles, setOfficeFiles] = useState<OfficeFileRecord[]>([]);
  const [noteDraft, setNoteDraft] = useState('');
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);

  const selectedFile = useMemo(
    () => officeFiles.find((f) => f.fileId === selectedFileId) || null,
    [officeFiles, selectedFileId]
  );

  const handleAddNote = () => {
    if (!selectedFile || !noteDraft.trim()) return;
    const updated = appendOfficeNote(selectedFile, {
      authorName: currentUserProfile?.displayName || 'Head Office Officer',
      authorDesignation: 'Dealing Assistant',
      departmentId: selectedFile.assignedDepartment,
      content: noteDraft.trim(),
      signed: true,
    });
    setOfficeFiles((prev) => prev.map((f) => (f.fileId === updated.fileId ? updated : f)));
    setNoteDraft('');
    toast({ title: 'Office Note Recorded', description: `Note #${updated.notes.length} signed.` });
  };

  const handleForwardFile = (toDept: HeadOfficeDepartmentId) => {
    if (!selectedFile) return;
    const updated = forwardOfficeFile(
      selectedFile,
      toDept,
      currentUserProfile?.displayName || 'Head Office Officer',
      'Forwarded for departmental scrutiny'
    );
    setOfficeFiles((prev) => prev.map((f) => (f.fileId === updated.fileId ? updated : f)));
    toast({ title: 'File Forwarded', description: `Moved to ${toDept}` });
  };

  if (!currentUserProfile || !isHeadOffice) {
    return (
      <div className="p-8 text-sm text-muted-foreground">
        Verifying Head Office Secretariat access…
      </div>
    );
  }

  return (
    <main className="min-h-screen space-y-6 p-4 md:p-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
            <Building2 className="h-6 w-6 text-indigo-600" />
            Head Office Secretariat
          </h1>
          <p className="text-sm text-muted-foreground">
            Central Departmental Administration · Independent Department-Scoped Workspace
          </p>
        </div>
        <Badge variant="outline" className="w-fit">
          {assignedDepartments.length} Assigned Departments
        </Badge>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Assigned Institutions</CardDescription>
            <CardTitle className="text-3xl">{branches.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active Office Files</CardDescription>
            <CardTitle className="text-3xl">{officeFiles.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Permitted Sections</CardDescription>
            <CardTitle className="text-3xl">{allowedSections.size}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Sanction Authority</CardDescription>
            <CardTitle className="text-base">Scrutiny & Recommendation</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="files" className="space-y-4">
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="files">
            <FileText className="h-4 w-4 mr-1.5" /> Digital File Management
          </TabsTrigger>
          <TabsTrigger value="institutions">
            <Building2 className="h-4 w-4 mr-1.5" /> Institution Directory
          </TabsTrigger>
          {allowedSections.has('establishment') && (
            <TabsTrigger value="establishment">
              <Users className="h-4 w-4 mr-1.5" /> Amla / Establishment
            </TabsTrigger>
          )}
          {allowedSections.has('finance') && (
            <TabsTrigger value="finance">
              <Wallet className="h-4 w-4 mr-1.5" /> Budget & Grant Scrutiny
            </TabsTrigger>
          )}
          {allowedSections.has('correspondence') && (
            <TabsTrigger value="dispatch">
              <Send className="h-4 w-4 mr-1.5" /> Inward & Outward Dispatch
            </TabsTrigger>
          )}
          <TabsTrigger value="departments">
            <ClipboardList className="h-4 w-4 mr-1.5" /> Departments
          </TabsTrigger>
        </TabsList>

        <TabsContent value="files" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Digital File Management & Office Noting Sheet</CardTitle>
              <CardDescription>
                Traceable office files with immutable chronological noting sheets.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {officeFiles.length === 0 ? (
                <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  No office files in queue. Institutional submissions certified by Principals appear here.
                </div>
              ) : (
                <div className="space-y-2">
                  {officeFiles.map((file) => (
                    <div
                      key={file.fileId}
                      className="rounded-lg border p-3 flex items-center justify-between cursor-pointer hover:bg-slate-50"
                      onClick={() => setSelectedFileId(file.fileId)}
                    >
                      <div>
                        <div className="font-semibold text-sm">
                          {file.fileNumber} — {file.subject}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {file.institutionName} · {file.assignedDepartment}
                        </div>
                      </div>
                      <Badge>{file.status}</Badge>
                    </div>
                  ))}
                </div>
              )}

              {selectedFile && (
                <div className="rounded-lg border bg-slate-50 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold text-sm">
                      OFFICE NOTING SHEET — {selectedFile.fileNumber}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleForwardFile('accounts')}
                    >
                      Forward to Accounts
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {selectedFile.notes.map((n) => (
                      <div key={n.noteNumber} className="rounded border bg-white p-2.5 text-xs">
                        <div className="font-semibold">
                          Note #{n.noteNumber} — {n.authorName} ({n.authorDesignation})
                        </div>
                        <p className="mt-1">{n.content}</p>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Textarea
                      placeholder="Add chronological office note..."
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      className="text-xs"
                    />
                    <Button size="sm" onClick={handleAddNote}>
                      <PenLine className="h-3.5 w-3.5 mr-1" /> Sign Note
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="institutions">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Central Institution Directory</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {branches.map((b: any) => (
                <div key={b.id} className="rounded-lg border p-3 text-xs space-y-1">
                  <div className="font-semibold text-sm">{b.name}</div>
                  <div className="text-muted-foreground">ID: {b.id}</div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="establishment">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Amla / Establishment Branch</CardTitle>
              <CardDescription>
                Scrutinise appointments, qualification verifications, increments, transfers, and service records.
              </CardDescription>
            </CardHeader>
          </Card>
        </TabsContent>

        <TabsContent value="finance">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Budget & Grant Scrutiny</CardTitle>
              <CardDescription>
                Scrutinise institutional budgets and grant utilisation without modifying approved budgets directly.
              </CardDescription>
            </CardHeader>
          </Card>
        </TabsContent>

        <TabsContent value="dispatch">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Inward & Outward Dispatch</CardTitle>
              <CardDescription>
                Formal inward diary, outward dispatch, circulars, and institutional acknowledgements.
              </CardDescription>
            </CardHeader>
          </Card>
        </TabsContent>

        <TabsContent value="departments">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Configured Head Office Departments
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2.5 sm:grid-cols-2">
              {HEAD_OFFICE_DEPARTMENTS.map((dept) => (
                <div key={dept.id} className="rounded-lg border p-3 text-xs space-y-1">
                  <div className="font-semibold">
                    {dept.name} · <span className="text-slate-500">{dept.punjabiName}</span>
                  </div>
                  <div className="text-muted-foreground">{dept.responsibilities}</div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </main>
  );
}
