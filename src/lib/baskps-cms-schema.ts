/**
 * SGPC Ledger — Website Management Centre 2.0 Schema (BASKPS 3.0)
 *
 * Defines approved design tokens, royal curtain reveal controls,
 * 5-stage colour-morphing cinematic scroll story, interactive class rail,
 * and admission fee-plan display settings.
 *
 * Security rule: strictly typed design tokens only — no arbitrary CSS/JS injection.
 */

export type BaskpsDesignPresetId =
  | 'royal_glass'
  | 'light_glass'
  | 'dark_glass'
  | 'cinematic_heritage'
  | 'minimal_editorial';

export interface BaskpsDesignConfig {
  preset: BaskpsDesignPresetId;
  themeMode: 'light' | 'dark' | 'auto';
  glassOpacity: number;    // 0.05 to 0.95
  blurPx: number;          // 0 to 32
  cardRadiusPx: number;    // 8 to 32
  shadowDepth: 'soft' | 'medium' | 'deep';
  accentColor: string;     // hex token
  borderColor: string;     // hex or rgba token
  respectReducedMotion: boolean;
}

export interface BaskpsCurtainConfig {
  enabled: boolean;
  durationMs: number;      // 600 to 5000
  oncePerSession: boolean;
  allowSkip: boolean;
  welcomeTextEn: string;
  welcomeTextPa: string;
  logoUrl: string;
}

export interface BaskpsStoryScene {
  id: string;
  ghostNumeral: string;    // e.g. '01'
  titleEn: string;
  titlePa: string;
  descriptionEn: string;
  descriptionPa: string;
  bgColor: string;         // hex background morph target
  imageUrl: string;
  mobileImageUrl: string;
  videoUrl: string;
  textPosition: 'left' | 'center' | 'right';
  active: boolean;
}

export interface BaskpsStoryConfig {
  enabled: boolean;
  titleEn: string;
  titlePa: string;
  videoUrl: string;
  posterUrl: string;
  scrollDurationVh: number; // 200 to 800
  scrollSyncVideo: boolean;
  mutedAutoplay: boolean;
  loopVideo: boolean;
  scenes: BaskpsStoryScene[];
}

export interface BaskpsClassCardConfig {
  id: string;
  classCode: string;       // e.g. 'Nursery', 'LKG', 'I', ..., 'VIII'
  stage: string;           // e.g. 'Foundational', 'Preparatory', 'Middle'
  titleEn: string;
  titlePa: string;
  descriptionEn: string;
  descriptionPa: string;
  imageUrl: string;
  linkToFeeEstimator: boolean;
  visible: boolean;
}

export interface BaskpsFeeDisplayConfig {
  showFeeEstimator: boolean;
  showTransportRange: boolean;
  enabledDiscountPercents: number[]; // preview only: subset of [0, 30, 40, 60]
  discountNoteEn: string;
  discountNotePa: string;
  disclaimerEn: string;
  disclaimerPa: string;
}

export const DESIGN_PRESETS: Record<
  BaskpsDesignPresetId,
  { label: string; config: BaskpsDesignConfig }
