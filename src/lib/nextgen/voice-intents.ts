/**
 * SGPC Ledger — multilingual voice commands (AI Connect Centre 3.0, phase 2–4)
 *
 * One spoken command maps to one existing, allowlisted screen or to one
 * read-only action on the screen that is already open. Nothing else is allowed:
 * voice can open a screen, filter a list, open a report, switch the language or
 * read text aloud. It can never pay, approve, post, delete or write data.
 *
 * The parser is framework-free so node:test can exercise it directly.
 */

export type VoiceLanguage = 'en' | 'hi' | 'pa';

export const VOICE_LANGUAGES: { id: VoiceLanguage; label: string; speechCode: string }[] = [
  { id: 'en', label: 'English', speechCode: 'en-IN' },
  { id: 'hi', label: 'Hindi', speechCode: 'hi-IN' },
  { id: 'pa', label: 'Punjabi', speechCode: 'pa-IN' },
];

/**
 * What the assistant may do. `navigate` opens a screen, `filter` opens a screen
 * with query filters, `export` asks the open report to print, `language`
 * switches the interface language, `read-aloud` speaks the open document.
 */
export type VoiceActionType = 'navigate' | 'filter' | 'export' | 'language' | 'read-aloud' | 'multi';

export interface VoiceParams {
  classNumber?: number;
  voucherNumber?: string;
  month?: string;
  date?: 'today';
  status?: string;
  view?: string;
  language?: VoiceLanguage;
  appLanguage?: 'en' | 'pa' | null;
}

export interface VoiceIntent {
  id: string;
  label: string;
  route: string;
  action: Exclude<VoiceActionType, 'multi'>;
  /** True when the action only changes what is shown, never the data. */
  readOnly: true;
  /** Sensitive flows open an existing approval or draft screen; they never submit. */
  sensitive: boolean;
  keywords: Record<VoiceLanguage, string[]>;
  /** Build the query string this command applies. Return '' for a plain open. */
  buildQuery?: (params: VoiceParams) => string;
}

