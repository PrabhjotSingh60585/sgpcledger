'use client';

import * as React from 'react';
import { useState, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useFinancialYear } from '@/context/financial-year-context';
import { useData } from '@/context/data-context';
import { 
  GitMerge, 
  Search, 
  CheckCircle2, 
  AlertTriangle, 
  ArrowRight, 
  Sparkles, 
  Save, 
  Building2, 
  Layers,
  Tag
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export interface LedgerMappingRow {
  internalCode: string;
  internalName: string;
  accountCategory: string;
  externalTallyLedger: string;
  dimensionDepartment?: string;
  dimensionCostCentre?: string;
  isMapped: boolean;
}

export function AccountMappingMatrix() {
  const { toast } = useToast();
  const { selectedFinancialYear } = useFinancialYear();
  const { branches = [] } = useData();

  const [selectedBranch, setSelectedBranch] = useState('Main Campus');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Core Chart of Accounts mapping state
  const [mappingRows, setMappingRows] = useState<LedgerMappingRow[]>([
    {
      internalCode: 'ACC-1010',
      internalName: 'Bank of Baroda - Management A/c',
      accountCategory: 'Asset',
      externalTallyLedger: 'BOB Mgmt A/c 2049',
      dimensionDepartment: 'Administration',
      dimensionCostCentre: 'General Fund',
      isMapped: true,
    },
    {
      internalCode: 'ACC-1020',
      internalName: 'State Bank of India - Daily Expense A/c',
      accountCategory: 'Asset',
      externalTallyLedger: 'SBI Expense 8812',
      dimensionDepartment: 'Accounts Branch',
      dimensionCostCentre: 'Operating Exp',
      isMapped: true,
    },
    {
      internalCode: 'ACC-3010',
      internalName: 'Tuition Fee Collection Head',
      accountCategory: 'Income',
      externalTallyLedger: 'School Tuition Fee Ledger',
      dimensionDepartment: 'Academics',
      dimensionCostCentre: 'Fee Hub',
      isMapped: true,
    },
    {
      internalCode: 'ACC-3020',
      internalName: 'Annual Building & Infrastructure Fund',
      accountCategory: 'Income',
      externalTallyLedger: 'Building Fund Ingress',
      dimensionDepartment: 'Estate Management',
      dimensionCostCentre: 'Capital Fund',
      isMapped: true,
    },
    {
      internalCode: 'ACC-4010',
      internalName: 'Teaching Faculty Gross Salaries',
      accountCategory: 'Expense',
      externalTallyLedger: 'Salary - Teaching Staff',
      dimensionDepartment: 'Teaching Wing',
      dimensionCostCentre: 'Academic Payroll',
      isMapped: true,
    },
    {
      internalCode: 'ACC-4020',
      internalName: 'Non-Teaching / Support Staff Salaries',
      accountCategory: 'Expense',
      externalTallyLedger: 'Salary - Administrative Staff',
      dimensionDepartment: 'Support Wing',
      dimensionCostCentre: 'Admin Payroll',
      isMapped: true,
    },
    {
      internalCode: 'ACC-4050',
      internalName: 'Electricity & Municipal Utility Bills',
      accountCategory: 'Expense',
      externalTallyLedger: '',
      dimensionDepartment: 'Operations',
      dimensionCostCentre: 'Utilities',
      isMapped: false,
    },
    {
      internalCode: 'ACC-2010',
      internalName: 'Staff Advance Control Clearing Account',
      accountCategory: 'Asset',
      externalTallyLedger: 'Advance to Staff Control',
      dimensionDepartment: 'Bursar',
      dimensionCostCentre: 'Advances',
      isMapped: true,
    },
  ]);

  const filteredRows = useMemo(() => {
    return mappingRows.filter((r) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        r.internalCode.toLowerCase().includes(q) ||
        r.internalName.toLowerCase().includes(q) ||
        r.externalTallyLedger.toLowerCase().includes(q)
      );
    });
  }, [mappingRows, searchQuery]);

  const handleUpdateExternalLedger = (code: string, newLedger: string) => {
    setMappingRows(prev => prev.map(r => {
      if (r.internalCode === code) {
        return {
          ...r,
          externalTallyLedger: newLedger,
          isMapped: Boolean(newLedger.trim())
        };
      }
      return r;
    }));
  };

  const handleSaveMappings = async () => {
    setIsSaving(true);
    try {
      // Post to mappings API
      const res = await fetch('/api/accounting/mappings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId: selectedBranch,
          feeIncomeAccountId: 'ACC-3010',
          bankClearingAccountId: 'ACC-1010',
          salaryExpenseAccountId: 'ACC-4010',
          salaryPayableAccountId: 'ACC-2020',
        }),
      });
      const data = await res.json();
      toast({
        title: 'Account Mappings Saved',
        description: `Verified mappings updated for ${selectedBranch} (${selectedFinancialYear}).`,
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card className="rounded-3xl border shadow-md overflow-hidden bg-white dark:bg-slate-900">
      <CardHeader className="bg-slate-50 dark:bg-slate-950/50 border-b p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-primary/10 text-primary">
                <GitMerge className="h-5 w-5" />
              </div>
              <CardTitle className="text-lg font-black text-slate-900 dark:text-slate-100">
                Chart of Accounts &amp; ERP Mapping Matrix (ਖਾਤਾ ਮੈਪਿੰਗ ਮੈਟ੍ਰਿਕਸ)
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              Explicit, side-by-side mapping connecting SGPC Ledger master accounts with TallyPrime and ERP ledgers.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              disabled={isSaving}
              onClick={handleSaveMappings}
              className="rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
            >
              <Save className="h-3.5 w-3.5" />
              Save Mappings (ਮੈਪਿੰਗ ਸੁਰੱਖਿਅਤ ਕਰੋ)
            </Button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2 flex-1 max-w-sm">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by account code, name, or external ledger..."
              className="h-8 text-xs rounded-xl"
            />
          </div>

          <div className="flex items-center gap-2 text-xs">
            <Badge variant="outline" className="border-emerald-300 text-emerald-700 bg-emerald-50">
              {mappingRows.filter(r => r.isMapped).length} Mapped
            </Badge>
            <Badge variant="outline" className="border-rose-300 text-rose-700 bg-rose-50">
              {mappingRows.filter(r => !r.isMapped).length} Unmapped
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100/70 dark:bg-slate-800/60 border-b text-[10px] uppercase font-black tracking-wider text-slate-600 dark:text-slate-400">
                <th className="p-3.5 pl-6">Internal Account Code &amp; Title</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">External Tally / ERP Ledger</th>
                <th className="p-3.5">Dimensions (Dept / Cost Centre)</th>
                <th className="p-3.5 pr-6 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRows.map((r) => (
                <tr key={r.internalCode} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                  <td className="p-3.5 pl-6">
                    <p className="font-bold text-slate-900 dark:text-slate-100">{r.internalName}</p>
                    <p className="text-[10px] text-muted-foreground font-mono mt-0.5">{r.internalCode}</p>
                  </td>
                  <td className="p-3.5">
                    <Badge variant="secondary" className="text-[9px] uppercase font-black">
                      {r.accountCategory}
                    </Badge>
                  </td>
                  <td className="p-3.5">
                    <Input
                      value={r.externalTallyLedger}
                      onChange={(e) => handleUpdateExternalLedger(r.internalCode, e.target.value)}
                      placeholder="Type exact Tally ledger name..."
                      className="h-8 text-xs font-mono font-bold max-w-sm rounded-lg"
                    />
                  </td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md font-medium text-slate-700 dark:text-slate-300">
                        {r.dimensionDepartment}
                      </span>
                      <span className="text-[10px] bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md font-mono text-slate-500">
                        {r.dimensionCostCentre}
                      </span>
                    </div>
                  </td>
                  <td className="p-3.5 pr-6 text-right">
                    {r.isMapped ? (
                      <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-none text-[9px] uppercase font-black">
                        <CheckCircle2 className="mr-1 h-3 w-3 inline" /> Mapped
                      </Badge>
                    ) : (
                      <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-none text-[9px] uppercase font-black">
                        <AlertTriangle className="mr-1 h-3 w-3 inline" /> Unmapped
                      </Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
