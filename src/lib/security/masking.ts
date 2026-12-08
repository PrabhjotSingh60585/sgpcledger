/**
 * Centralized PII & financial identifier masking utilities for general grids and global search.
 */

export function maskAccountNumber(rawValue?: string | null): string {
  const digits = String(rawValue || '').replace(/\s+/g, '');
  if (!digits) return '—';
  if (digits.length <= 4) return '••••';
  return `••••${digits.slice(-4)}`;
}

export function maskPhoneNumber(rawValue?: string | null): string {
  const digits = String(rawValue || '').replace(/\D+/g, '');
  if (!digits) return '—';
  if (digits.length <= 4) return '••••';
  return `••••••${digits.slice(-4)}`;
}

export function maskIdentifierMiddle(rawValue?: string | null, visibleSuffix: number = 4): string {
  const clean = String(rawValue || '').trim();
  if (!clean) return '—';
  if (clean.length <= visibleSuffix) return '••••';
  return `${clean.slice(0, 2)}••••${clean.slice(-visibleSuffix)}`;
}
