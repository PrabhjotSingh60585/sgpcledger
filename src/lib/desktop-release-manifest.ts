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

export const CURRENT_APP_VERSION = '6.0.1';
export const CURRENT_BUILD_NUMBER = '2026.12.20-STABLE100';
export const DEVELOPER_CREDIT = 'Developed by Prabhjot Singh';
export const PRODUCT_TITLE = 'SGPC Ledger';
export const PRODUCT_SUBTITLE = 'Institutional Resource Planning';
export const PRODUCT_EDITION = '1.0 Professional Edition';
export const PUBLIC_WEBSITE_URL = 'https://sgpcledger.org';
export const VERIFIED_COPYRIGHT = '© 2025–2026 Prabhjot Singh · Prepared for SGPC Institutional Evaluation';

export const RELEASE_MANIFEST: ReleaseVersionRecord[] = [
  {
    version: CURRENT_APP_VERSION,
    buildNumber: CURRENT_BUILD_NUMBER,
    releaseName: 'SGPC Ledger 6.0.0 — Report Completeness, 3D Campus Atlas & Unified Desktop Suite',
    punjabiTitle: 'ਐਸ.ਜੀ.ਪੀ.ਸੀ. ਲੈਜਰ 6.0.0 — ਰਿਪੋਰਟ ਸੰਪੂਰਨਤਾ, 3D ਕੈਂਪਸ ਐਟਲਸ ਅਤੇ ਡੈਸਕਟਾਪ ਸੂਟ',
    releaseDate: '2026-12-07',
    commitRef: 'desktop-6.0.0',
    channel: 'desktop-stable',
    summary:
      'SGPC Ledger 6.0.0 unifies the web, desktop, and MSI installer release around v6.0.0 with complete 256-report registry & 1,245-field contract reconciliation, null-safe Excel/PDF report rendering, snapshot parity verification, 3D campus infrastructure map views, and the 2050 Institutional UI.',
    highlights: [
      {
        id: 'd60-reports',
        category: 'Feature',
        title: 'Report Completeness 6.0 & Null-Safe Excel/PDF Builders',
        description: 'Reconciles all 256 seed report IDs and 1,245 declared fields with deterministic snapshot parity and strict null-vs-zero numeric formatting.',
        scopes: ['Desktop', 'Web', 'Auditor', 'Principal'],
        actionHref: '/dashboard/reports',
      },
      {
        id: 'd60-infra-3d',
        category: 'Feature',
        title: '3D Campus Atlas & Infrastructure Master Plan 6.0',
        description: 'Interactive 3D campus map view, block-level asset readiness, and multi-campus infrastructure tracking.',
        scopes: ['Desktop', 'Web', 'Head Office', 'Principal'],
        actionHref: '/dashboard/infrastructure',
      },
      {
        id: 'd60-desktop-unified',
        category: 'Desktop Improvement',
        title: 'Unified 6.0.0 Web, Desktop & Windows MSI Release',
        description: 'Aligns package, Electron main build number, OTA version manifest, About dialog, Portal Launcher, and Windows MSI installer to v6.0.0.',
        scopes: ['Desktop', 'Web'],
        shortcutHint: 'Ctrl+Shift+U',
        actionHref: '/desktop-launcher',
      },
    ],
    walkthroughs: [
      {
        title: 'Operating SGPC Ledger 6.0.0',
        steps: [
          'Launch SGPC Ledger 6.0.0 to verify the unified v6.0.0 banner in the Portal Launcher, About dialog, and OTA manifest.',
          'Open Report Centre 6.0 to export null-safe Excel/PDF reports with verified column layout and snapshot parity.',
        ],
      },
    ],
    shortcutTips: [
      { keys: 'Ctrl+Shift+U', description: 'Check for SGPC Ledger Desktop Updates' },
      { keys: 'Ctrl+Shift+A', description: 'Open SGPC Copilot & Institutional OS Hub' },
      { keys: 'Ctrl+K', description: 'Global Gateway & Record Search' },
    ],
  },
  {
    version: '5.1.0',
    buildNumber: '2026.12.02-D510',
    releaseName: 'SGPC Ledger 5.1.0 — Intelligent Procurement, Finance Integrity & Launcher Upgrade',
    punjabiTitle: 'ਐਸ.ਜੀ.ਪੀ.ਸੀ. ਲੈਜਰ 5.1.0 — ਖਰੀਦ ਨਿਗਰਾਨੀ, ਵਿੱਤੀ ਸ਼ੁੱਧਤਾ ਅਤੇ ਡੈਸਕਟਾਪ ਲਾਂਚਰ',
    releaseDate: '2026-12-02',
    commitRef: 'desktop-5.1.0',
    channel: 'desktop-stable',
    summary:
      'SGPC Ledger 5.1.0 introduces the SGPC Market Intelligence Engine (SMIE), Purchase Price Firewall, 3-Way Match & Risk Scanner, 4-Event Integer Paise Finance Integrity, Report Linkage Governance, Exam & Automation Studio 5.1, and the redesigned Desktop 5.1 Launcher & Splash with live version & OTA update status.',
    highlights: [
      {
        id: 'd51-procurement',
        category: 'Feature',
        title: 'SGPC Market Intelligence Engine (SMIE) & Price Firewall',
        description: 'Automatic spec extraction, median market rate verification, >20% overpricing blocks, 3-way match, and split-PO risk detection.',
        scopes: ['Desktop', 'Web', 'Auditor', 'Principal'],
        actionHref: '/dashboard/bill-management',
      },
      {
        id: 'd51-finance',
        category: 'Feature',
        title: '4-Event Finance Integrity & Report Linkage Governance',
        description: 'Integer paise arithmetic, atomic budget commitments, idempotent canonical journals, and verified module-scoped report routes.',
        scopes: ['Desktop', 'Web', 'Auditor'],
        actionHref: '/dashboard/reports',
      },
      {
        id: 'd51-launcher',
        category: 'Desktop Improvement',
        title: 'Redesigned Desktop 5.1 Launcher & Splash Screen',
        description: 'Live version & build banner, release highlights, one-click OTA update check (Ctrl+Shift+U), and Desktop 5.1 splash.',
        scopes: ['Desktop'],
        shortcutHint: 'Ctrl+Shift+U',
        actionHref: '/desktop-launcher',
      },
    ],
    walkthroughs: [
      {
        title: 'Operating SGPC Ledger 5.1',
        steps: [
          'Launch SGPC Ledger to view the v5.1.0 splash and redesigned Portal Launcher with live update status.',
          'Open Bill Management → Market Intelligence to verify market rates and run the Purchase Price Firewall.',
        ],
      },
    ],
    shortcutTips: [
      { keys: 'Ctrl+Shift+U', description: 'Check for SGPC Ledger Desktop Updates' },
      { keys: 'Ctrl+Shift+A', description: 'Open SGPC Copilot & Institutional OS Hub' },
      { keys: 'Ctrl+K', description: 'Global Gateway & Record Search' },
    ],
  },
  {
    version: '5.0.0',
    buildNumber: '2026.12.01-D500',
    releaseName: 'SGPC Ledger Desktop 5.0.0 — Institutional Operating System',
    punjabiTitle: 'ਐਸ.ਜੀ.ਪੀ.ਸੀ. ਲੈਜਰ ਡੈਸਕਟਾਪ 5.0.0 — ਸੰਸਥਾਗਤ ਆਪਰੇਟਿੰਗ ਸਿਸਟਮ',
    releaseDate: '2026-12-01',
    commitRef: 'desktop-5.0.0',
    channel: 'desktop-stable',
    summary:
      'Desktop 5.0.0 transforms SGPC Ledger into a complete Institutional Operating System featuring Intelligent Workspace Profiles, Encrypted Local-First IndexedDB Vault, SGPC Copilot, Continuous Audit Intelligence, Accounting 5.0 (12 Connectors + 3-Way Recon + Audit Centre), Report Centre 5.0 (17 Tally Books/Statements + Direct Export), Examination Centre 5.0 (Textbook OCR + Live A4 Paper Studio), Device Control Centre, Workflow Automation Studio, and Disaster Recovery.',
    highlights: [
      {
        id: 'd50-os',
        category: 'Feature',
        title: 'SGPC Copilot, Workspace Manager & Encrypted Local Vault',
        description: '7 role workspaces, IndexedDB AES-GCM local storage (72h offline TTL), Task Inbox, Device Centre & Disaster Recovery.',
        scopes: ['Desktop'],
        shortcutHint: 'Ctrl+Shift+A',
        actionHref: '/dashboard/desktop-os',
      },
      {
        id: 'd50-acc-rep',
        category: 'Feature',
        title: 'Accounting 5.0 & Report Centre 5.0 (Tally-Style Books)',
        description: '12 ERP/Tally connectors, 3-way reconciliation, Audit Centre 5.0, 17 new Tally financial books/statements & direct PDF/Excel export.',
        scopes: ['Desktop', 'Web', 'Auditor', 'Principal'],
        actionHref: '/dashboard/reports',
      },
      {
        id: 'd50-exam5',
        category: 'Feature',
        title: 'Examination Centre 5.0 & Live A4 Paper Studio',
        description: 'Multi-page PDF + Tesseract OCR textbooks, AI question correction, identical A4 preview/PDF export & conduct custody.',
        scopes: ['Desktop', 'Web', 'Principal', 'Staff'],
        actionHref: '/dashboard/examinations',
      },
    ],
    walkthroughs: [
      {
        title: 'Operating SGPC Ledger Desktop 5.0',
        steps: [
          'Press Ctrl+Shift+A to open SGPC Copilot or click Copilot / Workspace in the Action Toolbar.',
          'Press Ctrl+Shift+W to switch between Accountant, Cashier, HR, Exam In-Charge, Principal, Auditor, and Executive workspaces.',
          'Press Ctrl+/ for KeyGuide 5.0 3-level shortcuts and conflict detection.',
        ],
      },
    ],
    shortcutTips: [
      { keys: 'Ctrl+Shift+A', description: 'Open SGPC Copilot & Institutional OS Hub' },
      { keys: 'Ctrl+Shift+W', description: 'Open Intelligent Workspace Manager' },
      { keys: 'Ctrl+Shift+B', description: 'Open Backup & Disaster Recovery' },
      { keys: 'Ctrl+Shift+R', description: 'Open Report Centre 5.0' },
    ],
  },
  {
    version: '4.1.0',
    buildNumber: CURRENT_BUILD_NUMBER,
    releaseName: 'SGPC Ledger Desktop 4.1.0 — Complete Desktop Transformation & Examination Centre 5.0',
    punjabiTitle: 'ਐਸ.ਜੀ.ਪੀ.ਸੀ. ਲੈਜਰ ਡੈਸਕਟਾਪ 4.1.0 — ਸੰਪੂਰਨ ਡੈਸਕਟਾਪ ਅਤੇ ਪ੍ਰੀਖਿਆ ਕੇਂਦਰ 5.0',
    releaseDate: '2026-12-01',
    commitRef: 'desktop-4.1.0',
    channel: 'desktop-stable',
    summary:
      'Desktop 4.1.0 introduces the Action Toolbar, side-by-side Split-Screen Workspaces, SGPC KeyGuide 4.1 (3-level shortcuts with custom bindings & conflict detection), Multi-Window/Multi-Monitor Electron IPC, Desktop Functionality Registry, and Examination Centre 5.0 with Textbook OCR/AI extraction and Live A4 Paper Studio.',
    highlights: [
      {
        id: 'd41-keyguide',
        category: 'Feature',
        title: 'SGPC KeyGuide 4.1 (3-Level Shortcuts & Conflict Editor)',
        description: 'Global, Module, and Contextual shortcuts with live search, custom key bindings, and conflict detection (Ctrl+/).',
        scopes: ['Desktop'],
        shortcutHint: 'Ctrl+/',
      },
      {
        id: 'd41-split',
        category: 'Desktop Improvement',
        title: 'Action Toolbar, Split-Screen Workspaces & Multi-Monitor Windows',
        description: 'Work on two ERP modules side-by-side in Split View or pop out any tab onto a secondary monitor.',
        scopes: ['Desktop'],
      },
      {
        id: 'd41-exam5',
        category: 'Feature',
        title: 'Examination Centre 5.0 & Live A4 Paper Studio',
        description: 'PDF/OCR Textbook Library, AI Question Extraction & Correction, 3-panel Live A4 Preview matching exported PDF, Blueprint validation, Synchronized Answer Keys, Moderation & Conduct.',
        scopes: ['Desktop', 'Web', 'Principal', 'Staff'],
        actionHref: '/dashboard/examinations',
      },
    ],
    walkthroughs: [
      {
        title: 'Using SGPC KeyGuide 4.1 & Split View',
        steps: [
          'Press Alt to open the quick KeyGuide overlay or Ctrl+/ to customize shortcuts and check conflicts.',
          'Click Split View in the Action Toolbar or right-click any workspace tab to open two modules side by side.',
        ],
      },
    ],
    shortcutTips: [
      { keys: 'Ctrl+/', description: 'Open SGPC KeyGuide 4.1 Shortcut Manager' },
      { keys: 'Ctrl+K', description: 'Global Gateway & Record Search' },
      { keys: 'Alt+1..9', description: 'Switch Examination Centre 5.0 Workspaces' },
    ],
  },
  {
    version: '4.0.4',
    buildNumber: CURRENT_BUILD_NUMBER,
    releaseName: 'SGPC Ledger Desktop 4.0.4 — Tally Import & Sync Slide',
    punjabiTitle: 'ਐਸ.ਜੀ.ਪੀ.ਸੀ. ਲੈਜਰ ਡੈਸਕਟਾਪ 4.0.4 — ਟੈਲੀ ਇੰਪੋਰਟ ਅਤੇ ਸਿੰਕ ਸਲਾਈਡ',
    releaseDate: '2026-11-29',
    commitRef: '37199c5d',
    channel: 'desktop-stable',
    summary: 'Dedicated Tally Import & Sync and Accounting Integration slides, updated desktop navigation and reports, universal authorised record search, and editable spreadsheet copies.',
    highlights: [
      { id: 'd44-tally-slide', category: 'Feature', title: 'Tally Import & Sync is its own slide', description: 'Tally imports, mapping, reconciliation and live sync have a dedicated slide and Gateway entry.', shortcutHint: 'Ctrl+K → TIS', scopes: ['Desktop', 'Web', 'Institutional'], actionHref: '/dashboard/tally-import-sync' },
      { id: 'd44-accounting-integration', category: 'Desktop Improvement', title: 'Accounting Integration is separate', description: 'Accounting Integration opens its own workspace, separate from the Tally workbench.', scopes: ['Desktop', 'Web'], actionHref: '/dashboard/accounting-integration' },
      { id: 'gateway-records', category: 'Feature', title: 'Universal Search', description: 'Search registered commands and authorised records by reference, value or date. Open matching records and indexed preview cells.', scopes: ['Desktop', 'Web'], shortcutHint: 'Ctrl+K' },
      { id: 'workbook-editor', category: 'Desktop Improvement', title: 'Spreadsheet workspace', description: 'Edit supported workbooks offline and export a separate XLSX or CSV copy. Connect Google Sheets with consent or open a copy in Microsoft Excel.', scopes: ['Desktop'], shortcutHint: 'Ctrl+O' },
      { id: 'dashboard-dates', category: 'Portal Improvement', title: 'Institutional analytics', description: 'Filter branch charts by date, open the source report and export metrics.', scopes: ['Desktop', 'Institutional', 'Auditor', 'Principal'] },
    ],
    walkthroughs: [
      { title: 'Open the Tally Import & Sync slide', steps: ['Press Ctrl+K to open Gateway.', 'Type TIS and press Enter.', 'Or use the Finance Management sidebar entry.'] },
      { title: 'Edit a workbook copy', steps: ['Open File Preview and select a workbook.', 'Choose Spreadsheet workspace.', 'Save the edited XLSX copy.'] },
    ],
    shortcutTips: [
      { keys: 'TIS', description: 'Open the Tally Import & Sync slide from Gateway.' },
      { keys: 'Ctrl+K', description: 'Search authorised records and commands.' },
    ],
  },
  {
    version: '4.0.3',
    buildNumber: '2026.11.29-D43',
    releaseName: 'SGPC Ledger Desktop 4.0.3 — Shortcuts, Help & Dashboard Insights',
    punjabiTitle: 'ਐਸ.ਜੀ.ਪੀ.ਸੀ. ਲੈਜਰ ਡੈਸਕਟਾਪ 4.0.3 — ਸ਼ਾਰਟਕੱਟ, ਸਹਾਇਤਾ ਅਤੇ ਡੈਸ਼ਬੋਰਡ ਜਾਣਕਾਰੀ',
    releaseDate: '2026-11-29',
    commitRef: 'a1b6dc6b',
    channel: 'desktop-stable',
    summary: 'Release 4.0.3 exposes the module shortcut strip, adds F1 Help, Ctrl+N New and Alt+E Edit header actions, dashboard pie charts and the administrator feature catalogue footer.',
    highlights: [
      {
        id: 'd43-header-actions',
        category: 'Desktop Improvement',
        title: 'Module shortcuts and Help / New / Edit header actions',
        description: 'The command header carries the registered module shortcuts together with F1 Help, Ctrl+N New and Alt+E Edit actions for the active slide.',
        shortcutHint: 'F1 · Ctrl+N · Alt+E',
        scopes: ['Desktop', 'Web'],
      },
      {
        id: 'd43-pie-charts',
        category: 'Portal Improvement',
        title: 'Dashboard financial pie charts',
        description: 'The dashboard overview now renders pie charts alongside the approved, spent and remaining financial cards.',
        scopes: ['Desktop', 'Web', 'Institutional'],
        actionHref: '/dashboard',
      },
      {
        id: 'd43-admin-catalogue',
        category: 'Feature',
        title: 'Administrator feature catalogue footer',
        description: 'Administrators see a dashboard footer catalogue listing every registered feature, slide code and shortcut.',
        scopes: ['Desktop', 'Web', 'Developer', 'Head Office'],
        actionHref: '/dashboard',
      },
    ],
    walkthroughs: [{
      title: 'Use the new header actions',
      steps: ['Press F1 anywhere to open the Help Desk.', 'Press Ctrl+N to start a new record on the current slide.', 'Press Alt+E to edit the record in focus.'],
    }],
    shortcutTips: [
      { keys: 'F1', description: 'Open the Help Desk and manual.' },
      { keys: 'Ctrl+N', description: 'Create a new record for the active module.' },
      { keys: 'Alt+E', description: 'Edit the record currently in focus.' },
    ],
  },
  {
    version: '4.0.2',
    buildNumber: '2026.11.29-D42',
    releaseName: 'SGPC Ledger 4.0 — Workspace, Shortcuts & Branch Dashboard',
    punjabiTitle: 'ਐਸ.ਜੀ.ਪੀ.ਸੀ. ਲੈਜਰ 4.0 — ਕਾਰਜ-ਖੇਤਰ, ਸ਼ਾਰਟਕੱਟ ਅਤੇ ਸ਼ਾਖਾ ਡੈਸ਼ਬੋਰਡ',
    releaseDate: '2026-11-29',
    commitRef: 'desktop-4.0.2',
    channel: 'desktop-stable',
    summary: 'Release 4.0.2 brings a single desktop launcher and command header, keyboard navigation across registered slides, a full-screen file viewer, and a redesigned branch dashboard.',
    highlights: [
      {
        id: 'd42-desktop-entry',
        category: 'Desktop Improvement',
        title: 'One desktop launcher and command header',
        description: 'Choose from six desktop portals. Principal is followed by Staff, which opens with key 4. Desktop commands are grouped in the workspace header.',
        scopes: ['Desktop'],
      },
      {
        id: 'd42-slides',
        category: 'Feature',
        title: 'Jump to an authorized slide by keyboard',
        description: 'Open Gateway and type the displayed code for a slide, registered function, inventory or transport register, or report.',
        shortcutHint: 'Ctrl+K → code → Enter',
        scopes: ['Desktop', 'Web'],
      },
      {
        id: 'd42-branch',
        category: 'Portal Improvement',
        title: 'Branch dashboard with interactive charts',
        description: 'Use period filters, branch record cards, a purchase-status donut, an interactive trend, and approved-expense comparisons.',
        scopes: ['Desktop', 'Web', 'Institutional'],
        actionHref: '/dashboard',
      },
      {
        id: 'd42-preview',
        category: 'Desktop Improvement',
        title: 'Full-screen File Preview',
        description: 'Preview PDF, image, spreadsheet and text files. Minimize and restore the viewer, or print the active file to the default Windows printer.',
        shortcutHint: 'Ctrl+O · Ctrl+Shift+P',
        scopes: ['Desktop'],
      },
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
