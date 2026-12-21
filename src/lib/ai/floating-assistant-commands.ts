/**
 * Allowlisted Command Registry & Validator for SGPC Ledger Floating AI Assistant 1.0.
 * Strictly read-only navigation & search — never executes DB writes, deletions, or approvals.
 */

export type AssistantIntent = 'OPEN_MODULE' | 'OPEN_FILTERED_VIEW' | 'SEARCH_RECORD';

export interface AssistantModuleDef {
  key: string;
  label: string;
  route: string;
  keywords: string[];
  adminOnly?: boolean;
  allowedPortals?: string[];
}

export interface ValidatedAssistantCommand {
  intent: AssistantIntent;
  module: string;
  label: string;
  route: string;
  filters?: Record<string, string>;
  query?: string;
}

const ADMIN_PORTALS = new Set(['admin', 'superadmin', 'super-admin', 'auditor', 'developer', 'head_office', 'secretary_education', 'assistant_director']);

export const ASSISTANT_MODULES: AssistantModuleDef[] = [
  { key: 'DASHBOARD', label: 'Command Centre', route: '/dashboard', keywords: ['dashboard', 'home', 'command centre', 'overview', 'ਹੋਮ'] },
  { key: 'FEE_MANAGEMENT', label: 'Fee Management', route: '/dashboard/fee-management', keywords: ['fee', 'fees', 'outstanding fee', 'tuition', 'receipt', 'ਫ਼ੀਸ', 'ਫੀਸ', 'फीस'] },
  { key: 'SALARY_APPROVAL', label: 'Salary Approval', route: '/dashboard/salary', keywords: ['salary', 'payroll', 'pay', 'salary approval', 'salary desk', 'ਤਨਖ਼ਾਹ', 'ਤਨਖਾਹ', 'वेतन'] },
  { key: 'BILL_APPROVAL', label: 'Bills & Purchase', route: '/dashboard/bill-management', keywords: ['bill', 'bills', 'purchase', 'invoice', 'po', 'ਬਿੱਲ', 'बिल'] },
  { key: 'ACCOUNTS', label: 'Financial Accounting Centre', route: '/dashboard/accounts', keywords: ['account', 'accounts', 'financial accounting', 'accounting integration', 'tally', 'coa', 'mapping', 'day book', 'cash book', 'ledger', 'voucher', 'balance sheet', 'reconciliation', 'period closing', 'ਟੈਲੀ', 'ਖਾਤਾ', 'वाउचर'] },
  { key: 'BUDGETS', label: 'Budget Management', route: '/dashboard/budgets', keywords: ['budget', 'budgets', 'allocation', 'ਬਜਟ', 'बजट'] },
  { key: 'ADVANCES', label: 'Advances & Recovery', route: '/dashboard/advances', keywords: ['advance', 'advances', 'recovery', 'loan', 'ਪੇਸ਼ਗੀ', 'अग्रिम'] },
  { key: 'GRANTS', label: 'Grant Control Centre', route: '/dashboard/grant', keywords: ['grant', 'grants', 'uc', 'ਗ੍ਰਾਂਟ'] },
  { key: 'INVENTORY', label: 'Inventory', route: '/dashboard/inventory', keywords: ['inventory', 'stock', 'store', 'asset', 'grn', 'grns', 'reorder', 'low stock', 'awaiting delivery', 'maintenance', 'warranty', 'amc', 'ਭੰਡਾਰ', 'स्टॉक'] },
  { key: 'TRANSPORT', label: 'Transport & Fleet', route: '/dashboard/fleet', keywords: ['transport', 'fleet', 'bus', 'vehicle', 'driver', 'fuel', 'ਆਵਾਜਾਈ', 'बस'] },
  { key: 'ATTENDANCE', label: 'Attendance & Biometric', route: '/dashboard/attendance', keywords: ['attendance', 'biometric', 'punch', 'present', 'absent', 'ਹਾਜ਼ਰੀ', 'हाजिरी'] },
  { key: 'TIMETABLE', label: 'Timetable Studio', route: '/dashboard/timetable', keywords: ['timetable', 'substitute', 'substitution', 'free period', 'workload', 'timetable conflict', 'ਸਮਾਂ ਸਾਰਣੀ'] },
  { key: 'LEAVES', label: 'Leave Management', route: '/dashboard/leaves', keywords: ['leave', 'leaves', 'cl', 'ml', 'lwp', 'ਛੁੱਟੀ', 'अवकाश'] },
  { key: 'STAFF', label: 'Staff & Establishment', route: '/dashboard/staff-documents', keywords: ['staff', 'employee', 'employees', 'hr', 'ਅਮਲਾ', 'कर्मचारी'] },
  { key: 'REPORTS', label: 'Report Centre', route: '/dashboard/reports', keywords: ['report', 'reports', 'analytics', 'ਰਿਪੋਰਟ', 'रिपोर्ट'] },
  { key: 'AI_CONNECT', label: 'AI Connect Centre', route: '/dashboard/ai-connect', keywords: ['ai connect', 'ai gateway', 'gateway', 'model'] },
  { key: 'AUDITOR', label: 'Auditor Control Centre', route: '/dashboard/auditor', keywords: ['audit', 'auditor', 'objection', 'ਆਡਿਟ'], adminOnly: true },
  { key: 'BENCHMARK', label: 'Institution Benchmarking', route: '/dashboard/reports/benchmark', keywords: ['benchmark', 'benchmarking', 'cohort', 'comparison'], adminOnly: true },
  { key: 'APPROVALS', label: 'Central Approvals', route: '/dashboard?tab=approvals', keywords: ['approval', 'approvals', 'pending approval', 'ਮਨਜ਼ੂਰੀ'], adminOnly: true },
  { key: 'SCHOOLS_DIRECTORY', label: 'Institution Directory', route: '/dashboard/schools-directory', keywords: ['directory', 'schools', 'institutions', 'branches'], adminOnly: true },
  { key: 'USERS', label: 'Users & Permissions', route: '/dashboard/user-management', keywords: ['user management', 'permissions', 'roles', '2fa'], adminOnly: true },
];

