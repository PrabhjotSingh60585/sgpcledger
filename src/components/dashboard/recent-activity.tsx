'use client';

import * as React from 'react';
import type { Transaction, Advance, Expense, UserProfile } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { useData } from '@/context/data-context';
import { isWithinInterval, startOfDay, endOfDay, parseISO, format, isValid } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

const TransactionRow = React.memo(({ tx, getEntityName, allUsers }: { tx: Transaction, getEntityName: (id: string) => string, allUsers: UserProfile[] }) => {
  
  const isAdvance = tx.type === 'advance';
  const amount = isAdvance ? (tx as Advance).approvedAmount || tx.amount : tx.amount;
  const description = isAdvance ? (tx as Advance).budget : tx.description;
  const sign = isAdvance ? '+' : '-';
  
  const partyId = tx.partyId;
  const partyName = getEntityName(partyId);
  
  const userProfile = allUsers.find(u => u.uid === tx.userId);

  const currencyFormatter = new Intl.NumberFormat('en-IN', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });

  const txDate = parseISO(tx.date);

  return (
    <div className="flex items-center gap-3 md:gap-6 p-3 md:p-4 rounded-2xl md:rounded-[1.5rem] hover:bg-white dark:hover:bg-slate-800 transition-all duration-300 group border-b border-dashed border-muted/50 last:border-0 text-slate-900">
      <div className="relative shrink-0">
        <div className="h-10 w-10 md:h-12 md:w-12 rounded-xl md:rounded-2xl bg-muted/50 border-2 border-white dark:border-slate-700 flex items-center justify-center overflow-hidden group-hover:scale-110 transition-transform duration-500 shadow-sm">
            <Avatar className="h-full w-full rounded-none">
                {userProfile?.photoURL && <AvatarImage src={userProfile.photoURL} alt={userProfile.displayName} />}
                <AvatarFallback className="bg-transparent text-primary text-[10px] md:text-xs font-bold">{userProfile?.displayName?.charAt(0) || 'U'}</AvatarFallback>
            </Avatar>
        </div>
      </div>
      <div className="grid gap-0.5 flex-1 min-w-0">
        <p className="text-xs md:text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white truncate">{partyName}</p>
        <div className="flex flex-col">
            <p className="text-[10px] md:text-[11px] text-muted-foreground font-medium truncate leading-tight italic">&quot;{description}&quot;</p>
            <div className="mt-1 flex items-center gap-2">
                <span className="text-[8px] md:text-[9px] font-black uppercase text-primary/40 tracking-widest whitespace-nowrap">
                    {isValid(txDate) ? format(txDate, 'dd MMM yy') : 'N/A'}
                </span>
                <span className="text-[8px] md:text-[9px] font-black text-slate-300">•</span>
                <span className="text-[8px] md:text-[9px] font-black uppercase text-slate-400 truncate max-w-[80px] md:max-w-[120px]">
                    By {userProfile?.displayName}
                </span>
            </div>
        </div>
      </div>
      <div className="ml-auto flex flex-col items-end shrink-0 pl-3 md:pl-4 border-l border-muted/30">
        <div className={cn(
            "text-base md:text-lg font-black tracking-tighter transition-all group-hover:scale-110 origin-right",
            isAdvance ? 'text-green-600' : 'text-red-600'
        )}>
          {sign}{currencyFormatter.format(amount)}
        </div>
         <Badge variant={isAdvance ? 'secondary' : 'outline'} className="mt-1 text-[7px] md:text-[8px] h-3.5 md:h-4 px-1.5 md:px-2 font-black uppercase tracking-widest border-none shadow-inner">
            {isAdvance ? 'Advance' : 'Expense'}
        </Badge>
      </div>
    </div>
  );
});
TransactionRow.displayName = 'TransactionRow';

export function RecentActivity({ startDate, endDate }: { startDate: string, endDate: string }) {
  const { advances, expenses, getEntityName, allUsers, currentUserProfile } = useData();

  const interval = React.useMemo(() => {
    const s = parseISO(startDate);
    const e = parseISO(endDate);
    return {
        start: isValid(s) ? startOfDay(s) : startOfDay(new Date()),
        end: isValid(e) ? endOfDay(e) : endOfDay(new Date())
    };
  }, [startDate, endDate]);

  const recentTransactions = React.useMemo(() => {
    const approvedAdvances = (advances || []).filter(a => a.status === 'Approved' && a.userId !== '8zH7VYp5CzOTFTowKJiwcPf9f023' && isWithinInterval(new Date(a.date), interval));
    const approvedExpenses = (expenses || []).filter(e => e.userId !== '8zH7VYp5CzOTFTowKJiwcPf9f023' && isWithinInterval(new Date(e.date), interval));

    return [...approvedAdvances.map(a => ({ ...a, type: 'advance' as const })), ...approvedExpenses.map(e => ({ ...e, type: 'expense' as const }))]
      .sort((a, b) => new Date(a.date).getTime() - new Date(a.date).getTime())
      .slice(0, 10);
  }, [advances, expenses, interval]);

  return (
      <div className="space-y-1">
        {recentTransactions.length > 0 ? (
          recentTransactions.map(tx => (
            <TransactionRow 
              key={`${tx.type}-${tx.id}`} 
              tx={tx}
              getEntityName={getEntityName}
              allUsers={allUsers}
            />
          ))
        ) : (
          <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
            <div className="h-16 w-16 rounded-[2rem] bg-muted/50 flex items-center justify-center shadow-inner">
                <Avatar className="h-10 w-10 rounded-2xl grayscale opacity-20 border-none">
                    {currentUserProfile?.photoURL && <AvatarImage src={currentUserProfile.photoURL} />}
                    <AvatarFallback className="rounded-2xl bg-transparent">SG</AvatarFallback>
                </Avatar>
            </div>
            <div className="space-y-1 text-slate-900">
                <p className="font-black text-sm uppercase tracking-widest text-muted-foreground">Activity Stream Empty</p>
                <p className="text-xs text-muted-foreground/60 font-medium italic">No transactions identified for the active audit window.</p>
            </div>
          </div>
        )}
      </div>
  );
}
