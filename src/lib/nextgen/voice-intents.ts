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
  date?: string;
  year?: string;
  financialYear?: string;
  voucherType?: 'PAYMENT' | 'RECEIPT' | 'JOURNAL' | 'CONTRA';
  search?: string;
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
      en: ['fee', 'fees', 'fee hub', 'collection', 'pending fees', 'outstanding fees'],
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
    buildQuery: (params) => (params.view === 'draft' ? '?tab=drafts' : ''),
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
    buildQuery: (params) => (params.view === 'substitution' ? '?tab=substitution' : ''),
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
    id: 'employees',
    label: 'Staff directory',
    route: '/dashboard/staff',
    action: 'navigate',
    readOnly: true,
    sensitive: false,
    keywords: {
      en: ['staff directory', 'staff', 'employees'],
      hi: ['स्टाफ', 'कर्मचारी'],
      pa: ['ਸਟਾਫ', 'ਕਰਮਚਾਰੀ'],
    },
    buildQuery: (params) => (params.search ? `?tab=directory&search=${encodeURIComponent(params.search)}` : '?tab=directory'),
  },
  {
    id: 'market',
    label: 'Procurement Marketplace',
    route: '/dashboard/market',
    action: 'navigate',
    readOnly: true,
    sensitive: false,
    keywords: {
      en: ['quotation comparison', 'marketplace', 'rfq', 'quotations'],
      hi: ['कोटेशन', 'बाजार'],
      pa: ['ਕੋਟੇਸ਼ਨ', 'ਮਾਰਕੀਟ'],
    },
  },
  {
    id: 'contracts',
    label: 'Contract Management',
    route: '/dashboard/contracts',
    action: 'navigate',
    readOnly: true,
    sensitive: false,
    keywords: {
      en: ['contract', 'contracts', 'contract renewals'],
      hi: ['अनुबंध', 'कॉन्ट्रैक्ट'],
      pa: ['ਇਕਰਾਰਨਾਮੇ', 'ਕੰਟਰੈਕਟ'],
    },
  },
  {
    id: 'benchmark',
    label: 'Institutional Benchmarking',
    route: '/dashboard/reports/benchmark',
    action: 'navigate',
    readOnly: true,
    sensitive: false,
    keywords: {
      en: ['benchmark', 'benchmarking'],
      hi: ['बेंचमार्क', 'तुलना'],
      pa: ['ਬੈਂਚਮਾਰਕ', 'ਤੁਲਨਾ'],
    },
  },
  {
    id: 'knowledge',
    label: 'Digital Knowledge Centre',
    route: '/dashboard/knowledge',
    action: 'navigate',
    readOnly: true,
    sensitive: false,
    keywords: {
      en: ['knowledge centre', 'knowledge', 'policy library'],
      hi: ['ज्ञान केंद्र', 'नीति'],
      pa: ['ਗਿਆਨ ਕੇਂਦਰ', 'ਨੀਤੀ'],
    },
  },
  {
    id: 'communication',
    label: 'Communication Hub',
    route: '/dashboard/communication',
    action: 'navigate',
    readOnly: true,
    sensitive: false,
    keywords: {
      en: ['communication hub', 'circulars', 'notices'],
      hi: ['संचार', 'परिपत्र'],
      pa: ['ਸੰਚਾਰ', 'ਸਰਕੂਲਰ'],
    },
  },
  {
    id: 'infrastructure',
    label: 'Infrastructure & Maintenance',
    route: '/dashboard/infrastructure',
    action: 'navigate',
    readOnly: true,
    sensitive: false,
    keywords: {
      en: ['infrastructure', 'maintenance desk', 'repairs'],
      hi: ['बुनियादी ढांचा', 'मरम्मत'],
      pa: ['ਬੁਨਿਆਦੀ ਢਾਂਚਾ', 'ਮੁਰੰਮਤ'],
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
  previous?: VoiceParseResult | null;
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
  /** Only non-navigation actions may require an explicit second step. */
  requiresConfirmation: boolean;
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

  const voucherMatch = said.match(/(?:^|\s)(?:voucher|वाउचर|वाऊचर|ਵਾਊਚਰ|ਵਾਉਚਰ)\s*(?:number\s*|no\s*|ਨੰਬਰ\s*|नंबर\s*)?([a-z0-9][a-z0-9/-]*\d|\d)(?=\s|$)/);
  if (voucherMatch) params.voucherNumber = voucherMatch[1];

  for (const month of MONTHS) {
    if (month.words.some((word) => said.includes(word))) {
      params.month = month.id;
      break;
    }
  }

  if (TODAY_WORDS.some((word) => said.includes(word))) params.date = 'today';
  const iso = said.match(/\b(20\d{2}-\d{2}-\d{2})\b/)?.[1];
  if (iso && !Number.isNaN(Date.parse(iso)) && new Date(iso).toISOString().slice(0, 10) === iso) params.date = iso;
  const fy = said.match(/\b(20\d{2})\s*[-/]\s*(20\d{2}|\d{2})\b/);
  if (fy && Number(fy[1]) + 1 === Number(fy[2].length === 2 ? '20' + fy[2] : fy[2])) params.financialYear = `${fy[1]}-${Number(fy[1]) + 1}`;
  const year = said.match(/\b(20\d{2})\b/)?.[1];
  if (!params.financialYear && !iso && year) params.year = year;
  const type = /payment|भुगतान|ਭੁਗਤਾਨ/.test(said) ? 'PAYMENT' : /receipt|रसीद|ਰਸੀਦ/.test(said) ? 'RECEIPT' : /journal|जर्नल|ਜਰਨਲ/.test(said) ? 'JOURNAL' : /contra|कॉन्ट्रा|ਕਾਂਟਰਾ/.test(said) ? 'CONTRA' : undefined;
  if (type && /voucher|वाउचर|वाऊचर|ਵਾਊਚਰ|ਵਾਉਚਰ/.test(said)) params.voucherType = type;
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
    const best = [...new Set([...intent.keywords[language], ...intent.keywords.en, ...intent.keywords.hi, ...intent.keywords.pa])]
      .filter((keyword) => /^[a-z ]+$/.test(keyword) ? (' ' + said + ' ').includes(' ' + keyword + ' ') : said.includes(keyword))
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
    requiresConfirmation: false,
    sensitive: false,
    suggestions: VOICE_INTENTS.slice(0, 5).map((intent) => voiceExample(lang, intent.id)),
    spokenReply: '',
  };

  if (!said) {
    return { ...base, status: 'unclear', message: 'Say a screen name, for example "open fees".' };
  }

  const readingVoucher = /(?:voucher|वाउचर|वाऊचर|ਵਾਊਚਰ|ਵਾਉਚਰ)/.test(said) && /(?:^|\s)(?:open|show|find|view|display|खोलो|दिखाओ|ਖੋਲ੍ਹੋ|ਦਿਖਾਓ)(?:\s|$)/.test(said);
  const blocked = Object.values(BLOCKED_PHRASES).flat().find((phrase) => said.includes(phrase) && !(readingVoucher && ['payment', 'भुगतान', 'ਭੁਗਤਾਨ'].includes(phrase)));
  const mutating = /(?:^|\s)(?:create|edit|update|modify|save|submit|post|cancel|reverse|pay|collect|send|delete|approve|transfer|ਬਣਾਓ|ਪਾਓ|ਮਿਟਾਓ|करो|बनाओ|जमा)(?:\s|$)/.test(said) || /(?:^|\s)(?:don't|do not|never|not|ना|ਨਹੀਂ)(?:\s|$)/.test(said);
  if (blocked || mutating) {
    return {
      ...base,
      status: 'blocked',
      message: 'Voice can open a screen or filter a list. It cannot pay, approve, post or delete.',
    };
  }

  // Do not guess which of two destinations to open. Each utterance navigates once.
  if (/(?:\band then\b|\band\s+(?:open|show|find|view)\b|\bthen\s+(?:open|show|find|view)\b|ਅਤੇ\s+ਖੋਲ੍ਹੋ|और\s+खोलो)/.test(said)) return { ...base, status: 'unclear', message: 'Say one navigation command at a time.' };
  // Explicit filters and follow-ups are deterministic; no AI provider is required.
  const ready = (id: string, label: string, route: string, query: Record<string, string | undefined>, applied: VoiceParams = params): VoiceParseResult => {
    const entries = Object.entries(query).filter((entry): entry is [string, string] => !!entry[1]);
    const href = route + (entries.length ? '?' + new URLSearchParams(entries).toString() : '');
    return { ...base, status: 'ready', action: entries.length ? 'filter' : 'navigate', intentId: id, label, route, href,
      params: applied, message: 'Opening ' + label + '.', spokenReply: 'Opening ' + label + '.', suggestions: [] };
  };
  const previous = context?.previous;
  const followUp = /^(?:for |in |only |show |now |what about |ਦੀ |में )?(?:class|कक्षा|क्लास|ਕਲਾਸ|ਜਮਾਤ|today|आज|ਅੱਜ|january|february|march|april|may|june|july|august|september|october|november|december|financial year|fy|20\d{2})\b/i.test(said)
    && Object.keys(params).length > 0 && !scoreIntents(said, lang).length;
  const applied = followUp && previous?.status === 'ready' ? { ...previous.params, ...params } : params;
  const prior = followUp ? previous?.intentId : null;
  const dateParams = { date: applied.date, month: applied.month, year: applied.year, fy: applied.financialYear };
  const preview = /print preview|preview|प्रिंट प्रीव्यू|ਪ੍ਰਿੰਟ ਪ੍ਰੀਵਿਊ/.test(said);
  if (/cash book|कैश बुक|ਕੈਸ਼ ਬੁੱਕ|ਨਕਦ ਬਹੀ|day book|डे बुक|ਡੇ ਬੁੱਕ|ਰੋਜ਼ਨਾਮਚਾ/.test(said) || prior === 'day-book' || prior === 'cash-book') {
    const cash = /cash book|कैश बुक|ਕੈਸ਼ ਬੁੱਕ|ਨਕਦ ਬਹੀ/.test(said) || prior === 'cash-book';
    if (preview) return ready(cash ? 'cash-book-preview' : 'day-book-preview', cash ? 'Cash Book preview' : 'Day Book preview', '/dashboard/reports', { reportId: cash ? 'accounting_cash_book' : 'accounting_day_book', mode: 'preview', fy: applied.financialYear }, applied);
    return ready(cash ? 'cash-book' : 'day-book', cash ? 'Cash Book' : 'Day Book', '/dashboard/accounts/day-book', { ...dateParams, register: cash ? 'CASH' : undefined }, applied);
  }
  if (/voucher|वाउचर|वाऊचर|ਵਾਊਚਰ|ਵਾਉਚਰ/.test(said) || prior === 'vouchers') {
    return ready('vouchers', 'Voucher register', '/dashboard/accounts/day-book', { voucher: applied.voucherNumber, type: applied.voucherType, ...dateParams }, applied);
  }
  if ((/fees?|फीस|शुल्क|ਫੀਸ|ਫ਼ੀਸ/.test(said) && /outstanding|pending|balance|dues|बकाया|ਬਕਾਇਆ/.test(said)) || prior === 'fee-outstanding') {
    const student = said.match(/(?:fees?|balance|dues)\s+(?:for|of)\s+(?:student\s+)?(.+)$/)?.[1];
    const search = student && !/^(?:class|कक्षा|ਕਲਾਸ|ਜਮਾਤ)\s/.test(student) ? student : applied.search;
    return ready('fee-outstanding', 'Outstanding fees', '/dashboard/fee-management', { tab: 'reports', report: 'paid-unpaid', class: applied.classNumber?.toString(), search, fy: applied.financialYear }, { ...applied, search });
  }
  if ((/fees?|फीस|ਸ਼ुल्क|ਫੀਸ|ਫ਼ੀਸ/.test(said) && /collection|collected|वसूली|ਵਸੂਲੀ/.test(said)) || prior === 'fee-collection') {
    return ready('fee-collection', 'Fee collection report', '/dashboard/fee-management', { tab: 'reports', report: 'daily-collection', ...dateParams }, applied);
  }
  if ((/salary|payroll|वेतन|सैलरी|तनख्वाह|ਤਨਖਾਹ|ਤਨਖ਼ਾਹ|ਸੈਲਰੀ/.test(said) && (applied.month || applied.year || applied.financialYear)) || prior === 'salary-records') {
    return ready('salary-records', 'Salary records', '/dashboard/salary', { tab: 'review', ...dateParams }, applied);
  }
  if ((/attendance|हाजिरी|उपस्थिति|ਹਾਜ਼ਰੀ|ਹਾਜਰੀ/.test(said) && (applied.date || applied.month || applied.year || applied.financialYear)) || prior === 'attendance-records') {
    return ready('attendance-records', 'Attendance report', '/dashboard/attendance', dateParams, applied);
  }
  const named = said.match(/^(?:open|show|find|view|display)\s+(?:the\s+)?(student|employee|staff member|teacher)(?:\s+(?:record|details|profile))?(?:\s+(?:of|named))?\s+(.+)$/i)
    || said.match(/^(?:विद्यार्थी|छात्र|कर्मचारी|ਵਿਦਿਆਰਥੀ|ਕਰਮਚਾਰੀ)\s+(.+?)\s+(?:दिखाओ|खोलो|ਦਿਖਾਓ|ਖੋਲ੍ਹੋ)$/);
  if (named) {
    const staff = /employee|staff|teacher|कर्मचारी|ਕਰਮਚਾਰੀ/.test(said);
    const search = (named[2] || named[1]).replace(/\s+(?:record|details|profile)$/, '').trim();
    if (search && !/^(?:records?|details|profiles?|management|directory|data)$/.test(search)) {
      return ready(staff ? 'employees' : 'students', staff ? 'Staff directory' : 'Student records', staff ? '/dashboard/staff' : '/dashboard/student-management', { tab: staff ? 'directory' : undefined, search }, { ...params, search });
    }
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
      requiresConfirmation: true,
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
      : 'Ready to read aloud. ';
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
      requiresConfirmation: contextAction.id === 'export',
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
        sensitive: false,
        requiresConfirmation: true,
        message: `${steps.length} steps: ${steps.map((step) => step.label).join(', ')}.`,
        spokenReply: `${steps.length} steps prepared. `,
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
  const message = detail ? `Opening ${intent.label} with ${detail}.` : `Opening ${intent.label}.`;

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
