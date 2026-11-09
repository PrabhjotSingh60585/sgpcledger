'use client';

import React from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

export interface LogoProps extends React.ComponentProps<'div'> {
  size?: 'sm' | 'md' | 'lg';
  subtitleText?: string;
  showSubtitle?: boolean;
  layout?: 'horizontal' | 'vertical';
  variant?: 'pill' | 'clean' | 'badge';
}

export function Logo({
  className,
  size = 'md',
  subtitleText = 'SINCE 2025',
  showSubtitle = true,
  layout = 'horizontal',
  variant = 'pill',
  ...rest
}: LogoProps) {
  const imageSize = size === 'sm' ? 36 : size === 'lg' ? 62 : 48;
  const titleClass =
    size === 'sm'
      ? 'text-xs tracking-[0.12em]'
      : size === 'lg'
      ? 'text-base sm:text-lg tracking-[0.16em]'
      : 'text-sm tracking-[0.14em]';
  const subtitleClass =
    size === 'sm' ? 'text-[8px]' : size === 'lg' ? 'text-[10px]' : 'text-[9px]';

  const isVertical = layout === 'vertical';

  return (
    <div
      {...rest}
      className={cn(
        'group transition-all duration-500 select-none shrink-0 relative overflow-hidden',
        isVertical
          ? 'inline-flex flex-col items-center text-center gap-2.5 p-3.5 rounded-3xl'
          : 'inline-flex items-center gap-3 px-3.5 py-2.5 rounded-2xl',
        variant === 'pill' && [
          // Adaptive Glassmorphic Background: Adapts dynamically to light/dark surfaces with golden aura
          'bg-white/70 dark:bg-slate-900/60 hover:bg-white/90 dark:hover:bg-slate-900/80',
          'border border-amber-400/40 dark:border-amber-400/30',
          'shadow-[0_4px_20px_rgba(245,158,11,0.12),inset_0_1px_1px_rgba(255,255,255,0.4)]',
          'backdrop-blur-xl',
        ],
        variant === 'badge' && [
          'bg-white/80 dark:bg-slate-900/70 border border-slate-200/90 dark:border-amber-500/30 shadow-md backdrop-blur-xl',
        ],
        variant === 'clean' && 'bg-transparent border-none shadow-none',
        className
      )}
    >
      {/* Dynamic Animated Golden Sheen Sweep */}
      <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-amber-200/25 to-transparent pointer-events-none" />

      {/* Ambient Pulsing Aura */}
      <div className="absolute -inset-1 rounded-2xl bg-gradient-to-r from-amber-400/10 via-yellow-400/20 to-amber-500/10 opacity-70 blur-sm pointer-events-none animate-pulse" />

      {/* SGPC 3D Emblem with vibrant golden framing and subtle depth */}
      <div className="relative shrink-0 flex items-center justify-center z-10">
        <div className="relative p-1 rounded-xl bg-gradient-to-br from-white via-amber-50/50 to-amber-100/30 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 shadow-sm ring-1 ring-amber-400/60 dark:ring-amber-400/40 group-hover:scale-105 group-hover:rotate-1 transition-all duration-300">
          <Image
            src="/sgpc-3d-logo.png"
            alt="SGPC Ledger Emblem"
            width={imageSize}
            height={imageSize}
            className="object-contain rounded-lg [image-rendering:crisp-edges] drop-shadow-[0_2px_4px_rgba(0,0,0,0.15)]"
            priority
            unoptimized
          />
        </div>
      </div>

      {/* Text block - Vibrant, high-contrast, luminous glowing typography */}
      <div
        className={cn(
          'flex flex-col leading-tight z-10 antialiased',
          isVertical ? 'items-center text-center' : 'items-start text-left'
        )}
        style={{ textRendering: 'optimizeLegibility', WebkitFontSmoothing: 'antialiased' }}
      >
        <span
          className={cn(
            'font-black uppercase whitespace-nowrap tracking-wider',
            'bg-gradient-to-r from-amber-700 via-amber-600 to-yellow-600 dark:from-amber-200 dark:via-yellow-300 dark:to-amber-400 bg-clip-text text-transparent',
            'drop-shadow-[0_1px_2px_rgba(0,0,0,0.15)] dark:drop-shadow-[0_0_12px_rgba(251,191,36,0.45)]',
            titleClass
          )}
          style={{
            fontFamily:
              'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          }}
        >
          SGPC LEDGER
        </span>
        {showSubtitle && (
          <div className="flex items-center gap-1.5 mt-0.5">
            <span
              className={cn(
                'font-extrabold uppercase tracking-[0.25em] font-mono whitespace-nowrap',
                'text-amber-800 dark:text-amber-300 drop-shadow-2xs',
                subtitleClass
              )}
            >
              {subtitleText}
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)] animate-pulse shrink-0" />
          </div>
        )}
      </div>
    </div>
  );
}
