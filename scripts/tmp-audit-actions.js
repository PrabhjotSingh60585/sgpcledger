// Temporary audit (AST-accurate): which exported server actions can throw across the wire?
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const file = path.join(__dirname, '..', 'src', 'app', 'actions.ts');
const src = fs.readFileSync(file, 'utf8');
const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

const results = [];
for (const stmt of sf.statements) {
  if (!ts.isFunctionDeclaration(stmt)) continue;
  const mods = ts.canHaveModifiers(stmt) ? ts.getModifiers(stmt) : undefined;
  if (!mods || !mods.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
  const name = stmt.name ? stmt.name.text : '(anon)';
  const body = stmt.body;
  if (!body) continue;
  const first = body.statements[0];
  const startsWithTry = !!first && ts.isTryStatement(first);
  const catchClause = first && ts.isTryStatement(first) ? first.catchClause : undefined;
  const catchBindsErr = !!(catchClause && catchClause.declaration);

  const full = body.getText(sf);
  const hasAnyTry = /\btry\s*\{/.test(full);
  const rethrows = /throw\s+[A-Za-z_$]/.test(full);

  let catchReturnsPayload = false;
  if (catchClause && catchClause.block) {
    catchReturnsPayload = /return\s*\{[\s\S]{0,200}success\s*:\s*false/.test(catchClause.block.getText(sf));
  }

  results.push({
    name,
    line: sf.getLineAndCharacterOfPosition(stmt.getStart(sf)).line + 1,
    guarded: startsWithTry && catchBindsErr && catchReturnsPayload,
    startsWithTry,
    catchBindsErr,
    catchReturnsPayload,
    hasAnyTry,
    rethrows,
  });
}

const bad = results.filter((r) => !r.guarded);
console.log('TOTAL EXPORTED SERVER ACTIONS:', results.length);
console.log('PROTECTED:', results.length - bad.length);
console.log('UNPROTECTED (throw escapes -> Next.js production "digest" redaction):\n');
for (const r of bad) {
  console.log(
    `  L${String(r.line).padEnd(5)} ${r.name.padEnd(48)} ` +
      `startsWithTry=${r.startsWithTry} catchBindsErr=${r.catchBindsErr} ` +
      `catchReturnsPayload=${r.catchReturnsPayload} hasAnyTry=${r.hasAnyTry} rethrows=${r.rethrows}`
  );
}
