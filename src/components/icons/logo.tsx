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
  const imageSize = size === 'sm' ? 36 : size === 'lg' ? 60 : 48;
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
        'group transition-all duration-300 select-none shrink-0 relative overflow-hidden',
        isVertical
          ? 'inline-flex flex-col items-center text-center gap-2.5 p-3 rounded-3xl'
          : 'inline-flex items-center gap-3 px-3.5 py-2 rounded-2xl',
        variant === 'pill' && [
          'bg-amber-50/90 dark:bg-amber-950/30 hover:bg-amber-100/90 dark:hover:bg-amber-950/50',
          'border border-amber-300/60 dark:border-amber-500/30 shadow-sm backdrop-blur-xl',
        ],
        variant === 'badge' && [
          'bg-white/90 dark:bg-white/10 border border-slate-200 dark:border-white/20 hover:border-amber-500/40 backdrop-blur-xl shadow-sm',
        ],
        variant === 'clean' && 'bg-transparent border-none shadow-none',
        className
      )}
    >
      {/* Animated Light Shimmer / Sheen */}
      <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />

      {/* SGPC 3D Emblem with crisp framing */}
      <div className="relative shrink-0 flex items-center justify-center">
        <div className="relative p-1 rounded-xl bg-white dark:bg-slate-900 shadow-sm ring-1 ring-amber-400/50 group-hover:scale-105 transition-transform duration-300">
          <Image
            src="/sgpc-3d-logo.png"
            alt="SGPC Ledger Emblem"
            width={imageSize}
            height={imageSize}
            className="object-contain rounded-lg [image-rendering:crisp-edges]"
            priority
            unoptimized
          />
        </div>
      </div>

      {/* Text block - Razor sharp, high contrast, crisp typography */}
      <div
        className={cn(
          'flex flex-col leading-tight z-10 antialiased',
          isVertical ? 'items-center text-center' : 'items-start text-left'
        )}
        style={{ textRendering: 'optimizeLegibility', WebkitFontSmoothing: 'antialiased' }}
      >
        <span
          className={cn(
            'font-black uppercase whitespace-nowrap tracking-wider text-slate-950 dark:text-white drop-shadow-none',
            titleClass
          )}
          style={{
            fontFamily:
              'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            textShadow: 'none',
          }}
        >
          SGPC LEDGER
        </span>
        {showSubtitle && (
          <div className="flex items-center gap-1.5 mt-0.5">
            <span
              className={cn(
                'font-extrabold uppercase tracking-[0.25em] text-amber-800 dark:text-amber-400 font-mono whitespace-nowrap',
                subtitleClass
              )}
              style={{ textShadow: 'none' }}
            >
              {subtitleText}
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 shadow-sm shrink-0" />
          </div>
        )}
      </div>
    </div>
  );
}
