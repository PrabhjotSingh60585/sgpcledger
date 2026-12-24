'use client';

import * as React from 'react';
import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Layers,
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  History,
  FolderTree,
  Search,
  RefreshCw,
} from 'lucide-react';
import {
  processTallyMasterImport,
  type ImportedTallyMasterRecord,
  type MasterVersionSnapshot,
  type TallyMasterCategory,
} from '@/lib/accounting/tally-integration-v3';
import { detectAndAnalyzeTallyFile, parseTallyXml, parseExcelTallyData } from '@/lib/tally-importer';
import { useToast } from '@/hooks/use-toast';

interface TallyMasterImportWorkspaceProps {
  branchId: string;
  financialYear: string;
  masters: ImportedTallyMasterRecord[];
  snapshots: MasterVersionSnapshot[];
  onMastersImported: (
    nextMasters: ImportedTallyMasterRecord[],
    snapshot: MasterVersionSnapshot,
    fileName: string
  ) => void;
  onRestoreSnapshot: (snapshot: MasterVersionSnapshot) => void;
}

const CATEGORY_LABELS: Array<{ id: 'all' | TallyMasterCategory; label: string }> = [
  { id: 'all', label: 'All Masters' },
  { id: 'groups', label: 'Groups' },
  { id: 'ledgers', label: 'Ledgers' },
  { id: 'bank_accounts', label: 'Bank Accounts' },
  { id: 'cash_accounts', label: 'Cash Accounts' },
  { id: 'vendors', label: 'Vendors' },
  { id: 'staff_accounts', label: 'Staff' },
  { id: 'student_accounts', label: 'Students' },
  { id: 'cost_centres', label: 'Cost Centres' },
  { id: 'stock_masters', label: 'Stock Masters' },
];

