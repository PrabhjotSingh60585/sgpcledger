export function generateStudentAccessCode(branchId: string | undefined, admissionNo: string | undefined) {
  const branch = String(branchId || 'BRANCH').replace(/[^a-z0-9]/gi, '').slice(-6).toUpperCase() || 'BRANCH';
  const admission = String(admissionNo || 'STUDENT').replace(/[^a-z0-9]/gi, '').slice(-8).toUpperCase() || 'STUDENT';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(5);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index++) bytes[index] = Math.floor(Math.random() * 256);
  }
  const random = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
  return `STU-${branch}-${admission}-${random}`;
}