> = {
  royal_glass: {
    label: 'Premium Royal Glass',
    config: {
      preset: 'royal_glass',
      themeMode: 'dark',
      glassOpacity: 0.14,
      blurPx: 18,
      cardRadiusPx: 22,
      shadowDepth: 'deep',
      accentColor: '#D4A843',
      borderColor: 'rgba(212, 168, 67, 0.35)',
      respectReducedMotion: true,
    },
  },
  light_glass: {
    label: 'Light Glass',
    config: {
      preset: 'light_glass',
      themeMode: 'light',
      glassOpacity: 0.72,
      blurPx: 14,
      cardRadiusPx: 18,
      shadowDepth: 'soft',
      accentColor: '#0056a3',
      borderColor: 'rgba(15, 23, 42, 0.12)',
      respectReducedMotion: true,
    },
  },
  dark_glass: {
    label: 'Dark Glass',
    config: {
      preset: 'dark_glass',
      themeMode: 'dark',
      glassOpacity: 0.22,
      blurPx: 20,
      cardRadiusPx: 20,
      shadowDepth: 'deep',
      accentColor: '#38bdf8',
      borderColor: 'rgba(255, 255, 255, 0.16)',
      respectReducedMotion: true,
    },
  },
  cinematic_heritage: {
    label: 'Cinematic Heritage',
    config: {
      preset: 'cinematic_heritage',
      themeMode: 'dark',
      glassOpacity: 0.18,
      blurPx: 16,
      cardRadiusPx: 16,
      shadowDepth: 'deep',
      accentColor: '#F59E0B',
      borderColor: 'rgba(245, 158, 11, 0.3)',
      respectReducedMotion: true,
    },
  },
  minimal_editorial: {
    label: 'Minimal Editorial',
    config: {
      preset: 'minimal_editorial',
      themeMode: 'light',
      glassOpacity: 0.92,
      blurPx: 6,
      cardRadiusPx: 12,
      shadowDepth: 'soft',
      accentColor: '#1e293b',
      borderColor: 'rgba(15, 23, 42, 0.15)',
      respectReducedMotion: true,
    },
  },
};

export const DEFAULT_CURTAIN_CONFIG: BaskpsCurtainConfig = {
  enabled: true,
  durationMs: 2200,
  oncePerSession: true,
  allowSkip: true,
  welcomeTextEn: 'Welcome to Baba Ajapal Singh Khalsa Public School, Nabha',
  welcomeTextPa: 'ਜੀ ਆਇਆਂ ਨੂੰ — ਬਾਬਾ ਅਜਾਪਾਲ ਸਿੰਘ ਖ਼ਾਲਸਾ ਪਬਲਿਕ ਸਕੂਲ, ਨਾਭਾ',
  logoUrl: '',
};

export const DEFAULT_STORY_SCENES: BaskpsStoryScene[] = [
  {
    id: 'scene-01',
    ghostNumeral: '01',
    titleEn: 'Our Heritage',
    titlePa: 'ਸਾਡੀ ਵਿਰਾਸਤ',
    descriptionEn: 'Rooted in values, discipline, and dedicated institutional service.',
    descriptionPa: 'ਕਦਰਾਂ-ਕੀਮਤਾਂ, ਅਨੁਸ਼ਾਸਨ ਅਤੇ ਸਮਰਪਿਤ ਸੰਸਥਾਗਤ ਸੇਵਾ ਵਿੱਚ ਜੜ੍ਹਾਂ।',
    bgColor: '#0b192c',
    imageUrl: '',
    mobileImageUrl: '',
    videoUrl: '',
    textPosition: 'left',
    active: true,
  },
  {
    id: 'scene-02',
    ghostNumeral: '02',
    titleEn: 'Our Campus',
    titlePa: 'ਸਾਡਾ ਕੈਂਪਸ',
    descriptionEn: 'Safe, inspiring classrooms and campus facilities built for young learners.',
    descriptionPa: 'ਵਿਦਿਆਰਥੀਆਂ ਲਈ ਸੁਰੱਖਿਅਤ ਅਤੇ ਪ੍ਰੇਰਨਾਦਾਇਕ ਕਲਾਸਰੂਮ ਤੇ ਸਹੂਲਤਾਂ।',
    bgColor: '#132a13',
    imageUrl: '',
    mobileImageUrl: '',
    videoUrl: '',
    textPosition: 'right',
    active: true,
  },
  {
    id: 'scene-03',
    ghostNumeral: '03',
    titleEn: 'Learning',
    titlePa: 'ਸਿੱਖਿਆ',
    descriptionEn: 'Strong foundational literacy, numeracy, and bilingual confidence.',
    descriptionPa: 'ਮਜ਼ਬੂਤ ਬੁਨਿਆਦੀ ਸਿੱਖਿਆ ਅਤੇ ਅੰਗਰੇਜ਼ੀ-ਪੰਜਾਬੀ ਆਤਮ-ਵਿਸ਼ਵਾਸ।',
    bgColor: '#1b263b',
    imageUrl: '',
    mobileImageUrl: '',
    videoUrl: '',
    textPosition: 'left',
    active: true,
  },
  {
    id: 'scene-04',
    ghostNumeral: '04',
    titleEn: 'Activities',
    titlePa: 'ਗਤੀਵਿਧੀਆਂ',
    descriptionEn: 'Music, sports, Gurmat values, and holistic student development.',
    descriptionPa: 'ਸੰਗੀਤ, ਖੇਡਾਂ, ਗੁਰਮਤਿ ਕਦਰਾਂ-ਕੀਮਤਾਂ ਅਤੇ ਸਰਬਪੱਖੀ ਵਿਕਾਸ।',
    bgColor: '#2c1a4d',
    imageUrl: '',
    mobileImageUrl: '',
    videoUrl: '',
    textPosition: 'center',
    active: true,
  },
  {
    id: 'scene-05',
    ghostNumeral: '05',
    titleEn: 'Your Future',
    titlePa: 'ਤੁਹਾਡਾ ਭਵਿੱਖ',
    descriptionEn: 'Preparing every child for bright academics and character.',
    descriptionPa: 'ਹਰ ਬੱਚੇ ਨੂੰ ਉੱਜਲ ਭਵਿੱਖ ਅਤੇ ਉੱਚ ਚਰਿੱਤਰ ਲਈ ਤਿਆਰ ਕਰਨਾ।',
    bgColor: '#3a1c1c',
    imageUrl: '',
    mobileImageUrl: '',
    videoUrl: '',
    textPosition: 'left',
    active: true,
  },
];

