'use client';

import React from 'react';
import { Languages } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { SUPPORTED_LANGUAGES } from '@/lib/i18n/languages';
import { cn } from '@/lib/utils';

interface LanguageSwitcherTabsProps {
  className?: string;
  /** 'tabs' shows crisp EN | ਪੰਜਾਬੀ segmented tabs; 'compact' shows tight toggle pill. */
  variant?: 'tabs' | 'compact';
  theme?: 'auto' | 'dark';
}

export function LanguageSwitcherTabs({
  className,
  variant = 'tabs',
  theme = 'auto',
}: LanguageSwitcherTabsProps) {
  const { language, setLanguage } = useLanguage();
  const isDark = theme === 'dark';

  if (variant === 'compact') {
    return (
      <div
        role="tablist"
        aria-label="Language Switcher"
        data-no-translate="true"
        className={cn(
          'inline-flex items-center h-8 p-0.5 rounded-xl border shadow-xs gap-0.5 transition-colors',
          isDark
            ? 'bg-white/10 border-white/15 text-white'
            : 'bg-slate-100/90 dark:bg-slate-900/80 border-slate-200/90 dark:border-white/10',
          className
        )}
      >
        {SUPPORTED_LANGUAGES.map((lang) => {
          const active = language === lang.code;
          return (
            <button
              key={lang.code}
              type="button"
              role="tab"
              aria-selected={active}
              title={`Switch to ${lang.name} (${lang.nativeName})`}
              onClick={() => setLanguage(lang.code)}
              className={cn(
                'h-7 px-2 rounded-lg text-[10px] font-black tracking-tight transition-all whitespace-nowrap',
                active
                  ? isDark
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'bg-primary text-primary-foreground shadow-xs'
                  : isDark
                    ? 'text-white/75 hover:text-white hover:bg-white/10'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              )}
            >
              {lang.shortLabel === 'EN' ? 'EN' : 'ਪੰ'}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      aria-label="Language Switcher"
      data-no-translate="true"
      className={cn(
        'inline-flex items-center h-10 p-1 rounded-2xl border shadow-sm transition-colors gap-1',
        isDark
          ? 'bg-white/10 border-white/15 text-white'
          : 'bg-slate-100/90 dark:bg-slate-900/80 border-slate-200/90 dark:border-white/10',
        className
      )}
    >
      <span className="pl-1.5 pr-0.5 flex items-center text-primary" aria-hidden="true">
        <Languages className="h-3.5 w-3.5" />
      </span>
      {SUPPORTED_LANGUAGES.map((lang) => {
        const active = language === lang.code;
        return (
          <button
            key={lang.code}
            type="button"
            role="tab"
            aria-selected={active}
            title={`Switch to ${lang.name} (${lang.nativeName})`}
            onClick={() => setLanguage(lang.code)}
            className={cn(
              'h-8 px-3 rounded-xl text-[11px] font-black tracking-tight transition-all flex items-center gap-1 whitespace-nowrap',
              active
                ? isDark
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'bg-primary text-primary-foreground shadow-sm'
                : isDark
                  ? 'text-white/75 hover:text-white hover:bg-white/10'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/5'
            )}
          >
            <span>{lang.tabLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
