/** Normalize both scripts without stripping the vowel marks from Punjabi words. */
export function searchTokens(text: string): string[] {
  return text.normalize('NFKC').toLowerCase().replace(/(?<=\d),(?=\d)/g, '')
    .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

const aliases: Record<string, string> = {
  payroll: 'salary', ਤਨਖਾਹ: 'salary', ਤਨਖ਼ਾਹ: 'salary', salaries: 'salary',
  fees: 'fee', ਵਾਊਚਰ: 'voucher', vouchers: 'voucher', expenses: 'expense',
  ਪ੍ਰਵਾਨਗੀ: 'approval', approvals: 'approval', receipts: 'receipt',
};

function oneTypo(a: string, b: string): boolean {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1 || /\d/.test(a + b)) return false;
  let i = 0;
  while (i < Math.min(a.length, b.length) && a[i] === b[i]) i++;
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

export function indexSearchText(...fields: (string | number | null | undefined)[]): string[] {
  return [...new Set(fields.flatMap(field => searchTokens(String(field ?? '')))
    .map(word => aliases[word] ?? word))];
}

export function searchScore(query: string[], words: string[]): number {
  let score = 0;
  for (const term of query) {
    if (words.includes(term)) score += 8;
    else if (words.some(word => word.startsWith(term))) score += 4;
    else if (words.some(word => word.includes(term))) score += 2;
    else if (words.some(word => oneTypo(term, word))) score++;
    else return 0;
  }
  return score;
}
