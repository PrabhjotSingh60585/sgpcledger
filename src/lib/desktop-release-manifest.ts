/**
 * SGPC Ledger Desktop 3.2 — Controlled Release & What's New Manifest
 *
 * Central release registry shared across the Desktop Portal Launcher,
 * What's New Centre, About Dialog, and OTA update verification.
 * Every release item explicitly declares its scope (Desktop, Web, or
 * specific portals) and never advertises unimplemented capabilities.
 */

export type ReleaseScopeTag =
  | 'Desktop'
  | 'Web'
  | 'Institutional'
  | 'Auditor'
  | 'Principal'
  | 'Head Office'
  | 'Secretary Education'
  | 'Assistant Director'
  | 'Staff'
  | 'Student'
  | 'Developer';

export type ReleaseEntryCategory =
  | 'Feature'
  | 'Desktop Improvement'
  | 'Portal Improvement'
  | 'Bug Fix'
  | 'Security';

export interface ReleaseChangeItem {
  id: string;
  category: ReleaseEntryCategory;
  title: string;
  punjabiTitle?: string;
  description: string;
  scopes: ReleaseScopeTag[];
  shortcutHint?: string;
  actionHref?: string;
}

export interface ReleaseVersionRecord {
  version: string;
  buildNumber: string;
  releaseName: string;
  punjabiTitle: string;
  releaseDate: string;
  commitRef: string;
  channel: 'desktop-stable' | 'ota-live';
  summary: string;
  highlights: ReleaseChangeItem[];
  walkthroughs: Array<{
    title: string;
    steps: string[];
  }>;
  shortcutTips: Array<{
    keys: string;
    description: string;
  }>;
}

export const RELEASE_CLOSING_QUOTE = 'Less Manual Work. Greater Productivity. Smarter Institutional Management.';

export const CURRENT_APP_VERSION = '4.0.2';
export const CURRENT_BUILD_NUMBER = '2026.11.29-D42';
export const DEVELOPER_CREDIT = 'Developed by Prabhjot Singh';
export const PRODUCT_TITLE = 'SGPC Ledger';
export const PRODUCT_SUBTITLE = 'Institutional Resource Planning';
export const PRODUCT_EDITION = 'Professional Desktop Edition';
export const PUBLIC_WEBSITE_URL = 'https://sgpcledger.org';
export const VERIFIED_COPYRIGHT = '© 2025–2026 Prabhjot Singh · Prepared for SGPC Institutional Evaluation';