export const DEFAULT_STORY_CONFIG: BaskpsStoryConfig = {
  enabled: true,
  titleEn: 'The BASKPS Journey',
  titlePa: 'ਸਕੂਲ ਦੀ ਯਾਤਰਾ',
  videoUrl: '',
  posterUrl: '',
  scrollDurationVh: 450,
  scrollSyncVideo: true,
  mutedAutoplay: true,
  loopVideo: true,
  scenes: DEFAULT_STORY_SCENES,
};

export const DEFAULT_FEE_DISPLAY_CONFIG: BaskpsFeeDisplayConfig = {
  showFeeEstimator: true,
  showTransportRange: true,
  enabledDiscountPercents: [0, 30, 40, 60],
  discountNoteEn: 'Tuition concession options are preview estimates only. Actual eligibility is verified by the school office.',
  discountNotePa: 'ਟਿਊਸ਼ਨ ਛੋਟ ਸਿਰਫ਼ ਅੰਦਾਜ਼ੇ ਲਈ ਹੈ। ਅਸਲ ਯੋਗਤਾ ਸਕੂਲ ਦਫ਼ਤਰ ਵੱਲੋਂ ਤਸਦੀਕ ਕੀਤੀ ਜਾਵੇਗੀ।',
  disclaimerEn: 'Indicative estimate subject to official ERP confirmation.',
  disclaimerPa: 'ਇਹ ਅੰਦਾਜ਼ਾ ਅਧਿਕਾਰਤ ਪੁਸ਼ਟੀ ਦੇ ਅਧੀਨ ਹੈ।',
};

export const ALLOWED_DISCOUNT_PERCENTS = [0, 30, 40, 60] as const;

export function sanitizeHttpUrl(raw: unknown, max = 400): string {
  const s = String(raw ?? '').trim().slice(0, max);
  return /^https?:\/\//i.test(s) ? s : '';
}

export function sanitizeHexOrRgba(raw: unknown, fallback: string): string {
  const s = String(raw ?? '').trim().slice(0, 60);
  if (/^#[0-9a-fA-F]{3,8}$/.test(s)) return s;
  if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(0|1|0?\.\d+))?\s*\)$/.test(s)) return s;
  return fallback;
}

export function clampNumber(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