const SENSITIVE_WRITE_PATTERN =
  /\b(delete|drop|remove|erase|approve|reject|disburse|pay now|transfer money|unlock|override|modify database|update record|reset password)\b/i;

export function isSensitiveWriteRequest(input: string): boolean {
  return SENSITIVE_WRITE_PATTERN.test(String(input || ''));
}

export function isPortalAuthorizedForModule(mod: AssistantModuleDef, portal?: string | null): boolean {
  const norm = String(portal || '').toLowerCase().trim();
  if (mod.adminOnly && !ADMIN_PORTALS.has(norm)) return false;
  if (mod.allowedPortals && !mod.allowedPortals.includes(norm)) return false;
  return true;
}

export function validateAssistantCommand(
  raw: { intent?: string; module?: string; filters?: Record<string, unknown>; query?: string },
  portal?: string | null
): { ok: true; command: ValidatedAssistantCommand } | { ok: false; error: string } {
  const intent = String(raw?.intent || 'OPEN_MODULE').toUpperCase() as AssistantIntent;
  if (!['OPEN_MODULE', 'OPEN_FILTERED_VIEW', 'SEARCH_RECORD'].includes(intent)) {
    return { ok: false, error: `Unsupported command intent: ${intent}` };
  }
  const modKey = String(raw?.module || '').toUpperCase().trim();
  const def = ASSISTANT_MODULES.find((m) => m.key === modKey);
  if (!def) {
    return { ok: false, error: `Unknown or disallowed module: ${modKey}` };
  }
  if (!isPortalAuthorizedForModule(def, portal)) {
    return { ok: false, error: `Access denied: ${def.label} is restricted for your portal.` };
  }

  const safeFilters: Record<string, string> = {};
  if (raw?.filters && typeof raw.filters === 'object') {
    for (const [k, v] of Object.entries(raw.filters)) {
      if (/^[a-zA-Z0-9_-]{1,32}$/.test(k) && v !== undefined && v !== null) {
        const cleanVal = String(v).trim().slice(0, 80);
        if (cleanVal) safeFilters[k] = cleanVal;
      }
    }
  }
  const query = typeof raw?.query === 'string' ? raw.query.trim().slice(0, 80) : undefined;
  const [basePath, existingQuery] = def.route.split('?');
  const params = new URLSearchParams(existingQuery || '');
  for (const [k, v] of Object.entries(safeFilters)) {
    params.set(k, v);
  }
  if (query && !params.has('q')) params.set('q', query);
  const qs = params.toString();

  return {
    ok: true,
    command: {
      intent,
      module: def.key,
      label: def.label,
      route: qs ? `${basePath}?${qs}` : basePath,
      ...(Object.keys(safeFilters).length > 0 ? { filters: safeFilters } : {}),
      ...(query ? { query } : {}),
    },
  };
}