export const VOICE_INTENTS: VoiceIntent[] = [
  {
    id: 'fees',
    label: 'Fee Hub',
    route: '/dashboard/fee-management',
    action: 'navigate',
    readOnly: true,
    sensitive: false,
    keywords: {
      en: ['fee', 'fees', 'fee hub', 'collection', 'receipt', 'pending fees'],
      hi: ['फीस', 'शुल्क', 'वसूली', 'फीस हब'],
      pa: ['ਫੀਸ', 'ਫ਼ੀਸ', 'ਵਸੂਲੀ', 'ਫੀਸ ਹੱਬ'],
    },
    buildQuery: (params) => {
      const query: string[] = [];
      if (params.classNumber) query.push(`class=${params.classNumber}`);
      if (params.status) query.push(`status=${encodeURIComponent(params.status)}`);
      if (params.view) query.push(`view=${encodeURIComponent(params.view)}`);
      if (params.date === 'today') query.push('date=today');
      if (params.month) query.push(`month=${encodeURIComponent(params.month)}`);
      return query.length ? `?${query.join('&')}` : '';
    },
  },
  {
    id: 'salary',
    label: 'Salary Desk',
    route: '/dashboard/salary',
    action: 'navigate',
    readOnly: true,
    sensitive: true,
    keywords: {
      en: ['salary', 'payroll', 'pay slip', 'salary draft'],
      hi: ['वेतन', 'सैलरी', 'तनख्वाह', 'वेतन ड्राफ्ट'],
      pa: ['ਤਨਖਾਹ', 'ਤਨਖ਼ਾਹ', 'ਸੈਲਰੀ', 'ਤਨਖਾਹ ਡਰਾਫਟ'],
    },
    buildQuery: (params) => (params.view === 'draft' ? '?action=draft' : ''),
  },
  {
    id: 'attendance',
    label: 'Attendance',
    route: '/dashboard/attendance',
    action: 'navigate',
    readOnly: true,
    sensitive: false,
    keywords: {
      en: ['attendance', 'muster', 'present', 'absent teachers', 'absent staff'],
      hi: ['उपस्थिति', 'हाज़िरी', 'हाजिरी', 'अनुपस्थित'],
      pa: ['ਹਾਜ਼ਰੀ', 'ਹਾਜਰੀ', 'ਹਾਜ਼ਰ', 'ਗੈਰਹਾਜ਼ਰ'],
    },
    buildQuery: (params) => (params.status === 'absent' ? '?status=absent' : ''),
  },
  {
    id: 'budgets',
    label: 'Budgets',
    route: '/dashboard/budgets',
    action: 'navigate',
    readOnly: true,
    sensitive: false,
    keywords: {
      en: ['budget', 'budgets', 'allocation', 'budget balance'],
      hi: ['बजट', 'आवंटन', 'बजट शेष'],
      pa: ['ਬਜਟ', 'ਬਜਟਾਂ', 'ਬਜਟ ਬਕਾਇਆ'],
    },
    buildQuery: (params) => (params.view === 'balance' ? '?view=balance' : ''),
  },
  {
    id: 'reports',
    label: 'Reports',
    route: '/dashboard/reports',
    action: 'navigate',
    readOnly: true,
    sensitive: false,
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
    action: 'navigate',
    readOnly: true,
    sensitive: false,
    keywords: {
      en: ['bill', 'bills', 'invoice', 'purchase'],
      hi: ['बिल', 'चालान', 'खरीद'],
      pa: ['ਬਿੱਲ', 'ਬਿਲ', 'ਚਲਾਨ', 'ਖਰੀਦ'],
    },
  },
  {
    id: 'vouchers',
    label: 'Accounting vouchers',
    route: '/dashboard/accounts',
    action: 'navigate',
    readOnly: true,
    sensitive: false,
    keywords: {
      en: ['voucher', 'vouchers', 'voucher number', 'accounting record'],
      hi: ['वाउचर', 'वाऊचर', 'लेखा'],
      pa: ['ਵਾਊਚਰ', 'ਵਾਉਚਰ', 'ਲੇਖਾ'],
    },
    buildQuery: (params) => (params.voucherNumber ? `?voucher=${encodeURIComponent(params.voucherNumber)}` : ''),
  },
  {
    id: 'expenses',
    label: 'Expenses',
    route: '/dashboard/expenses',
    action: 'navigate',
    readOnly: true,
    sensitive: false,
    keywords: {
      en: ['expense', 'expenses', 'expenditure', 'compare expenses'],
      hi: ['खर्च', 'खर्चे', 'व्यय'],
      pa: ['ਖਰਚ', 'ਖਰਚੇ', 'ਖ਼ਰਚਾ'],
    },
    buildQuery: (params) => (params.view === 'compare' ? '?compare=month' : ''),
  },
  {
    id: 'timetable',
    label: 'Timetable',
    route: '/dashboard/timetable',
    action: 'navigate',
    readOnly: true,
    sensitive: true,
    keywords: {
      en: ['timetable', 'substitution', 'substitute'],
      hi: ['समय सारणी', 'टाइमटेबल', 'स्थानापन्न'],
      pa: ['ਸਮਾਂ ਸਾਰਣੀ', 'ਟਾਈਮਟੇਬਲ', 'ਬਦਲੀ'],
    },
    buildQuery: (params) => (params.view === 'substitution' ? '?action=substitution' : ''),
  },
  {
    id: 'workflows',
    label: 'Workflows',
    route: '/dashboard/workflows',
    action: 'navigate',
    readOnly: true,
    sensitive: false,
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
    action: 'navigate',
    readOnly: true,
    sensitive: false,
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
    action: 'navigate',
    readOnly: true,
    sensitive: false,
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
    action: 'navigate',
    readOnly: true,
    sensitive: false,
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
    action: 'navigate',
    readOnly: true,
    sensitive: false,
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
    action: 'navigate',
    readOnly: true,
    sensitive: false,
    keywords: {
      en: ['help', 'manual', 'guide'],
      hi: ['मदद', 'सहायता', 'गाइड'],
      pa: ['ਮਦਦ', 'ਸਹਾਇਤਾ', 'ਗਾਈਡ'],
    },
  },
];

