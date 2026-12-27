'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { getAdminSlide } from '@/lib/admin-slides';
import { SlideSceneStage } from '@/components/layout/slide-scene-stage';
import { cn } from '@/lib/utils';

interface SlideTabBarProps {
  /** Only show for authorized central/admin/executive/branch management roles */
  visible?: boolean;
}

/**
 * Unified Horizontal Slide Tab Bar
 * Reuses `getAdminSlide()` metadata from `src/lib/admin-slides.ts` directly.
 * - Touch & mouse-wheel horizontal scroll on desktop and mobile
 * - ArrowLeft / ArrowRight keyboard navigation
 * - Sovereign gold active indicator + URL query param preservation
 * - Browser back/forward works natively via Next.js <Link>
 */
export function SlideTabBar({ visible = true }: SlideTabBarProps) {
  const pathname = usePathname() || '';
  const searchParams = useSearchParams();
  const activeTabParam = searchParams.get('tab');
  const navRef = React.useRef<HTMLDivElement>(null);

  const slide = React.useMemo(
    () => (visible ? getAdminSlide(pathname, activeTabParam) : undefined),
    [visible, pathname, activeTabParam]
  );

  const currentUrl = React.useMemo(() => {
    const qs = searchParams.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }, [pathname, searchParams]);

  const isTabActive = React.useCallback(
    (href: string | null, index: number) => {
      if (!href) return false;
      if (currentUrl === href) return true;
      // Match pathname + matching tab query param if present
      const [tabPath, tabQuery] = href.split('?');
      if (tabPath !== pathname) return false;
      if (!tabQuery) return !activeTabParam && index === 0;
      const tabParams = new URLSearchParams(tabQuery);
      const tabVal = tabParams.get('tab');
      const queueVal = tabParams.get('queue');
      if (queueVal && searchParams.get('queue') === queueVal) return true;
      if (tabVal && activeTabParam === tabVal && !queueVal) return true;
      return false;
    },
    [currentUrl, pathname, activeTabParam, searchParams]
  );

  React.useEffect(() => {
    const el = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
  }, [currentUrl]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const links = Array.from(
      navRef.current?.querySelectorAll<HTMLElement>('a[href]') || []
    );
    const activeEl = document.activeElement as HTMLElement | null;
    const idx = activeEl ? links.indexOf(activeEl) : -1;
    if (idx === -1 || links.length === 0) return;
    e.preventDefault();
    const nextIdx =
      e.key === 'ArrowRight'
        ? (idx + 1) % links.length
        : (idx - 1 + links.length) % links.length;
    links[nextIdx]?.focus();
  };

  if (!slide || !Array.isArray(slide.tabs) || slide.tabs.length === 0) {
    return null;
  }

  const activeTabTitle =
    slide.tabs.find((tab, idx) => isTabActive(tab.href, idx))?.titleEn ||
    slide.tabs[0]?.titleEn ||
    slide.titleEn;

  return (
    <div className="no-print border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="flex flex-col gap-1.5 px-4 pt-2 pb-1.5 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="font-bold text-foreground truncate">{slide.titleEn}</span>
            <span className="text-muted-foreground hidden sm:inline" lang="pa">
              · {slide.titlePa}
            </span>
          </div>
          <span className="rounded-full border border-[#d4a843]/40 bg-[#d4a843]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#8c6918] dark:text-[#f5d98b]">
            {slide.mode.replace('-', ' ')}
          </span>
        </div>

        <nav
          ref={navRef}
          aria-label={`${slide.titleEn} workspace tabs`}
          onKeyDown={handleKeyDown}
          className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none"
        >
          {slide.tabs.map((tab, idx) => {
            if (!tab.href) return null;
            const active = isTabActive(tab.href, idx);
            return (
              <Link
                key={`${tab.titleEn}-${idx}`}
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                title={tab.titleEn}
                className={cn(
                  'shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150',
                  active
                    ? 'bg-[#0b2842] text-[#f5d98b] shadow-sm ring-1 ring-[#d4a843]/50 dark:bg-[#d4a843]/20 dark:text-[#f5d98b]'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                {tab.titleEn}
              </Link>
            );
          })}
        </nav>
      </div>
      <SlideSceneStage
        slideId={slide.id}
        slideTitleEn={slide.titleEn}
        activeTabTitle={activeTabTitle}
      />
    </div>
  );
}
