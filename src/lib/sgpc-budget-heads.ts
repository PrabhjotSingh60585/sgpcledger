// SGPC expense budget heads used for AI bill scanning and budget-head mapping.
// Mirrors the expense heads in src/lib/budget-defaults.ts (srNo -> code).

export interface SgpcBudgetHead {
  code: string;
  name: string;
}

export const SGPC_BUDGET_HEADS: readonly SgpcBudgetHead[] = [
  { code: "C.1", name: "Other Expenses" },
  { code: "C.2", name: "ਤਨਖਾਹ ਟੀਚਿੰਗ ਸਟਾਫ (Teaching Staff Salary – Uncovered)" },
  { code: "C.3", name: "ਤਨਖਾਹ ਨਾਨ-ਟੀਚਿੰਗ ਸਟਾਫ (Non-Teaching Staff Salary – Uncovered)" },
  { code: "C.4", name: "ਨਵੀਂ ਇਮਾਰਤ ਉਸਾਰੀ / ਰੈਨੋਵੇਸ਼ਨ / ਹੋਸਟਲ" },
  { code: "C.5", name: "ਲੈਬਜ਼ ਖਰਚ / ਨਵੇਂ ਉਪਕਰਣ" },
  { code: "C.6", name: "ਇਮਾਰਤ ਰਿਪੇਅਰ / ਐਕਸਟੈਂਸ਼ਨ" },
  { code: "C.7", name: "ਫਰਨੀਚਰ / ਫਿਕਸਚਰ / ਖਿਡੌਣੇ" },
  { code: "C.8", name: "ਸਮਾਰਟ ਕਲਾਸਰੂਮ / LED ਆਦਿ" },
  { code: "C.9", name: "ਸੰਗੀਤ ਅਤੇ ਬੈਂਡ ਸਾਜੋ-ਸਾਮਾਨ" },
  { code: "C.10", name: "ਬਿਜਲੀ ਉਪਕਰਣ ਖਰੀਦ" },
  { code: "C.11", name: "ਹਾਰਡਵੇਅਰ / ਸੈਨੀਟੇਸ਼ਨ ਖਰੀਦ" },
  { code: "C.12", name: "CCTV / ਡਿਜਿਟਲ ਉਪਕਰਣ" },
  { code: "C.13", name: "ਕੰਪਿਊਟਰ ਅਤੇ ਪ੍ਰਿੰਟਰ" },
  { code: "C.14", name: "ਕੰਪਿਊਟਰ ਹਾਰਡਵੇਅਰ / ਸਾਫਟਵੇਅਰ" },
  { code: "C.15", name: "ਪ੍ਰੀਖਿਆ ਸਟੇਸ਼ਨਰੀ" },
  { code: "C.16", name: "ਯੂਨੀਵਰਸਿਟੀ ਫੀਸ" },
  { code: "C.17", name: "ਪ੍ਰਾਇਵੇਟ ਬੱਸ ਖਰਚ / ਠੇਕਾ" },
  { code: "C.18", name: "ਬੱਸ ਡੀਜ਼ਲ ਖਰਚ" },
  { code: "C.19", name: "ਬੱਸ / ਕਾਰ ਰਿਪੇਅਰ" },
  { code: "C.20", name: "ਬੱਸ ਟੈਕਸ / ਬੀਮਾ / ਪਰਮਿਟ" },
  { code: "C.21", name: "ਬੱਸਾਂ ਦੇ ਹੋਰ ਖਰਚ" },
  { code: "C.22", name: "ਬਿਜਲੀ ਬਿੱਲ" },
  { code: "C.23", name: "ਪਾਣੀ ਬਿੱਲ" },
  { code: "C.24", name: "ਇੰਟਰਨੈੱਟ / ਟੈਲੀਫੋਨ ਬਿੱਲ" },
  { code: "C.25", name: "ਧਾਰਮਿਕ ਅਤੇ ਸਾਲਾਨਾ ਸਮਾਗਮ" },
  { code: "C.26", name: "ਖੇਡ ਸਮਾਗਮ" },
  { code: "C.27", name: "ਖੇਡ ਸਮਾਨ" },
  { code: "C.28", name: "ਪ੍ਰਾਈਵੇਟ ਸਕਿਉਰਟੀ" },
  { code: "C.29", name: "ਅਧਿਆਪਕ ਟਰੇਨਿੰਗ / ਵੈਲਫੇਅਰ" },
  { code: "C.30", name: "ਵਿਦਿਆਰਥੀ ਟਰੇਨਿੰਗ / ਵਰਕਸ਼ਾਪ / ਪਲੇਸਮੈਂਟ" },
  { code: "C.31", name: "ਪ੍ਰਿੰਟਿੰਗ ਅਤੇ ਸਟੇਸ਼ਨਰੀ" },
  { code: "C.32", name: "ਗਾਰਡਨਿੰਗ / ਬਾਗਬਾਨੀ" },
  { code: "C.33", name: "ਬੈਂਕ ਚਾਰਜ" },
  { code: "C.34", name: "ਸਫ਼ਰ ਖ਼ਰਚਾ (ਟੀ.ਏ. / ਡੀ.ਏ.)" },
  { code: "C.35", name: "ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਅੰਦਰੂਨੀ ਆਡਿਟ ਫ਼ੀਸ" },
  { code: "C.36", name: "ਆਡਿਟ ਫੀਸ / NOC" },
  { code: "C.37", name: "ਪ੍ਰੋਹਣਾਚਾਰੀ (Hospitality)" },
  { code: "C.38", name: "ਕਲੀਨਿੰਗ / ਸਫਾਈ" },
  { code: "C.39", name: "ਮਿਊਜ਼ਿਕ ਵਿਭਾਗ" },
  { code: "C.40", name: "ਭੌਤਿਕ ਵਿਗਿਆਨ (ਫ਼ਿਜ਼ਿਕਸ) ਲੈਬ ਖ਼ਰਚ" },
  { code: "C.41", name: "ਮਾਣ-ਭੱਤਾ (ਆਨਰੇਰੀਅਮ) (Honorarium)" },
  { code: "C.42", name: "ਇਮਾਰਤੀ ਸੁਰੱਖਿਆ ਸਰਟੀਫਿਕੇਸ਼ਨ" },
  { code: "C.43", name: "ਵਿਸ਼ੇਵਾਰ ਕੇਂਦਰੀ ਲਾਇਬ੍ਰੇਰੀ ਪੁਸਤਕਾਂ ਅਤੇ ਰਸਾਲੇ" },
  { code: "C.44", name: "ਕੇਂਦਰੀ ਲਾਇਬ੍ਰੇਰੀ ਪੁਸਤਕਾਂ ਅਤੇ ਰਸਾਲੇ" },
  { code: "C.45", name: "ਪ੍ਰੈੱਸ ਅਤੇ ਮੀਡੀਆ ਇਸ਼ਤਿਹਾਰ" },
  { code: "C.46", name: "ਸੋਸ਼ਲ ਮੀਡੀਆ ਪ੍ਰੈੱਸ ਅਤੇ ਮੀਡੀਆ ਇਸ਼ਤਿਹਾਰ" },
  { code: "C.47", name: "ਪ੍ਰਾਸਪੈਕਟਸ / ਆਈ-ਕਾਰਡ" },
  { code: "C.48", name: "ਲੀਜ਼ ਅਦਾਇਗੀ" },
  { code: "C.49", name: "ਯੂਨੀਵਰਸਿਟੀ / ਬੋਰਡ ਅਫੀਲੇਸ਼ਨ ਖਰਚ" },
  { code: "C.50", name: "ਪੰਜਾਬ ਸਕੂਲ ਸਿੱਖਿਆ ਬੋਰਡ ਫੀਸ" },
  { code: "C.51", name: "ਵਿਦਿਆ ਵਿਭਾਗ (ਡਾਇਰੈਕਟੋਰੇਟ ਆਫ਼ ਐਜੂਕੇਸ਼ਨ) ਫ਼ੰਡ" },
  { code: "C.52", name: "ਗ੍ਰੈਚੁਇਟੀ ਫੰਡ (SGPC)" },
  { code: "C.53", name: "ਜਨੇਰੇਟਰ (Diesel & Repairs)" },
  { code: "C.54", name: "ਫਰਨੀਚਰ ਮੁਰੰਮਤ ਅਤੇ ਪਾਲਿਸ਼" },
  { code: "C.55", name: "ਡਾਕ ਅਤੇ ਕੋਰੀਅਰ ਖ਼ਰਚ" },
  { code: "C.56", name: "ਫਾਇਰ ਸੇਫਟੀ ਉਪਕਰਣ / ਫੀਸ" },
  { code: "C.57", name: "ਮੁੱਢਲੀ ਡਾਕਟਰੀ ਸਹਾਇਤਾ (ਫ਼ਸਟ ਏਡ)" },
  { code: "C.58", name: "ਮੁਰੰਮਤ (Sanitation / Hardware ਆਦਿ)" },
  { code: "C.59", name: "ਸਮਾਰਟ ਕਲਾਸਰੂਮ / ਕੰਪਿਊਟਰ ਮੁਰੰਮਤ" },
];

export function findBudgetHead(code: string | null | undefined): SgpcBudgetHead | undefined {
  if (!code) return undefined;
  const normalized = code.trim().toUpperCase();
  return SGPC_BUDGET_HEADS.find(head => head.code.toUpperCase() === normalized);
}
