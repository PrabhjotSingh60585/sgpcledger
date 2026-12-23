'use client';

import React from 'react';
import { Check, ChevronDown, Globe, Languages } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLanguage } from '@/context/language-context';
import {
  PRIMARY_LANGUAGE_CODES,
  SUPPORTED_LANGUAGES,
  type AppLanguage,
} from '@/lib/i18n/languages';
import { cn } from '@/lib/utils';

interface LanguageSwitcherTabsProps {
  className?: string;
  /** 'tabs' shows EN | हिं | ਪੰ + More dropdown; 'compact' shows single dropdown pill. */
  variant?: 'tabs' | 'compact';
  theme?: 'auto' | 'dark';
}

export function LanguageSwitcherTabs({
  className,
  variant = 'tabs',
  theme = 'auto',
}: LanguageSwitcherTabsProps) {
  const { language, setLanguage, languageMeta } = useLanguage();
  const primaryLanguages = SUPPORTED_LANGUAGES.filter((l) =>
    PRIMARY_LANGUAGE_CODES.includes(l.code)
  );
  const moreLanguages = SUPPORTED_LANGUAGES.filter(
    (l) => !PRIMARY_LANGUAGE_CODES.includes(l.code)
  );
  const isMoreActive = moreLanguages.some((l) => l.code === language);

  const isDark = theme === 'dark';

  if (variant === 'compact') {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            data-no-translate="true"
            className={cn(
              'h-9 px-2.5 rounded-xl gap-1.5 font-bold text-xs shadow-sm transition-all',
              isDark
                ? 'border-white/15 bg-white/10 text-white hover:bg-white/15'
                : 'border-primary/20 bg-card text-slate-800 hover:bg-primary/10 dark:text-slate-100',
              className
            )}
            title={`Language: ${languageMeta.name} (${languageMeta.nativeName})`}
            aria-label="Select Language"
          >
            <Languages className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="truncate max-w-[72px]">{languageMeta.nativeName}</span>
            <ChevronDown className="h-3 w-3 opacity-60 shrink-0" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          data-no-translate="true"
          className="min-w-[200px] rounded-2xl p-1.5 shadow-2xl border"
        >
          <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground px-2.5 py-1.5 flex items-center gap-1.5">
            <Globe className="h-3 w-3" />
            <span>Language / भाषा / ਭਾਸ਼ਾ</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = language === lang.code;
            return (
              <DropdownMenuItem
                key={lang.code}
                onClick={() => setLanguage(lang.code as AppLanguage)}
                className={cn(
                  'rounded-xl px-2.5 py-2 cursor-pointer flex items-center justify-between text-xs transition-colors',
                  active && 'bg-primary/10 text-primary font-bold'
                )}
              >
                <span className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-7 items-center justify-center rounded-md bg-muted text-[9px] font-black uppercase font-mono">
                    {lang.badge}
                  </span>
                  <span className="font-semibold">{lang.nativeName}</span>
                  <span className="text-[10px] text-muted-foreground">({lang.name})</span>
                </span>
                {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <div
      role="tablist"
      aria-label="Language Switcher"
      data-no-translate="true"
      className={cn(
        'inline-flex items-center h-10 p-1 rounded-2xl border shadow-sm transition-colors gap-0.5',
        isDark
          ? 'bg-white/10 border-white/15 text-white'
          : 'bg-slate-100/90 dark:bg-slate-900/80 border-slate-200/90 dark:border-white/10',
        className
      )}
    >
      {primaryLanguages.map((lang) => {
        const active = language === lang.code;
        return (
          <button
            key={lang.code}
            type="button"
            role="tab"
            aria-selected={active}
            title={`${lang.name} (${lang.nativeName})`}
            onClick={() => setLanguage(lang.code)}
            className={cn(
              'h-8 px-2.5 rounded-xl text-[11px] font-black tracking-tight transition-all flex items-center gap-1 whitespace-nowrap',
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

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="More Languages"
            title="More languages (Marathi, Gujarati, Bengali, Tamil, Urdu)"
            className={cn(
              'h-8 px-2 rounded-xl text-[11px] font-black transition-all flex items-center gap-1 whitespace-nowrap',
              isMoreActive
                ? isDark
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'bg-primary text-primary-foreground shadow-sm'
                : isDark
                  ? 'text-white/75 hover:text-white hover:bg-white/10'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/5'
            )}
          >
            <Globe className="h-3.5 w-3.5 shrink-0" />
            {isMoreActive ? (
              <span>{languageMeta.shortLabel}</span>
            ) : (
              <ChevronDown className="h-3 w-3 opacity-70 shrink-0" />
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          data-no-translate="true"
          className="min-w-[215px] rounded-2xl p-1.5 shadow-2xl border"
        >
          <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground px-2.5 py-1.5">
            All Languages (8)
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = language === lang.code;
            return (
              <DropdownMenuItem
                key={lang.code}
                onClick={() => setLanguage(lang.code)}
                className={cn(
                  'rounded-xl px-2.5 py-2 cursor-pointer flex items-center justify-between text-xs transition-colors',
                  active && 'bg-primary/10 text-primary font-bold'
                )}
              >
                <span className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-7 items-center justify-center rounded-md bg-muted text-[9px] font-black uppercase font-mono">
                    {lang.badge}
                  </span>
                  <span className="font-semibold">{lang.nativeName}</span>
                  <span className="text-[10px] text-muted-foreground">({lang.name})</span>
                  {lang.dir === 'rtl' && (
                    <span className="text-[8px] font-black uppercase px-1 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      RTL
                    </span>
                  )}
                </span>
                {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
