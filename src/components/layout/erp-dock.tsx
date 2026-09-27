'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { IndianRupee, GraduationCap, ExternalLink } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export function ErpQuickDock({ className }: { className?: string }) {
  const pathname = usePathname();
  const [openFlyout, setOpenFlyout] = React.useState(false);
  const timeoutRef = React.useRef<NodeJS.Timeout | null>(null);

  const handleMouseEnter = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setOpenFlyout(true);
  };

  const handleMouseLeave = () => {
    timeoutRef.current = setTimeout(() => {
      setOpenFlyout(false);
    }, 200);
  };

  const isAccountsActive = pathname.startsWith('/dashboard/accounts');

  return (
    <div className={cn("no-print flex flex-col bg-[#002833] p-3 rounded-3xl border border-teal-800/40 shadow-2xl gap-3 w-36", className)}>
      {/* 34. ACCOUNTS MANAGEMENT WITH FLYOUT */}
      <div onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave} className="relative">
        <Popover open={openFlyout} onOpenChange={setOpenFlyout}>
          <PopoverTrigger asChild>
            <Link 
              href="/dashboard/accounts"
              className={cn(
                "flex flex-col items-center justify-center p-3 rounded-2xl transition-all duration-300 text-center group w-full",
                isAccountsActive 
                  ? "bg-[#011e26] border border-orange-500/40 shadow-inner scale-[1.02]" 
                  : "hover:bg-white/5"
              )}
            >
              <div className="h-10 w-10 rounded-full bg-[#f26522] text-white flex items-center justify-center shadow-md mb-2 group-hover:scale-105 transition-transform">
                <IndianRupee className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-black text-white uppercase tracking-wider leading-tight">
                34. ACCOUNTS<br />MANAGEMENT
              </span>
            </Link>
          </PopoverTrigger>

          <PopoverContent 
            side="right" 
            align="start" 
            sideOffset={14}
            onMouseEnter={handleMouseEnter} 
            onMouseLeave={handleMouseLeave}
            className="z-50 w-72 p-2.5 rounded-2xl bg-[#002b36] border border-teal-700/60 shadow-2xl backdrop-blur-2xl text-white"
          >
            <div className="flex flex-col gap-0.5">
              {[
                { href: '/dashboard/accounts/chart-of-accounts', label: 'Chart of Accounts' },
                { href: '/dashboard/accounts/day-book', label: 'Day Book' },
                { href: '/dashboard/accounts/day-book-old', label: 'Day Book (Old)' },
                { href: '/dashboard/accounts/journal-vouchers', label: 'Journal Vouchers' },
                { href: '/dashboard/accounts/reports', label: 'Reports' },
                { href: '/dashboard/accounts/tally-integration', label: 'Tally Integration' },
              ].map(sub => {
                const isSubActive = pathname === sub.href;
                return (
                  <Link
                    key={sub.href}
                    href={sub.href}
                    onClick={() => setOpenFlyout(false)}
                    className={cn(
                      "flex items-center justify-between px-4 py-3 text-sm font-semibold rounded-xl transition-all group/sub",
                      isSubActive 
                        ? "bg-white/15 text-white font-bold" 
                        : "text-white/90 hover:text-white hover:bg-white/10"
                    )}
                  >
                    <span>{sub.label}</span>
                    <ExternalLink className="h-4 w-4 text-[#f26522] group-hover/sub:scale-110 group-hover/sub:translate-x-0.5 transition-all shrink-0 ml-3" />
                  </Link>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {/* 35. INVENTORY MANAGEMENT */}
      <Link 
        href="/dashboard/inventory" 
        className={cn(
          "flex flex-col items-center justify-center p-3 rounded-2xl transition-all duration-300 text-center group",
          pathname.startsWith('/dashboard/inventory') 
            ? "bg-[#011e26] border border-orange-500/40 shadow-inner scale-[1.02]" 
            : "hover:bg-white/5"
        )}
      >
        <div className="h-10 w-10 rounded-full bg-[#f26522] text-white flex items-center justify-center shadow-md mb-2 group-hover:scale-105 transition-transform">
          <GraduationCap className="h-5 w-5" />
        </div>
        <span className="text-[10px] font-black text-white uppercase tracking-wider leading-tight">
          35. INVENTORY<br />MANAGEMENT
        </span>
      </Link>
    </div>
  );
}
