import type { VoiceParseResult } from './voice-intents';

interface Command { path: string; label: string; punjabiLabel?: string; module: string; code: string }
interface Report { id: string; title: string; punjabiTitle?: string; registryId?: string }
const normalize = (value: string) => value.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const commandName = (text: string) => normalize(text).replace(/^(?:please |open |show |go to |view |display |find |खोलो |दिखाओ |ਖੋਲ੍ਹੋ |ਦਿਖਾਓ )+/u, '').replace(/ (?:please|खोलो|दिखाओ|ਖੋਲ੍ਹੋ|ਦਿਖਾਓ)$/u, '').trim();
const url = (path: string) => new URL(path, 'https://ledger.invalid');
const readFilters = new Set(['class','report','reportId','mode','date','month','year','fy','voucher','type','register','search','status','view','compare']);
function covers(path: string, target: string): boolean {
  if (!path.startsWith('/dashboard') || !target.startsWith('/dashboard') || target.startsWith('//')) return false;
  const a = url(path), b = url(target);
  if (a.pathname !== b.pathname || a.origin !== b.origin) return false;
  for (const [key, value] of a.searchParams) if (b.searchParams.get(key) !== value) return false;
  for (const [key] of b.searchParams) if (!a.searchParams.has(key) && !readFilters.has(key)) return false;
  return !b.searchParams.has('mode') || b.searchParams.get('mode') === 'preview';
}
export function isVoiceTargetAuthorized(result: VoiceParseResult, commands: readonly Command[]): boolean {
  const targets = result.steps.length ? result.steps.map(step => step.href) : [result.href];
  if (result.intentId === 'cash-book-preview' || result.intentId === 'day-book-preview') {
    if (!commands.some(command => command.path === '/dashboard/accounts/day-book' || command.path === '/dashboard/accounts?tab=day_book')) return false;
  }
  return targets.every(target => !!target && commands.some(command => covers(command.path, target) ||
    // Directory is the existing Staff slide's read-only directory.
    (result.intentId === 'employees' && command.path === '/dashboard/staff' && covers('/dashboard/staff?tab=directory', target))));
}
export function resolveVoiceNavigation(local: VoiceParseResult, text: string, commands: readonly Command[], reports: readonly Report[]): VoiceParseResult {
  if (local.status === 'blocked') return local;
  const name = commandName(text);
  const exact = commands.filter(c => c.path.startsWith('/dashboard') && [c.label, c.punjabiLabel, c.code].some(v => v && normalize(v) === name));
  const reportName = name.replace(/^(?:print preview of|preview of|preview) /, '');
  const report = reports.filter(r => [r.title, r.punjabiTitle].some(v => v && normalize(v) === reportName));
  const make = (label: string, href: string, intentId: string): VoiceParseResult => ({
    ...local, status: 'ready', action: 'navigate', label, intentId, href, route: url(href).pathname, steps: [], requiresConfirmation: false,
    sensitive: false, message: 'Opening ' + label + '.', spokenReply: 'Opening ' + label + '.', suggestions: [],
  });
  if (exact.length === 1 && !['day-book','cash-book','vouchers','fee-outstanding','fee-collection','salary-records','attendance-records','cash-book-preview','day-book-preview'].includes(local.intentId || '')) return make(exact[0].label, exact[0].path, 'registry');
  if (report.length === 1 && report[0].registryId && (local.status === 'unclear' || local.intentId === 'reports' || /preview/.test(name))) {
    return make(report[0].title, '/dashboard/reports?' + new URLSearchParams({ reportId: report[0].registryId, mode: 'preview', ...(local.params.financialYear ? { fy: local.params.financialYear } : {}) }), 'report');
  }
  return local;
}