export const RELEASE_MANIFEST: ReleaseVersionRecord[] = [
  {
    version: CURRENT_APP_VERSION,
    buildNumber: CURRENT_BUILD_NUMBER,
    releaseName: 'SGPC Ledger Desktop 4.0.2 — Major Update',
    punjabiTitle: 'ਐਸ.ਜੀ.ਪੀ.ਸੀ. ਲੈਜਰ 4.0 — ਕਾਰਜ-ਖੇਤਰ, ਸ਼ਾਰਟਕੱਟ ਅਤੇ ਸ਼ਾਖਾ ਡੈਸ਼ਬੋਰਡ',
    releaseDate: '2026-11-29',
    commitRef: 'desktop-4.0.2',
    channel: 'desktop-stable',
    summary: 'Accountants can now push and pull Tally data directly in Desktop Mode, saving hours of daily work. The Examination Centre has also been updated to enable the creation of question papers for any subject, with a range of new features. The release also introduces a modern desktop workspace, keyboard navigation, interactive branch dashboard and integrated file handling.',
    highlights: [
      {
        "id": "d42-tally",
        "category": "Feature",
        "title": "Direct Tally Push & Pull",
        "description": "Accountants can pull Tally masters and transactions and push authorized vouchers directly in Desktop Mode, with company checks and read-back verification to reduce manual work.",
        "scopes": [
          "Desktop",
          "Institutional",
          "Auditor"
        ]
      },
      {
        "id": "d42-exam",
        "category": "Feature",
        "title": "Examination Centre 4.0",
        "description": "Create question papers for any configured subject with paper blueprints, question management and quality checks.",
        "scopes": [
          "Desktop",
          "Web",
          "Institutional",
          "Principal",
          "Staff"
        ]
      },
      {
        "id": "d42-workspace",
        "category": "Desktop Improvement",
        "title": "Modern Desktop Workspace",
        "description": "Full-width desktop interface with a unified command header and fullscreen launcher, sign-in and workspace.",
        "scopes": [
          "Desktop"
        ]
      },
      {
        "id": "d42-desktop-entry",
        "category": "Desktop Improvement",
        "title": "Dedicated Portal Launcher",
        "description": "Choose from six desktop portals; Staff sign-in is available using key 4.",
        "scopes": [
          "Desktop"
        ]
      },
      {
        "id": "d42-explorer",
        "category": "Feature",
        "title": "SGPC Explorer 4.0",
        "description": "Discover registered modules, functions, inventory and transport registers, and reports in one place.",
        "scopes": [
          "Desktop"
        ]
      },
      {
        "id": "d42-slides",
        "category": "Feature",
        "title": "Smart Keyboard Navigation",
        "description": "Open Gateway and enter the code for an authorized slide, function, register or report.",
        "shortcutHint": "Ctrl+K → code → Enter",
        "scopes": [
          "Desktop",
          "Web"
        ]
      },
      {
        "id": "d42-branch",
        "category": "Portal Improvement",
        "title": "Interactive Institutional Dashboard",
        "description": "Use period filters, branch record cards, purchase-status charts, interactive trends and approved-expense comparisons.",
        "scopes": [
          "Desktop",
          "Web",
          "Institutional"
        ],
        "actionHref": "/dashboard"
      },
      {
        "id": "d42-preview",
        "category": "Desktop Improvement",
        "title": "Full-Screen File Preview",
        "description": "Preview PDF, image, spreadsheet and text files; minimize and restore the viewer.",
        "shortcutHint": "Ctrl+O",
        "scopes": [
          "Desktop"
        ]
      },
      {
        "id": "d42-print",
        "category": "Desktop Improvement",
        "title": "Direct Printing & Smart Downloads",
        "description": "Print supported active files to the default Windows printer and save downloads without overwriting files with the same name.",
        "shortcutHint": "Ctrl+Shift+P",
        "scopes": [
          "Desktop"
        ]
      },
      {
        "id": "d42-ota",
        "category": "Desktop Improvement",
        "title": "Integrated OTA Updates",
        "description": "Receive release information and download verified desktop updater packages through the integrated OTA system.",
        "scopes": [
          "Desktop"
        ]
      }
    ],
    walkthroughs: [{
      title: 'Go directly to a slide',
      steps: ['Press Ctrl+K from the dashboard.', 'Enter EX for Examinations or search by slide name.', 'Press Enter to open the result.'],
    }],
    shortcutTips: [
      { keys: 'Ctrl+K → code → Enter', description: 'Open an authorized slide, register or report.' },
      { keys: '4', description: 'Open Staff sign-in from the desktop launcher.' },
      { keys: 'Ctrl+O', description: 'Open desktop File Preview.' },
      { keys: 'Ctrl+Shift+P', description: 'Print directly to the default Windows printer.' },
    ],
  },
  {
    version: '3.2.0',
    buildNumber: '2026.11.28-D32',
    releaseName: 'SGPC Ledger Desktop 3.2 — Professional Desktop ERP Transformation',
    punjabiTitle: 'ਐਸ.ਜੀ.ਪੀ.ਸੀ. ਲੈਜਰ ਡੈਸਕਟਾਪ 3.2 — ਸੰਪੂਰਨ ਪੇਸ਼ੇਵਰ ਅਪਡੇਟ',
    releaseDate: '2026-11-28',
    commitRef: 'desktop-3.2',
    channel: 'desktop-stable',
    summary:
      'Introduces original Concept C navy-and-gold digital ledger branding, a 6-scene real-initialization startup animation, exclusive 9-portal Desktop Launcher, animated Alt KeyGuide, full F1-F12 contextual action engine, SGPC Gateway 3.0, and native Tally Live Sync 4.0.',
    highlights: [
      {
        id: 'd32-logo',
        category: 'Desktop Improvement',
        title: 'Concept C Digital Accounting Ledger Branding & Multi-DPI Icons',
        punjabiTitle: 'ਨਵਾਂ ਨੇਵੀ-ਅਤੇ-ਗੋਲਡ ਡਿਜੀਟਲ ਲੈਜਰ ਲੋਗੋ',
        description:
          'Original SVG, multi-resolution Windows ICO (16px-256px), monochrome system tray icon, updated NSIS installer/uninstaller icons, and consistent developer credit without unverified organizational tags.',
        scopes: ['Desktop'],
      },
      {
        id: 'd32-splash-launcher',
        category: 'Feature',
        title: '6-Scene Cinematic Startup & Desktop-Exclusive Portal Launcher',
        punjabiTitle: '6-ਪੜਾਅ ਸਟਾਰਟਅੱਪ ਅਤੇ 9 ਪੋਰਟਲ ਲਾਂਚਰ',
        description:
          'Replaces public marketing homepage on desktop startup with real initialization checks, reduced-motion/fast startup options, all 9 verified portals, and animated external sgpcledger.org card.',
        scopes: ['Desktop', 'Institutional', 'Auditor', 'Principal', 'Head Office', 'Secretary Education', 'Assistant Director', 'Staff', 'Student', 'Developer'],
        actionHref: '/desktop-launcher',
      },
      {
        id: 'd32-keyguide-engine',
        category: 'Bug Fix',
        title: 'Centralized Command Engine, Animated Alt KeyGuide & Full F1-F12 Dispatch',
        punjabiTitle: 'Alt ਕੀ-ਗਾਈਡ ਅਤੇ ਸੰਪੂਰਨ F1-F12 ਕੀਬੋਰਡ ਇੰਜਣ',
        description:
          'Repairs Desktop 3.1 custom-event disconnects and duplicate command destinations; connects F1-F12, Ctrl+S/N/F/G/P/E, Tab pinning, split-screen, and sequential Alt->F->D KeyGuide chords with AltGr & Punjabi typing safety.',
        scopes: ['Desktop', 'Institutional', 'Auditor', 'Principal', 'Head Office', 'Secretary Education', 'Assistant Director', 'Staff', 'Developer'],
        shortcutHint: 'Alt · Ctrl+K · F1–F12',
      },
      {
        id: 'd32-gateway-3',
        category: 'Feature',
        title: 'SGPC Gateway 3.0 Bilingual Command & Record Centre',
        description:
          'Search commands in English or Gurmukhi Punjabi, 18 Inventory registers, 13 Transport registers, Central Reports, recent/pinned commands, and authorized branch records.',
        scopes: ['Desktop', 'Institutional', 'Auditor', 'Principal', 'Head Office', 'Secretary Education', 'Assistant Director', 'Staff', 'Developer'],
        shortcutHint: 'Ctrl+K',
      },
      {
        id: 'd32-tally-sync-4',
        category: 'Feature',
        title: 'Native Tally Live Sync 4.0 (127.0.0.1:9000) & Cloud Sync Centre',
        punjabiTitle: 'ਟੈਲੀ ਲਾਈਵ ਸਿੰਕ 4.0 ਅਤੇ ਕਲਾਊਡ ਸਿੰਕ ਕੇਂਦਰ',
        description:
          'Local HTTP/XML integration via Electron main process with company identity verification, master-first import order, read-only test mode, idempotent voucher push with timeout read-back check, and verified Firebase/Internet indicators.',
        scopes: ['Desktop', 'Institutional', 'Auditor', 'Secretary Education'],
        shortcutHint: 'Alt → I → S',
        actionHref: '/dashboard/accounts/tally-integration?tab=live-sync',
      },
      {
        id: 'd32-security',
        category: 'Security',
        title: 'Hardened Desktop Security, App Lock & Server-Side Authorization',
        description:
          'Ctrl+Shift+L instant desktop lock preserving unsaved drafts, strict HTTPS URL allowlist for external browser links, and full retention of Firebase Auth, 2FA, branch isolation, and Rs 5,000 Secretary Education sanction rules.',
        scopes: ['Desktop', 'Web', 'Institutional', 'Auditor', 'Principal', 'Head Office', 'Secretary Education', 'Assistant Director', 'Staff', 'Student', 'Developer'],
        shortcutHint: 'Ctrl+Shift+L',
      },
    ],
    walkthroughs: [
      {
        title: 'Navigate Entire ERP Without Mouse Using SGPC KeyGuide',
        steps: [
          'Press and release Alt anywhere inside Desktop ERP to reveal golden shortcut badges.',
          'Press a category key (e.g. F for Finance, Y for Salary, N for Inventory, T for Transport, I for Tally Integration).',
          'Press the target module or register key (e.g. D for Day Book, R for Inventory Registers, S for Tally Live Sync).',
          'Press Esc to step back or Alt again to dismiss KeyGuide.',
        ],
      },
      {
        title: 'Connect & Reconcile Local TallyPrime on Port 9000',
        steps: [
          'Open TallyPrime and enable F1: Help -> Settings -> Connectivity (Port 9000).',
          'Press Ctrl+K and open Tally Live Sync (TS) or press Alt -> I -> S.',
          'Run Read-Only Detection first to verify company name/GUID and import Masters before Transactions.',
          'Review historical ledger mappings and clear conflicts before enabling authorized voucher push.',
        ],
      },
    ],
    shortcutTips: [
      { keys: 'Alt (tap)', description: 'Toggle animated SGPC KeyGuide hints' },
      { keys: 'Ctrl + K', description: 'Open SGPC Gateway 3.0 command & record search' },
      { keys: 'F1 – F12', description: 'Contextual module actions (Help, Edit, Period, New, Refresh, Verify, Reports)' },
      { keys: 'Ctrl + Shift + L', description: 'Lock Desktop Application immediately' },
      { keys: 'Ctrl + Shift + D', description: 'Open Desktop Diagnostics & Cloud Sync Centre' },
      { keys: 'Ctrl + F1', description: 'Toggle Distraction-Free Accounting Focus Mode' },
    ],
  },
  {
    version: '3.1.0',
    buildNumber: '2026.11.27-D31',
    releaseName: 'Inventory 3.0 (18 Registers), Transport 3.0 (13 Registers) & Desktop 3.1',
    punjabiTitle: 'ਭੰਡਾਰ 3.0, ਆਵਾਜਾਈ 3.0 ਅਤੇ ਡੈਸਕਟਾਪ 3.1',
    releaseDate: '2026-11-27',
    commitRef: '98cc7847',
    channel: 'desktop-stable',
    summary:
      'Added 18 statutory Inventory registers, 13 Transport registers with Digital Vehicle Logbook, Budget Period Lock controls, and upper/lower desktop navigation shell.',
    highlights: [
      {
        id: 'd31-inv-trans',
        category: 'Feature',
        title: 'Inventory 3.0 (18 Registers) & Transport 3.0 (13 Registers)',
        description:
          'Complete statutory registers, depreciation schedules, reorder calculators, blind stock count, and monthly vehicle logbook closings.',
        scopes: ['Desktop', 'Web', 'Institutional', 'Auditor', 'Principal'],
        actionHref: '/dashboard/inventory?tab=digital-registers',
      },
      {
        id: 'd31-budget-lock',
        category: 'Portal Improvement',
        title: 'Budget Data Sheet Priority & Auditor Year/Month Lock',
        description:
          'Prioritized Budget Data Sheet entry and added server-enforced financial year and month period locks.',
        scopes: ['Web', 'Desktop', 'Institutional', 'Auditor', 'Secretary Education'],
        actionHref: '/dashboard/budgets',
      },
    ],
    walkthroughs: [],
    shortcutTips: [],
  },
  {
    version: '3.0.0',
    buildNumber: '2026.11.26-V30',
    releaseName: 'Budget Management 3.0, Grant Management 3.0 & Accounts UI',
    punjabiTitle: 'ਬਜਟ ਪ੍ਰਬੰਧਨ 3.0, ਗ੍ਰਾਂਟ ਪ੍ਰਬੰਧਨ 3.0 ਅਤੇ ਖਾਤਾ ਪ੍ਰਣਾਲੀ',
    releaseDate: '2026-11-26',
    commitRef: 'a921a948',
    channel: 'desktop-stable',
    summary:
      'Delivered the 7-tab Institutional Budget Control Centre with authoritative PDF preview, Grant Management 3.0 with bank verification & QR Utilisation Certificates, and 33 new reports.',
    highlights: [
      {
        id: 'v30-budget-grant',
        category: 'Feature',
        title: 'Budget 3.0, Grant 3.0 & 33 Official Reports',
        description:
          'Transaction-ID deduplicated grant balance engine, demand calculation engine, live PDF budget proforma preview, and central oversight integration.',
        scopes: ['Web', 'Desktop', 'Institutional', 'Auditor', 'Principal', 'Secretary Education'],
        actionHref: '/dashboard/grant',
      },
    ],
    walkthroughs: [],
    shortcutTips: [],
  },
  {
    version: '2.7.0',
    buildNumber: '2026.11.22-V27',
    releaseName: 'Fee Reconciliation Reports, Campus Services & Admin Branch Sync',
    punjabiTitle: 'ਫ਼ੀਸ ਮਿਲਾਨ ਰਿਪੋਰਟਾਂ ਅਤੇ ਐਡਮਿਨ ਸਿੰਕ 2.7',
    releaseDate: '2026-11-22',
    commitRef: '5ff9f532',
    channel: 'ota-live',
    summary:
      'Added 9 Fee Reconciliation reports with cancelled photo proof, Campus Services tab consolidation, and repaired branch approval synchronization.',
    highlights: [
      {
        id: 'v27-fee',
        category: 'Feature',
        title: '9 Fee Reconciliation Reports & Campus Services',
        description:
          'Separated Fee Reports and Reconciliation Registers, and unified Campus & Student Services inside Academic Management.',
        scopes: ['Web', 'Desktop', 'Institutional', 'Auditor', 'Principal', 'Staff'],
        actionHref: '/dashboard/fee-management?tab=reports',
      },
    ],
    walkthroughs: [],
    shortcutTips: [],
  },
];

export function getLatestRelease(): ReleaseVersionRecord {
  return RELEASE_MANIFEST[0];
}

export function getReleaseByVersion(version: string): ReleaseVersionRecord | undefined {
  const clean = version.replace(/^v/i, '').trim();
  return RELEASE_MANIFEST.find((r) => r.version === clean);
}

export function filterReleasesForScope(scope: ReleaseScopeTag | 'All'): ReleaseVersionRecord[] {
  if (scope === 'All') return RELEASE_MANIFEST;
  return RELEASE_MANIFEST.map((rel) => ({
    ...rel,
    highlights: rel.highlights.filter((item) => item.scopes.includes(scope)),
  })).filter((rel) => rel.highlights.length > 0);
}

/** Shared release copy for OTA metadata generation and API fallbacks. */
export function getReleaseCopy(version = CURRENT_APP_VERSION) {
  const release = getReleaseByVersion(version);
  if (!release) throw new Error(`Missing release notes for ${version}`);
  return {
    releaseName: release.releaseName,
    summary: release.summary,
    closingQuote: RELEASE_CLOSING_QUOTE,
    features: release.highlights.map(item => `${item.title} — ${item.description}`),
  };
}
