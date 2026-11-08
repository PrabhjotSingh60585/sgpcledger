'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  Plus,
  Send,
  Fingerprint,
  QrCode,
  Search,
  X,
  Zap,
  FileText,
  Scale,
  Receipt,
  Wallet,
  Building2,
  HelpCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function MobileQuickActionBar() {
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  // Hide on banking, brs, and accounts management pages
  if (
    pathname?.startsWith('/dashboard/banking') ||
    pathname?.startsWith('/dashboard/brs') ||
    pathname?.startsWith('/dashboard/cheque-register') ||
    pathname?.startsWith('/dashboard/accounts')
  ) {
    return null;
  }

  const quickActions = [
    { label: 'New Journal Voucher', href: '/dashboard/accounts/journal-vouchers', icon: Scale, color: 'text-amber-400 bg-amber-500/20' },
    { label: 'Dispatch DAK Letter', href: '/dashboard/dispatch', icon: Send, color: 'text-orange-400 bg-orange-500/20' },
    { label: 'Biometric Attendance', href: '/dashboard/salary', icon: Fingerprint, color: 'text-emerald-400 bg-emerald-500/20' },
    { label: 'Student Fee Terminal', href: '/dashboard/fee-management', icon: Receipt, color: 'text-sky-400 bg-sky-500/20' },
    { label: 'Help Desk & User Manual', href: '/dashboard/help', icon: HelpCircle, color: 'text-cyan-400 bg-cyan-500/20' },
    { label: 'Verify QR Document', href: '/verify', icon: QrCode, color: 'text-rose-400 bg-rose-500/20' },
  ];

  return (
    <>
      {/* Floating Action Button (FAB) anchored in thumb-zone */}
      <div className="md:hidden fixed bottom-20 right-4 z-50 no-print">
        <Button
          onClick={() => setIsOpen(!isOpen)}
          className={cn(
            "h-14 w-14 rounded-full shadow-[0_10px_30px_rgba(245,158,11,0.5)] border-2 border-amber-400/50 bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black transition-transform duration-300 active:scale-95 flex items-center justify-center",
            isOpen && "rotate-45 bg-rose-600 border-rose-400 text-white shadow-rose-900/50"
          )}
          aria-label="Quick Actions Menu"
        >
          {isOpen ? <X className="h-7 w-7" /> : <Plus className="h-7 w-7" />}
        </Button>
      </div>

      {/* Slide-Up Bottom Sheet Overlay */}
      {isOpen && (
        <div
          className="md:hidden fixed inset-0 bg-slate-950/80 backdrop-blur-xl z-40 animate-in fade-in duration-200 no-print flex flex-col justify-end"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="bg-[#00171f] border-t border-amber-500/30 rounded-t-[2.5rem] p-6 space-y-5 animate-in slide-in-from-bottom-6 duration-300 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sheet Handle */}
            <div className="w-12 h-1.5 bg-amber-500/30 rounded-full mx-auto" />

            <div className="flex items-center justify-between">
              <div>
                <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/30 text-[9px] uppercase font-black tracking-widest px-2 py-0.5">
                  Mobile Quick Launch
                </Badge>
                <h3 className="text-lg font-black text-white uppercase tracking-tight mt-1">
                  Instant Operations
                </h3>
              </div>
              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-slate-400 hover:text-white" onClick={() => setIsOpen(false)}>
                <X className="h-5 w-5" />
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 pt-1">
              {quickActions.map((action, idx) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={idx}
                    href={action.href}
                    onClick={() => setIsOpen(false)}
                    className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all active:scale-[0.98]"
                  >
                    <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center shrink-0", action.color)}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-bold text-xs uppercase tracking-wider text-slate-100 flex-1">
                      {action.label}
                    </span>
                    <Badge variant="outline" className="text-[9px] border-white/10 text-slate-400">
                      Tap
                    </Badge>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
