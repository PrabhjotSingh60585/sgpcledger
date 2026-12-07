/**
 * Bounded deterministic arithmetic evaluator for the Financial Desk Calculator.
 * Replaces eval() with a strict tokenizer + recursive-descent parser.
 */

const MAX_EXPR_LENGTH = 256;

type Token =
  | { type: 'num'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '%' }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenize(raw: string): Token[] {
  const normalized = String(raw || '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/,/g, '')
    .trim();

  if (!normalized || normalized.length > MAX_EXPR_LENGTH) {
    throw new Error('Invalid or overly long expression');
  }

  const tokens: Token[] = [];
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    if (ch === ' ' || ch === '\t') {
      i++;
      continue;
    }
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (i < normalized.length && ((normalized[i] >= '0' && normalized[i] <= '9') || normalized[i] === '.')) {
        if (normalized[i] === '.') dotCount++;
        if (dotCount > 1) throw new Error('Malformed decimal number');
        numStr += normalized[i++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error('Numeric overflow');
      tokens.push({ type: 'num', value: val });
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    throw new Error(`Unsupported token: ${ch}`);
  }
  return tokens;
}

export function evaluateSafeArithmetic(expr: string): number {
  const tokens = tokenize(expr);
  if (tokens.length === 0) throw new Error('Empty expression');

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression(): number {
    let left = parseTerm();
    while (true) {
      const tok = peek();
      if (tok && tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        consume();
        const right = parseTerm();
        left = tok.value === '+' ? left + right : left - right;
        if (!Number.isFinite(left)) throw new Error('Arithmetic overflow');
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseUnary();
    while (true) {
      const tok = peek();
      if (tok && tok.type === 'op' && (tok.value === '*' || tok.value === '/' || tok.value === '%')) {
        consume();
        const right = parseUnary();
        if (tok.value === '*') {
          left = left * right;
        } else if (tok.value === '/') {
          if (right === 0) throw new Error('Division by zero');
          left = left / right;
        } else {
          if (right === 0) throw new Error('Division by zero');
          left = left % right;
        }
        if (!Number.isFinite(left)) throw new Error('Arithmetic overflow');
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): number {
    const tok = peek();
    if (tok && tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      consume();
      const val = parseUnary();
      return tok.value === '-' ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const tok = consume();
    if (!tok) throw new Error('Unexpected end of expression');
    if (tok.type === 'num') return tok.value;
    if (tok.type === 'lparen') {
      const val = parseExpression();
      const close = consume();
      if (!close || close.type !== 'rparen') throw new Error('Mismatched parentheses');
      return val;
    }
    throw new Error('Unexpected token');
  }

  const result = parseExpression();
  if (pos < tokens.length) throw new Error('Unexpected trailing tokens');

  // Round floating-point noise at 10 decimal places for financial accuracy
  const rounded = Math.round((result + Number.EPSILON) * 1e10) / 1e10;
  if (!Number.isFinite(rounded)) throw new Error('Result out of bounds');
  return rounded;
}
