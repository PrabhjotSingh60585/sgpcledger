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
        'group transition-all duration-500 select-none shrink-0',
        isVertical
          ? 'inline-flex flex-col items-center text-center gap-2.5 p-3 rounded-3xl'
          : 'inline-flex items-center gap-3 px-3.5 py-2 rounded-2xl',
        variant === 'pill' && [
          'bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-slate-900/40',
          'border border-amber-500/30 hover:border-amber-400/60 shadow-lg hover:shadow-amber-500/20 backdrop-blur-md',
        ],
        variant === 'badge' && [
          'bg-white/5 border border-white/10 hover:border-amber-500/40 backdrop-blur-xl shadow-xl',
        ],
        variant === 'clean' && 'bg-transparent border-none shadow-none',
        className
      )}
    >
      {/* SGPC 3D Emblem — full size, crisp rendering */}
      <div className="relative shrink-0 transition-transform duration-500 group-hover:scale-110 drop-shadow-[0_4px_12px_rgba(217,119,6,0.5)]">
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
            'font-black uppercase bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-transparent whitespace-nowrap',
            titleClass
          )}
          style={{
            filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.6))',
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
                'font-black uppercase tracking-[0.22em] text-amber-300/90 whitespace-nowrap',
                subtitleClass
              )}
            >
              {subtitleText}
            </span>
            <span className="h-1 w-1 rounded-full bg-amber-400 animate-pulse" />
          </div>
        )}
      </div>
    </div>
  );
}