/** Actions that use the open screen instead of a listed screen. */
export const VOICE_CONTEXT_ACTIONS: { id: 'export' | 'read-aloud'; keyword: Record<VoiceLanguage, string[]> }[] = [
  {
    id: 'export',
    keyword: {
      en: ['in pdf', 'as pdf', 'pdf', 'export', 'print', 'excel', 'xlsx', 'spreadsheet'],
      hi: ['पीडीएफ', 'निर्यात', 'प्रिंट', 'एक्सेल'],
      pa: ['ਪੀਡੀਐਫ', 'ਨਿਰਯਾਤ', 'ਪ੍ਰਿੰਟ', 'ਐਕਸਲ'],
    },
  },
  {
    id: 'read-aloud',
    keyword: {
      en: ['read this', 'read aloud', 'read the document', 'speak this'],
      hi: ['पढ़ो', 'पढ़कर सुनाओ'],
      pa: ['ਪੜ੍ਹੋ', 'ਪੜ੍ਹ ਕੇ ਸੁਣਾਓ'],
    },
  },
];

/** Language switch commands. */
const LANGUAGE_WORDS: { phrase: Record<VoiceLanguage, string[]>; target: VoiceLanguage }[] = [
  { phrase: { en: ['english', 'angrezi'], hi: ['अंग्रेजी', 'अंग्रेज़ी'], pa: ['ਅੰਗਰੇਜ਼ੀ', 'ਅੰਗਰੇਜੀ'] }, target: 'en' },
  { phrase: { en: ['punjabi', 'gurmukhi'], hi: ['पंजाबी', 'ਪੰਜਾਬੀ'], pa: ['ਪੰਜਾਬੀ', 'ਪੰਜਾਬੀ ਵਿੱਚ'] }, target: 'pa' },
  { phrase: { en: ['hindi'], hi: ['हिन्दी', 'हिंदी'], pa: ['ਹਿੰਦੀ'] }, target: 'hi' },
];

const BLOCKED_PHRASES: Record<VoiceLanguage, string[]> = {
  en: ['approve', 'approval', 'payment', 'pay now', 'disburse', 'delete', 'remove', 'transfer'],
  hi: ['भुगतान', 'मंज़ूरी', 'मंजूरी', 'स्वीकृति', 'मिटाओ', 'हटाओ', 'ट्रांसफर'],
  pa: ['ਭੁਗਤਾਨ', 'ਮਨਜ਼ੂਰੀ', 'ਮਨਜੂਰੀ', 'ਮਿਟਾਓ', 'ਹਟਾਓ', 'ਟ੍ਰਾਂਸਫਰ'],
};

export interface VoiceContext {
  /** Path of the screen the user is looking at, for "this report" commands. */
  pathname?: string | null;
  /** Human label of that screen, used in the spoken reply. */
  moduleLabel?: string | null;
}

export interface VoiceStep {
  intentId: string;
  label: string;
  route: string;
  href: string;
}

export interface VoiceParseResult {
  status: 'ready' | 'unclear' | 'blocked';
  language: VoiceLanguage;
  transcript: string;
  action: VoiceActionType | null;
  intentId: string | null;
  label: string | null;
  /** Base route of the matched screen. Null for context actions. */
  route: string | null;
  /** Route with the query filters this command asked for. */
  href: string | null;
  /** Ordered steps for a multi-step command. Empty for a single action. */
  steps: VoiceStep[];
  params: VoiceParams;
  matchedKeyword: string | null;
  /** Always true: the person must press the button. */
  requiresConfirmation: true;
  /** True when the action touches money, a draft or the whole interface. */
  sensitive: boolean;
  /** File type for an export command. Undefined for every other action. */
  exportFormat?: 'pdf' | 'excel';
  message: string;
  suggestions: string[];
  /** Reply to speak aloud. Empty when the command is unclear or blocked. */
  spokenReply: string;
}

