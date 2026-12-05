#!/usr/bin/env node
/*
 * Generate a source-level UI surface index for the SGPC Ledger desktop audit.
 * This records candidates from source; it does not claim runtime or visual review.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const sourceRoot = path.join(root, 'src');
const outputCsv = path.join(root, 'docs', 'sgpc-ledger-desktop-6.0-surface-register.csv');
const outputReport = path.join(root, 'docs', 'sgpc-ledger-desktop-6.0-p00-audit.md');
const columns = [
  'surface_id', 'surface_type', 'portal', 'module_or_category', 'route_or_destination',
  'label_or_control', 'source_file', 'source_line', 'source_evidence', 'permission_review',
  'before_capture', 'after_capture', 'runtime_result', 'keyboard_result', 'functional_result',
  'visual_result', 'owner', 'notes', 'baseline_disposition', 'related_surface_ids',
  'current_source_mapping', 'source_mapping_status',
];
const rows = [];
const counts = new Map();
const localOccurrences = new Map();
const files = [];
const preservedEvidence = new Map();
const verificationColumns = ['permission_review', 'before_capture', 'after_capture', 'runtime_result', 'keyboard_result', 'functional_result', 'visual_result', 'owner'];

function parseCsvRecord(line) {
  const values = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') { value += '"'; index++; }
      else quoted = !quoted;
    } else if (char === ',' && !quoted) {
      values.push(value);
      value = '';
    } else value += char;
  }
  values.push(value);
  return values;
}

if (fs.existsSync(outputCsv)) {
  const lines = fs.readFileSync(outputCsv, 'utf8').split(/\r?\n/).filter(Boolean);
  if (lines.length > 1) {
    const oldColumns = parseCsvRecord(lines[0]);
    for (const line of lines.slice(1)) {
      const values = parseCsvRecord(line);
      const record = Object.fromEntries(oldColumns.map((column, index) => [column, values[index] || '']));
      if (record.surface_id) preservedEvidence.set(record.surface_id, record);
    }
  }
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(tsx?|jsx?)$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)) files.push(full);
  }
}
walk(sourceRoot);
files.sort();

function relative(file) { return path.relative(root, file).replaceAll(path.sep, '/'); }
function sourceFile(file) { return ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS); }
function lineOf(source, node) { return source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1; }
function csv(value) { return `"${String(value ?? '').replaceAll('"', '""').replaceAll('\r', ' ').replaceAll('\n', ' ')}"`; }
function add(type, fields = {}) {
  counts.set(type, (counts.get(type) || 0) + 1);
  const location = `${type}|${fields.source_file || ''}|${fields.source_line || ''}|${fields.route_or_destination || ''}`;
  const occurrence = (localOccurrences.get(location) || 0) + 1;
  localOccurrences.set(location, occurrence);
  const seed = `${location}|${occurrence}`;
  const id = `${type.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}-${crypto.createHash('sha256').update(seed).digest('hex').slice(0, 10)}`;
  const row = {
    surface_id: id, surface_type: type, portal: fields.portal || 'unmapped',
    module_or_category: fields.module_or_category || '', route_or_destination: fields.route_or_destination || '',
    label_or_control: fields.label_or_control || '', source_file: fields.source_file || '',
    source_line: fields.source_line || '', source_evidence: fields.source_evidence || '',
    permission_review: 'pending', before_capture: '', after_capture: '', runtime_result: 'not run',
    keyboard_result: 'not run', functional_result: 'not run', visual_result: 'not run',
    owner: '', notes: fields.notes || 'Source-derived candidate; runtime behavior and authorization not verified.',
    baseline_disposition: '', related_surface_ids: '', current_source_mapping: '', source_mapping_status: '',
  };
  const prior = preservedEvidence.get(id);
  if (prior) {
    for (const column of verificationColumns) if (prior[column]) row[column] = prior[column];
    if (prior.notes && !prior.notes.startsWith('Source-derived candidate;')) row.notes = prior.notes;
  }
  rows.push(row);
}

const portalIds = ['developer', 'secretary_education', 'assistant_director', 'auditor', 'head_office', 'principal', 'branch', 'staff', 'student'];
const portalFile = path.join(sourceRoot, 'lib', 'portal-registry.ts');
if (fs.existsSync(portalFile)) {
  const text = fs.readFileSync(portalFile, 'utf8');
  for (const id of portalIds) {
    const match = text.match(new RegExp(`['"]${id}['"]`));
    if (!match) continue;
    const offset = match.index || 0;
    const before = text.slice(0, offset);
    add('portal', { portal: id, label_or_control: id, source_file: relative(portalFile), source_line: before.split(/\r?\n/).length, source_evidence: 'Canonical PortalId declaration / registry source.' });
  }
}

// Canonical slide, feature sub-slide, query-backed tab, and action capability inventory.
const slideFile = path.join(sourceRoot, 'lib', 'central-permission-registry.ts');
if (fs.existsSync(slideFile)) {
  const source = sourceFile(slideFile);
  function visitSlides(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'CENTRAL_SLIDE_REGISTRY' && node.initializer && ts.isArrayLiteralExpression(node.initializer)) {
      for (const slide of node.initializer.elements) {
        if (!ts.isObjectLiteralExpression(slide)) continue;
        const slideId = propertyValue(slide, 'id');
        const label = propertyValue(slide, 'label');
        const category = propertyValue(slide, 'category');
        const primaryRoute = propertyValue(slide, 'primaryRoute');
        const roles = propertyValue(slide, 'defaultRoles');
        add('slide', {
          module_or_category: category,
          route_or_destination: primaryRoute,
          label_or_control: label,
          source_file: relative(slideFile),
          source_line: lineOf(source, slide),
          source_evidence: `CENTRAL_SLIDE_REGISTRY slide ${slideId}; primary route and default role declaration.`,
          notes: `Default roles in source: ${roles || 'not declared'}; role-to-portal authorization still requires review.`,
        });

        const featuresProperty = slide.properties.find((property) => ts.isPropertyAssignment(property) && property.name.getText().replaceAll(/["']/g, '') === 'features');
        if (!featuresProperty || !ts.isPropertyAssignment(featuresProperty) || !ts.isArrayLiteralExpression(featuresProperty.initializer)) continue;
        for (const feature of featuresProperty.initializer.elements) {
          if (!ts.isObjectLiteralExpression(feature)) continue;
          const featureId = propertyValue(feature, 'id');
          const featureLabel = propertyValue(feature, 'label');
          const featureRoute = propertyValue(feature, 'route');
          const capability = ['supportsSubmit', 'supportsPrint', 'supportsApprove']
            .filter((key) => propertyValue(feature, key) === 'true')
            .join(', ') || 'none declared';
          add(featureRoute && featureRoute.includes('?') ? 'slide_tab' : 'slide_feature', {
            module_or_category: `${category}/${slideId}`,
            route_or_destination: featureRoute || primaryRoute,
            label_or_control: featureLabel,
            source_file: relative(slideFile),
            source_line: lineOf(source, feature),
            source_evidence: `Feature ${featureId} nested under slide ${slideId}${featureRoute ? '; feature route declared.' : '; no standalone route declared.'}`,
            notes: `Declared capabilities: ${capability}. These registry flags are not proof of runtime permissions.`,
          });
        }
      }
    }
    ts.forEachChild(node, visitSlides);
  }
  visitSlides(source);
}

function propertyValue(obj, key) {
  if (!ts.isObjectLiteralExpression(obj)) return '';
  const prop = obj.properties.find((p) => (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) && p.name && p.name.getText().replaceAll(/["']/g, '') === key);
  if (!prop || !ts.isPropertyAssignment(prop)) return '';
  const init = prop.initializer;
  return ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init) ? init.text : init.getText();
}

// Exact navigation categories and registered command destinations (slides, sub-slides, reports and registers).
const commandFile = path.join(sourceRoot, 'lib', 'desktop-command-registry.ts');
if (fs.existsSync(commandFile)) {
  const source = sourceFile(commandFile);
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && ts.isArrayLiteralExpression(node.initializer)) {
      const name = node.name.text;
      const kind = name === 'DESKTOP_CATEGORIES' ? 'desktop_category' : name === 'CORE_GATEWAY_COMMANDS' ? 'desktop_destination' : '';
      if (kind) for (const item of node.initializer.elements) {
        if (!ts.isObjectLiteralExpression(item)) continue;
        const label = propertyValue(item, name === 'DESKTOP_CATEGORIES' ? 'label' : 'label');
        const destination = propertyValue(item, name === 'DESKTOP_CATEGORIES' ? 'id' : 'path');
        const module = propertyValue(item, name === 'DESKTOP_CATEGORIES' ? 'id' : 'module');
        if (!label && !destination) continue;
        add(kind, { module_or_category: module, route_or_destination: destination, label_or_control: label, source_file: relative(commandFile), source_line: lineOf(source, item), source_evidence: `${name} registry; source declaration only.` });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}

const controlNames = /^(button|Button|input|textarea|select|form|Tabs|TabsList|TabsTrigger|TabsContent|Tab|TabList|TabPanel|Dialog|DialogContent|AlertDialog|AlertDialogContent|DropdownMenu|DropdownMenuTrigger|DropdownMenuItem|Select|SelectTrigger|SelectItem|Popover|PopoverTrigger|PopoverContent|Menu|MenuItem|Table|TableHead|TableCell|Checkbox|Switch|RadioGroup|RadioGroupItem|CommandItem|Accordion|AccordionItem|Calendar|DatePicker|DateRangePicker|FileUpload|FormField|Field)$/i;
const typeFor = (name) => {
  if (/^(button)$/i.test(name)) return 'button';
  if (/^(input|textarea|select)$/i.test(name)) return 'form_field';
  if (/^form$/i.test(name)) return 'form';
  if (/table/i.test(name)) return 'table_control';
  if (/tab/i.test(name)) return 'tab_control';
  if (/dialog/i.test(name)) return 'dialog';
  if (/menu|popover|select|command/i.test(name)) return 'menu_or_picker';
  if (/calendar|datepicker/i.test(name)) return 'date_control';
  if (/checkbox|switch|radio/i.test(name)) return 'selection_control';
  if (/upload/i.test(name)) return 'file_control';
  return 'interactive_control';
};
function jsxName(node) {
  if (ts.isIdentifier(node)) return node.text;
  if (ts.isPropertyAccessExpression(node)) return node.name.text;
  return node.getText();
}
function jsxAttribute(node, name) {
  if (!node.attributes || !ts.isJsxAttributes(node.attributes)) return '';
  const attr = node.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === name);
  if (!attr || !ts.isJsxAttribute(attr)) return '';
  const init = attr.initializer;
  if (!init) return '';
  if (ts.isStringLiteral(init)) return init.text;
  if (ts.isJsxExpression(init) && init.expression && (ts.isStringLiteral(init.expression) || ts.isNoSubstitutionTemplateLiteral(init.expression))) return init.expression.text;
  return '';
}
function simpleChildText(node) {
  if (!node.children) return '';
  return node.children.map((child) => ts.isJsxText(child) ? child.getText().trim() : '').filter(Boolean).join(' ').slice(0, 120);
}
const shortcutPattern = /^(?:F(?:[1-9]|1[0-2])|Esc|Alt(?:\+[A-Za-z0-9]+)?|Ctrl(?:\+[A-Za-z0-9]+){1,3}|Control(?:\+[A-Za-z0-9]+){1,3}|Shift\+[A-Za-z0-9]+)$/i;
const shortcutSeen = new Set();
const reportNames = /report|preview|export|print/i;
const integrationNames = /tally|biometric|realtime|integration|payment|upi|gateway|webhook|sync/i;
let routePageCount = 0;
let routeHandlerCount = 0;
let componentFileCount = 0;
let controlCount = 0;

for (const file of files) {
  const rel = relative(file);
  const source = sourceFile(file);
  const appMatch = rel.match(/^src\/app\/(.*)\/(page|route)\.(tsx?|jsx?)$/);
  const isRootPage = /^src\/app\/page\.(tsx?|jsx?)$/.test(rel);
  if (appMatch || isRootPage) {
    const type = isRootPage || appMatch[2] === 'page' ? 'route_page' : 'api_route_handler';
    const routePath = isRootPage ? '/' : `/${appMatch[1].replace(/\([^)]*\)\/?/g, '').replace(/\[(?:\.\.\.)?([^\]]+)\]/g, ':$1').replaceAll('\\', '/')}`.replace(/\/$/, '') || '/';
    add(type, { route_or_destination: routePath, label_or_control: path.basename(file), source_file: rel, source_line: 1, source_evidence: 'App Router file path; route/action authorization not verified.' });
    if (type === 'route_page') routePageCount++; else routeHandlerCount++;
  }
  if (rel.startsWith('src/components/')) componentFileCount++;

  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const name = jsxName(node.tagName);
      const hasUiControl = controlNames.test(name) || /^(Dialog|AlertDialog|Tabs|Menubar|NavigationMenu|Collapsible|Calendar|DatePicker|TimePicker|FileUploader)/.test(name);
      if (hasUiControl) {
        const label = jsxAttribute(node, 'aria-label') || jsxAttribute(node, 'title') || jsxAttribute(node, 'placeholder') || simpleChildText(node);
        const route = rel.startsWith('src/app/') ? rel.replace(/^src\/app/, '').replace(/\/(page|layout)\.(tsx?|jsx?)$/, '').replace(/\/(route)\.(tsx?|jsx?)$/, '') || '/' : '';
        add(typeFor(name), { route_or_destination: route, label_or_control: label || `<${name}>`, source_file: rel, source_line: lineOf(source, node), source_evidence: `<${name}> JSX source; dynamic label/state may need manual inspection.` });
        controlCount++;
      }
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const text = node.text.trim();
      if (shortcutPattern.test(text)) {
        const key = `${rel}:${lineOf(source, node)}:${text}`;
        if (!shortcutSeen.has(key)) {
          shortcutSeen.add(key);
          add('shortcut_reference', { route_or_destination: '', label_or_control: text, source_file: rel, source_line: lineOf(source, node), source_evidence: 'Shortcut-shaped literal; command behavior and collisions not verified.' });
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);

  // Mark source modules that define report or integration pages even where no desktop command is registered.
  if (rel.startsWith('src/app/') && (reportNames.test(rel) || integrationNames.test(rel))) {
    const route = rel.replace(/^src\/app/, '').replace(/\/(page|route)\.(tsx?|jsx?)$/, '').replaceAll('\\', '/') || '/';
    const type = reportNames.test(rel) ? 'report_route_candidate' : 'integration_route_candidate';
    add(type, { route_or_destination: route, label_or_control: path.basename(path.dirname(file)), source_file: rel, source_line: 1, source_evidence: 'Path-name candidate from App Router; exact user-facing scope requires review.' });
  }
}

// Include function/module rows from existing audit ledger so source work is traceable to the older audit.
const oldLedger = path.join(root, 'docs', 'sgpc-ledger-6.0-function-audit.csv');
let priorRows = 0;
if (fs.existsSync(oldLedger)) {
  const lines = fs.readFileSync(oldLedger, 'utf8').split(/\r?\n/).filter(Boolean);
  priorRows = Math.max(0, lines.length - 1);
  for (const line of lines.slice(1)) {
    const parsed = line.match(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)?.map((x) => x.replace(/^,/, '').replace(/^"|"$/g, '').replaceAll('""', '"')) || [];
    if (parsed.length < 5) continue;
    add('function_audit_seed', { portal: parsed[3] || 'unmapped', module_or_category: parsed[0] || '', route_or_destination: parsed[1] || '', label_or_control: parsed[4] || '', source_file: parsed[2] || '', source_line: '', source_evidence: 'Existing function audit row; prior verification state retained as source material.', notes: `Data source: ${parsed[5] || 'unspecified'}; issue: ${parsed[6] || 'unspecified'}; prior verification: ${parsed[8] || 'unspecified'}; result: ${parsed[9] || 'unspecified'}.` });
  }
}

// Preserve every existing 6.0 acceptance row and disposition, then link each
// original ID to source-derived candidates without replacing that stable ID.
const sourceCandidateRows = rows.length;
const baselineReviewCsv = path.join(root, 'docs', 'desktop-6-0-surface-review.csv');
let baselineReviewRows = 0;
if (fs.existsSync(baselineReviewCsv)) {
  const lines = fs.readFileSync(baselineReviewCsv, 'utf8').split(/\r?\n/).filter(Boolean);
  if (lines.length > 1) {
    const oldColumns = parseCsvRecord(lines[0]);
    const candidateByLocation = new Map();
    const sourceLineCache = new Map();
    const manualBaselineMappings = new Map([
      ['SURF-0605-50c1abae', { mapping: 'src/app/dashboard/reports/universal-report-viewer-dialog.tsx#L179-L184 (institution scope Select)', locations: ['src/app/dashboard/reports/universal-report-viewer-dialog.tsx#L181'] }],
      ['SURF-0606-c060f4e3', { mapping: 'src/app/dashboard/reports/universal-report-viewer-dialog.tsx#L194-L195 (From/To date controls now use native date inputs)', locations: ['src/app/dashboard/reports/universal-report-viewer-dialog.tsx#L194', 'src/app/dashboard/reports/universal-report-viewer-dialog.tsx#L195'] }],
      ['SURF-0607-b4090be9', { mapping: 'src/app/dashboard/reports/universal-report-viewer-dialog.tsx#L204-L221 (report snapshot table)', locations: ['src/app/dashboard/reports/universal-report-viewer-dialog.tsx#L204'] }],
    ]);
    for (const row of rows) {
      const locationKey = `${row.source_file}#L${row.source_line}`;
      if (!candidateByLocation.has(locationKey)) candidateByLocation.set(locationKey, []);
      candidateByLocation.get(locationKey).push(row.surface_id);
    }
    for (const line of lines.slice(1)) {
      const values = parseCsvRecord(line);
      const seed = Object.fromEntries(oldColumns.map((column, index) => [column, values[index] || '']));
      if (!seed.surface_id) continue;
      if (rows.some((row) => row.surface_id === seed.surface_id)) throw new Error(`Baseline surface ID collides with source inventory: ${seed.surface_id}`);
      const sourceMatch = String(seed.baseline_source || '').match(/^(.*)#L(\d+)$/);
      const sourceFile = sourceMatch ? sourceMatch[1] : String(seed.baseline_source || '');
      const sourceLine = sourceMatch ? sourceMatch[2] : '';
      const locationKey = `${sourceFile}#L${sourceLine}`;
      const relatedIds = [...(candidateByLocation.get(locationKey) || [])];
      let sourceLineExists = Boolean(relatedIds.length);
      if (!relatedIds.length && sourceFile && sourceLine) {
        if (!sourceLineCache.has(locationKey)) {
          const absoluteSource = path.join(root, ...sourceFile.split('/'));
          const sourceLines = fs.existsSync(absoluteSource) ? fs.readFileSync(absoluteSource, 'utf8').split(/\r?\n/) : [];
          sourceLineCache.set(locationKey, Number(sourceLine) <= sourceLines.length);
        }
        sourceLineExists = sourceLineCache.get(locationKey);
        if (sourceLineExists) {
          const sourceCandidateId = `BASELINE_SRC-${seed.surface_id}`;
          rows.push({
            surface_id: sourceCandidateId,
            surface_type: 'baseline_unclassified_source',
            portal: 'unmapped',
            module_or_category: '',
            route_or_destination: seed.route || '',
            label_or_control: seed.control || '',
            source_file: sourceFile,
            source_line: sourceLine,
            source_evidence: 'Source path/line from original review register; unrecognized by AST control scanner; classify before completion.',
            permission_review: 'pending',
            before_capture: '', after_capture: '', runtime_result: 'not run',
            keyboard_result: 'not run', functional_result: 'not run', visual_result: 'not run',
            owner: '',
            notes: 'Recovered as a source-level review candidate from the original acceptance register; behavior and reachability unverified.',
            baseline_disposition: '', related_surface_ids: seed.surface_id,
            current_source_mapping: locationKey, source_mapping_status: 'recovered-source-location',
          });
          relatedIds.push(sourceCandidateId);
          if (!candidateByLocation.has(locationKey)) candidateByLocation.set(locationKey, []);
          candidateByLocation.get(locationKey).push(sourceCandidateId);
        }
      }
      let currentSourceMapping = relatedIds.length && sourceLineExists ? locationKey : '';
      let rowMappingStatus = relatedIds.length
        ? (sourceLineExists ? 'recovered-source-location' : 'source-location-match')
        : 'unresolved-source-reference';
      const manualMapping = manualBaselineMappings.get(seed.surface_id);
      if (manualMapping) {
        rowMappingStatus = 'manually-remapped-current-symbol';
        currentSourceMapping = manualMapping.mapping;
        for (const location of manualMapping.locations) {
          for (const sourceId of candidateByLocation.get(location) || []) {
            if (!relatedIds.includes(sourceId)) relatedIds.push(sourceId);
          }
        }
      }
      const row = {
        surface_id: seed.surface_id,
        surface_type: 'baseline_review_row',
        portal: 'unmapped',
        module_or_category: '',
        route_or_destination: seed.route || '',
        label_or_control: seed.control || '',
        source_file: sourceFile,
        source_line: sourceLine,
        source_evidence: 'Original surface ID/source/control preserved from docs/desktop-6-0-surface-review.csv.',
        permission_review: 'pending',
        before_capture: seed.before_capture || '',
        after_capture: seed.after_capture || '',
        runtime_result: seed.runtime_result || 'not run',
        keyboard_result: 'not run',
        functional_result: 'not run',
        visual_result: 'not run',
        owner: '',
        notes: sourceLineExists || relatedIds.length
          ? `Original 6.0 acceptance seed retained; disposition preserved. Related source candidates: ${relatedIds.length}.`
          : `Original 6.0 acceptance seed retained; disposition preserved. Source reference needs remapping: ${seed.baseline_source || 'no source reference'}.`,
        baseline_disposition: seed.disposition || '',
        related_surface_ids: relatedIds.join(';'),
        current_source_mapping: currentSourceMapping,
        source_mapping_status: rowMappingStatus,
      };
      const prior = preservedEvidence.get(seed.surface_id);
      if (prior) {
        for (const column of verificationColumns) if (prior[column]) row[column] = prior[column];
        if (prior.notes) row.notes = prior.notes;
      }
      rows.push(row);
      baselineReviewRows++;
    }
  }
}

fs.mkdirSync(path.dirname(outputCsv), { recursive: true });
fs.writeFileSync(outputCsv, [columns.map(csv).join(','), ...rows.map((row) => columns.map((col) => csv(row[col])).join(','))].join('\n') + '\n', 'utf8');

const count = (key) => counts.get(key) || 0;
const summary = `# Desktop 6.0 P00 source audit\n\n` +
  `**Audited checkout:** \`${execSyncGit(['rev-parse', 'HEAD'])}\` (${execSyncGit(['log', '-1', '--format=%s'])})  \n` +
  `**Branch:** \`${execSyncGit(['branch', '--show-current'])}\`  \n` +
  `**Generated:** ${new Date().toISOString()}  \n` +
  `**Register:** [sgpc-ledger-desktop-6.0-surface-register.csv](./sgpc-ledger-desktop-6.0-surface-register.csv)\n\n` +
  `## Source-derived counts\n\n` +
  `- App Router pages: ${routePageCount}\n- API route handlers: ${routeHandlerCount}\n- Component source files: ${componentFileCount}\n- JSX controls captured: ${controlCount}\n- Canonical portal IDs: ${count('portal')}\n- Desktop categories: ${count('desktop_category')}\n- Literal core command destinations: ${count('desktop_destination')}\n- Canonical slides: ${count('slide')}\n- Slide feature sub-surfaces: ${count('slide_feature')}\n- Query-backed slide tabs: ${count('slide_tab')}\n- Shortcut-shaped source literals: ${count('shortcut_reference')}\n- Existing function-audit seed rows: ${count('function_audit_seed')} (function ledger has ${priorRows} rows)\n- Source-derived candidates: ${sourceCandidateRows}\n- Preserved baseline acceptance rows: ${baselineReviewRows}\n- Recovery candidates for baseline source locations not found by AST inventory: ${rows.filter((row) => row.surface_type === 'baseline_unclassified_source').length}\n- Baseline rows mapped to current source: ${rows.filter((row) => row.surface_type === 'baseline_review_row' && row.current_source_mapping).length}\n- Stale baseline references remapped to current symbols: ${rows.filter((row) => row.source_mapping_status === 'manually-remapped-current-symbol').length}\n- Unresolved baseline source references: ${rows.filter((row) => row.surface_type === 'baseline_review_row' && row.source_mapping_status === 'unresolved-source-reference').length}\n- Total register rows: ${rows.length}\n\n` +
  `## Coverage limits\n\n` +
  `This is a static inventory generated from the current checkout. It records route files, literal desktop categories and core command entries, canonical slides and feature capabilities, portal IDs, and recognized JSX control nodes under \`src\`. It does not prove that a control is reachable, visible, enabled, authorized, correctly labeled at runtime, or functionally correct. JSX generated from data, custom controls whose names are not recognized, controls in public assets, and Electron-native menus/windows may require additional manual rows. Dynamic tabs and labels may not be recoverable from source syntax alone. Central slide default roles and desktop portal IDs are recorded separately because their equivalence is not assumed. The pasted 10.0 master plan and initial package description were inspected as design guidance. The attached 12.0 acceptance register was compared with the repository baseline: all 2,048 IDs and their route, source, control and disposition fields match exactly. Its target-specific status fields are not treated as a request to deliver 12.0. The visual atlas PDF, START_CODEX.txt and standalone release-acceptance-gates file were not available as local files or attachments in this worktree; their absence is not treated as acceptance.\n\n` +
  `## Git and working-tree context\n\n` +
  `The audit targets the source currently checked out at the reported HEAD. Remote-ref selection is documented in the implementation status; the generator itself does not fetch or switch revisions. This source audit does not modify application files.\n\n` +
  `## Review status\n\n` +
  `Source-derived candidates and preserved baseline acceptance rows begin pending review unless explicit evidence is recorded. The current register includes ${rows.filter((row) => row.after_capture).length} after-capture evidence records and ${rows.filter((row) => row.runtime_result && row.runtime_result !== 'not run').length} runtime records. Any single screenshot proves only its recorded surface and session; it does not prove route-level authorization, keyboard behavior, live data, business flows, report reconciliation, or remaining visual surfaces. Manual evidence fields are preserved on subsequent generator runs when stable surface IDs match.\n`;
fs.writeFileSync(outputReport, summary, 'utf8');
console.log(`Wrote ${rows.length} acceptance/source rows to ${path.relative(root, outputCsv)}`);
console.log(`Wrote source-audit summary to ${path.relative(root, outputReport)}`);

function execSyncGit(args) {
  try { return require('node:child_process').execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim(); }
  catch { return 'unavailable'; }
}
