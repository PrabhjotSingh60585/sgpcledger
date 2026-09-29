/**
 * Dependency-free SMTP credential validation.
 *
 * Kept separate from `smtp.ts` so the rules can be unit tested without pulling
 * in nodemailer / Firebase, and reused by the Settings UI if needed.
 */

/**
 * Passwords that used to be hardcoded in the SMTP module (or are obvious
 * placeholders). Reporting them as a valid configuration turned every dispatch
 * into a doomed 535 authentication failure instead of a clear setup error.
 */
export const UNUSABLE_SMTP_PASSWORDS = new Set<string>([
  'iipllkgaqdvflnwu', // leaked fallback that previously lived in smtp.ts
  'yourapppassword',
  'your-app-password',
  'changeme',
  'password',
  'testpassword',
]);

/**
 * A credential pair is only usable when a real mailbox and a plausible Google
 * App Password were resolved. Guards against placeholders and masked values
 * ("••••••••") that the Settings UI may echo back.
 */
export function isUsableSmtpCredential(user?: string, pass?: string): boolean {
  const cleanUserValue = (user || '').trim();
  const cleanPassValue = (pass || '').replace(/[\s"'-]+/g, '');
  if (!cleanUserValue.includes('@') || cleanUserValue.length < 6) return false;
  if (cleanPassValue.length < 8) return false;
  if (/^[*x\u2022]+$/i.test(cleanPassValue)) return false;
  return !UNUSABLE_SMTP_PASSWORDS.has(cleanPassValue.toLowerCase());
}
