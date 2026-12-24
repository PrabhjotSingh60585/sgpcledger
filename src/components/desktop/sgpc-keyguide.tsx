'use client';

import * as React from 'react';
import {
  getAuthorizedCategories,
  getModulesForCategory,
  type DesktopCategoryDef,
  type GatewayCommand,
} from '@/lib/desktop-command-registry';
import type { PortalId } from '@/lib/portal-registry';
import { useLanguage } from '@/context/language-context';
import { cn } from '@/lib/utils';

interface SgpcKeyGuideProps {
  open: boolean;
  level: 1 | 2;
  selectedCategory: DesktopCategoryDef | null;
  portalId?: PortalId | 'unknown' | null;
  reducedMotion?: boolean;
  onSelectCategory: (cat: DesktopCategoryDef) => void;
  onSelectCommand: (cmd: GatewayCommand) => void;
  onStepBack: () => void;
  onClose: () => void;
  onOpenManager?: () => void;
}

export function SgpcKeyGuideOverlay({
  open,
  level,
  selectedCategory,
  portalId,
  reducedMotion,
  onSelectCategory,
  onSelectCommand,
  onStepBack,
  onClose,
  onOpenManager,
}: SgpcKeyGuideProps) {
  const { isPunjabi } = useLanguage();
  if (!open) return null;

  const categories = getAuthorizedCategories(portalId);
  const categoryModules = selectedCategory
    ? getModulesForCategory(selectedCategory.id, portalId)
    : [];

  return (
    <div
      role="dialog"
      aria-label={isPunjabi ? 'SGPC Ledger ਕੀ-ਗਾਈਡ ਕੀਬੋਰਡ ਨੈਵੀਗੇਸ਼ਨ' : 'SGPC Ledger KeyGuide Keyboard Navigation'}
      className={cn(
        'sgpc-v6-keyguide fixed inset-x-0 top-10 z-50 flex justify-center px-4 pointer-events-none',
        !reducedMotion && 'animate-in fade-in duration-100'
      )}
    >
      <div className="pointer-events-auto max-w-4xl w-full rounded-xl border-2 border-[#D4A843] bg-[#0A1D37]/98 text-white shadow-2xl p-3 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/15 text-xs">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#D4A843] text-[#0A1D37] font-mono font-black text-[11px]">
              {isPunjabi ? 'ALT ਕੀ-ਗਾਈਡ' : 'ALT KEYGUIDE'}
            </span>
            <span className="font-bold text-[#F8D26A]">
              {level === 1
                ? (isPunjabi
                  ? 'ਸ਼੍ਰੇਣੀ ਕੁੰਜੀ ਦਬਾਓ (ਜਿਵੇਂ F ਵਿੱਤ · E ਫ਼ੀਸ · Y ਤਨਖ਼ਾਹ · N ਭੰਡਾਰ · B ਬੁਨਿਆਦੀ ਢਾਂਚਾ · I ਟੈਲੀ)'
                  : 'Press category key (e.g. F Finance · E Fees · Y Salary · N Inventory · B Infrastructure · I Tally)')
                : (isPunjabi
                  ? `${selectedCategory?.punjabiLabel || selectedCategory?.label} (${selectedCategory?.keyGuideLetter}) — ਖੋਲ੍ਹਣ ਲਈ ਮਾਡਿਊਲ ਕੁੰਜੀ ਦਬਾਓ`
                  : `${selectedCategory?.label} (${selectedCategory?.keyGuideLetter}) — Press module key to open`)}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-300">
            {onOpenManager && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenManager();
                }}
                className="px-2 py-0.5 rounded bg-[#D4A843]/20 text-[#F8D26A] hover:bg-[#D4A843]/30 font-mono"
              >
                {isPunjabi ? 'Ctrl+/ ਸ਼ਾਰਟਕੱਟ ਸੰਪਾਦਕ' : 'Ctrl+/ Shortcut Editor'}
              </button>
            )}
            {level === 2 && (
              <button
                type="button"
                onClick={onStepBack}
                className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 font-mono"
              >
                {isPunjabi ? 'Esc ਪਿੱਛੇ' : 'Esc Back'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 font-mono"
            >
              {isPunjabi ? 'Alt ਬੰਦ ਕਰੋ' : 'Alt Dismiss'}
            </button>
          </div>
        </div>

        {level === 1 ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat)}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/15 bg-[#102D50] hover:border-[#D4A843] px-2.5 py-2 text-left text-xs transition-colors"
              >
                <span className="truncate font-semibold">{isPunjabi ? cat.punjabiLabel : cat.label}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-[#D4A843] text-[#0A1D37] font-mono font-black text-[11px] shrink-0">
                  {cat.keyGuideLetter}
                </kbd>
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
            {categoryModules.map((mod) => (
              <button
                key={mod.code}
                type="button"
                onClick={() => onSelectCommand(mod)}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/15 bg-[#102D50] hover:border-[#D4A843] px-2.5 py-2 text-left text-xs transition-colors"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold">{isPunjabi && mod.punjabiLabel ? mod.punjabiLabel : mod.label}</div>
                  {!isPunjabi && mod.punjabiLabel && (
                    <div className="truncate text-[10px] text-slate-300">{mod.punjabiLabel}</div>
                  )}
                  {isPunjabi && (
                    <div className="truncate text-[10px] text-slate-300">{mod.label}</div>
                  )}
                </div>
                {mod.keyGuideKey && (
                  <kbd className="px-1.5 py-0.5 rounded bg-[#D4A843] text-[#0A1D37] font-mono font-black text-[11px] shrink-0">
                    {mod.keyGuideKey}
                  </kbd>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
