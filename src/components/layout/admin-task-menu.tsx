'use client';

import { useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Check, ListFilter, RefreshCw } from 'lucide-react';
import { getAdminSlide } from '@/lib/admin-slides';
import { adminTaskPunjabi } from '@/lib/admin-task-punjabi';
import { isDashboardSlideHidden, slideForDashboardRoute } from '@/lib/dashboard-route-access';
import { useData } from '@/context/data-context';
import { useLanguage } from '@/context/language-context';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export function AdminTaskMenu() {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const access = useData();
  const { isPunjabi } = useLanguage();
  const [open, setOpen] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const slide = getAdminSlide(pathname, params.get('tab'));
  if (!slide || ['command', 'schools-directory', 'approvals'].includes(slide.id)) return null;

  const title = isPunjabi ? slide.titlePa : slide.titleEn;
  const search = isPunjabi ? 'ਕੰਮ ਲੱਭੋ' : 'Find a task';
  const refresh = isPunjabi ? 'ਪੰਨਾ ਤਾਜ਼ਾ ਕਰੋ' : 'Refresh page';
  const tasks = slide.tabs.flatMap(({ titleEn, href }) => {
    if (!href) return [];
    const target = new URL(href, 'https://ledger.invalid');
    const feature = slideForDashboardRoute(target.pathname, target.searchParams);
    if (isDashboardSlideHidden(feature, access)) return [];
    const matches = target.pathname === pathname &&
      target.searchParams.get('tab') === params.get('tab') &&
      Array.from(target.searchParams).every(([key, value]) => params.get(key) === value);
    const specificity = matches ? target.searchParams.size : -1;
    // Only carry period filters within a module. Never propagate record or branch IDs.
    if (target.pathname === pathname) {
      for (const key of ['month', 'date', 'from', 'to']) {
        const value = params.get(key);
        if (value && !target.searchParams.has(key)) target.searchParams.set(key, value);
      }
    }
    return [{ titleEn, titlePa: adminTaskPunjabi(titleEn), specificity, href: target.pathname + target.search + target.hash }];
  });
  if (!tasks.length) return null;
  // A register-specific destination takes precedence over the generic register list.
  const best = Math.max(...tasks.map(task => task.specificity));
  const active = best >= 0 ? tasks.find(task => task.specificity === best) : undefined;

  return (
    <div className="no-print mr-auto flex min-w-0 max-w-full items-center gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-auto min-h-9 min-w-0 gap-2 whitespace-normal text-left">
            <ListFilter aria-hidden className="h-4 w-4 shrink-0 text-primary" />
            <span>{title}</span>
            <span className="text-muted-foreground">{search}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" aria-label={title} className="w-[min(24rem,90vw)] p-0">
          <Command label={title}>
            <CommandInput placeholder={search} aria-label={search} />
            <CommandList className="max-h-[min(50vh,22rem)] p-1">
              <CommandEmpty>{isPunjabi ? 'ਕੋਈ ਕੰਮ ਨਹੀਂ ਮਿਲਿਆ' : 'No matching tasks'}</CommandEmpty>
              {tasks.map(task => (
                <CommandItem
                  key={task.titleEn}
                  value={task.titleEn}
                  keywords={[task.titlePa]}
                  aria-current={task === active ? 'page' : undefined}
                  className="min-h-10 cursor-pointer gap-2"
                  onSelect={() => {
                    setOpen(false);
                    router.push(task.href);
                  }}
                >
                  {isPunjabi ? task.titlePa : task.titleEn}
                  {task === active && <Check aria-hidden className="ml-auto h-4 w-4 shrink-0 text-primary" />}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <Button
        variant="ghost" size="icon" className="shrink-0" title={refresh} aria-label={refresh}
        disabled={refreshing}
        onClick={() => startRefresh(() => {
          if (slide.id === 'accounts') access.refreshAccounts();
          router.refresh();
        })}
      >
        <RefreshCw aria-hidden className={refreshing ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
      </Button>
    </div>
  );
}
