export const DISCOVERY_CATEGORIES = [
  'Homepage Hero',
  'Campus & Infrastructure',
  'Academic Activities',
  'Student Activities',
  'Events & Celebrations',
  'Sports & Fitness',
  'Faculty & Staff',
  'Achievements & Awards',
  'Cultural Activities',
  'School Video Gallery',
  'Promotional Videos',
  'Cinematic Media',
] as const;

export type DiscoveryCategory = (typeof DISCOVERY_CATEGORIES)[number];

export interface AiClassificationResult {
  category: DiscoveryCategory;
  mediaLibraryCategory: string;
  placementSlot: string;
  suggestedTitle: string;
  suggestedCaption: string;
  confidence: number;
  privacyReviewRequired: boolean;
  reasons: string[];
}

const CATEGORY_RULES: Array<{
  category: DiscoveryCategory;
  libCat: string;
  slot: string;
  keywords: RegExp;
}> = [
  {
    category: 'Achievements & Awards',
    libCat: 'events',
    slot: 'achievements',
    keywords: /\b(award|prize|trophy|medal|winner|first\s+place|1st|topper|honour|honor|achieved|achievement|certificate|scholarship|competition)\b|ਇਨਾਮ|ਪ੍ਰਾਪਤੀ|ਜੇਤੂ|ਪਹਿਲਾ\s+ਸਥਾਨ|ਸਨਮਾਨ|ਟਰਾਫ਼ੀ/i,
  },
  {
    category: 'Sports & Fitness',
    libCat: 'sports',
    slot: 'sports',
    keywords: /\b(sport|sports|athletic|race|cricket|football|badminton|kabaddi|yoga|fitness|match|tournament|playground)\b|ਖੇਡ|ਦੌੜ|ਟੂਰਨਾਮੈਂਟ|ਕਬੱਡੀ|ਯੋਗਾ/i,
  },
  {
    category: 'Cultural Activities',
    libCat: 'music_arts',
    slot: 'cultural',
    keywords: /\b(kirtan|gatka|kavishri|music|art|painting|dance|bhangra|giddha|stage|choreography|cultural|heritage|sikh|vaisakhi|khalsa|shaheedi|gurpurb)\b|ਕੀਰਤਨ|ਗੱਤਕਾ|ਕਵੀਸ਼ਰੀ|ਸਭਿਆਚਾਰ|ਖਾਲਸਾ|ਸ਼ਹੀਦੀ|ਵਿਸਾਖੀ|ਗੁਰਪੁਰਬ|ਗੁਰਮਤਿ/i,
  },
  {
    category: 'Academic Activities',
    libCat: 'academics',
    slot: 'academics',
    keywords: /\b(exam|result|science|math|lab|experiment|computer|classroom|syllabus|library|reading|workshop|quiz|debate|exhibition|stem|project)\b|ਵਿਗਿਆਨ|ਗਣਿਤ|ਪ੍ਰੀਖਿਆ|ਨਤੀਜਾ|ਲਾਇਬ੍ਰੇਰੀ|ਕਲਾਸ|ਪੜ੍ਹਾਈ|ਕੰਪਿਊਟਰ/i,
  },
  {
    category: 'Faculty & Staff',
    libCat: 'campus',
    slot: 'faculty',
    keywords: /\b(teacher|faculty|principal|staff|meeting|training|seminar|workshop|educator|orientation)\b|ਅਧਿਆਪਕ|ਪ੍ਰਿੰਸੀਪਲ|ਸਟਾਫ|ਵਰਕਸ਼ਾਪ/i,
  },
  {
    category: 'Campus & Infrastructure',
    libCat: 'campus',
    slot: 'campus',
    keywords: /\b(campus|building|hall|room|playground|gate|bus|transport|facility|infrastructure|garden|park)\b|ਕੈਂਪਸ|ਇਮਾਰਤ|ਸਕੂਲ\s+ਬਿਲਡਿੰਗ|ਬੱਸ/i,
  },
  {
    category: 'Events & Celebrations',
    libCat: 'events',
    slot: 'events',
    keywords: /\b(annual|function|celebration|celebrated|day|republic|independence|camp|medical|eye|dental|health|seva|tour|trip|excursion|visit)\b|ਸਮਾਗਮ|ਦਿਵਸ|ਕੈਂਪ|ਮਨਾਇਆ|ਸੇਵਾ|ਟੂਰ|ਫੰਕਸ਼ਨ/i,
  },
  {
    category: 'Promotional Videos',
    libCat: 'events',
    slot: 'hero',
    keywords: /\b(admission|admissions|open|enrol|enroll|join|prospectus|2027|2028|session|promo|highlights)\b|ਦਾਖ਼ਲਾ|ਦਾਖਲਾ|ਖੁੱਲ੍ਹੇ|ਸੈਸ਼ਨ/i,
  },
];

