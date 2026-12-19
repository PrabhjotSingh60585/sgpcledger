/**
 * Accounts that skip two-factor verification in the sign-in flow and in
 * server API checks. Keep this list in one place so the client session check
 * and every server route stay in sync.
 */
const TWO_FACTOR_EXEMPT_EMAILS = [
  'babaajapalsingh@gmail.com',
  'babaajapalsingh@gamil.com',
];

const TWO_FACTOR_EXEMPT_UIDS = ['YoRUUJ06Y8gtoi4HhnyLHUWjY7o2'];

export function isTwoFactorExempt(input: {
  uid?: string | null;
  email?: string | null;
}): boolean {
  const uid = String(input.uid || '').trim();
  if (uid && TWO_FACTOR_EXEMPT_UIDS.includes(uid)) return true;
  const email = String(input.email || '').trim().toLowerCase();
  return Boolean(email) && TWO_FACTOR_EXEMPT_EMAILS.includes(email);
}
