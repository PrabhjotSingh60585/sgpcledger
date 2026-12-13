/**
 * SGPC Ledger — multilingual voice intents (read only)
 *
 * A spoken command maps to one existing screen. Nothing else is allowed:
 * voice can open a screen, but it can never pay, approve, post or delete.
 * The caller must still show the matched screen and wait for a click.
 *
 * Framework-free so node:test can exercise it directly.
 */

export type VoiceLanguage = 'en' | 'hi' | 'pa';

export const VOICE_LANGUAGES: { id: VoiceLanguage; label: string; speechCode: string }[] = [
  { id: 'en', label: 'English', speechCode: 'en-IN' },
  { id: 'hi', label: 'Hindi', speechCode: 'hi-IN' },
  { id: 'pa', label: 'Punjabi', speechCode: 'pa-IN' },
];

export interface VoiceIntent {
  id: string;
  label: string;
  route: string;
  keywords: Record<VoiceLanguage, string[]>;
}

export const VOICE_INTENTS: VoiceIntent[] = [
  {
    id: 'fees',
    label: 'Fee management',
    route: '/dashboard/fee-management',
    keywords: {
      en: ['fee', 'fees', 'collection', 'receipt'],
      hi: ['फीस', 'शुल्क', 'वसूली'],
      pa: ['ਫੀਸ', 'ਫ਼ੀਸ', 'ਵਸੂਲੀ'],
    },
  },
  {
    id: 'salary',
    label: 'Salary',
    route: '/dashboard/salary',
    keywords: {
      en: ['salary', 'payroll', 'pay slip'],
      hi: ['वेतन', 'सैलरी', 'तनख्वाह'],
      pa: ['ਤਨਖਾਹ', 'ਤਨਖ਼ਾਹ', 'ਸੈਲਰੀ'],
    },
  },
  {
    id: 'attendance',
    label: 'Attendance',
    route: '/dashboard/attendance',
    keywords: {
      en: ['attendance', 'muster', 'present'],
      hi: ['उपस्थिति', 'हाज़िरी', 'हाजिरी'],
      pa: ['ਹਾਜ਼ਰੀ', 'ਹਾਜਰੀ', 'ਹਾਜ਼ਰ'],
    },
  },
  {
    id: 'budgets',
    label: 'Budgets',
    route: '/dashboard/budgets',
    keywords: {
      en: ['budget', 'budgets', 'allocation'],
      hi: ['बजट', 'आवंटन'],
      pa: ['ਬਜਟ', 'ਬਜਟਾਂ'],
    },
  },
  {
    id: 'reports',
    label: 'Reports',
    route: '/dashboard/reports',
    keywords: {
      en: ['report', 'reports'],
      hi: ['रिपोर्ट', 'रिपोर्टें'],
      pa: ['ਰਿਪੋਰਟ', 'ਰਿਪੋਰਟਾਂ'],
    },
  },
  {
    id: 'bills',
    label: 'Bills and purchases',
    route: '/dashboard/bill-management',
    keywords: {
      en: ['bill', 'bills', 'invoice', 'purchase'],
      hi: ['बिल', 'चालान', 'खरीद'],
      pa: ['ਬਿੱਲ', 'ਬਿਲ', 'ਚਲਾਨ', 'ਖਰੀਦ'],
    },
  },
  {
    id: 'workflows',
    label: 'Workflows',
    route: '/dashboard/workflows',
    keywords: {
      en: ['workflow', 'workflows', 'pending requests'],
      hi: ['वर्कफ़्लो', 'वर्कफ्लो', 'लंबित'],
      pa: ['ਵਰਕਫਲੋ', 'ਵਰਕਫ਼ਲੋ', 'ਬਕਾਇਆ'],
    },
  },
  {
    id: 'inventory',
    label: 'Stock and inventory',
    route: '/dashboard/inventory',
    keywords: {
      en: ['stock', 'inventory', 'store'],
      hi: ['स्टॉक', 'भंडार', 'गोदाम'],
      pa: ['ਸਟਾਕ', 'ਭੰਡਾਰ', 'ਗੋਦਾਮ'],
    },
  },
  {
    id: 'students',
    label: 'Students',
    route: '/dashboard/student-management',
    keywords: {
      en: ['student', 'students', 'admission'],
      hi: ['छात्र', 'विद्यार्थी', 'दाखिला'],
      pa: ['ਵਿਦਿਆਰਥੀ', 'ਵਿਦਿਆਰਥੀਆਂ', 'ਦਾਖਲਾ', 'ਦਾਖ਼ਲਾ'],
    },
  },
  {
    id: 'leaves',
    label: 'Leaves',
    route: '/dashboard/leaves',
    keywords: {
      en: ['leave', 'leaves'],
      hi: ['अवकाश', 'छुट्टी'],
      pa: ['ਛੁੱਟੀ', 'ਛੁਟੀ', 'ਛੁੱਟੀਆਂ'],
    },
  },
  {
    id: 'donations',
    label: 'Donations',
    route: '/dashboard/donations',
    keywords: {
      en: ['donation', 'donations', 'golak'],
      hi: ['दान', 'दानपात्र', 'गोलक'],
      pa: ['ਦਾਨ', 'ਗੋਲਕ', 'ਦਾਨਪਾਤਰ'],
    },
  },
  {
    id: 'help',
    label: 'User manual',
    route: '/dashboard/user-manual',
    keywords: {
      en: ['help', 'manual', 'guide'],
      hi: ['मदद', 'सहायता', 'गाइड'],
      pa: ['ਮਦਦ', 'ਸਹਾਇਤਾ', 'ਗਾਈਡ'],
    },
  },
];

