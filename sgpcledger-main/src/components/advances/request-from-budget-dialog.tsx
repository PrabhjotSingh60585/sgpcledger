
'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { HandCoins, PlusCircle } from 'lucide-react';
import { AddAdvanceRequestDialog } from './add-advance-request-dialog';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function RequestFromBudgetDialog() {
  const { parties, currentUser } = useData();
  const [open, setOpen] = React.useState(false);

  const budgetHeads = React.useMemo(() => {
    if (!parties || !currentUser) return [];
    return parties
      .filter(p => (p.type === 'Budget Head' || p.type === 'Grant') && p.userId === currentUser.uid)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [parties, currentUser]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <PlusCircle className="mr-2 h-4 w-4" />
          Request from Budget
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Request Advance from Budget</DialogTitle>
          <DialogDescription>
            Select a budget head or grant to initiate a new advance request.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto pr-2 space-y-2">
          {budgetHeads.length > 0 ? (
            budgetHeads.map(head => {
              const utilized = head.utilizedAmount || 0;
              const total = head.preapprovedAmount || 0;
              const balance = head.nature === 'Income' ? utilized - total : total - utilized;
              return (
                <div key={head.id} className="flex items-center justify-between rounded-md border p-3">
                  <div>
                    <p className="font-medium">{head.name}</p>
                    <p className={`text-sm ${balance >= 0 ? 'text-muted-foreground' : 'text-destructive'}`}>
                      Balance: {currencyFormatter.format(balance)}
                    </p>
                  </div>
                  <AddAdvanceRequestDialog
                    preselectedBudgetHeadId={head.id}
                    trigger={
                      <Button variant="outline" size="sm">
                        <HandCoins className="mr-2 h-4 w-4" /> Request
                      </Button>
                    }
                  />
                </div>
              );
            })
          ) : (
            <p className="text-center text-sm text-muted-foreground py-8">
              You have no budget heads or grants. Please create one on the "My Budget and Grants" page.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
