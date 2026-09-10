'use client';

import * as React from 'react';
import type { Transaction, Advance, Expense, Party, UserProfile } from '@/lib/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { useData } from '@/context/data-context';

const TransactionRow = React.memo(({ tx, getEntityName }: { tx: Transaction, getEntityName: (id: string) => string }) => {
  
  const isAdvance = tx.type === 'advance';
  const amount = isAdvance ? (tx as Advance).approvedAmount || tx.amount : tx.amount;
  const description = isAdvance ? (tx as Advance).budget : tx.description;
  const sign = isAdvance ? '+' : '-';
  
  const partyId = tx.partyId;
  const partyName = getEntityName(partyId);

  const avatar = PlaceHolderImages.find(img => img.id === `avatar-${partyId?.split('-')[1] || '1'}`);
  const currencyFormatter = new Intl.NumberFormat('en-IN', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });

  return (
    <div className="flex items-center gap-4">
      <Avatar className="hidden h-9 w-9 sm:flex">
        {avatar && <AvatarImage src={avatar.imageUrl} alt="Avatar" data-ai-hint={avatar.imageHint} />}
        <AvatarFallback>{partyName?.charAt(0) || '?'}</AvatarFallback>
      </Avatar>
      <div className="grid gap-1">
        <p className="text-sm font-medium leading-none">{partyName}</p>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="ml-auto flex flex-col items-end">
        <div className={`font-medium ${isAdvance ? 'text-green-600' : 'text-red-600'}`}>
          {sign} {currencyFormatter.format(amount)}
        </div>
         <Badge variant={isAdvance ? 'secondary' : 'outline'} className="mt-1">
            {isAdvance ? 'Advance' : 'Expense'}
        </Badge>
      </div>
    </div>
  );
});
TransactionRow.displayName = 'TransactionRow';


export function RecentActivity() {
  const { advances, expenses, getEntityName } = useData();

  const recentTransactions = React.useMemo(() => {
    // Data from useData is already correctly filtered
    const approvedAdvances = (advances || []).filter(a => a.status === 'Approved' && a.userId !== '8zH7VYp5CzOTFTowKJiwcPf9f023');
    const approvedExpenses = (expenses || []).filter(e => e.userId !== '8zH7VYp5CzOTFTowKJiwcPf9f023');

    return [...approvedAdvances.map(a => ({ ...a, type: 'advance' as const })), ...approvedExpenses.map(e => ({ ...e, type: 'expense' as const }))]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 10);
  }, [advances, expenses]);

  return (
      <div className="grid gap-6">
        {recentTransactions.length > 0 ? (
          recentTransactions.map(tx => (
            <TransactionRow 
              key={`${tx.type}-${tx.id}`} 
              tx={tx}
              getEntityName={getEntityName}
            />
          ))
        ) : (
          <p className="text-sm text-muted-foreground text-center py-4">No recent activity to display.</p>
        )}
      </div>
  );
}
