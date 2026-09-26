'use client';

import React from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

export function Logo(props: React.ComponentProps<'div'>) {
  const { className, ...rest } = props;

  return (
    <div
      {...rest}
      className={cn(
        "group inline-flex items-center gap-3 px-3.5 py-2 rounded-2xl transition-all duration-500 select-none shrink-0",
        "bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-slate-900/40",
        "border border-amber-500/30 hover:border-amber-400/60 shadow-lg hover:shadow-amber-500/20 backdrop-blur-md",
        className
      )}
    >
      {/* SGPC 3D Emblem — full size, no clipping */}
      <div className="relative shrink-0 transition-transform duration-500 group-hover:scale-110 group-hover:rotate-2 drop-shadow-[0_4px_12px_rgba(217,119,6,0.5)]">
        <Image
          src="/sgpc-3d-logo.png"
          alt="SGPC Ledger Emblem"
          width={48}
          height={48}
          className="object-contain rounded-xl"
          priority
        />
      </div>

      {/* Text */}
      <div className="flex flex-col text-left leading-tight">
        <span
          className="text-sm font-black uppercase bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-transparent whitespace-nowrap tracking-[0.14em]"
          style={{
            filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.6))',
            fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
          }}
        >
          SGPC LEDGER
        </span>
        <div className="flex items-center gap-1.5 mt-0.5">
          <span className="text-[9px] font-black uppercase tracking-[0.22em] text-amber-300/90">
            SINCE 2025
          </span>
          <span className="h-1 w-1 rounded-full bg-amber-400 animate-pulse" />
        </div>
      </div>
    </div>
  );
}