export function cleanCaptionText(raw: string): string {
  return String(raw || '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/#[a-zA-Z0-9_\u0A00-\u0A7F]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildShortTitle(caption: string, fallback: string): string {
  const cleaned = cleanCaptionText(caption);
  if (!cleaned) return fallback;
  const firstSentence = cleaned.split(/[.!\n।|]/)[0]?.trim() || cleaned;
  return firstSentence.length > 72 ? `${firstSentence.slice(0, 69).trim()}...` : firstSentence;
}

export function buildShortCaption(caption: string): string {
  const cleaned = cleanCaptionText(caption);
  if (!cleaned) return '';
  return cleaned.length > 180 ? `${cleaned.slice(0, 177).trim()}...` : cleaned;
}

export function normalizeMediaKey(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    return `${u.hostname}${u.pathname}`.toLowerCase();
  } catch {
    return String(rawUrl || '').trim().toLowerCase().slice(0, 240);
  }
}

export function classifyFacebookMedia(params: {
  caption: string;
  mediaType: 'image' | 'video';
  width?: number;
  height?: number;
  durationSec?: number;
}): AiClassificationResult {
  const text = `${params.caption || ''}`;
  const isVideo = params.mediaType === 'video';
  const w = Number(params.width || 0);
  const h = Number(params.height || 0);
  const isLandscapeHiRes = w >= 1200 && h >= 675 && w > h;

  const reasons: string[] = [];
  let matched = CATEGORY_RULES.find((r) => r.keywords.test(text));
  let confidence = matched ? 0.82 : 0.45;

  if (matched) {
    reasons.push(`Matched school content keywords for ${matched.category}`);
  } else if (isVideo) {
    matched = {
      category: params.durationSec && params.durationSec >= 20 ? 'School Video Gallery' : 'Cinematic Media',
      libCat: 'events',
      slot: 'gallery',
      keywords: /.*/,
    };
    reasons.push('Classified by video format and duration');
  } else if (isLandscapeHiRes) {
    matched = {
      category: 'Homepage Hero',
      libCat: 'campus',
      slot: 'hero',
      keywords: /.*/,
    };
    confidence = 0.62;
    reasons.push('High-resolution landscape framing suitable for Homepage Hero');
  } else {
    matched = {
      category: 'Student Activities',
      libCat: 'events',
      slot: 'gallery',
      keywords: /.*/,
    };
    reasons.push('Default safe gallery classification pending admin review');
  }

  let finalCategory: DiscoveryCategory = matched.category;
  if (isVideo && finalCategory !== 'Promotional Videos' && finalCategory !== 'Cinematic Media') {
    finalCategory = 'School Video Gallery';
    reasons.push('Video item routed to School Video Gallery');
  }

  const privacyReviewRequired =
    /\b(student|students|child|children|kids|nursery|lkg|ukg|class|school|camp)\b|ਬੱਚੇ|ਵਿਦਿਆਰਥੀ|ਜਮਾਤ/i.test(text) ||
    params.mediaType === 'image' ||
    params.mediaType === 'video';

  return {
    category: finalCategory,
    mediaLibraryCategory: matched.libCat,
    placementSlot: matched.slot,
    suggestedTitle: buildShortTitle(
      params.caption,
      isVideo ? 'BASKPS School Video' : 'BASKPS School Photograph'
    ),
    suggestedCaption: buildShortCaption(params.caption),
    confidence,
    privacyReviewRequired,
    reasons,
  };
}