export function TallyMasterImportWorkspace({
  branchId,
  financialYear,
  masters,
  snapshots,
  onMastersImported,
  onRestoreSnapshot,
}: TallyMasterImportWorkspaceProps) {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TallyMasterCategory>('all');
  const [updateExisting, setUpdateExisting] = useState(false);
  const [viewMode, setViewMode] = useState<'coa' | 'hierarchy' | 'versions'>('coa');
  const [duplicatesCount, setDuplicatesCount] = useState(0);
  const [isImporting, setIsImporting] = useState(false);

  const uniqueGroups = useMemo(
    () => Array.from(new Set(masters.map((m) => m.parentGroup).filter(Boolean))).sort(),
    [masters]
  );

  const filteredMasters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return masters.filter((m) => {
      if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.parentGroup.toLowerCase().includes(q) ||
        (m.guid || '').toLowerCase().includes(q)
      );
    });
  }, [masters, categoryFilter, search]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsImporting(true);
    try {
      const analysis = await detectAndAnalyzeTallyFile(file);
      let parsedLedgers: Array<{
        guid?: string;
        name: string;
        parentGroup: string;
        openingBalance?: number;
        openingDirection?: 'Dr' | 'Cr';
      }> = [];

      if (file.name.toLowerCase().endsWith('.xml')) {
        const text = await file.text();
        const parsed = parseTallyXml(text);
        parsedLedgers = (parsed.ledgers || []).map((l: any) => ({
          guid: l.guid,
          name: l.name,
          parentGroup: l.parent || l.parentGroup || 'Primary',
          openingBalance: Math.abs(Number(l.openingBalance || 0)),
          openingDirection: Number(l.openingBalance || 0) < 0 ? 'Cr' : 'Dr',
        }));
      } else {
        const parsed = parseExcelTallyData((analysis as any).rows || []);
        parsedLedgers = (parsed.ledgers || []).map((l: any) => ({
          guid: l.guid,
          name: l.name,
          parentGroup: l.parent || l.parentGroup || 'Primary',
          openingBalance: Math.abs(Number(l.openingBalance || 0)),
          openingDirection: Number(l.openingBalance || 0) < 0 ? 'Cr' : 'Dr',
        }));
      }

      const batchId = `IMP-M-${Date.now().toString().slice(-5)}`;
      const result = processTallyMasterImport({
        incoming: parsedLedgers,
        existingMasters: masters,
        branchId,
        financialYear,
        batchId,
        importedBy: 'Authorised Accountant',
        options: { importAll: true, updateExisting },
      });

      setDuplicatesCount(result.duplicatesDetected.length);
      const merged = updateExisting
        ? [
            ...masters.filter(
              (m) => !result.imported.some((n) => n.name.toLowerCase() === m.name.toLowerCase())
            ),
            ...result.imported,
          ]
        : [...masters, ...result.imported];

      onMastersImported(merged, result.snapshot, file.name);
      toast({
        title: 'Tally Masters Imported',
        description: `${result.imported.length} masters imported, ${result.duplicatesDetected.length} duplicates detected. Zero transactions or auto-mappings created.`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Master Import Failed',
        description: err instanceof Error ? err.message : 'Could not parse Tally master file.',
      });
    } finally {
      setIsImporting(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-4">
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <Layers className="h-5 w-5 text-indigo-600" />
                Master Merge
              </CardTitle>
              <CardDescription>
                Review Tally ledger identities alongside SGPC Ledger chart heads. Importing masters never creates transactions or auto-mappings.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 mr-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateExisting}
                  onChange={(e) => setUpdateExisting(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Update existing masters
              </label>
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium cursor-pointer">
                <UploadCloud className="h-4 w-4" />
                {isImporting ? 'Importing...' : 'Select Master File (XML / Excel)'}
                <input
                  type="file"
                  accept=".xml,.xlsx,.xls,.csv"
                  onChange={handleFileUpload}
                  className="hidden"
                  disabled={isImporting}
                />
              </label>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Groups</div>
              <div className="text-2xl font-bold text-slate-900">{uniqueGroups.length}</div>
            </div>
            <div className="rounded-lg border bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Ledgers</div>
              <div className="text-2xl font-bold text-indigo-700">{masters.length}</div>
            </div>
            <div className="rounded-lg border bg-amber-50/70 border-amber-200 p-3">
              <div className="text-xs text-amber-700 flex items-center gap-1">
                <AlertTriangle className="h-3.5 w-3.5" /> Duplicates Detected
              </div>
              <div className="text-2xl font-bold text-amber-800">{duplicatesCount}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_LABELS.map((cat) => (
                <Button
                  key={cat.id}
                  size="sm"
                  variant={categoryFilter === cat.id ? 'default' : 'outline'}
                  className="h-7 text-xs"
                  onClick={() => setCategoryFilter(cat.id)}
                >
                  {cat.label}
                </Button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant={viewMode === 'coa' ? 'default' : 'outline'}
                className="h-7 text-xs"
                onClick={() => setViewMode('coa')}
              >
                Chart of Accounts
              </Button>
              <Button
                size="sm"
                variant={viewMode === 'hierarchy' ? 'default' : 'outline'}
                className="h-7 text-xs"
                onClick={() => setViewMode('hierarchy')}
              >
                <FolderTree className="h-3.5 w-3.5 mr-1" /> Group Hierarchy
              </Button>
              <Button
                size="sm"
                variant={viewMode === 'versions' ? 'default' : 'outline'}
                className="h-7 text-xs"
                onClick={() => setViewMode('versions')}
              >
                <History className="h-3.5 w-3.5 mr-1" /> Versions ({snapshots.length})
              </Button>
            </div>
          </div>

          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
            <Input
              placeholder="Search ledger name, parent group, or GUID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-sm"
            />
          </div>

          {viewMode === 'coa' && (
            <div className="rounded-md border overflow-x-auto max-h-[420px]">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead>Ledger</TableHead>
                    <TableHead>Parent Group</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead className="text-right">Opening Balance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMasters.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-slate-500 text-sm">
                        No imported Tally masters yet. Upload an XML or Excel master export to begin.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredMasters.slice(0, 150).map((m) => (
                      <TableRow key={m.id}>
                        <TableCell className="font-medium text-slate-900">
                          {m.name}
                          {m.guid && (
                            <span className="block text-[10px] text-slate-400 font-mono">{m.guid}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-slate-600">{m.parentGroup}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[11px] capitalize">
                            {m.category.replace('_', ' ')}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          ₹{m.openingBalance.toLocaleString('en-IN')}{' '}
                          <span className="text-xs text-slate-500">{m.openingDirection}</span>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {viewMode === 'hierarchy' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto">
              {uniqueGroups.map((group) => {
                const items = masters.filter((m) => m.parentGroup === group);
                return (
                  <div key={group} className="rounded-lg border p-3 bg-slate-50/60">
                    <div className="font-semibold text-sm text-slate-800 flex items-center justify-between">
                      <span>{group}</span>
                      <Badge variant="secondary">{items.length}</Badge>
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-slate-600">
                      {items.slice(0, 6).map((item) => (
                        <li key={item.id} className="truncate">
                          • {item.name}
                        </li>
                      ))}
                      {items.length > 6 && (
                        <li className="text-slate-400">+{items.length - 6} more</li>
                      )}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'versions' && (
            <div className="space-y-2">
              {snapshots.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">No master snapshots recorded yet.</p>
              ) : (
                snapshots.map((snap) => (
                  <div
                    key={snap.versionId}
                    className="flex items-center justify-between rounded-lg border p-3 bg-white"
                  >
                    <div>
                      <div className="font-medium text-sm flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        {snap.versionId} · {snap.recordCount} masters
                      </div>
                      <div className="text-xs text-slate-500">
                        {new Date(snap.createdAt).toLocaleString()} by {snap.createdBy}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onRestoreSnapshot(snap)}
                      className="text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5 mr-1" /> Restore Version
                    </Button>
                  </div>
                ))
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
