'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  Wallet,
  PieChart,
  Send,
  FileText,
  Settings,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export function MobileNavDock() {
  const pathname = usePathname();

  // Hide dock menu in banking & treasury pages and accounts management
  if (
    pathname?.startsWith('/dashboard/banking') ||
    pathname?.startsWith('/dashboard/brs') ||
    pathname?.startsWith('/dashboard/cheque-register') ||
    pathname?.startsWith('/dashboard/accounts')
  ) {
    return null;
  }

  const navItems = [
    { href: '/dashboard', label: 'Home', icon: Home },
    { href: '/dashboard/salary', label: 'Salary', icon: Wallet },
    { href: '/dashboard/budgets', label: 'Budgets', icon: PieChart },
    { href: '/dashboard/dispatch', label: 'DAK Hub', icon: Send },
    { href: '/dashboard/reports', label: 'Reports', icon: FileText },
    { href: '/dashboard/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#00171f]/95 backdrop-blur-2xl border-t border-amber-500/20 px-2 py-2 shadow-[0_-8px_25px_rgba(0,0,0,0.5)] no-print">
      <div className="flex items-center justify-around max-w-md mx-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname?.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-1 py-1 px-2.5 rounded-2xl transition-all duration-200 active:scale-95",
                isActive
                  ? "bg-amber-500/20 text-amber-400 font-bold border border-amber-500/40 shadow-md"
                  : "text-slate-400 hover:text-slate-200"
              )}
            >
              <Icon className={cn("h-5 w-5 transition-transform", isActive && "scale-110 text-amber-400")} />
              <span className={cn("text-[9px] font-black uppercase tracking-wider", isActive ? "text-amber-300" : "text-slate-400")}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
