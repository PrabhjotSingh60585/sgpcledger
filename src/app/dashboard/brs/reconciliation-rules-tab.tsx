'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Sliders,
  CheckCircle2,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  Sparkles,
  Search,
  Landmark,
  ShieldCheck,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { ReconciliationRuleConfig, DEFAULT_SGPC_RECONCILIATION_RULES } from '@/lib/banking/auto-reconciliation-engine';
import { getBranchReconciliationRules, saveBranchReconciliationRules } from '@/lib/banking/reconciliation-rules-store';

interface ReconciliationRulesTabProps {
  branchId?: string;
  canEdit?: boolean;
}

export function ReconciliationRulesTab({ branchId = 'global', canEdit = true }: ReconciliationRulesTabProps) {
  const { toast } = useToast();
  const [rules, setRules] = React.useState<ReconciliationRuleConfig[]>(DEFAULT_SGPC_RECONCILIATION_RULES);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);
  const [searchFilter, setSearchFilter] = React.useState<string>('');

  // Load branch rules
  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      try {
        const loaded = await getBranchReconciliationRules(branchId);
        if (!cancelled && loaded) {
          setRules(loaded);
        }
      } catch (err) {
        console.error('Failed to load rules:', err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [branchId]);

  const handleToggleRule = (ruleId: string) => {
    setRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, isEnabled: !r.isEnabled } : r))
    );
  };

  const handleUpdateKeywords = (ruleId: string, keywordsStr: string) => {
    const list = keywordsStr
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    setRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, keywordPatterns: list } : r))
    );
  };

  const handleUpdateTolerance = (ruleId: string, days: number) => {
    setRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, dateToleranceDays: Math.max(1, days) } : r))
    );
  };

  const handleAddCustomRule = () => {
    const newRule: ReconciliationRuleConfig = {
      id: `custom_rule_${Date.now()}`,
      name: 'Custom Branch Matching Rule',
      description: 'Matches specific local vendor, bus contractor, or specialized remittance.',
      module: 'vendor_bill',
      direction: 'Withdrawal',
      keywordPatterns: ['custom_keyword'],
      dateToleranceDays: 5,
      amountTolerance: 0.01,
      defaultAccountHeadCode: '4030',
      isEnabled: true,
    };
    setRules((prev) => [newRule, ...prev]);
  };

  const handleDeleteRule = (ruleId: string) => {
    setRules((prev) => prev.filter((r) => r.id !== ruleId));
  };

  const handleResetToDefault = () => {
    setRules(DEFAULT_SGPC_RECONCILIATION_RULES);
    toast({
      title: 'Reset to SGPC Standard',
      description: 'Default statutory rules restored.',
    });
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await saveBranchReconciliationRules(rules, branchId);
      toast({
        title: 'Rules Saved',
        description: 'Automated bank reconciliation rules updated successfully.',
      });
    } catch (err) {
      toast({
        title: 'Save Failed',
        description: 'Could not save rules. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const filteredRules = React.useMemo(() => {
    if (!searchFilter.trim()) return rules;
    const q = searchFilter.toLowerCase().trim();
    return rules.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.keywordPatterns.some((k) => k.toLowerCase().includes(q))
    );
  }, [rules, searchFilter]);

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100">
      <Card className="rounded-[2.5rem] border shadow-md bg-white/70 dark:bg-slate-900/70 backdrop-blur-md overflow-hidden">
        <CardHeader className="border-b bg-muted/20 pb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-[10px] font-black uppercase text-primary border-primary/30">
                <Sliders className="h-3 w-3 mr-1" />
                AUTOMATION RULE BUILDER
              </Badge>
              <Badge variant="secondary" className="text-[10px] font-bold">
                {rules.filter((r) => r.isEnabled).length} Active Rules
              </Badge>
            </div>
            <CardTitle className="text-xl sm:text-2xl font-black tracking-tight">
              Institutional Bank Matching Rules
            </CardTitle>
            <CardDescription className="text-xs font-medium max-w-2xl text-muted-foreground">
              Define statutory pattern matchers, narration keywords, and date-tolerance windows. The automated engine applies these rules continuously to pair incoming bank transactions against Fee Receipts, Payroll, Bills, and Advances.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            {canEdit && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl font-bold text-xs gap-1.5"
                  onClick={handleResetToDefault}
                  disabled={isSaving}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Defaults
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl font-bold text-xs gap-1.5"
                  onClick={handleAddCustomRule}
                  disabled={isSaving}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Custom Rule
                </Button>
                <Button
                  variant="default"
                  size="sm"
                  className="rounded-xl font-bold text-xs gap-1.5 shadow-md bg-primary text-primary-foreground"
                  onClick={handleSave}
                  disabled={isSaving}
                >
                  <Save className="h-3.5 w-3.5" />
                  {isSaving ? 'Saving...' : 'Save Rules'}
                </Button>
              </>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-6 space-y-4">
          {/* Search Bar */}
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search rules or keywords..."
              className="pl-9 h-9 rounded-xl text-xs font-semibold bg-muted/30 border-muted"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
            />
          </div>

          {/* Rules List */}
          <div className="border rounded-2xl overflow-hidden bg-card">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="w-16 text-center text-[10px] font-black uppercase">Active</TableHead>
                  <TableHead className="w-64 text-[10px] font-black uppercase">Rule Name & Target</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Narration Keywords (Comma Separated)</TableHead>
                  <TableHead className="w-28 text-center text-[10px] font-black uppercase">Tolerance (Days)</TableHead>
                  <TableHead className="w-24 text-[10px] font-black uppercase">Default Head</TableHead>
                  {canEdit && <TableHead className="w-12 text-center text-[10px] font-black uppercase">Action</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRules.map((rule) => (
                  <TableRow key={rule.id} className="hover:bg-muted/20 transition-colors">
                    <TableCell className="text-center py-3">
                      <Switch
                        checked={rule.isEnabled}
                        onCheckedChange={() => handleToggleRule(rule.id)}
                        disabled={!canEdit}
                      />
                    </TableCell>

                    <TableCell className="py-3">
                      <div className="font-bold text-xs text-foreground flex items-center gap-1.5">
                        {rule.name}
                        <Badge
                          variant={rule.direction === 'Deposit' ? 'secondary' : 'outline'}
                          className="text-[9px] px-1.5 h-4 font-black"
                        >
                          {rule.direction}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-muted-foreground line-clamp-1">{rule.description}</div>
                      <Badge variant="outline" className="text-[9px] uppercase font-bold text-primary mt-1">
                        Module: {rule.module.replace('_', ' ')}
                      </Badge>
                    </TableCell>

                    <TableCell className="py-3">
                      {canEdit ? (
                        <Input
                          value={rule.keywordPatterns.join(', ')}
                          onChange={(e) => handleUpdateKeywords(rule.id, e.target.value)}
                          className="h-8 text-xs font-mono rounded-lg bg-background"
                          placeholder="keyword1, keyword2..."
                        />
                      ) : (
                        <div className="text-xs font-mono text-muted-foreground line-clamp-2">
                          {rule.keywordPatterns.join(', ')}
                        </div>
                      )}
                    </TableCell>

                    <TableCell className="text-center py-3">
                      {canEdit ? (
                        <Input
                          type="number"
                          value={rule.dateToleranceDays}
                          onChange={(e) => handleUpdateTolerance(rule.id, Number(e.target.value) || 1)}
                          className="h-8 w-20 text-center text-xs font-black rounded-lg mx-auto bg-background"
                          min={1}
                          max={90}
                        />
                      ) : (
                        <span className="text-xs font-bold">±{rule.dateToleranceDays} d</span>
                      )}
                    </TableCell>

                    <TableCell className="py-3">
                      <span className="text-xs font-mono font-bold text-foreground">
                        {rule.defaultAccountHeadCode || 'Auto'}
                      </span>
                    </TableCell>

                    {canEdit && (
                      <TableCell className="text-center py-3">
                        {rule.id.startsWith('custom_') && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive rounded-lg hover:bg-destructive/10"
                            onClick={() => handleDeleteRule(rule.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>

        <CardFooter className="border-t bg-muted/10 py-4 px-6 flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            <span>Continuous Auto-Matching Engine Enabled · High Confidence (&ge;90%) matches qualify for 1-Click Batch Reconciliation.</span>
          </div>
          <span className="text-[11px] font-bold">SGPC Directorate of Education</span>
        </CardFooter>
      </Card>
    </div>
  );
}
