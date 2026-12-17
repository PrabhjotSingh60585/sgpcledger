import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

test('E03: src/ never references NEXT_PUBLIC_* credential or SMTP secret env vars', () => {
  const forbidden = /NEXT_PUBLIC_[A-Z0-9_]*(SECRET|PASSWORD|PASS|PRIVATE_KEY|SMTP_USER|GMAIL_USER)/g;
  const violations = [];

  for (const file of walkFiles(SRC_DIR)) {
    const content = fs.readFileSync(file, 'utf8');
    const matches = content.match(forbidden);
    if (matches) {
      violations.push({
        file: path.relative(ROOT, file).replace(/\\/g, '/'),
        matches: [...new Set(matches)],
      });
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Found forbidden NEXT_PUBLIC_* credential references: ${JSON.stringify(violations)}`
  );
});