function normalise(text: unknown): string {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[.,!?;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isVoiceLanguage(value: unknown): value is VoiceLanguage {
  return value === 'en' || value === 'hi' || value === 'pa';
}

const DIGIT_MAP: Record<string, string> = {
  '੦': '0', '੧': '1', '੨': '2', '੩': '3', '੪': '4', '੫': '5', '੬': '6', '੭': '7', '੮': '8', '੯': '9',
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

function latinDigits(text: string): string {
  return text.replace(/[੦-੯०-९]/g, (digit) => DIGIT_MAP[digit] || digit);
}

const MONTHS: { id: string; words: string[] }[] = [
  { id: '01', words: ['january', 'जनवरी', 'ਜਨਵਰੀ'] },
  { id: '02', words: ['february', 'फरवरी', 'ਫਰਵਰੀ'] },
  { id: '03', words: ['march', 'मार्च', 'ਮਾਰਚ'] },
  { id: '04', words: ['april', 'अप्रैल', 'ਅਪ੍ਰੈਲ'] },
  { id: '05', words: ['may', 'मई', 'ਮਈ'] },
  { id: '06', words: ['june', 'जून', 'ਜੂਨ'] },
  { id: '07', words: ['july', 'जुलाई', 'ਜੁਲਾਈ'] },
  { id: '08', words: ['august', 'अगस्त', 'ਅਗਸਤ'] },
  { id: '09', words: ['september', 'सितंबर', 'ਸਤੰਬਰ'] },
  { id: '10', words: ['october', 'अक्टूबर', 'ਅਕਤੂਬਰ'] },
  { id: '11', words: ['november', 'नवंबर', 'ਨਵੰਬਰ'] },
  { id: '12', words: ['december', 'दिसंबर', 'ਦਸੰਬਰ'] },
];

const TODAY_WORDS = ['today', 'आज', 'ਅੱਜ', 'ਅਜ'];

/** Read the filters a spoken command carries. Missing filters stay undefined. */
export function extractVoiceParams(transcript: unknown): VoiceParams {
  const said = latinDigits(normalise(transcript));
  const params: VoiceParams = {};

  // ASCII \b does not work next to Gurmukhi or Devanagari letters, so the
  // patterns anchor on a space or the start of the phrase instead.
  const classMatch = said.match(/(?:^|\s)(?:class|कक्षा|क्लास|ਕਲਾਸ|ਜਮਾਤ)\s*([0-9]{1,2})(?=\D|$)/);
  if (classMatch) {
    const value = Number(classMatch[1]);
    if (Number.isInteger(value) && value >= 1 && value <= 12) params.classNumber = value;
  }

  const voucherMatch = said.match(/(?:^|\s)(?:voucher|वाउचर|वाऊचर|ਵਾਊਚਰ|ਵਾਉਚਰ)\D{0,12}?([0-9]{1,8})(?=\D|$)/);
  if (voucherMatch) params.voucherNumber = voucherMatch[1];

  for (const month of MONTHS) {
    if (month.words.some((word) => said.includes(word))) {
      params.month = month.id;
      break;
    }
  }

  if (TODAY_WORDS.some((word) => said.includes(word))) params.date = 'today';
  return params;
}

/** A short command for the chosen language, for the example buttons. */
export function voiceExample(language: VoiceLanguage, intentId: string): string {
  const intent = VOICE_INTENTS.find((item) => item.id === intentId);
  if (!intent) return '';
  const prefix = language === 'hi' ? 'खोलो' : language === 'pa' ? 'ਖੋਲ੍ਹੋ' : 'open';
  return `${prefix} ${intent.keywords[language][0]}`;
}

/** Example for each command in the upgrade brief, used by help and tests. */
export const VOICE_COMMAND_EXAMPLES: { command: string; result: string }[] = [
  { command: 'Open Fee Hub', result: 'Opens the Fee Hub screen' },
  { command: "Show today's fee collection", result: 'Opens Fee Hub with the today filter' },
  { command: 'Show pending fees of Class 5', result: 'Opens Fee Hub filtered to class 5, pending' },
  { command: 'Generate salary draft', result: 'Opens the existing salary draft workflow' },
  { command: 'Show budget balance', result: 'Opens the budget balance view' },
  { command: 'Find voucher number 125', result: 'Opens accounts with voucher 125 in the search' },
  { command: "Compare this month's expenses", result: 'Opens the monthly expenditure comparison' },
  { command: 'Show absent teachers', result: 'Opens attendance filtered to absent staff' },
  { command: "Prepare today's substitution", result: 'Opens the substitution workflow' },
  { command: 'Generate this report in PDF', result: 'Asks the open report to print' },
  { command: 'Change language to Punjabi', result: 'Switches the interface language' },
  { command: 'Read this document', result: 'Speaks the open document aloud' },
];

function detectLanguageSwitch(said: string): VoiceLanguage | null {
  const wantsChange =
    ['change', 'switch', 'set', 'language', 'बदलो', 'बदल', 'ਬਦਲੋ', 'ਬਦਲ', 'ਭਾਸ਼ਾ', 'भाषा'].some((word) => said.includes(word));
  if (!wantsChange) return null;
  for (const entry of LANGUAGE_WORDS) {
    const words = [...entry.phrase.en, ...entry.phrase.hi, ...entry.phrase.pa];
    if (words.some((word) => said.includes(word))) return entry.target;
  }
  return null;
}

function scoreIntents(said: string, language: VoiceLanguage) {
  return VOICE_INTENTS.map((intent) => {
    const best = intent.keywords[language]
      .filter((keyword) => said.includes(keyword))
      .sort((left, right) => right.length - left.length)[0];
    return { intent, keyword: best || null, score: best ? best.length : 0 };
  })
    .filter((row) => row.keyword)
    .sort((left, right) => right.score - left.score);
}

function buildHref(intent: VoiceIntent, params: VoiceParams): string {
  return `${intent.route}${intent.buildQuery ? intent.buildQuery(params) : ''}`;
}

function describedPage(params: VoiceParams): string {
  const parts: string[] = [];
  if (params.classNumber) parts.push(`class ${params.classNumber}`);
  if (params.status) parts.push(params.status);
  if (params.date === 'today') parts.push('today');
  if (params.month) parts.push(`month ${params.month}`);
  if (params.voucherNumber) parts.push(`voucher ${params.voucherNumber}`);
  return parts.join(', ');
}

/**
 * Map a transcript to one allowlisted screen or one read-only context action.
 * Unknown, ambiguous or unsafe speech never guesses. A 3rd `context` argument
 * lets "this report" and "read this" use the open screen.
 */
export function parseVoiceCommand(transcript: unknown, language: unknown, context?: VoiceContext): VoiceParseResult {
  const lang: VoiceLanguage = isVoiceLanguage(language) ? language : 'en';
  const said = latinDigits(normalise(transcript));
  const params = extractVoiceParams(said);
  const pathname = context?.pathname && context.pathname.startsWith('/dashboard') ? context.pathname : null;

  const base = {
    language: lang,
    transcript: said,
    action: null,
    intentId: null,
    label: null,
    route: null,
    href: null,
    steps: [],
    params,
    matchedKeyword: null,
    requiresConfirmation: true as const,
    sensitive: false,
    suggestions: VOICE_INTENTS.slice(0, 5).map((intent) => voiceExample(lang, intent.id)),
    spokenReply: '',
  };

  if (!said) {
    return { ...base, status: 'unclear', message: 'Say a screen name, for example "open fees".' };
  }

  const blocked = BLOCKED_PHRASES[lang].find((phrase) => said.includes(phrase));
  if (blocked) {
    return {
      ...base,
      status: 'blocked',
      message: 'Voice can open a screen or filter a list. It cannot pay, approve, post or delete.',
    };
  }

  // 1. Language switch.
  const languageTarget = detectLanguageSwitch(said);
  if (languageTarget) {
    const appLanguage: 'en' | 'pa' | null = languageTarget === 'hi' ? null : languageTarget;
    const spokenReply =
      languageTarget === 'hi'
        ? 'Hindi speech input is available. The interface language stays English or Punjabi.'
        : `Language changed to ${languageTarget === 'pa' ? 'Punjabi' : 'English'}.`;
    return {
      ...base,
      status: 'ready',
      action: 'language',
      intentId: 'language',
      label: languageTarget === 'hi' ? 'Hindi speech input' : languageTarget === 'pa' ? 'Punjabi interface' : 'English interface',
      params: { ...params, language: languageTarget, appLanguage },
      sensitive: true,
      message: spokenReply,
      spokenReply,
      suggestions: [],
    };
  }

  // 2. Context actions on the open screen: export and read aloud.
  for (const contextAction of VOICE_CONTEXT_ACTIONS) {
    const keyword = contextAction.keyword[lang].find((word) => said.includes(word));
    if (!keyword) continue;
    if (!pathname) {
      return {
        ...base,
        status: 'unclear',
        message: 'Open the report or document first, then say the command again.',
        suggestions: [],
      };
    }
    const wantsExcel = /excel|xlsx|spreadsheet|एक्सेल|ਐਕਸਲ/.test(said);
    const exportFormat: 'pdf' | 'excel' = wantsExcel ? 'excel' : 'pdf';
    const label = contextAction.id === 'export'
      ? `Export the open screen as ${exportFormat === 'excel' ? 'Excel' : 'PDF'}`
      : 'Read the open document aloud';
    const spokenReply = contextAction.id === 'export'
      ? `Ready to export as ${exportFormat === 'excel' ? 'Excel' : 'PDF'}. Press confirm.`
      : 'Ready to read aloud. Press confirm to start.';
    return {
      ...base,
      status: 'ready',
      action: contextAction.id,
      intentId: contextAction.id,
      label,
      route: pathname,
      href: contextAction.id === 'export' ? `${pathname}?export=${exportFormat}` : pathname,
      exportFormat: contextAction.id === 'export' ? exportFormat : undefined,
      matchedKeyword: keyword,
      // Export only reads the screen and saves a file; it changes nothing.
      sensitive: false,
      message: spokenReply,
      spokenReply,
      suggestions: [],
    };
  }

  // 3. Multi-step: two openable screens joined by "and".
  const parts = said.split(/\b(?:and then|and|then|और|औਰ|ਅਤੇ|ਫਿਰ)\b/).map((part) => part.trim()).filter(Boolean);
  if (parts.length > 1) {
    const steps: VoiceStep[] = [];
    for (const part of parts) {
      const ranked = scoreIntents(part, lang);
      const top = ranked[0];
      if (!top || (ranked[1] && ranked[1].score === top.score)) {
        steps.length = 0;
        break;
      }
      const partParams = extractVoiceParams(part);
      steps.push({
        intentId: top.intent.id,
        label: top.intent.label,
        route: top.intent.route,
        href: buildHref(top.intent, { ...partParams }),
      });
    }
    if (steps.length > 1) {
      return {
        ...base,
        status: 'ready',
        action: 'multi',
        intentId: 'multi',
        label: steps.map((step) => step.label).join(' → '),
        route: steps[0].route,
        href: steps[0].href,
        steps,
        sensitive: steps.length > 1,
        message: `${steps.length} steps: ${steps.map((step) => step.label).join(', ')}.`,
        spokenReply: `${steps.length} steps prepared. Press confirm to continue.`,
        suggestions: [],
      };
    }
  }

  // 4. One screen.
  const ranked = scoreIntents(said, lang);
  if (ranked.length === 0) {
    return { ...base, status: 'unclear', message: 'No screen matched that phrase. Try a shorter command.' };
  }
  const [first, second] = ranked;
  if (second && second.score === first.score) {
    return {
      ...base,
      status: 'unclear',
      message: 'More than one screen matched. Say the screen name again, for example "open salary".',
      suggestions: [voiceExample(lang, first.intent.id), voiceExample(lang, second.intent.id)],
    };
  }

  const intent = first.intent;
  const refinedParams: VoiceParams = { ...params };
  if (intent.id === 'fees') {
    if (/pending|outstanding|बकाया|ਬਕਾਇਆ/.test(said)) refinedParams.status = 'pending';
    if (/collection|collected|वसूली|ਵਸੂਲੀ/.test(said)) refinedParams.view = 'collection';
  }
  if (intent.id === 'salary' && /draft|ड्राफ्ट|ਡਰਾਫਟ/.test(said)) refinedParams.view = 'draft';
  if (intent.id === 'attendance' && /absent|अनुपस्थित|ਗੈਰਹਾਜ਼ਰ/.test(said)) refinedParams.status = 'absent';
  if (intent.id === 'budgets' && /balance|remaining|शेष|ਬਕਾਇਆ/.test(said)) refinedParams.view = 'balance';
  if (intent.id === 'expenses' && /compare|comparison|तुलना|ਤੁਲਨਾ/.test(said)) refinedParams.view = 'compare';
  if (intent.id === 'timetable' && /substitution|substitute|स्थानापन्न|ਬਦਲੀ/.test(said)) refinedParams.view = 'substitution';

  const href = buildHref(intent, refinedParams);
  const detail = describedPage(refinedParams);
  const action: VoiceActionType = href === intent.route ? 'navigate' : 'filter';
  const message = detail ? `Open ${intent.label} with ${detail}. Press confirm.` : `Open ${intent.label}. Press confirm.`;

  return {
    ...base,
    status: 'ready',
    action,
    intentId: intent.id,
    label: intent.label,
    route: intent.route,
    href,
    params: refinedParams,
    matchedKeyword: first.keyword,
    sensitive: intent.sensitive,
    message,
    spokenReply: message.replace(' Press confirm.', ''),
    suggestions: [],
  };
}
