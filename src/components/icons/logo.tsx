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
          'bg-gradient-to-r from-amber-500/20 via-white/15 to-amber-500/10 hover:from-amber-500/25 hover:via-white/20 hover:to-amber-500/15',
          'border border-amber-300/40 hover:border-amber-400/80 shadow-[0_4px_16px_rgba(245,158,11,0.15)] backdrop-blur-xl',
        ],
        variant === 'badge' && [
          'bg-white/80 dark:bg-white/10 border border-slate-200 dark:border-white/20 hover:border-amber-500/40 backdrop-blur-xl shadow-sm',
        ],
        variant === 'clean' && 'bg-transparent border-none shadow-none',
        className
      )}
    >
      {/* Animated Light Shimmer / Sheen */}
      <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />

      {/* SGPC 3D Emblem with luminous backdrop glow & smooth breathing float animation */}
      <div className="relative shrink-0 flex items-center justify-center">
        {/* Soft radial aura */}
        <div className="absolute -inset-1 rounded-full bg-amber-400/30 blur-md group-hover:bg-amber-400/50 transition-all duration-500 animate-pulse" />
        <div className="relative p-1 rounded-xl bg-gradient-to-b from-white/90 to-amber-100/80 shadow-md ring-1 ring-amber-400/50 group-hover:scale-105 transition-transform duration-300">
          <Image
            src="/sgpc-3d-logo.png"
            alt="SGPC Ledger Emblem"
            width={imageSize}
            height={imageSize}
            className="object-contain rounded-lg drop-shadow-[0_2px_6px_rgba(180,83,9,0.4)]"
            priority
          />
        </div>
      </div>

      {/* Text block */}
      <div
        className={cn(
          'flex flex-col leading-tight z-10',
          isVertical ? 'items-center text-center' : 'items-start text-left'
        )}
      >
        <span
          className={cn(
            'font-black uppercase whitespace-nowrap text-amber-950 dark:text-transparent dark:bg-clip-text dark:bg-gradient-to-b dark:from-white dark:via-amber-200 dark:to-amber-400 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]',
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
                'font-black uppercase tracking-[0.22em] text-amber-900 dark:text-amber-300 font-mono whitespace-nowrap drop-shadow-sm',
                subtitleClass
              )}
            >
              {subtitleText}
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-ping" />
          </div>
        )}
      </div>
    </div>
  );
}
