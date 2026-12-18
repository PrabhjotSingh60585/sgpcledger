'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Database, AlertTriangle, Calendar, CheckCircle2, History, Scale, FileArchive } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';

export function FYERollover() {
  const { toast } = useToast();
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);
  const [isRunning, setIsRunning] = React.useState(false);
  const currentFY = '2025-2026';
  const nextFY = '2026-2027';

  const handleRunRollover = async () => {
    setIsRunning(true);
    // Simulate long running migration
    setTimeout(() => {
      setIsRunning(false);
      setIsConfirmOpen(false);
      toast({
        title: 'Financial Year Closed 🟢',
        description: `Successfully rolled over to FY ${nextFY}. Opening balances initialized.`,
      });
    }, 3000);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border-2 border-emerald-500/20 bg-gradient-to-r from-emerald-900/10 via-slate-900/5 to-emerald-900/5 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-emerald-600" />
            <h2 className="text-xl font-black tracking-tight">Financial Year End (FYE) Rollover</h2>
            <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] font-black">
              ACTIVE FY: {currentFY}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Execute the master ledger freeze and compute opening balances for the upcoming fiscal year.
          </p>
        </div>
        <Button 
          onClick={() => setIsConfirmOpen(true)}
          className="rounded-xl font-black text-xs h-10 px-5 gap-2 bg-emerald-600 text-white hover:bg-emerald-700 shadow-md"
        >
          <FileArchive className="h-4 w-4" /> Close Books for {currentFY}
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="rounded-3xl border shadow-sm">
          <CardHeader className="p-5 pb-3 border-b">
            <CardTitle className="text-sm font-black flex items-center gap-2"><Scale className="h-4 w-4 text-primary" /> Balances</CardTitle>
          </CardHeader>
          <CardContent className="p-5 space-y-2 text-xs text-muted-foreground">
            <p><strong>Step 1:</strong> Auto-reconcile unadjusted advances.</p>
            <p><strong>Step 2:</strong> Compute final party ledger balances.</p>
            <p><strong>Step 3:</strong> Migrate net totals as &apos;Opening Balance&apos; for {nextFY}.</p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border shadow-sm">
          <CardHeader className="p-5 pb-3 border-b">
            <CardTitle className="text-sm font-black flex items-center gap-2"><History className="h-4 w-4 text-amber-500" /> Historical Freeze</CardTitle>
          </CardHeader>
          <CardContent className="p-5 space-y-2 text-xs text-muted-foreground">
            <p><strong>Action:</strong> All vouchers, bills, and payroll entries for {currentFY} will be strictly locked.</p>
            <p><strong>Rule:</strong> No retroactive edits possible post-rollover.</p>
          </CardContent>
        </Card>
        
        <Card className="rounded-3xl border shadow-sm bg-muted/20">
          <CardHeader className="p-5 pb-3 border-b">
            <CardTitle className="text-sm font-black text-muted-foreground">Previous Rollovers</CardTitle>
          </CardHeader>
          <CardContent className="p-5 text-xs font-mono text-muted-foreground">
            <p>✓ 2024-2025 closed on 31 Mar 2025</p>
            <p>✓ 2023-2024 closed on 31 Mar 2024</p>
          </CardContent>
        </Card>
      </div>

      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <div className="flex items-center gap-2 text-rose-600 mb-2">
              <AlertTriangle className="h-6 w-6" />
              <DialogTitle className="text-lg font-black">Critical Operation: Close FY {currentFY}</DialogTitle>
            </div>
            <DialogDescription className="text-sm font-bold text-slate-800 dark:text-slate-200">
              This action is IRREVERSIBLE. It will permanently lock all {currentFY} ledgers and initialize zero-state accounts for {nextFY}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <p className="text-xs text-muted-foreground">Please type <strong>CONFIRM ROLLOVER</strong> below to authorize.</p>
            <Input className="h-10 rounded-xl font-bold font-mono" placeholder="CONFIRM ROLLOVER" />
          </div>
          <DialogFooter className="mt-6">
            <Button variant="ghost" onClick={() => setIsConfirmOpen(false)} className="rounded-xl h-10 font-bold text-xs">Cancel</Button>
            <Button onClick={handleRunRollover} disabled={isRunning} className="rounded-xl h-10 font-black text-xs bg-rose-600 hover:bg-rose-700 text-white gap-2">
              {isRunning ? 'Processing...' : 'Execute Ledger Freeze'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
