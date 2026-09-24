'use client';

import React from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

export interface LogoProps extends React.ComponentProps<'div'> {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  layout?: 'horizontal' | 'vertical';
  showSubtitle?: boolean;
  subtitleText?: string;
}

export function Logo({
  className,
  size = 'md',
  layout = 'horizontal',
  showSubtitle = true,
  subtitleText = 'SINCE 2025 · SRI AMRITSAR SAHIB',
  ...rest
}: LogoProps) {
  const isVertical = layout === 'vertical';

  const sizeConfigs = {
    sm: {
      box: 'px-2.5 py-1.5 rounded-xl gap-2',
      emblem: 'h-8 w-8 rounded-lg',
      title: 'text-xs tracking-[0.12em]',
      sub: 'text-[8px] tracking-[0.16em]',
      dot: 'h-1 w-1',
    },
    md: {
      box: 'px-3.5 py-2 rounded-2xl gap-3',
      emblem: 'h-10 w-10 rounded-xl',
      title: 'text-sm tracking-[0.14em]',
      sub: 'text-[9px] tracking-[0.20em]',
      dot: 'h-1.5 w-1.5',
    },
    lg: {
      box: 'px-5 py-3 rounded-2xl gap-4',
      emblem: 'h-14 w-14 rounded-2xl',
      title: 'text-base sm:text-lg tracking-[0.16em]',
      sub: 'text-[10px] sm:text-[11px] tracking-[0.22em]',
      dot: 'h-1.5 w-1.5',
    },
    xl: {
      box: 'px-6 py-4 rounded-3xl gap-5',
      emblem: 'h-20 w-20 rounded-3xl shadow-[0_8px_24px_rgba(217,119,6,0.45)]',
      title: 'text-xl sm:text-2xl tracking-[0.18em]',
      sub: 'text-xs tracking-[0.24em]',
      dot: 'h-2 w-2',
    },
  };

  const cfg = sizeConfigs[size] || sizeConfigs.md;

  return (
    <div
      {...rest}
      className={cn(
        "group inline-flex items-center select-none transition-all duration-500 shrink-0 min-w-fit",
        isVertical ? "flex-col text-center justify-center p-4 rounded-3xl gap-3" : cfg.box,
        "bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-slate-950/60 dark:from-amber-500/15 dark:via-amber-500/5 dark:to-slate-950/80",
        "border border-amber-500/35 hover:border-amber-400/70 shadow-lg hover:shadow-amber-500/20 backdrop-blur-md",
        className
      )}
    >
      {/* 3D Realistic Emblem with Golden Sheen */}
      <div
        className={cn(
          "relative shrink-0 overflow-hidden shadow-[0_4px_16px_rgba(217,119,6,0.35)] transition-transform duration-500 group-hover:scale-105 group-hover:rotate-1 border border-amber-400/40 bg-slate-950/70",
          cfg.emblem
        )}
      >
        <Image
          src="/sgpc-3d-logo.png"
          alt="SGPC Ledger 3D Institutional Emblem"
          fill
          sizes="(max-width: 768px) 80px, 120px"
          className="object-cover object-center"
          priority
        />
        {/* Specular Sheen Overlay */}
        <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/25 to-transparent pointer-events-none" />
      </div>

      {/* 3D Typography */}
      <div className={cn("flex flex-col leading-tight whitespace-nowrap", isVertical ? "items-center" : "text-left")}>
        <span
          className={cn(
            "font-black uppercase bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-transparent",
            cfg.title
          )}
          style={{
            filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.8))',
            fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
          }}
        >
          SGPC LEDGER
        </span>

        {showSubtitle && (
          <div className={cn("flex items-center gap-1.5 mt-1", isVertical ? "justify-center" : "")}>
            <span className={cn("font-bold uppercase text-amber-300/90 dark:text-amber-300/85", cfg.sub)}>
              {subtitleText}
            </span>
            <span className={cn("rounded-full bg-amber-400 animate-pulse shrink-0", cfg.dot)} />
          </div>
        )}
      </div>
    </div>
  );
}
