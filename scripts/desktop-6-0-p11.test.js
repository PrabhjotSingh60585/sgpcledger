const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const academic = fs.readFileSync(path.join(root, 'src/components/academics/academic-command-centre.tsx'), 'utf8');
const exams = fs.readFileSync(path.join(root, 'src/components/academics/examination-centre.tsx'), 'utf8');
const paperStudio = fs.readFileSync(path.join(root, 'src/components/academics/exam5/paper-studio-workspace.tsx'), 'utf8');

test('P11 academic navigation has a named responsive tablist and keeps its nine workspaces', () => {
  assert.match(academic, /<TabsList aria-label="Academic management workspaces"[^>]*grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9/);
  for (const value of ['overview', 'students', 'classes', 'promotions_credentials', 'studio', 'performance', 'enrichment', 'services', 'alumni']) {
    assert.ok(academic.includes(`value: '${value}'`), `missing academic workspace: ${value}`);
  }
  assert.match(academic, /<Tabs value=\{activeTopTab\} onValueChange=\{handleTabChange\}/);
});

test('P11 examination workspace navigation names the role-specific module tabs', () => {
  assert.match(exams, /<TabsList aria-label="Examination workspaces"[^>]*overflow-x-auto/);
  assert.match(exams, /<Tabs value=\{tab\} onValueChange=\{\(v\) => setTab\(v as ExamWorkspaceId\)\}/);
  assert.match(exams, /EXAM_WORKSPACES_4\.map/);
  assert.match(exams, /Shortcuts: Alt\+1 to Alt\+9/);
});

test('P11 paper studio preserves its existing inner workspaces and tab state handler', () => {
  assert.match(paperStudio, /<TabsList aria-label="Examination paper studio workspaces"[^>]*overflow-x-auto/);
  assert.match(paperStudio, /<Tabs value=\{studioTab\} onValueChange=\{\(v\) => setStudioTab\(v as any\)\}/);
  for (const value of ['studio', 'textbooks', 'bank', 'blueprint', 'moderation']) {
    assert.ok(paperStudio.includes(`value="${value}"`), `missing paper studio workspace: ${value}`);
  }
});
