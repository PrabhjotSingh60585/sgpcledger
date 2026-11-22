'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  GitFork,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Building,
  CreditCard,
  Percent,
  IndianRupee,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import type { SalarySplitConfig, SalarySplitItem } from '@/lib/types';

interface SplitSalaryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  netSalary: number;
  employeeName?: string;
  defaultBank?: {
    bankName?: string;
    accountNumber?: string;
    ifsc?: string;
  };
  currentSplitConfig?: SalarySplitConfig | null;
  onSave: (config: SalarySplitConfig) => void;
}

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function SplitSalaryDialog({
  open,
  onOpenChange,
  netSalary,
  employeeName = 'Employee',
  defaultBank,
  currentSplitConfig,
  onSave,
}: SplitSalaryDialogProps) {
  const [enabled, setEnabled] = React.useState<boolean>(currentSplitConfig?.enabled || false);
  const [splits, setSplits] = React.useState<SalarySplitItem[]>([]);

  // Initialize splits when dialog opens or config changes
  React.useEffect(() => {
    if (open) {
      if (currentSplitConfig && currentSplitConfig.splits && currentSplitConfig.splits.length > 0) {
        setEnabled(currentSplitConfig.enabled);
        setSplits(currentSplitConfig.splits);
      } else {
        setEnabled(false);
        // Default 2 splits: primary (70%) and secondary (30%)
        const defaultSplits: SalarySplitItem[] = [
          {
            id: 'split-1',
            recipientName: employeeName,
            bankName: defaultBank?.bankName || '',
            accountNumber: defaultBank?.accountNumber || '',
            ifscCode: defaultBank?.ifsc || '',
            splitType: 'percentage',
            percentage: 70,
            amount: Math.round(netSalary * 0.7),
            paymentMode: 'bank_transfer',
            purpose: 'Primary Salary Account',
          },
          {
            id: 'split-2',
            recipientName: employeeName,
            bankName: '',
            accountNumber: '',
            ifscCode: '',
            splitType: 'percentage',
            percentage: 30,
            amount: netSalary - Math.round(netSalary * 0.7),
            paymentMode: 'bank_transfer',
            purpose: 'Savings / Secondary Allocation',
          },
        ];
        setSplits(defaultSplits);
      }
    }
  }, [open, currentSplitConfig, netSalary, employeeName, defaultBank]);

  // Real-time calculations
  const totalSplitAmount = React.useMemo(() => {
    return splits.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }, [splits]);

  const difference = Math.round(netSalary - totalSplitAmount);
  const isValid = enabled ? difference === 0 && splits.length >= 2 : true;

  const handleSplitTypeChange = (id: string, type: 'percentage' | 'fixed') => {
    setSplits((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          if (type === 'percentage') {
            const pct = netSalary > 0 ? Math.round((item.amount / netSalary) * 100) : 50;
            return { ...item, splitType: type, percentage: pct };
          } else {
            return { ...item, splitType: type };
          }
        }
        return item;
      })
    );
  };

  const handlePercentageChange = (id: string, pctVal: number) => {
    const clampedPct = Math.max(0, Math.min(100, pctVal));
    setSplits((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const calculatedAmount = Math.round((netSalary * clampedPct) / 100);
          return { ...item, percentage: clampedPct, amount: calculatedAmount };
        }
        return item;
      })
    );
  };

  const handleAmountChange = (id: string, amtVal: number) => {
    const clampedAmt = Math.max(0, amtVal);
    setSplits((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const pct = netSalary > 0 ? Math.round((clampedAmt / netSalary) * 100) : 0;
          return { ...item, amount: clampedAmt, percentage: pct };
        }
        return item;
      })
    );
  };

  const handleFieldChange = (id: string, field: keyof SalarySplitItem, value: any) => {
    setSplits((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const addSplit = () => {
    const newId = `split-${Date.now()}`;
    const remainingAmt = Math.max(0, difference);
    const newSplit: SalarySplitItem = {
      id: newId,
      recipientName: employeeName,
      bankName: '',
      accountNumber: '',
      ifscCode: '',
      splitType: 'fixed',
      amount: remainingAmt,
      percentage: netSalary > 0 ? Math.round((remainingAmt / netSalary) * 100) : 0,
      paymentMode: 'bank_transfer',
      purpose: `Split Account #${splits.length + 1}`,
    };
    setSplits((prev) => [...prev, newSplit]);
  };

  const removeSplit = (id: string) => {
    if (splits.length <= 2) return;
    setSplits((prev) => prev.filter((item) => item.id !== id));
  };

  const autoBalance = () => {
    if (splits.length === 0) return;
    const allExceptLast = splits.slice(0, -1);
    const sumExceptLast = allExceptLast.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
    const balancedLastAmount = Math.max(0, netSalary - sumExceptLast);
    const balancedLastPct = netSalary > 0 ? Math.round((balancedLastAmount / netSalary) * 100) : 0;

    const last = splits[splits.length - 1];
    setSplits([
      ...allExceptLast,
      {
        ...last,
        amount: balancedLastAmount,
        percentage: balancedLastPct,
      },
    ]);
  };

  const handleApply = () => {
    const config: SalarySplitConfig = {
      enabled,
      splits: enabled ? splits : [],
      totalSplitAmount: enabled ? totalSplitAmount : netSalary,
      validationStatus: isValid ? 'valid' : 'mismatch',
      difference,
    };
    onSave(config);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 sm:p-8">
        <DialogHeader className="border-b pb-4">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-purple-500/10 text-purple-700 dark:text-purple-300">
                  <GitFork className="h-5 w-5" />
                </span>
                <DialogTitle className="text-xl font-black tracking-tight text-slate-900 dark:text-slate-100">
                  Split Salary Disbursement
                </DialogTitle>
              </div>
              <DialogDescription className="text-xs text-muted-foreground">
                Divide monthly payable salary between multiple bank accounts or recovery heads without needing separate spreadsheets.
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2 pr-6">
              <Label htmlFor="split-enable-switch" className="text-xs font-black uppercase text-slate-700">
                {enabled ? 'Active' : 'Disabled'}
              </Label>
              <Switch
                id="split-enable-switch"
                checked={enabled}
                onCheckedChange={setEnabled}
                className="data-[state=checked]:bg-purple-600"
              />
            </div>
          </div>
        </DialogHeader>

        {/* Summary Card */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border">
          <div className="space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Net Salary Payable</span>
            <div className="text-xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
              {currencyFormatter.format(netSalary)}
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Total Allocated</span>
            <div className="text-xl font-black text-purple-600 tabular-nums">
              {currencyFormatter.format(totalSplitAmount)}
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Difference / Unallocated</span>
            <div
              className={`text-xl font-black tabular-nums flex items-center gap-1.5 ${
                difference === 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {difference === 0 ? (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Exactly Balanced
                </>
              ) : (
                <>
                  <AlertCircle className="h-4 w-4" /> {currencyFormatter.format(difference)}
                </>
              )}
            </div>
          </div>
        </div>

        {enabled && (
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase text-slate-800 dark:text-slate-200">
                  Disbursement Split Accounts ({splits.length})
                </span>
                <Badge variant="outline" className="text-[10px] font-bold">
                  Minimum 2 Accounts
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                {difference !== 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={autoBalance}
                    className="h-8 rounded-xl text-xs font-bold border-purple-300 text-purple-700 bg-purple-50 hover:bg-purple-100"
                  >
                    <Sparkles className="h-3.5 w-3.5 mr-1 text-purple-600" />
                    Auto-Balance Remainder
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addSplit}
                  className="h-8 rounded-xl text-xs font-bold"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add Split Account
                </Button>
              </div>
            </div>

            {/* Split Account Cards */}
            <div className="space-y-3">
              {splits.map((item, index) => (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl border bg-card text-card-foreground shadow-sm space-y-3 transition-all hover:border-purple-200"
                >
                  <div className="flex items-center justify-between border-b pb-2">
                    <div className="flex items-center gap-2">
                      <Badge className="bg-purple-100 text-purple-800 font-black text-[10px]">
                        Account #{index + 1}
                      </Badge>
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        {item.purpose || `Split ${index + 1}`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Split Type Selector */}
                      <div className="flex items-center bg-muted rounded-lg p-0.5 text-xs">
                        <button
                          type="button"
                          onClick={() => handleSplitTypeChange(item.id, 'percentage')}
                          className={`px-2 py-1 rounded-md font-bold transition-all ${
                            item.splitType === 'percentage'
                              ? 'bg-white shadow text-purple-700'
                              : 'text-muted-foreground'
                          }`}
                        >
                          <Percent className="h-3 w-3 inline mr-0.5" /> %
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSplitTypeChange(item.id, 'fixed')}
                          className={`px-2 py-1 rounded-md font-bold transition-all ${
                            item.splitType === 'fixed'
                              ? 'bg-white shadow text-purple-700'
                              : 'text-muted-foreground'
                          }`}
                        >
                          <IndianRupee className="h-3 w-3 inline mr-0.5" /> ₹
                        </button>
                      </div>

                      {splits.length > 2 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeSplit(item.id)}
                          className="h-7 w-7 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                    <div>
                      <Label className="text-[10px] font-bold text-muted-foreground">Allocation Amount</Label>
                      {item.splitType === 'percentage' ? (
                        <div className="flex items-center gap-1.5 mt-1">
                          <Input
                            type="number"
                            min="0"
                            max="100"
                            value={item.percentage ?? 0}
                            onChange={(e) => handlePercentageChange(item.id, Number(e.target.value))}
                            className="h-8 font-black text-xs w-20"
                          />
                          <span className="text-xs font-bold text-muted-foreground">%</span>
                          <span className="text-xs font-black text-primary pl-1 tabular-nums">
                            ({currencyFormatter.format(item.amount)})
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 mt-1">
                          <span className="text-xs font-bold text-muted-foreground">₹</span>
                          <Input
                            type="number"
                            min="0"
                            value={item.amount}
                            onChange={(e) => handleAmountChange(item.id, Number(e.target.value))}
                            className="h-8 font-black text-xs"
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <Label className="text-[10px] font-bold text-muted-foreground">Beneficiary Name</Label>
                      <Input
                        value={item.recipientName}
                        onChange={(e) => handleFieldChange(item.id, 'recipientName', e.target.value)}
                        placeholder="e.g. S. Harpreet Singh"
                        className="h-8 text-xs font-semibold mt-1"
                      />
                    </div>

                    <div>
                      <Label className="text-[10px] font-bold text-muted-foreground">Bank & Branch</Label>
                      <Input
                        value={item.bankName}
                        onChange={(e) => handleFieldChange(item.id, 'bankName', e.target.value)}
                        placeholder="e.g. HDFC Bank, Amritsar"
                        className="h-8 text-xs font-semibold mt-1"
                      />
                    </div>

                    <div>
                      <Label className="text-[10px] font-bold text-muted-foreground">Account Number & IFSC</Label>
                      <div className="grid grid-cols-2 gap-1 mt-1">
                        <Input
                          value={item.accountNumber}
                          onChange={(e) => handleFieldChange(item.id, 'accountNumber', e.target.value)}
                          placeholder="A/C Number"
                          className="h-8 text-xs font-mono"
                        />
                        <Input
                          value={item.ifscCode}
                          onChange={(e) => handleFieldChange(item.id, 'ifscCode', e.target.value)}
                          placeholder="IFSC"
                          className="h-8 text-xs font-mono uppercase"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1 border-t border-dashed">
                    <div>
                      <Label className="text-[10px] font-bold text-muted-foreground">Allocation Purpose / Notes</Label>
                      <Input
                        value={item.purpose || ''}
                        onChange={(e) => handleFieldChange(item.id, 'purpose', e.target.value)}
                        placeholder="e.g. Loan Recovery, Main Salary, Family A/C"
                        className="h-7 text-xs mt-1"
                      />
                    </div>
                    <div>
                      <Label className="text-[10px] font-bold text-muted-foreground">Disbursement Mode</Label>
                      <Select
                        value={item.paymentMode}
                        onValueChange={(val: any) => handleFieldChange(item.id, 'paymentMode', val)}
                      >
                        <SelectTrigger className="h-7 text-xs font-semibold mt-1">
                          <SelectValue placeholder="Mode" />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          <SelectItem value="bank_transfer">Direct Bank Transfer (NEFT/RTGS/IMPS)</SelectItem>
                          <SelectItem value="cheque">Institutional Cheque</SelectItem>
                          <SelectItem value="cash">Institutional Cash</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {difference !== 0 && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  The total split amount ({currencyFormatter.format(totalSplitAmount)}) does not match the Net Salary ({currencyFormatter.format(netSalary)}). Difference: {currencyFormatter.format(Math.abs(difference))}. Use "Auto-Balance" to balance automatically.
                </span>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="border-t pt-4 flex items-center justify-between sm:justify-between w-full">
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setEnabled(false);
              setSplits([]);
            }}
            className="text-xs font-bold text-muted-foreground hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1" />
            Clear Splits
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="text-xs font-bold rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleApply}
              disabled={enabled && !isValid}
              className="text-xs font-black rounded-xl bg-purple-600 hover:bg-purple-700 text-white shadow-md"
            >
              Apply Split Configuration
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