/** Deterministic offline/instant parser for English, Punjabi, and Hindi ERP requests. */
export function parseLocalAssistantIntent(
  text: string,
  portal?: string | null
): ValidatedAssistantCommand | null {
  const input = String(text || '').trim();
  if (!input || isSensitiveWriteRequest(input)) return null;
  const lower = input.toLowerCase();

  let matched: AssistantModuleDef | undefined;
  for (const mod of ASSISTANT_MODULES) {
    if (
      mod.keywords.some((kw) => {
        const k = kw.toLowerCase();
        if (/^[a-z0-9]{1,3}$/.test(k)) {
          return new RegExp(`\\b${k}\\b`, 'i').test(lower);
        }
        return lower.includes(k);
      })
    ) {
      matched = mod;
      break;
    }
  }
  if (!matched) return null;

  const filters: Record<string, string> = {};
  const monthMatch = lower.match(
    /\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/i
  );
  if (monthMatch) filters.month = monthMatch[1].charAt(0).toUpperCase() + monthMatch[1].slice(1);
  if (/\bpending\b/i.test(lower) && !(matched.key === 'INVENTORY' && /\bpending\s*grns?\b/i.test(lower))) {
    filters.status = 'pending';
  }
  if (/\boutstanding\b/i.test(lower) && matched.key === 'FEE_MANAGEMENT') filters.tab = 'outstanding';
  if (/\bday\s*book|cash\s*book|ledger\b/i.test(lower) && matched.key === 'ACCOUNTS') filters.section = 'ledgers';
  else if (/\btally|accounting\s*integration\b/i.test(lower) && matched.key === 'ACCOUNTS') filters.section = 'tally';
  else if (/\bcoa|chart\s*of\s*accounts|mapping\b/i.test(lower) && matched.key === 'ACCOUNTS') filters.section = 'coa';
  else if (/\breconciliation|brs\b/i.test(lower) && matched.key === 'ACCOUNTS') filters.section = 'reconciliation';
  else if (/\bperiod\s*closing|year\s*end\b/i.test(lower) && matched.key === 'ACCOUNTS') filters.section = 'periods';
  else if (/\bbalance\s*sheet|income\s*and\s*expenditure\b/i.test(lower) && matched.key === 'ACCOUNTS') filters.section = 'reports';

  const voucherMatch = lower.match(/\bvoucher\s*#?\s*([a-zA-Z0-9-]+)/i);
  const query = voucherMatch ? voucherMatch[1] : undefined;

  // Inventory AI Assistant quick filters
  if (matched.key === 'INVENTORY') {
    if (/\blow\s*stock|reorder\b/i.test(lower)) filters.tab = 'pending';
    else if (/\bpending\s*grn|awaiting\s*delivery\b/i.test(lower)) filters.tab = 'pending';
    else if (/\bunverified\s*asset|fixed\s*asset\b/i.test(lower)) filters.tab = 'fixed_assets';
    else if (/\bvaluation\b/i.test(lower)) filters.tab = 'valuation';
    else if (/\bslow[-\s]?moving|without\s*movement|dead\s*stock\b/i.test(lower)) filters.tab = 'reports';
    else if (/\bmaintenance|warranty|amc\b/i.test(lower)) filters.tab = 'maintenance';
  }

  // Timetable Studio 2.0 quick filters
  if (matched.key === 'TIMETABLE') {
    if (/\bsubstitut/i.test(lower)) filters.tab = 'substitution';
    else if (/\bconflict/i.test(lower)) filters.tab = 'conflicts';
    else if (/\bworkload/i.test(lower)) filters.tab = 'workload';
    else if (/\bfree\s*period/i.test(lower)) filters.tab = 'availability';
  }

  const validated = validateAssistantCommand(
    {
      intent: query ? 'SEARCH_RECORD' : Object.keys(filters).length > 0 ? 'OPEN_FILTERED_VIEW' : 'OPEN_MODULE',
      module: matched.key,
      filters,
      query,
    },
    portal
  );
  return validated.ok ? validated.command : null;
}

export function buildPortalQuickActions(
  portal?: string | null
): Array<{ label: string; prompt: string }> {
  const norm = String(portal || '').toLowerCase().trim();
  if (ADMIN_PORTALS.has(norm)) {
    return [
      { label: 'Pending Approvals', prompt: 'Open Central Approvals' },
      { label: 'Fee Outstanding', prompt: 'Show outstanding fees' },
      { label: 'Salary Approval', prompt: 'Open Salary Approval' },
      { label: 'Benchmarking', prompt: 'Open Institution Benchmarking' },
    ];
  }
  return [
    { label: 'Collect Fee', prompt: 'Open Fee Management' },
    { label: 'Day Book', prompt: 'Open Day Book' },
    { label: 'Attendance', prompt: "Show today's attendance" },
    { label: 'Inventory', prompt: 'Go to Inventory' },
  ];
}
