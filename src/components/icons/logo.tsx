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
  theme?: 'auto' | 'dark' | 'light';
}

export function Logo({
  className,
  size = 'md',
  subtitleText = 'SINCE 2025',
  showSubtitle = true,
  layout = 'horizontal',
  variant = 'pill',
  theme = 'auto',
  ...rest
}: LogoProps) {
  const imageSize = size === 'sm' ? 36 : size === 'lg' ? 62 : 48;
  const titleClass =
    size === 'sm'
      ? 'text-xs tracking-[0.14em]'
      : size === 'lg'
      ? 'text-base sm:text-lg tracking-[0.18em]'
      : 'text-sm tracking-[0.16em]';
  const subtitleClass =
    size === 'sm' ? 'text-[8px]' : size === 'lg' ? 'text-[10px]' : 'text-[9px]';

  const isVertical = layout === 'vertical';

  const isDarkExplicit = theme === 'dark';
  const isLightExplicit = theme === 'light';

  return (
    <div
      {...rest}
      className={cn(
        'group transition-all duration-500 select-none shrink-0 relative overflow-hidden',
        isVertical
          ? 'inline-flex flex-col items-center text-center gap-2.5 p-3.5 rounded-3xl'
          : 'inline-flex items-center gap-3 px-3.5 py-2.5 rounded-2xl',
        variant === 'pill' && [
          // Dynamic Adaptive Glassmorphic Background: Adapts to dark sidebar or light pages
          isDarkExplicit
            ? 'bg-slate-900/85 hover:bg-slate-900 border border-amber-400/50 shadow-[0_0_25px_rgba(245,158,11,0.3),inset_0_1px_1px_rgba(255,255,255,0.15)] backdrop-blur-xl'
            : isLightExplicit
            ? 'bg-white/90 hover:bg-white border border-amber-400/60 shadow-[0_4px_22px_rgba(245,158,11,0.2),inset_0_1px_2px_rgba(255,255,255,0.8)] backdrop-blur-xl'
            : [
                'bg-white/80 dark:bg-slate-900/80 hover:bg-white/95 dark:hover:bg-slate-900',
                'border border-amber-400/50 dark:border-amber-400/40',
                'shadow-[0_4px_22px_rgba(245,158,11,0.16),inset_0_1px_1px_rgba(255,255,255,0.6)] dark:shadow-[0_0_25px_rgba(245,158,11,0.25)]',
                // When placed inside dark sidebar (which might not have .dark on root), seamlessly adapt
                '[[data-sidebar]_&]:bg-slate-900/85 [[data-sidebar]_&]:hover:bg-slate-900 [[data-sidebar]_&]:border-amber-400/40 [[data-sidebar]_&]:shadow-[0_0_25px_rgba(245,158,11,0.3)]',
                'backdrop-blur-xl',
              ],
        ],
        variant === 'badge' && [
          'bg-white/85 dark:bg-slate-900/85 border border-amber-400/40 shadow-md backdrop-blur-xl',
        ],
        variant === 'clean' && 'bg-transparent border-none shadow-none',
        className
      )}
    >
      {/* Radiant Animated Golden Sheen Sweep */}
      <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-amber-300/30 to-transparent pointer-events-none" />

      {/* Vibrant Pulsing Golden Aura */}
      <div className="absolute -inset-1 rounded-2xl bg-gradient-to-r from-amber-400/20 via-yellow-400/25 to-amber-500/20 opacity-80 blur-sm pointer-events-none animate-pulse" />

      {/* SGPC 3D Emblem with vibrant golden framing and luminous depth */}
      <div className="relative shrink-0 flex items-center justify-center z-10">
        <div className={cn(
          'relative p-1 rounded-xl shadow-md transition-all duration-300 group-hover:scale-105 group-hover:rotate-1 ring-1 ring-amber-400/70',
          isDarkExplicit || theme === 'auto'
            ? 'bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 [[data-sidebar]_&]:bg-slate-900 shadow-[0_0_12px_rgba(245,158,11,0.3)]'
            : 'bg-gradient-to-br from-white via-amber-50 to-amber-100/50'
        )}>
          <Image
            src="/sgpc-3d-logo.png"
            alt="SGPC Ledger Emblem"
            width={imageSize}
            height={imageSize}
            className="object-contain rounded-lg [image-rendering:crisp-edges] drop-shadow-[0_2px_8px_rgba(245,158,11,0.3)]"
            priority
            unoptimized
          />
        </div>
      </div>

      {/* Text block - Vibrant glowing fonts */}
      <div
        className={cn(
          'flex flex-col leading-tight z-10 antialiased',
          isVertical ? 'items-center text-center' : 'items-start text-left'
        )}
        style={{ textRendering: 'optimizeLegibility', WebkitFontSmoothing: 'antialiased' }}
      >
        <span
          className={cn(
            'font-black uppercase whitespace-nowrap tracking-wider transition-colors duration-300',
            isDarkExplicit
              ? 'bg-gradient-to-r from-yellow-300 via-amber-300 to-yellow-400 bg-clip-text text-transparent drop-shadow-[0_0_14px_rgba(251,191,36,0.7)]'
              : isLightExplicit
              ? 'bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 bg-clip-text text-transparent drop-shadow-[0_1px_3px_rgba(180,83,9,0.3)]'
              : [
                  'bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 dark:from-yellow-300 dark:via-amber-300 dark:to-yellow-400 bg-clip-text text-transparent',
                  'drop-shadow-[0_1px_3px_rgba(180,83,9,0.3)] dark:drop-shadow-[0_0_14px_rgba(251,191,36,0.7)]',
                  '[[data-sidebar]_&]:from-yellow-300 [[data-sidebar]_&]:via-amber-300 [[data-sidebar]_&]:to-yellow-400 [[data-sidebar]_&]:drop-shadow-[0_0_14px_rgba(251,191,36,0.7)]',
                ],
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
                isDarkExplicit
                  ? 'text-yellow-300 drop-shadow-[0_0_8px_rgba(253,224,71,0.6)]'
                  : isLightExplicit
                  ? 'text-amber-700 drop-shadow-2xs'
                  : 'text-amber-700 dark:text-yellow-300 [[data-sidebar]_&]:text-yellow-300 [[data-sidebar]_&]:drop-shadow-[0_0_8px_rgba(253,224,71,0.6)]',
                subtitleClass
              )}
            >
              {subtitleText}
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse shrink-0" />
          </div>
        )}
      </div>
    </div>
  );
}
