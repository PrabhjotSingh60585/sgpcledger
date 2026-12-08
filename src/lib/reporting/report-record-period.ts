import { safeParseDate } from '@/lib/safe-date';

const institutionDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function formatInstitutionDate(date = new Date()): string {
  return institutionDateFormatter.format(date);
}

function validIsoDate(iso: string): string | null {
  const time = Date.parse(iso);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === iso ? iso : null;
}

export function parseReportRecordDate(value: unknown): string | null {
  if (typeof value !== 'string') {
    const date = safeParseDate(value);
    return date ? formatInstitutionDate(date) : null;
  }
  const text = value.trim();
  const iso = /^(\d{4}-\d{2}-\d{2})(?:$|T| )/.exec(text);
  if (iso && validIsoDate(iso[1])) {
    if (text.length === 10) return iso[1];
    const timestamp = Date.parse(text);
    if (!Number.isFinite(timestamp)) return null;
    return /(?:Z|[+-]\d{2}:?\d{2})$/i.test(text) ? formatInstitutionDate(new Date(timestamp)) : iso[1];
  }
  const regional = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
  return regional ? validIsoDate([regional[3], regional[2].padStart(2, '0'), regional[1].padStart(2, '0')].join('-')) : null;
}

export function getReportFinancialYearRange(value: string) {
  const match = /^(?:FY\s*)?(\d{4})\s*-\s*(\d{2}|\d{4})$/i.exec(value.trim());
  if (!match) return null;
  const start = Number(match[1]);
  const next = String(start + 1);
  if (match[2] !== next && match[2] !== next.slice(-2)) return null;
  return { from: match[1] + '-04-01', to: next + '-03-31' };
}
