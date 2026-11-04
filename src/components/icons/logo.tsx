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
        'group transition-all duration-300 select-none shrink-0',
        isVertical
          ? 'inline-flex flex-col items-center text-center gap-2.5 p-3 rounded-3xl'
          : 'inline-flex items-center gap-3 px-3 py-1.5 rounded-2xl',
        variant === 'pill' && [
          'bg-amber-500/10 hover:bg-amber-500/15 dark:bg-slate-900/60 dark:hover:bg-slate-800/80',
          'border border-amber-500/30 hover:border-amber-400/60 shadow-sm backdrop-blur-md',
        ],
        variant === 'badge' && [
          'bg-slate-100/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:border-amber-500/40 backdrop-blur-xl shadow-sm',
        ],
        variant === 'clean' && 'bg-transparent border-none shadow-none',
        className
      )}
    >
      {/* SGPC 3D Emblem — full size, crisp rendering */}
      <div className="relative shrink-0 transition-transform duration-300 group-hover:scale-105 drop-shadow-[0_2px_8px_rgba(217,119,6,0.35)]">
        <Image
          src="/sgpc-3d-logo.png"
          alt="SGPC Ledger Emblem"
          width={imageSize}
          height={imageSize}
          className="object-contain rounded-xl"
          priority
        />
      </div>

      {/* Text block */}
      <div
        className={cn(
          'flex flex-col leading-tight',
          isVertical ? 'items-center text-center' : 'items-start text-left'
        )}
      >
        <span
          className={cn(
            'font-black uppercase whitespace-nowrap text-amber-950 dark:text-transparent dark:bg-clip-text dark:bg-gradient-to-b dark:from-amber-100 dark:via-amber-300 dark:to-amber-500',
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
                'font-black uppercase tracking-[0.22em] text-amber-800 dark:text-amber-300/90 whitespace-nowrap',
                subtitleClass
              )}
            >
              {subtitleText}
            </span>
            <span className="h-1 w-1 rounded-full bg-amber-500 animate-pulse" />
          </div>
        )}
      </div>
    </div>
  );
}
