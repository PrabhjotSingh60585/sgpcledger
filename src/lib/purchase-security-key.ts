/**
 * SGPC Institutional Purchase Security Key & Anti-Tamper Verification Engine
 * ─────────────────────────────────────────────────────────────────────────────
 * Every Purchase Order generates a unique, immutable 8-digit security key.
 * Every physical document across all stages:
 *  1. Vendor Bill
 *  2. Store Keeper Goods Receipt Note (GRN)
 *  3. Supporting Documents & Quotations
 *  4. Consolidated Bill Form
 * MUST have this exact 8-digit security key written or stamped on it prior to upload.
 */

export function generate8DigitSecurityKey(): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const random = new Uint32Array(1);
    globalThis.crypto.getRandomValues(random);
    return String(10000000 + (random[0] % 90000000));
  }
  return String(Math.floor(10000000 + Math.random() * 90000000));
}

export function cleanSecurityKey(raw: string | undefined | null): string {
  if (!raw) return '';
  return String(raw).replace(/[^0-9]/g, '').trim();
}

export function isValid8DigitKey(key: string | undefined | null): boolean {
  const cleaned = cleanSecurityKey(key);
  return cleaned.length === 8 && /^\d{8}$/.test(cleaned);
}

export function formatSecurityKey(raw: string | undefined | null): string {
  const cleaned = cleanSecurityKey(raw);
  if (cleaned.length !== 8) return raw || 'UNASSIGNED';
  return `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`;
}

export interface SecurityKeyValidationResult {
  valid: boolean;
  cleanedKey: string;
  error?: string;
}

export function validateSecurityKeyMatch(
  enteredKey: string | undefined | null,
  expectedKey: string | undefined | null
): SecurityKeyValidationResult {
  const cleanedEntered = cleanSecurityKey(enteredKey);
  const cleanedExpected = cleanSecurityKey(expectedKey);

  if (!cleanedExpected || cleanedExpected.length !== 8) {
    return {
      valid: false,
      cleanedKey: cleanedEntered,
      error: 'The Purchase Order does not have a valid 8-digit security key assigned. Please contact the Internal Auditor.',
    };
  }

  if (!cleanedEntered) {
    return {
      valid: false,
      cleanedKey: '',
      error: `Please enter the 8-digit security key (${formatSecurityKey(cleanedExpected)}) written on the physical document.`,
    };
  }

  if (cleanedEntered.length !== 8) {
    return {
      valid: false,
      cleanedKey: cleanedEntered,
      error: `Security key must be exactly 8 digits. Entered: ${cleanedEntered.length} digits.`,
    };
  }

  if (cleanedEntered !== cleanedExpected) {
    return {
      valid: false,
      cleanedKey: cleanedEntered,
      error: `Security Key Mismatch! Expected key "${cleanedExpected}" written on the physical document, but entered "${cleanedEntered}". Every document must have the exact same 8-digit security key written on it to upload.`,
    };
  }

  return {
    valid: true,
    cleanedKey: cleanedEntered,
  };
}

