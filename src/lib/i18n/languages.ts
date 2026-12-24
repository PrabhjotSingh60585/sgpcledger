/**
 * SGPC Ledger — Bilingual Language Registry (English & Gurmukhi Punjabi)
 *
 * Clean, refined bilingual architecture supporting only English (en) and
 * Punjabi (pa) across every portal, dashboard, and desktop shell.
 */

import { translateTextToPunjabi } from './punjabi-dictionary';

export type AppLanguage = 'en' | 'pa';

export interface LanguageMeta {
  code: AppLanguage;
  name: string;
  nativeName: string;
  shortLabel: string;
  tabLabel: string;
  badge: string;
  dir: 'ltr';
  primary: true;
}

export const SUPPORTED_LANGUAGES: readonly LanguageMeta[] = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    shortLabel: 'EN',
    tabLabel: 'English',
    badge: 'EN',
    dir: 'ltr',
    primary: true,
  },
  {
    code: 'pa',
    name: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    shortLabel: 'PA',
    tabLabel: 'ਪੰਜਾਬੀ',
    badge: 'PA',
    dir: 'ltr',
    primary: true,
  },
] as const;

export const PRIMARY_LANGUAGE_CODES: readonly AppLanguage[] = ['en', 'pa'];

export function getLanguageMeta(code: string | null | undefined): LanguageMeta {
  const normalized = String(code || 'en').trim().toLowerCase();
  return SUPPORTED_LANGUAGES.find((l) => l.code === normalized) || SUPPORTED_LANGUAGES[0];
}

export function isSupportedLanguage(code: string | null | undefined): code is AppLanguage {
  const normalized = String(code || '').trim().toLowerCase();
  return normalized === 'en' || normalized === 'pa';
}

const GURMUKHI_DIGITS = ['੦', '੧', '੨', '੩', '੪', '੫', '੬', '੭', '੮', '੯'];

export function toLocalizedDigitsForLanguage(input: string | number, lang: AppLanguage): string {
  const str = String(input);
  if (lang !== 'pa') return str;
  return str.replace(/[0-9]/g, (d) => GURMUKHI_DIGITS[Number(d)] || d);
}

/**
 * Translates visible UI text into Gurmukhi Punjabi when `pa` is active,
 * leaving English verbatim when `en` is active.
 */
export function translateText(input: string, lang: AppLanguage): string {
  if (!input || lang === 'en') return input;
  return translateTextToPunjabi(input);
}