const BLOCKED_PHRASES: Record<VoiceLanguage, string[]> = {
  en: ['approve', 'approval', 'payment', 'pay now', 'disburse', 'delete', 'remove', 'transfer'],
  hi: ['भुगतान', 'मंज़ूरी', 'मंजूरी', 'स्वीकृति', 'मिटाओ', 'हटाओ', 'ट्रांसफर'],
  pa: ['ਭੁਗਤਾਨ', 'ਮਨਜ਼ੂਰੀ', 'ਮਨਜੂਰੀ', 'ਮਿਟਾਓ', 'ਹਟਾਓ', 'ਟਰਾਂਸਫਰ'],
};

export interface VoiceParseResult {
  status: 'ready' | 'unclear' | 'blocked';
  language: VoiceLanguage;
  transcript: string;
  intentId: string | null;
  label: string | null;
  route: string | null;
  matchedKeyword: string | null;
  /** Always true: the person must press the open button. */
  requiresConfirmation: true;
  message: string;
  suggestions: string[];
}

function normalise(text: unknown): string {
  return String(text ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function isVoiceLanguage(value: unknown): value is VoiceLanguage {
  return value === 'en' || value === 'hi' || value === 'pa';
}

/** A short command for the chosen language, for the example buttons. */
export function voiceExample(language: VoiceLanguage, intentId: string): string {
  const intent = VOICE_INTENTS.find((item) => item.id === intentId);
  if (!intent) return '';
  const prefix = language === 'hi' ? 'खोलो' : language === 'pa' ? 'ਖੋਲ੍ਹੋ' : 'open';
  return `${prefix} ${intent.keywords[language][0]}`;
}

/**
 * Map a transcript to one existing screen. Only the allowlisted routes above
 * can be returned. Unknown or unsafe speech never guesses.
 */
export function parseVoiceCommand(transcript: unknown, language: unknown): VoiceParseResult {
  const lang: VoiceLanguage = isVoiceLanguage(language) ? language : 'en';
  const said = normalise(transcript);
  const base = {
    language: lang,
    transcript: said,
    intentId: null,
    label: null,
    route: null,
    matchedKeyword: null,
    requiresConfirmation: true as const,
    suggestions: VOICE_INTENTS.slice(0, 5).map((intent) => voiceExample(lang, intent.id)),
  };

  if (!said) {
    return { ...base, status: 'unclear', message: 'Say a screen name, for example "open fees".' };
  }

  const blocked = BLOCKED_PHRASES[lang].find((phrase) => said.includes(phrase));
  if (blocked) {
    return {
      ...base,
      status: 'blocked',
      message: 'Voice commands can only open a screen. They cannot pay, approve, post or delete.',
    };
  }

  const scored = VOICE_INTENTS.map((intent) => {
    const best = intent.keywords[lang]
      .filter((keyword) => said.includes(keyword))
      .sort((left, right) => right.length - left.length)[0];
    return { intent, keyword: best || null, score: best ? best.length : 0 };
  })
    .filter((row) => row.keyword)
    .sort((left, right) => right.score - left.score);

  if (scored.length === 0) {
    return {
      ...base,
      status: 'unclear',
      message: 'No screen matched that phrase. Try a shorter command.',
    };
  }

  const [first, second] = scored;
  if (second && second.score === first.score) {
    return {
      ...base,
      status: 'unclear',
      message: 'More than one screen matched. Say the screen name again, for example "open salary".',
      suggestions: [voiceExample(lang, first.intent.id), voiceExample(lang, second.intent.id)],
    };
  }

  return {
    ...base,
    status: 'ready',
    intentId: first.intent.id,
    label: first.intent.label,
    route: first.intent.route,
    matchedKeyword: first.keyword,
    message: `Open ${first.intent.label}. Press Open to confirm.`,
    suggestions: [],
  };
}
