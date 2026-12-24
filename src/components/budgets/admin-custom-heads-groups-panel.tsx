'use client';

import * as React from 'react';
import { Archive, Lock, Plus, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type {
  BudgetHeadCategory,
  CustomBudgetGroup,
  CustomBudgetHead,
} from '@/lib/budget-10-engine';

interface AdminCustomHeadsGroupsPanelProps {
  predefinedGroupCount?: number;
  predefinedHeadCount?: number;
  customGroups: CustomBudgetGroup[];
  customHeads: CustomBudgetHead[];
  canEdit: boolean;
  actorUid?: string;
  onAddGroup: (group: CustomBudgetGroup) => void;
  onAddHead: (head: CustomBudgetHead) => void;
  onToggleArchiveGroup: (id: string) => void;
  onToggleArchiveHead: (id: string) => void;
}

const CATEGORY_LABELS: Record<BudgetHeadCategory, string> = {
  income: 'Income',
  sgpc_support: 'SGPC Financial Support',
  operating_expenditure: 'Operating Expenditure',
  capital: 'Capital Expenditure',
};

export function AdminCustomHeadsGroupsPanel({
  predefinedGroupCount = 16,
  predefinedHeadCount = 77,
  customGroups,
  customHeads,
  canEdit,
  actorUid,
  onAddGroup,
  onAddHead,
  onToggleArchiveGroup,
  onToggleArchiveHead,
}: AdminCustomHeadsGroupsPanelProps) {
  const [groupCode, setGroupCode] = React.useState('');
  const [groupNameEn, setGroupNameEn] = React.useState('');
  const [groupNamePa, setGroupNamePa] = React.useState('');
  const [groupCategory, setGroupCategory] = React.useState<BudgetHeadCategory>('operating_expenditure');

  const [headCode, setHeadCode] = React.useState('');
  const [headNameEn, setHeadNameEn] = React.useState('');
  const [headNamePa, setHeadNamePa] = React.useState('');
  const [headGroupId, setHeadGroupId] = React.useState('');
  const [headCategory, setHeadCategory] = React.useState<BudgetHeadCategory>('operating_expenditure');
  const [tallyLedgerName, setTallyLedgerName] = React.useState('');

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !groupCode.trim() || !groupNameEn.trim()) return;
    onAddGroup({
      id: `grp_custom_${Date.now()}`,
      code: groupCode.trim().toUpperCase(),
      nameEn: groupNameEn.trim(),
      namePa: groupNamePa.trim() || groupNameEn.trim(),
      category: groupCategory,
      isPredefined: false,
      archived: false,
      createdBy: actorUid,
      createdAt: new Date().toISOString(),
    });
    setGroupCode('');
    setGroupNameEn('');
    setGroupNamePa('');
  };

  const handleCreateHead = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !headCode.trim() || !headNameEn.trim()) return;
    onAddHead({
      id: `head_custom_${Date.now()}`,
      groupId: headGroupId || customGroups[0]?.id || 'sgpc_custom_group',
      code: headCode.trim().toUpperCase(),
      nameEn: headNameEn.trim(),
      namePa: headNamePa.trim() || headNameEn.trim(),
      category: headCategory,
      tallyLedgerName: tallyLedgerName.trim() || undefined,
      softWarningPct: 85,
      hardBlockPct: 100,
      branchScope: 'ALL',
      isPredefined: false,
      archived: false,
      createdBy: actorUid,
      createdAt: new Date().toISOString(),
    });
    setHeadCode('');
    setHeadNameEn('');
    setHeadNamePa('');
    setTallyLedgerName('');
  };

  return (
    <div className="space-y-4">
      <Card className="rounded-xl shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Predefined SGPC Ledger Baseline + Admin Custom Heads &amp; Groups
              </CardTitle>
              <CardDescription className="text-xs">
                Official SGPC Ledger heads remain locked as the protected baseline. Add custom bilingual groups and heads below without altering historical records.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="gap-1">
                <Lock className="h-3 w-3" /> {predefinedGroupCount} Predefined Groups
              </Badge>
              <Badge variant="secondary" className="gap-1">
                <Lock className="h-3 w-3" /> {predefinedHeadCount} Predefined Heads
              </Badge>
              <Badge variant="outline">
                +{customGroups.filter((g) => !g.archived).length} Custom Groups · +{customHeads.filter((h) => !h.archived).length} Custom Heads
              </Badge>
            </div>
          </div>
        </CardHeader>
      </Card>

      {canEdit && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="rounded-xl shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Add Custom Budget Group</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateGroup} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Group Code</Label>
                    <Input value={groupCode} onChange={(e) => setGroupCode(e.target.value)} placeholder="e.g. GRP-17" required />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Category</Label>
                    <Select value={groupCategory} onValueChange={(v) => setGroupCategory(v as BudgetHeadCategory)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                          <SelectItem key={k} value={k}>{label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Group Name (English)</Label>
                  <Input value={groupNameEn} onChange={(e) => setGroupNameEn(e.target.value)} placeholder="e.g. Solar & Renewable Energy" required />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Group Name (Punjabi)</Label>
                  <Input value={groupNamePa} onChange={(e) => setGroupNamePa(e.target.value)} placeholder="e.g. ਸੋਲਰ ਅਤੇ ਨਵਿਆਉਣਯੋਗ ਊਰਜਾ" />
                </div>
                <Button type="submit" size="sm" className="gap-1.5">
                  <Plus className="h-3.5 w-3.5" /> Add Group
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="rounded-xl shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Add Custom Budget Head</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateHead} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Head Code</Label>
                    <Input value={headCode} onChange={(e) => setHeadCode(e.target.value)} placeholder="e.g. HD-078" required />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Category</Label>
                    <Select value={headCategory} onValueChange={(v) => setHeadCategory(v as BudgetHeadCategory)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                          <SelectItem key={k} value={k}>{label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Head Name (English)</Label>
                  <Input value={headNameEn} onChange={(e) => setHeadNameEn(e.target.value)} placeholder="e.g. Solar Plant Maintenance" required />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Head Name (Punjabi)</Label>
                    <Input value={headNamePa} onChange={(e) => setHeadNamePa(e.target.value)} placeholder="ਸੋਲਰ ਪਲਾਂਟ ਮੁਰੰਮਤ" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Tally Ledger Mapping (optional)</Label>
                    <Input value={tallyLedgerName} onChange={(e) => setTallyLedgerName(e.target.value)} placeholder="Exact Tally Ledger" />
                  </div>
                </div>
                <Button type="submit" size="sm" className="gap-1.5">
                  <Plus className="h-3.5 w-3.5" /> Add Head
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {(customGroups.length > 0 || customHeads.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="rounded-xl shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Custom Groups ({customGroups.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {customGroups.map((g) => (
                <div key={g.id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{g.code} · {g.nameEn}</p>
                    <p className="truncate text-muted-foreground">{g.namePa} · {CATEGORY_LABELS[g.category]}</p>
                  </div>
                  {canEdit && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => onToggleArchiveGroup(g.id)}>
                      <Archive className="mr-1 h-3.5 w-3.5" />
                      {g.archived ? 'Restore' : 'Archive'}
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="rounded-xl shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Custom Heads ({customHeads.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {customHeads.map((h) => (
                <div key={h.id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{h.code} · {h.nameEn}</p>
                    <p className="truncate text-muted-foreground">
                      {h.namePa} · {CATEGORY_LABELS[h.category]}
                      {h.tallyLedgerName ? ` · Tally: ${h.tallyLedgerName}` : ''}
                    </p>
                  </div>
                  {canEdit && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => onToggleArchiveHead(h.id)}>
                      <Archive className="mr-1 h-3.5 w-3.5" />
                      {h.archived ? 'Restore' : 'Archive'}
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
