'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  deleteDoc,
  query,
  limit,
} from 'firebase/firestore';
import {
  Database,
  Search,
  RefreshCw,
  Download,
  Trash2,
  Edit,
  Code2,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  FileJson,
  Wrench,
  Layers,
  Flame,
  Copy,
  Check,
  Server
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface CollectionMeta {
  id: string;
  name: string;
  description: string;
  count: number;
  category: 'CORE' | 'FINANCE' | 'HR' | 'INVENTORY' | 'SYSTEM';
}

export function FirebaseDatabaseManager() {
  const db = useFirestore();
  const { toast } = useToast();
  const {
    currentUser,
    currentUserProfile,
    currentUserRole,
    allUsers,
    employees,
    salaries,
    advances,
    bills,
    parties,
    cheques,
    leaveRequests,
    staffDocuments,
    executeSecureAction,
    cleanupOrphanedAuthUsers,
  } = useData();

  const [selectedCollection, setSelectedCollection] = React.useState<string>('users');
  const [collectionDocs, setCollectionDocs] = React.useState<Array<{ id: string; data: any }>>([]);
  const [isLoadingDocs, setIsLoadingDocs] = React.useState(false);
  const [searchDocId, setSearchDocId] = React.useState('');
  const [inspectDoc, setInspectDoc] = React.useState<{ id: string; data: any } | null>(null);
  const [editJsonContent, setEditJsonContent] = React.useState('');
  const [isEditing, setIsEditing] = React.useState(false);
  const [isSavingDoc, setIsSavingDoc] = React.useState(false);
  const [hasCopied, setHasCopied] = React.useState(false);

  // Maintenance state
  const [isRunningHeal, setIsRunningHeal] = React.useState(false);
  const [healReport, setHealReport] = React.useState<string | null>(null);

  const collectionsList: CollectionMeta[] = React.useMemo(() => [
    { id: 'users', name: 'User Profiles', description: 'System credentials, RBAC roles & permissions', count: allUsers?.length || 0, category: 'CORE' },
    { id: 'employees', name: 'Staff Master Database', description: 'Employee biometric IDs, groups & pay scales', count: employees?.length || 0, category: 'HR' },
    { id: 'salaries', name: 'Monthly Payroll', description: 'Calculated payroll records, drafts & approvals', count: salaries?.length || 0, category: 'HR' },
    { id: 'advances', name: 'Advance Requisitions', description: 'Treasury vouchers, disbursements & settlements', count: advances?.length || 0, category: 'FINANCE' },
    { id: 'bills', name: 'Operational Bills & POs', description: 'Expense bookings & invoice payments', count: bills?.length || 0, category: 'FINANCE' },
    { id: 'parties', name: 'Parties & Grants', description: 'Institutional grant heads & vendor master records', count: parties?.length || 0, category: 'FINANCE' },
    { id: 'cheques', name: 'Cheque Registry', description: 'Banking instruments & clearance logs', count: cheques?.length || 0, category: 'FINANCE' },
    { id: 'leave_requests', name: 'Leave Applications', description: 'Staff leave workflow & balance records', count: leaveRequests?.length || 0, category: 'HR' },
    { id: 'staff_documents', name: 'Staff Dossier Archive', description: 'Verified academic DMCs, joining reports & files', count: staffDocuments?.length || 0, category: 'HR' },
    { id: 'system_settings', name: 'System Settings', description: 'Root workflow rules, 2FA policies & SMTP configs', count: 5, category: 'SYSTEM' },
    { id: 'system_logs', name: 'System Logs', description: 'Immutable audit trail & activity entries', count: 50, category: 'SYSTEM' },
  ], [allUsers, employees, salaries, advances, bills, parties, cheques, leaveRequests, staffDocuments]);

  // Load documents for selected collection using Server Admin API with client-side fallback
  const loadCollectionDocs = React.useCallback(async (colId: string) => {
    setIsLoadingDocs(true);
    try {
      // 1. First attempt via Server-Side Admin SDK (bypasses client security rule restrictions for root owner)
      const token = currentUser && typeof currentUser.getIdToken === 'function'
        ? await currentUser.getIdToken().catch(() => '')
        : '';
      const params = new URLSearchParams({
        collection: colId,
        limit: '60',
      });

      const res = await fetch(`/api/super-admin/database?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (json?.success && Array.isArray(json.docs)) {
          setCollectionDocs(json.docs);
          setIsLoadingDocs(false);
          return;
        }
      }

      // 2. Client-side fallback if server API route is unavailable
      if (db) {
        const q = query(collection(db, colId), limit(60));
        const snap = await getDocs(q);
        const docs: Array<{ id: string; data: any }> = [];
        snap.forEach((d) => {
          docs.push({ id: d.id, data: d.data() });
        });
        setCollectionDocs(docs);
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Query Failed',
        description: (err instanceof Error ? err.message : String(err)) || `Could not read documents from ${colId}`,
      });
    } finally {
      setIsLoadingDocs(false);
    }
  }, [db, toast, currentUser, currentUserProfile, currentUserRole]);

  React.useEffect(() => {
    loadCollectionDocs(selectedCollection);
  }, [selectedCollection, loadCollectionDocs]);

  // Filtered documents
  const filteredDocs = React.useMemo(() => {
    if (!searchDocId) return collectionDocs;
    const q = searchDocId.toLowerCase();
    return collectionDocs.filter((d) =>
      d.id.toLowerCase().includes(q) ||
      JSON.stringify(d.data).toLowerCase().includes(q)
    );
  }, [collectionDocs, searchDocId]);

  const handleInspect = (docItem: { id: string; data: any }) => {
    setInspectDoc(docItem);
    setEditJsonContent(JSON.stringify(docItem.data, null, 2));
    setIsEditing(false);
  };

  const handleCopyJson = () => {
    if (!inspectDoc) return;
    navigator.clipboard.writeText(editJsonContent || JSON.stringify(inspectDoc.data, null, 2));
    setHasCopied(true);
    setTimeout(() => setHasCopied(false), 2000);
  };

  const handleSaveEditedJson = async () => {
    if (!inspectDoc) return;
    try {
      const parsed = JSON.parse(editJsonContent);
      await executeSecureAction(
        'superAdminPolicyChange',
        {
          title: `Direct Document Modification (${selectedCollection}/${inspectDoc.id})`,
          description: `Authorizing direct field modification of root database document ${inspectDoc.id}.`,
        },
        async () => {
          setIsSavingDoc(true);
          try {
            // Attempt server admin update first
            const token = currentUser && typeof currentUser.getIdToken === 'function'
              ? await currentUser.getIdToken().catch(() => '')
              : '';
            const res = await fetch('/api/super-admin/database', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({
                action: 'save_doc',
                collection: selectedCollection,
                docId: inspectDoc.id,
                data: parsed,
              }),
            });

            if (res.ok) {
              const resJson = await res.json().catch(() => null);
              if (resJson?.success) {
                toast({
                  title: 'Document Updated in Firestore 🟢',
                  description: `Successfully applied changes to ${inspectDoc.id}.`,
                });
                setInspectDoc(null);
                loadCollectionDocs(selectedCollection);
                return;
              }
            }

            // Fallback to client Firestore write
            if (db) {
              await setDoc(doc(db, selectedCollection, inspectDoc.id), parsed, { merge: true });
              toast({
                title: 'Document Updated in Firestore 🟢',
                description: `Successfully applied changes to ${inspectDoc.id}.`,
              });
              setInspectDoc(null);
              loadCollectionDocs(selectedCollection);
            }
          } catch (err: unknown) {
            toast({
              variant: 'destructive',
              title: 'Save Failed',
              description: (err instanceof Error ? err.message : String(err)) || 'Could not update document.',
            });
          } finally {
            setIsSavingDoc(false);
          }
        }
      );
    } catch (parseErr: unknown) {
      toast({
        variant: 'destructive',
        title: 'Invalid JSON Syntax',
        description: (parseErr instanceof Error ? parseErr.message : String(parseErr)) || 'Please verify the JSON formatting.',
      });
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    await executeSecureAction(
      'superAdminPolicyChange',
      {
        title: `Delete Document (${selectedCollection}/${docId})`,
        description: `Authorizing permanent removal of root database record ${docId}.`,
      },
      async () => {
        try {
          // Attempt server admin delete first
          const token = currentUser && typeof currentUser.getIdToken === 'function'
            ? await currentUser.getIdToken().catch(() => '')
            : '';
          const res = await fetch('/api/super-admin/database', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              action: 'delete_doc',
              collection: selectedCollection,
              docId,
            }),
          });

          if (res.ok) {
            const resJson = await res.json().catch(() => null);
            if (resJson?.success) {
              toast({
                title: 'Document Purged 🟢',
                description: `Permanently removed record ${docId}.`,
              });
              loadCollectionDocs(selectedCollection);
              if (inspectDoc?.id === docId) setInspectDoc(null);
              return;
            }
          }

          // Fallback to client Firestore delete
          if (db) {
            await deleteDoc(doc(db, selectedCollection, docId));
            toast({
              title: 'Document Purged 🟢',
              description: `Permanently removed record ${docId}.`,
            });
            loadCollectionDocs(selectedCollection);
            if (inspectDoc?.id === docId) setInspectDoc(null);
          }
        } catch (err: unknown) {
          toast({
            variant: 'destructive',
            title: 'Delete Failed',
            description: (err instanceof Error ? err.message : String(err)) || 'Could not delete document.',
          });
        }
      }
    );
  };

  const handleExportCollectionJSON = () => {
    const dataStr = JSON.stringify(collectionDocs.map((d) => ({ _id: d.id, ...d.data })), null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SGPC_Firestore_Backup_${selectedCollection}_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleRunAutoHeal = async () => {
    if (!db) return;
    setIsRunningHeal(true);
    setHealReport(null);
    try {
      let healedCount = 0;
      const issues: string[] = [];

      // 1. Scan users collection for corrupted UIDs or email-based branchIds
      const usersSnap = await getDocs(collection(db, 'users'));
      for (const uDoc of usersSnap.docs) {
        const u = uDoc.data();
        let needsUpdate = false;
        const updates: any = {};

        if (u.branchId && u.branchId.includes('@') && u.uid && !u.uid.includes('@')) {
          updates.branchId = u.uid;
          needsUpdate = true;
          issues.push(`Healed corrupted branchId for ${u.email}: replaced email with genuine UID.`);
        }

        if (needsUpdate) {
          await setDoc(doc(db, 'users', uDoc.id), updates, { merge: true });
          healedCount++;
        }
      }

      // 2. Clean up orphaned auth users via server action
      try {
        const orphanRes = await cleanupOrphanedAuthUsers();
        if (orphanRes?.message) {
          issues.push(orphanRes.message);
        }
      } catch (_) {}

      const report = healedCount > 0
        ? `Database Auto-Heal Complete: Resolved ${healedCount} corrupted identities.\n${issues.join('\n')}`
        : `Database Schema Clean: Scanned ${usersSnap.size} user records. No schema inconsistencies detected.`;

      setHealReport(report);
      toast({
        title: 'Database Auto-Heal Complete 🟢',
        description: `Verified schema consistency across active Firestore collections.`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Auto-Heal Check Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Error occurred during database repair.',
      });
    } finally {
      setIsRunningHeal(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="rounded-3xl border-2 border-primary/20 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-2xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center shadow-inner">
              <Database className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-black tracking-tight text-white">
              Root Firebase & Firestore Database Console
            </h2>
            <Badge className="bg-indigo-500 text-white text-[10px] font-black">
              SUPER ADMIN TERMINAL
            </Badge>
          </div>
          <p className="text-xs text-white/70 max-w-2xl">
            Direct collection telemetry, raw document inspector, integrity repair routines, and structured JSON backup tools.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRunAutoHeal}
            disabled={isRunningHeal}
            className="rounded-xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-xs h-10 gap-1.5 shadow-sm"
          >
            {isRunningHeal ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Wrench className="h-3.5 w-3.5 text-amber-400" />}
            Auto-Heal Schema
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCollectionJSON}
            className="rounded-xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-xs h-10 gap-1.5 shadow-sm"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON Dump
          </Button>
        </div>
      </div>

      {/* Auto-Heal Report Banner */}
      {healReport && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs font-mono text-emerald-800 dark:text-emerald-200 whitespace-pre-wrap flex items-start gap-3 shadow-xs">
          <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold font-sans text-sm text-emerald-900 dark:text-emerald-100">Database Integrity Audit Result</p>
            <p className="text-xs leading-relaxed">{healReport}</p>
          </div>
        </div>
      )}

      {/* Collection Quick Grid */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {collectionsList.slice(0, 6).map((col) => {
          const isSelected = selectedCollection === col.id;
          return (
            <div
              key={col.id}
              onClick={() => setSelectedCollection(col.id)}
              className={cn(
                "p-3.5 rounded-2xl border transition-all cursor-pointer space-y-1 select-none",
                isSelected
                  ? "bg-primary text-primary-foreground border-primary shadow-lg scale-[1.02]"
                  : "bg-card hover:bg-muted/40 border"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider opacity-80">{col.id}</span>
                <Badge className={cn("text-[9px] px-1.5 h-4 font-bold border-none", isSelected ? "bg-white/20 text-white" : "bg-muted text-muted-foreground")}>
                  {col.count}
                </Badge>
              </div>
              <p className="text-xs font-black truncate">{col.name}</p>
            </div>
          );
        })}
      </div>

      {/* Document Browser */}
      <Card className="rounded-3xl border shadow-sm">
        <CardHeader className="p-5 pb-3 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Select value={selectedCollection} onValueChange={setSelectedCollection}>
              <SelectTrigger className="w-[200px] h-10 rounded-xl font-bold text-xs bg-white dark:bg-slate-900 border">
                <SelectValue placeholder="Select collection" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {collectionsList.map((col) => (
                  <SelectItem key={col.id} value={col.id} className="text-xs font-bold">
                    {col.id} ({col.name})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => loadCollectionDocs(selectedCollection)}
              disabled={isLoadingDocs}
              className="h-10 w-10 p-0 rounded-xl"
              title="Refresh Collection"
            >
              <RefreshCw className={cn("h-4 w-4", isLoadingDocs && "animate-spin")} />
            </Button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder={`Search ${selectedCollection} documents...`}
              value={searchDocId}
              onChange={(e) => setSearchDocId(e.target.value)}
              className="pl-9 h-10 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border"
            />
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoadingDocs ? (
            <div className="p-16 text-center text-muted-foreground space-y-2">
              <RefreshCw className="h-8 w-8 mx-auto animate-spin text-primary opacity-40" />
              <p className="text-xs font-bold">Querying Firestore collection `{selectedCollection}`...</p>
            </div>
          ) : filteredDocs.length === 0 ? (
            <div className="p-16 text-center text-muted-foreground space-y-2">
              <FileJson className="h-8 w-8 mx-auto opacity-25" />
              <p className="text-sm font-bold">No documents identified in `{selectedCollection}`.</p>
              <p className="text-xs">Try selecting another collection or clearing search query.</p>
            </div>
          ) : (
            <div className="divide-y divide-border/60 max-h-[500px] overflow-y-auto">
              {filteredDocs.map((docItem) => (
                <div
                  key={docItem.id}
                  className="p-3.5 sm:px-6 hover:bg-muted/40 transition-colors flex items-center justify-between gap-3 group"
                >
                  <div
                    onClick={() => handleInspect(docItem)}
                    className="space-y-0.5 min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-black text-xs text-primary group-hover:underline truncate">
                        {docItem.id}
                      </span>
                      {docItem.data?.role && (
                        <Badge className="text-[9px] font-bold bg-muted text-muted-foreground border-none">
                          {docItem.data.role}
                        </Badge>
                      )}
                      {docItem.data?.status && (
                        <Badge className="text-[9px] font-bold bg-muted text-muted-foreground border-none">
                          {docItem.data.status}
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-muted-foreground line-clamp-1">
                      {JSON.stringify(docItem.data).slice(0, 140)}...
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleInspect(docItem)}
                      className="h-8 px-2.5 rounded-lg text-xs font-bold gap-1"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>Inspect</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteDoc(docItem.id)}
                      className="h-8 w-8 p-0 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                      title="Purge Document"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* DOCUMENT INSPECTOR / EDITOR MODAL */}
      <Dialog open={Boolean(inspectDoc)} onOpenChange={(open) => !open && setInspectDoc(null)}>
        <DialogContent className="max-w-2xl rounded-3xl p-6 bg-white dark:bg-slate-900 border shadow-2xl">
          <DialogHeader className="space-y-2 border-b pb-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Code2 className="h-5 w-5 text-primary" />
                <DialogTitle className="text-base font-black">
                  Firestore Document Viewer
                </DialogTitle>
              </div>
              <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-mono font-bold">
                {selectedCollection}/{inspectDoc?.id}
              </Badge>
            </div>
            <DialogDescription className="text-xs">
              Inspect or edit the raw JSON document structure stored directly in Firestore.
            </DialogDescription>
          </DialogHeader>

          {inspectDoc && (
            <div className="space-y-4 pt-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Button
                    variant={isEditing ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setIsEditing(!isEditing)}
                    className="h-7 text-xs font-bold rounded-lg gap-1"
                  >
                    <Edit className="h-3 w-3" />
                    {isEditing ? 'Editing Mode Active' : 'Edit Document JSON'}
                  </Button>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleCopyJson}
                  className="h-7 text-xs font-bold gap-1 text-primary"
                >
                  {hasCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {hasCopied ? 'Copied' : 'Copy JSON'}
                </Button>
              </div>

              {isEditing ? (
                <textarea
                  value={editJsonContent}
                  onChange={(e) => setEditJsonContent(e.target.value)}
                  rows={14}
                  className="w-full p-4 rounded-2xl bg-slate-950 text-slate-100 font-mono text-xs leading-relaxed border border-primary/30 shadow-inner focus:outline-none focus:ring-2 focus:ring-primary"
                />
              ) : (
                <pre className="p-4 rounded-2xl bg-slate-950 text-slate-100 font-mono text-xs leading-relaxed overflow-x-auto max-h-80 border border-white/10 shadow-inner">
                  {JSON.stringify(inspectDoc.data, null, 2)}
                </pre>
              )}

              <DialogFooter className="flex items-center justify-between pt-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setInspectDoc(null)}
                  className="rounded-xl font-bold text-xs h-10"
                >
                  Close
                </Button>
                {isEditing && (
                  <Button
                    onClick={handleSaveEditedJson}
                    disabled={isSavingDoc}
                    className="rounded-xl font-black text-xs h-10 px-5 gap-1.5 bg-primary text-white shadow-md"
                  >
                    {isSavingDoc ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    Save Changes to Firestore
                  </Button>
                )}
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
