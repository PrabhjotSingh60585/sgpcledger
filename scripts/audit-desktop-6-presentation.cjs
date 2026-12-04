/** Read-only source parity audit. Runtime/visual certification remains separate. */
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const baseline = process.argv[2] || '3202fa215e0b8d69ee3ffd5d2f29a8c471b16ab5';
const git = (...args) => cp.execFileSync('git', args, { cwd: root, encoding: 'utf8' });
const files = git('diff', '--name-only', baseline, '--', 'src').trim().split(/\r?\n/).filter(Boolean);
const presentationAttributes = new Set(['className', 'data-sgpc-presentation', 'data-sgpc-v6-workspace', 'data-sgpc-variant', 'data-sgpc-size', 'data-active', 'data-selected']);

function contract(text, file) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  // Ignore only explicit presentation attributes, retaining handlers, conditions,
  // field order, labels, component identity and all other source expressions.
  const visit = (node) => {
    if (ts.isJsxAttribute(node) && presentationAttributes.has(node.name.getText(source))) return null;
    if (ts.isJsxText(node) && !node.text.trim()) return null;
    const children = [];
    ts.forEachChild(node, child => { const value = visit(child); if (value) children.push(value); });
    return [node.kind, !ts.isSourceFile(node) && typeof node.text === 'string' ? node.text : null, children];
  };
  return JSON.stringify(visit(source));
}

const results = files.map((file) => {
  if (file.endsWith('.css')) return { file, result: 'requires-style-review' };
  const before = git('show', `${baseline}:${file}`);
  const after = fs.readFileSync(path.join(root, file), 'utf8');
  return { file, result: contract(before, file) === contract(after, file) ? 'source-contract-preserved' : 'requires-source-review' };
});
const protectedPaths = ['src/app/api', 'src/lib', 'src/firebase', 'src/components/reports', 'src/app/dashboard/reports', 'firestore.rules', 'storage.rules', 'main.js', 'preload.js', 'version.json', 'package.json', 'package-lock.json'];
const protectedChanges = git('diff', '--name-only', baseline, '--', ...protectedPaths).trim().split(/\r?\n/).filter(Boolean);
console.log(JSON.stringify({ baseline, protectedChanges, results, runtimeCertification: 'pending' }, null, 2));
if (protectedChanges.length) process.exitCode = 1;
