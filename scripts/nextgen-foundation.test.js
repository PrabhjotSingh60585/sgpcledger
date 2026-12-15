const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');

function loadTs(file) {
  const source = fs.readFileSync(file, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} };
  const context = vm.createContext({
    module,
    exports: module.exports,
    require,
    console,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    JSON,
    Math,
    Date,
    Error,
  });
  new vm.Script(output, { filename: file }).runInContext(context);
  return module.exports;
}

const root = path.join(__dirname, '..');
const capabilityRegistry = loadTs(path.join(root, 'src/lib/nextgen/capability-registry.ts'));
const actionRegistry = loadTs(path.join(root, 'src/lib/nextgen/action-registry.ts'));
const workflowGraph = loadTs(path.join(root, 'src/lib/nextgen/workflow-graph.ts'));
const formSchema = loadTs(path.join(root, 'src/lib/nextgen/form-schema.ts'));
const simulationEngine = loadTs(path.join(root, 'src/lib/nextgen/simulation-engine.ts'));
const documentGate = loadTs(path.join(root, 'src/lib/nextgen/document-gate.ts'));
const voiceIntents = loadTs(path.join(root, 'src/lib/nextgen/voice-intents.ts'));
const maintenanceDesk = loadTs(path.join(root, 'src/lib/nextgen/maintenance-desk.ts'));
const assetRegistry = loadTs(path.join(root, 'src/lib/nextgen/asset-registry.ts'));
const procurementMarket = loadTs(path.join(root, 'src/lib/nextgen/procurement-market.ts'));
const complianceCentre = loadTs(path.join(root, 'src/lib/nextgen/compliance-centre.ts'));
const contractRegister = loadTs(path.join(root, 'src/lib/nextgen/contract-register.ts'));
const projectControl = loadTs(path.join(root, 'src/lib/nextgen/project-control.ts'));
const institutionalBenchmark = loadTs(path.join(root, 'src/lib/nextgen/institutional-benchmark.ts'));
const knowledgeCentre = loadTs(path.join(root, 'src/lib/nextgen/knowledge-centre.ts'));

const { CAPABILITIES, resolveCapabilityFlags, isCapabilityEnabled, getCapability } = capabilityRegistry;
const { AUTOMATION_ACTIONS, getAutomationAction, isActionAllowedInWorkflow, listActionsForPermissions } = actionRegistry;
const { validateWorkflowGraph, buildWorkflowRunKey, simulateWorkflowGraph } = workflowGraph;
const { validateFormDefinition, validateFormRecord } = formSchema;
const { simulateInstitution, buildSimulationFingerprint } = simulationEngine;
const { evaluateDocumentGate, buildDocumentFingerprint } = documentGate;
const { VOICE_INTENTS, parseVoiceCommand, voiceExample } = voiceIntents;
const {
  deriveMaintenanceTicket,
  assignMaintenanceTicket,
  closeMaintenanceTicket,
  summariseMaintenanceTickets,
} = maintenanceDesk;
const {
  buildAssetToken,
  normaliseAssetCode,
  addCustodyEvent,
  currentAssetCustodian,
  summariseAssetCustody,
} = assetRegistry;
const {
  validateMarketRfq,
  quoteTotals,
  compareMarketQuotes,
  aggregateMarketDemand,
} = procurementMarket;
const {
  classifyComplianceItem,
  summariseCompliance,
  compareComplianceBranches,
  complianceWatchlist,
  requirementBreakdown,
} = complianceCentre;
const {
  contractVersionHash,
  nextContractVersion,
  validateContract,
  assessContract,
  summariseContracts,
  contractRenewalWatchlist,
  contractMilestoneRows,
} = contractRegister;
const {
  validateProjectControl,
  summariseProjectControl,
  projectControlAlerts,
} = projectControl;
const {
  studentBand,
  computeBranchMetrics,
  benchmarkPercentile,
  buildInstitutionalBenchmark,
  BENCHMARK_KPIS,
} = institutionalBenchmark;
const {
  validateKnowledgeArticle,
  knowledgeVersionHash,
  nextKnowledgeVersion,
  assessKnowledgeArticle,
  summariseKnowledge,
  canViewKnowledgeArticle,
  retrieveKnowledgeArticles,
} = knowledgeCentre;

const actions = JSON.parse(JSON.stringify(AUTOMATION_ACTIONS));

test('the registry names all fifteen capabilities with unique ids', () => {
  assert.equal(CAPABILITIES.length, 15);
  const ids = CAPABILITIES.map((item) => item.id).join(',');
  assert.equal(new Set(CAPABILITIES.map((item) => item.id)).size, 15);
  assert.ok(ids.includes('wf') && ids.includes('alum'));
  assert.ok(CAPABILITIES.every((item) => item.phase >= 2 && item.phase <= 6));
});

test('every capability defaults to enabled in Stable 1.0 and explicit kill switches + unknown keys work safely', () => {
  const flags = resolveCapabilityFlags(null);
  assert.equal(CAPABILITIES.every((item) => flags[item.id] === true), true);
  assert.equal(resolveCapabilityFlags({ wf: 'yes', made_up: false }).made_up, undefined);
  assert.equal(isCapabilityEnabled('wf', { wf: false }), false);
  assert.equal(isCapabilityEnabled('wf', null), true);
  assert.equal(isCapabilityEnabled('nope', { nope: true }), false);
});

test('a capability stays off when its dependency is explicitly disabled', () => {
  assert.equal(resolveCapabilityFlags({ wf: false }).nc, false, 'app builder stays off when workflow builder is disabled');
  assert.equal(resolveCapabilityFlags({ wf: true, nc: true }).nc, true);
  assert.equal(resolveCapabilityFlags({ nc: false }).market, false, 'market stays off when app builder is disabled');
  assert.equal(resolveCapabilityFlags({ nc: true, wf: true, market: true }).market, true);
});

test('capability lookup does not invent capabilities', () => {
  assert.equal(getCapability('wf').module, 'Workflows');
  assert.equal(getCapability('unknown'), null);
});

test('the action allowlist never offers money movement or human approval', () => {
  for (const id of ['salary.disburse', 'purchase.order.finalize', 'leave.approve', 'payment.session.verify']) {
    assert.equal(isActionAllowedInWorkflow(id), false, `${id} must stay out of workflows`);
    assert.ok(getAutomationAction(id).blockedReason, `${id} must explain the block`);
  }
  assert.equal(isActionAllowedInWorkflow('notification.send'), true);
  assert.equal(getAutomationAction('made.up'), null);
});

test('actions are filtered by the permissions the caller holds', () => {
  const held = listActionsForPermissions(['communication.send']).map((item) => item.id);
  assert.equal(held.join(','), 'notification.send');
  assert.equal(listActionsForPermissions(null).length, 0);
  assert.ok(listActionsForPermissions(['*']).length >= 5);
});

test('a valid event to action workflow passes', () => {
  const result = validateWorkflowGraph(
    {
      nodes: [
        { id: 'start', type: 'event', label: 'Leave approved' },
        { id: 'notify', type: 'action', actionId: 'notification.send' },
      ],
      edges: [{ from: 'start', to: 'notify' }],
    },
    actions
  );
  assert.equal(result.valid, true);
  assert.equal(result.entryNodeId, 'start');
  assert.equal(result.errors.length, 0);
});

test('a circular workflow is blocked', () => {
  const result = validateWorkflowGraph(
    {
      nodes: [
        { id: 'start', type: 'event' },
        { id: 'a', type: 'condition' },
        { id: 'b', type: 'condition' },
      ],
      edges: [
        { from: 'start', to: 'a' },
        { from: 'a', to: 'b' },
        { from: 'b', to: 'a' },
      ],
    },
    actions
  );
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes('Circular')));
});

test('unknown and forbidden actions are rejected', () => {
  const unknown = validateWorkflowGraph(
    {
      nodes: [
        { id: 'start', type: 'event' },
        { id: 'x', type: 'action', actionId: 'not.real' },
      ],
      edges: [{ from: 'start', to: 'x' }],
    },
    actions
  );
  assert.equal(unknown.valid, false);
  assert.ok(unknown.errors.some((error) => error.includes('unknown action')));

  const forbidden = validateWorkflowGraph(
    {
      nodes: [
        { id: 'start', type: 'event' },
        { id: 'pay', type: 'action', actionId: 'salary.disburse' },
      ],
      edges: [{ from: 'start', to: 'pay' }],
    },
    actions
  );
  assert.equal(forbidden.valid, false);
  assert.ok(forbidden.errors.some((error) => error.includes('cannot run from a workflow')));
});

test('duplicate ids, several events and unknown edges are rejected', () => {
  const result = validateWorkflowGraph(
    {
      nodes: [
        { id: 'start', type: 'event' },
        { id: 'start', type: 'event' },
        { id: 'action', type: 'action', actionId: 'notification.send' },
      ],
      edges: [{ from: 'start', to: 'ghost' }],
    },
    actions
  );
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes('Duplicate node id')));
  assert.ok(result.errors.some((error) => error.includes('only one event node')));
  assert.ok(result.errors.some((error) => error.includes('unknown node')));
});

test('an unreachable node is reported as a warning', () => {
  const result = validateWorkflowGraph(
    {
      nodes: [
        { id: 'start', type: 'event' },
        { id: 'notify', type: 'action', actionId: 'notification.send' },
        { id: 'orphan', type: 'condition' },
      ],
      edges: [{ from: 'start', to: 'notify' }],
    },
    actions
  );
  assert.equal(result.valid, true);
  assert.ok(result.warnings.some((warning) => warning.includes('not reachable')));
});

test('a replayed event produces the same run key and a new event does not', () => {
  const base = { branchId: 'B1', workflowId: 'WF1', workflowVersion: 3, eventId: 'EV1', nodeId: 'notify' };
  assert.equal(buildWorkflowRunKey(base), buildWorkflowRunKey({ ...base }));
  assert.notEqual(buildWorkflowRunKey(base), buildWorkflowRunKey({ ...base, eventId: 'EV2' }));
  assert.notEqual(buildWorkflowRunKey(base), buildWorkflowRunKey({ ...base, nodeId: 'other' }));
  assert.match(buildWorkflowRunKey(base), /^[0-9a-f]{16}$/);
});

const simulationIdentity = { branchId: 'B1', workflowId: 'WF1', workflowVersion: 1, eventId: 'EV1' };

function chainGraph({ withCondition = false } = {}) {
  const nodes = [
    { id: 'start', type: 'event', label: 'Leave approved' },
    { id: 'notify', type: 'action', label: 'Notify', actionId: 'notification.send' },
  ];
  const edges = [{ from: 'start', to: 'notify' }];
  if (withCondition) {
    nodes.splice(1, 0, {
      id: 'amount',
      type: 'condition',
      label: 'amount >= 10000',
      field: 'amount',
      operator: 'gte',
      value: 10000,
    });
    edges.length = 0;
    edges.push({ from: 'start', to: 'amount' }, { from: 'amount', to: 'notify' });
  }
  return { nodes, edges };
}

test('simulation plans allowlisted actions and returns their run keys', () => {
  const result = simulateWorkflowGraph(chainGraph(), actions, {
    event: { amount: 25000 },
    workflow: simulationIdentity,
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.plannedActions.join(','), 'notification.send');
  const planned = result.steps.find((step) => step.outcome === 'planned');
  assert.match(planned.runKey, /^[0-9a-f]{16}$/);
});

test('simulation stops at a failed condition and runs nothing', () => {
  const result = simulateWorkflowGraph(chainGraph({ withCondition: true }), actions, {
    event: { amount: 500 },
    workflow: simulationIdentity,
  });
  assert.equal(result.status, 'stopped');
  assert.equal(result.plannedActions.length, 0);
  assert.ok(result.steps.some((step) => step.outcome === 'failed'));
});

test('simulation passes when the condition is met', () => {
  const result = simulateWorkflowGraph(chainGraph({ withCondition: true }), actions, {
    event: { amount: 25000 },
    workflow: simulationIdentity,
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.plannedActions.join(','), 'notification.send');
});

const goodForm = () => ({
  title: 'Branch infrastructure census',
  kind: 'register',
  audience: ['branch'],
  fields: [
    { id: 'entry_date', label: 'Entry date', type: 'date', required: true },
    { id: 'rooms', label: 'Rooms', type: 'number', required: true },
    { id: 'condition', label: 'Condition', type: 'select', required: true, options: ['Good', 'Repair needed'] },
    { id: 'notes', label: 'Notes', type: 'textarea', required: false },
  ],
});

test('the app builder capability stays off until nc and its dependency are on', () => {
  const passesWithoutFlags = validateFormDefinition(goodForm(), actions);
  assert.equal(passesWithoutFlags.valid, true, 'shape-only validation does not need flags');

  const dependencyOff = validateFormDefinition(goodForm(), actions, { wf: true });
  assert.equal(dependencyOff.valid, false);
  assert.ok(dependencyOff.errors.join(' ').includes('nc'));

  const enabled = validateFormDefinition(goodForm(), actions, { wf: true, nc: true });
  assert.equal(enabled.valid, true);
});

test('a form needs a title, an audience and at least one field', () => {
  const empty = validateFormDefinition({ title: '', kind: 'form', audience: [], fields: [] }, actions);
  assert.equal(empty.valid, false);
  const joined = empty.errors.join(' ');
  assert.ok(joined.includes('title'));
  assert.ok(joined.includes('audience'));
  assert.ok(joined.includes('at least one field'));
});

test('duplicate ids, bad ids and one-option choices are rejected', () => {
  const result = validateFormDefinition(
    {
      title: 'Bad form',
      kind: 'form',
      audience: ['branch'],
      fields: [
        { id: 'same', label: 'One', type: 'text', required: false },
        { id: 'same', label: 'Two', type: 'text', required: false },
        { id: '9bad', label: 'Three', type: 'text', required: false },
        { id: 'choice', label: 'Choice', type: 'select', required: false, options: ['Only'] },
      ],
    },
    actions
  );
  assert.equal(result.valid, false);
  const joined = result.errors.join(' ');
  assert.ok(joined.includes('Duplicate field id'));
  assert.ok(joined.includes('must start with a letter'));
  assert.ok(joined.includes('at least two options'));
});

test('a form cannot attach money movement or an unknown action', () => {
  const blocked = validateFormDefinition(
    { ...goodForm(), submitActionId: 'salary.disburse' },
    actions
  );
  assert.equal(blocked.valid, false);
  assert.ok(blocked.errors.join(' ').includes('blocked'));

  const allowed = validateFormDefinition(
    { ...goodForm(), submitActionId: 'maintenance.ticket.create' },
    actions
  );
  assert.equal(allowed.valid, true, allowed.errors.join(' '));

  const unknown = validateFormDefinition({ ...goodForm(), submitActionId: 'fake.action' }, actions);
  assert.equal(unknown.valid, false);
  assert.ok(unknown.errors.join(' ').includes('Unknown submit action'));
});

test('a register with no date field gives a warning, not an error', () => {
  const result = validateFormDefinition(
    {
      title: 'No-date register',
      kind: 'register',
      audience: ['admin'],
      fields: [{ id: 'name', label: 'Name', type: 'text', required: true }],
    },
    actions
  );
  assert.equal(result.valid, true);
  assert.ok(result.warnings.join(' ').includes('date'));
});

test('a record is checked against the published schema', () => {
  const definition = goodForm();
  const valid = validateFormRecord(definition, {
    entry_date: '2026-12-13',
    rooms: '12',
    condition: 'Good',
    notes: '  All clear  ',
  });
  assert.equal(valid.valid, true, valid.errors.join(' '));
  assert.equal(valid.values.rooms, 12);
  assert.equal(valid.values.notes, 'All clear');

  const missing = validateFormRecord(definition, { entry_date: '2026-12-13' });
  assert.equal(missing.valid, false);
  assert.ok(missing.errors.join(' ').includes('Rooms is required'));

  const wrong = validateFormRecord(definition, {
    entry_date: '13/12/2026',
    rooms: 'many',
    condition: 'Perfect',
    extra: 'not allowed',
  });
  assert.equal(wrong.valid, false);
  const joined = wrong.errors.join(' ');
  assert.ok(joined.includes('Rooms must be a number'));
  assert.ok(joined.includes('Entry date must be a date'));
  assert.ok(joined.includes('must be one of'));
  assert.ok(joined.includes('Unknown field'));
});

test('a required yes/no field must be confirmed', () => {
  const definition = {
    title: 'Consent',
    kind: 'form',
    audience: ['staff'],
    fields: [{ id: 'agree', label: 'Agree', type: 'checkbox', required: true }],
  };
  assert.equal(validateFormRecord(definition, { agree: false }).valid, false);
  assert.equal(validateFormRecord(definition, { agree: true }).valid, true);
  const result = validateFormRecord(definition, { agree: 'yes' });
  assert.equal(result.valid, false);
  assert.ok(result.errors.join(' ').includes('must be yes or no'));
});

const baseline = {
  salaryMonthly: 1000000,
  feeMonthly: 900000,
  otherIncomeMonthly: 300000,
  otherExpenseMonthly: 150000,
  students: 1000,
  staff: 100,
};

const levers = {
  salaryChangePct: 0,
  staffChange: 0,
  feeChangePct: 0,
  studentChange: 0,
  otherIncomeChangePct: 0,
  otherExpenseChangePct: 0,
  months: 12,
  oneTimeCost: 0,
  oneTimeMonth: 1,
};

test('an unchanged scenario returns the baseline net', () => {
  const result = simulateInstitution(baseline, levers);
  assert.equal(result.status, 'ok', result.errors.join(' '));
  assert.equal(result.rows.length, 12);
  assert.equal(result.baselineAnnualNet, result.totals.net);
  assert.equal(result.annualNetDelta, 0);
  assert.equal(result.rows[0].net, baseline.feeMonthly + baseline.otherIncomeMonthly - baseline.salaryMonthly - baseline.otherExpenseMonthly);
});

test('missing baseline data is unavailable, not zero', () => {
  const result = simulateInstitution({ ...baseline, students: NaN }, levers);
  assert.equal(result.status, 'invalid');
  assert.equal(result.rows.length, 0);
  assert.equal(result.totals, null);
  assert.equal(result.baselineAnnualNet, null);
  assert.ok(result.errors.join(' ').includes('unavailable'));
});

test('a salary rise and a new hire change the projected cost', () => {
  const result = simulateInstitution(baseline, { ...levers, salaryChangePct: 10, staffChange: 10 });
  assert.equal(result.status, 'ok');
  // 10 staff added to 100 at 10% rise: 10000 per staff * 110 staff.
  assert.equal(result.rows[0].salaryCost, Math.round((baseline.salaryMonthly / baseline.staff) * 110 * 1.1));
  assert.ok(result.totals.net < result.baselineAnnualNet);
  assert.equal(result.annualNetDelta, result.totals.net - result.baselineAnnualNet);
});

test('fee change follows the student count', () => {
  const result = simulateInstitution(baseline, { ...levers, studentChange: 100, feeChangePct: 5 });
  assert.equal(result.status, 'ok');
  // 1100 students at 900 per student plus 5 percent.
  assert.equal(result.rows[0].feeIncome, Math.round(900 * 1100 * 1.05));
});

test('a one-time cost lands in one month only', () => {
  const result = simulateInstitution(baseline, { ...levers, months: 3, oneTimeCost: 500000, oneTimeMonth: 2 });
  assert.equal(result.status, 'ok');
  const costs = result.rows.map((row) => row.oneTimeCost).join(',');
  assert.equal(costs, '0,500000,0');
  assert.equal(result.rows[1].cumulative, result.rows[0].cumulative + result.rows[1].net);
});

test('several students and staff cannot be removed below zero', () => {
  const result = simulateInstitution(baseline, { ...levers, staffChange: -500 });
  assert.equal(result.status, 'invalid');
  assert.ok(result.errors.join(' ').includes('more staff'));
});

test('the projection warns when fee income does not cover salary', () => {
  const result = simulateInstitution({ ...baseline, feeMonthly: 500000 }, { ...levers, months: 3 });
  assert.equal(result.status, 'ok');
  assert.ok(result.warnings.join(' ').includes('covers 50% of the monthly salary cost'));
});

test('the same inputs always give the same run fingerprint', () => {
  assert.equal(buildSimulationFingerprint(baseline, levers), buildSimulationFingerprint({ ...baseline }, { ...levers }));
  assert.notEqual(
    buildSimulationFingerprint(baseline, levers),
    buildSimulationFingerprint(baseline, { ...levers, feeChangePct: 1 })
  );
  assert.match(buildSimulationFingerprint(baseline, levers), /^[0-9a-f]{16}$/);
});

const scannedBill = {
  vendorName: 'Punjab Stationers',
  billNumber: 'INV-2026-77',
  billDate: '2026-12-01',
  taxableValue: 1000,
  cgstAmount: 90,
  sgstAmount: 90,
  totalAmount: 1180,
  confidence: { vendorName: 'high', billNumber: 'high', billDate: 'high', totalAmount: 'high' },
};

test('a complete, consistent bill passes the gate', () => {
  const result = evaluateDocumentGate(scannedBill);
  assert.equal(result.status, 'ready', result.issues.map((issue) => issue.message).join(' '));
  assert.equal(result.issues.length, 0);
  assert.match(result.fingerprint, /^[0-9a-f]{16}$/);
});

test('a missing required field blocks the bill', () => {
  const result = evaluateDocumentGate({ ...scannedBill, billNumber: '' });
  assert.equal(result.status, 'blocked');
  assert.equal(result.requiredMissing.join(','), 'billNumber');
  assert.ok(result.issues.some((issue) => issue.code === 'missing'));
});

test('the same bill number, date and total is a duplicate', () => {
  const first = buildDocumentFingerprint(scannedBill);
  const result = evaluateDocumentGate(scannedBill, { existingFingerprints: [first] });
  assert.equal(result.status, 'blocked');
  assert.ok(result.issues.some((issue) => issue.code === 'duplicate'));

  const other = evaluateDocumentGate({ ...scannedBill, billNumber: 'INV-2026-78' });
  assert.equal(other.status, 'ready');
});

test('a low-confidence required field needs review, not a block', () => {
  const result = evaluateDocumentGate({
    ...scannedBill,
    confidence: { ...scannedBill.confidence, vendorName: 'low' },
  });
  assert.equal(result.status, 'review');
  assert.ok(result.issues.some((issue) => issue.code === 'low-confidence'));
});

test('a total that does not match taxable value plus tax needs review', () => {
  const result = evaluateDocumentGate({ ...scannedBill, totalAmount: 1500 });
  assert.equal(result.status, 'review');
  assert.ok(result.issues.some((issue) => issue.code === 'total-mismatch'));
});

test('missing total keeps the bill blocked even when the numbers are odd', () => {
  const result = evaluateDocumentGate({ ...scannedBill, totalAmount: null, taxableValue: null });
  assert.equal(result.status, 'blocked');
  assert.ok(result.requiredMissing.includes('totalAmount'));
});

test('every voice intent opens an allowlisted screen', () => {
  assert.ok(VOICE_INTENTS.length >= 10);
  const routes = VOICE_INTENTS.map((intent) => intent.route);
  assert.equal(new Set(VOICE_INTENTS.map((intent) => intent.id)).size, VOICE_INTENTS.length);
  assert.ok(routes.every((route) => route.startsWith('/dashboard/')));
});

test('voice matches English, Hindi and Punjabi screen names', () => {
  const english = parseVoiceCommand('open fees', 'en');
  assert.equal(english.status, 'ready');
  assert.equal(english.route, '/dashboard/fee-management');
  assert.equal(english.requiresConfirmation, false);

  const hindi = parseVoiceCommand('वेतन खोलो', 'hi');
  assert.equal(hindi.status, 'ready');
  assert.equal(hindi.route, '/dashboard/salary');

  const punjabi = parseVoiceCommand('ਹਾਜ਼ਰੀ ਖੋਲ੍ਹੋ', 'pa');
  assert.equal(punjabi.status, 'ready');
  assert.equal(punjabi.route, '/dashboard/attendance');
});

test('voice never pays, approves, posts or deletes', () => {
  for (const [phrase, language] of [
    ['approve the leave', 'en'],
    ['make payment now', 'en'],
    ['भुगतान करो', 'hi'],
    ['ਮਨਜ਼ੂਰੀ ਦਿਓ', 'pa'],
  ]) {
    const result = parseVoiceCommand(phrase, language);
    assert.equal(result.status, 'blocked', phrase);
    assert.equal(result.route, null);
  }
});

test('an unknown phrase stays unclear and does not guess a screen', () => {
  const result = parseVoiceCommand('purple elephant', 'en');
  assert.equal(result.status, 'unclear');
  assert.equal(result.route, null);
  assert.ok(result.suggestions.length > 0);
});

test('a blank command and a wrong language value are handled safely', () => {
  const blank = parseVoiceCommand('   ', 'en');
  assert.equal(blank.status, 'unclear');
  const odd = parseVoiceCommand('open budget', 'klingon');
  assert.equal(odd.language, 'en');
  assert.equal(odd.status, 'ready');
  assert.ok(voiceExample('pa', 'budgets').includes('ਬਜਟ'));
});

const ticketRecord = {
  id: 'IR-1',
  title: 'Water pump not working',
  location: 'Hostel block B',
  condition: 'Unsafe',
  status: 'Open',
  metadata: {},
};

test('an unsafe maintenance record becomes a critical new ticket', () => {
  const ticket = deriveMaintenanceTicket(ticketRecord, '2026-12-13T10:00:00.000Z');
  assert.equal(ticket.state, 'New');
  assert.equal(ticket.priority, 'Critical');
  assert.equal(ticket.overdue, false);
});

test('assignment sets an SLA deadline and moves the ticket to assigned', () => {
  const assigned = assignMaintenanceTicket(ticketRecord, {
    assignedToName: 'Electrician team',
    slaHours: 48,
    now: '2026-12-13T10:00:00.000Z',
  });
  assert.equal(assigned.status, 'In progress');
  assert.equal(assigned.metadata.slaHours, 48);
  assert.equal(assigned.metadata.slaDueAt, '2026-12-15T10:00:00.000Z');

  const ticket = deriveMaintenanceTicket(
    { ...ticketRecord, status: assigned.status, metadata: assigned.metadata },
    '2026-12-16T10:00:00.000Z'
  );
  assert.equal(ticket.state, 'Assigned');
  assert.equal(ticket.overdue, true);
  assert.equal(ticket.overdueDays, 1);
});

test('an explicit due date is used as the SLA deadline', () => {
  const ticket = deriveMaintenanceTicket(
    { ...ticketRecord, dueDate: '2026-12-20' },
    '2026-12-21T09:00:00.000Z'
  );
  assert.equal(ticket.overdue, true);
  assert.equal(ticket.slaDueAt, '2026-12-20T23:59:59.000Z');
});

test('closure without a note or evidence fails', () => {
  const empty = closeMaintenanceTicket({ notes: 'Done', evidence: '' });
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.join(' ').includes('evidence'));
  assert.ok(empty.errors.join(' ').includes('10 characters'));
  assert.equal(Object.keys(empty.metadata).length, 0);
});

test('closure with a note and evidence returns the audit fields', () => {
  const result = closeMaintenanceTicket({
    notes: 'Replaced the motor bearing and tested the pump for one hour.',
    evidence: 'PHOTO-PUMP-77 / work order WO-22',
    closedBy: 'U1',
    closedByName: 'Branch Manager',
    now: '2026-12-14T09:00:00.000Z',
  });
  assert.equal(result.valid, true);
  assert.equal(result.metadata.closedBy, 'U1');
  assert.equal(result.metadata.closedAt, '2026-12-14T09:00:00.000Z');

  const ticket = deriveMaintenanceTicket(
    { ...ticketRecord, status: 'Closed', metadata: result.metadata },
    '2026-12-15T09:00:00.000Z'
  );
  assert.equal(ticket.state, 'Closed');
  assert.equal(ticket.hasClosureEvidence, true);
});

test('the desk summary counts open, unassigned and overdue tickets', () => {
  const tickets = [
    deriveMaintenanceTicket({ ...ticketRecord, id: 'A' }, '2026-12-13T10:00:00.000Z'),
    deriveMaintenanceTicket(
      { ...ticketRecord, id: 'B', status: 'In progress', dueDate: '2026-12-01', metadata: { assignedToName: 'Team' } },
      '2026-12-13T10:00:00.000Z'
    ),
    deriveMaintenanceTicket({ ...ticketRecord, id: 'C', status: 'Closed' }, '2026-12-13T10:00:00.000Z'),
  ];
  const summary = summariseMaintenanceTickets(tickets);
  assert.equal(summary.open, 2);
  assert.equal(summary.unassigned, 1);
  assert.equal(summary.overdue, 1);
  assert.equal(summary.closed, 1);
});

test('an asset token is opaque, stable and free of asset details', () => {
  const token = buildAssetToken('B1|SGPC-AST-2026-0001');
  assert.match(token, /^asset_[0-9a-f]{16}$/);
  assert.equal(token, buildAssetToken('b1|sgpc-ast-2026-0001'));
  assert.notEqual(token, buildAssetToken('B1|SGPC-AST-2026-0002'));
  assert.ok(!token.toLowerCase().includes('sgpc'));
});

test('a scan accepts a token, an old code or a plain tag', () => {
  const token = buildAssetToken('asset-1');
  assert.equal(normaliseAssetCode(token).kind, 'token');
  assert.equal(normaliseAssetCode(token).token, token);

  const legacy = normaliseAssetCode('SGPC_ASSET:SGPC-AST-2026-0007|Water pump|Hostel');
  assert.equal(legacy.kind, 'legacy');
  assert.equal(legacy.legacyTag, 'SGPC-AST-2026-0007');

  assert.equal(normaliseAssetCode('sgpc-ast-2026-0009').kind, 'legacy');
  assert.equal(normaliseAssetCode('not a code').kind, 'invalid');
  assert.equal(normaliseAssetCode('').kind, 'invalid');
});

test('issue, transfer and return need a custodian', () => {
  const missing = addCustodyEvent([], { type: 'Issued', note: '' });
  assert.equal(missing.valid, false);
  assert.ok(missing.errors.join(' ').includes('custodian'));

  const ok = addCustodyEvent([], { type: 'Issued', custodianName: 'Store keeper', location: 'Store', actorUid: 'U1' });
  assert.equal(ok.valid, true);
  assert.equal(ok.events.length, 1);
  assert.match(ok.events[0].id, /^evt_/);
});

test('a disposal proposal needs a reason and an amount', () => {
  const bad = addCustodyEvent([], { type: 'Disposal Proposed', note: 'old', amount: -5 });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.join(' ').includes('reason'));
  assert.ok(bad.errors.join(' ').includes('amount'));

  const good = addCustodyEvent([], {
    type: 'Disposal Proposed',
    note: 'Motor burnt beyond economic repair.',
    amount: 1500,
    actorName: 'Branch Manager',
  });
  assert.equal(good.valid, true);
  assert.equal(good.events[0].amount, 1500);
});

test('the latest transfer sets the custodian and a return clears it', () => {
  const first = addCustodyEvent([], { type: 'Issued', custodianName: 'A', at: '2026-01-01T10:00:00.000Z' }).events;
  const second = addCustodyEvent(first, { type: 'Transferred', custodianName: 'B', at: '2026-02-01T10:00:00.000Z' }).events;
  assert.equal(currentAssetCustodian(second), 'B');
  const third = addCustodyEvent(second, { type: 'Returned', custodianName: 'B', at: '2026-03-01T10:00:00.000Z' }).events;
  assert.equal(currentAssetCustodian(third), null);
});

test('the custody summary counts events and recent verification', () => {
  let events = addCustodyEvent([], { type: 'Issued', custodianName: 'A', at: '2026-01-01T10:00:00.000Z' }).events;
  events = addCustodyEvent(events, { type: 'Verified', at: '2026-06-01T10:00:00.000Z' }).events;
  events = addCustodyEvent(events, {
    type: 'Disposal Proposed',
    note: 'Damaged beyond repair after flood.',
    amount: 0,
    at: '2026-07-01T10:00:00.000Z',
  }).events;
  const summary = summariseAssetCustody(events, '2026-12-13T00:00:00.000Z');
  assert.equal(summary.issued, 1);
  assert.equal(summary.verified, 1);
  assert.equal(summary.disposalProposals, 1);
  assert.equal(summary.verifiedInLastYear, true);
  assert.equal(summariseAssetCustody(events, '2028-12-13T00:00:00.000Z').verifiedInLastYear, false);
});

const marketRfq = {
  title: 'Langar utensils',
  dueDate: '2026-12-31',
  items: [
    { id: 'i1', description: 'Steel plate', quantity: 100, unit: 'piece' },
    { id: 'i2', description: 'Kadhai', quantity: 2, unit: 'piece' },
  ],
  invitedVendors: ['Vendor A', 'Vendor B'],
  status: 'Open',
};

test('an RFQ needs a title, a due date, items and invited vendors', () => {
  assert.equal(validateMarketRfq(marketRfq).valid, true);
  const empty = validateMarketRfq({ title: '', items: [], invitedVendors: [] });
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.join(' ').includes('title'));
  assert.ok(empty.errors.join(' ').includes('due date'));
  assert.ok(empty.errors.join(' ').includes('item'));
  assert.ok(empty.errors.join(' ').includes('vendor'));
  const badQty = validateMarketRfq({ ...marketRfq, items: [{ id: 'i1', description: 'Plate', quantity: 0, unit: 'piece' }] });
  assert.equal(badQty.valid, false);
});

test('an incomplete quote has no total', () => {
  const quote = { vendorName: 'Vendor A', deliveryDays: 3, lines: [{ itemId: 'i1', unitPrice: 50 }] };
  const totals = quoteTotals(marketRfq, quote);
  assert.equal(totals.complete, false);
  assert.equal(totals.total, null);
  assert.equal(totals.missingPrices.join('|'), 'Kadhai');

  const full = quoteTotals(marketRfq, {
    vendorName: 'Vendor A',
    deliveryDays: 3,
    lines: [{ itemId: 'i1', unitPrice: 50 }, { itemId: 'i2', unitPrice: 1200.5 }],
  });
  assert.equal(full.complete, true);
  assert.equal(full.total, 7401);
});

test('only complete quotes are ranked and the spread is reported', () => {
  const comparison = compareMarketQuotes(marketRfq, [
    { vendorName: 'High', deliveryDays: 5, lines: [{ itemId: 'i1', unitPrice: 60 }, { itemId: 'i2', unitPrice: 1500 }] },
    { vendorName: 'Missing', deliveryDays: 2, lines: [{ itemId: 'i1', unitPrice: 10 }] },
    { vendorName: 'Low', deliveryDays: 9, lines: [{ itemId: 'i1', unitPrice: 45 }, { itemId: 'i2', unitPrice: 1100 }] },
  ]);
  assert.equal(comparison.rows.map((row) => row.vendorName).join('|'), 'Low|High|Missing');
  assert.equal(comparison.lowestTotal, 6700);
  assert.equal(comparison.highestTotal, 9000);
  assert.equal(comparison.savings, 2300);
  assert.equal(comparison.incompleteCount, 1);
});

test('open demand combines matching items and skips awarded RFQs', () => {
  const demand = aggregateMarketDemand([
    marketRfq,
    { ...marketRfq, items: [{ id: 'i1', description: 'Steel Plate', quantity: 50, unit: 'Piece' }] },
    { ...marketRfq, status: 'Awarded', items: [{ id: 'i1', description: 'Steel plate', quantity: 999, unit: 'piece' }] },
  ]);
  const plates = demand.find((row) => row.description.toLowerCase() === 'steel plate');
  assert.ok(plates);
  assert.equal(plates.quantity, 150);
  assert.equal(plates.rfqCount, 2);
  assert.ok(!demand.some((row) => row.quantity >= 999));
});

test('a compliance due date decides overdue, due soon or open', () => {
  const today = '2026-12-13';
  assert.equal(classifyComplianceItem({ status: 'open', dueDate: '2026-12-12' }, today).bucket, 'Overdue');
  assert.equal(classifyComplianceItem({ status: 'open', dueDate: '2026-12-13' }, today).bucket, 'Due Soon');
  assert.equal(classifyComplianceItem({ status: 'open', dueDate: '2026-12-27' }, today).bucket, 'Due Soon');
  assert.equal(classifyComplianceItem({ status: 'open', dueDate: '2026-12-28' }, today).bucket, 'Open');
  assert.equal(classifyComplianceItem({ status: 'open', dueDate: '2026-12-12' }, today).daysUntilDue, -1);
});

test('a missing due date is unavailable, never overdue', () => {
  const assessment = classifyComplianceItem({ status: 'open' }, '2026-12-13');
  assert.equal(assessment.hasDueDate, false);
  assert.equal(assessment.daysUntilDue, null);
  assert.equal(assessment.bucket, 'Open');
  assert.equal(summariseCompliance([{ status: 'open' }], '2026-12-13').noDueDate, 1);
});

test('completed and rejected records do not become overdue', () => {
  assert.equal(classifyComplianceItem({ status: 'resolved', dueDate: '2025-01-01' }, '2026-12-13').bucket, 'Completed');
  assert.equal(classifyComplianceItem({ status: 'closed', dueDate: '2025-01-01' }, '2026-12-13').bucket, 'Completed');
  assert.equal(classifyComplianceItem({ status: 'rejected', dueDate: '2025-01-01' }, '2026-12-13').bucket, 'Rejected');
  assert.equal(classifyComplianceItem({ status: 'awaiting_evidence', dueDate: '2025-01-01' }, '2026-12-13').bucket, 'Overdue');
  assert.equal(classifyComplianceItem({ status: 'awaiting_evidence', dueDate: '2027-02-20' }, '2026-12-13').bucket, 'Awaiting Evidence');
});

test('evidence and owner gaps are reported, including on closed records', () => {
  const gap = classifyComplianceItem({ status: 'open' }, '2026-12-13');
  assert.equal(gap.evidenceMissing, true);
  assert.equal(gap.ownerMissing, true);
  const closedGap = classifyComplianceItem({ status: 'closed', dueDate: '2026-01-01' }, '2026-12-13');
  assert.equal(closedGap.evidenceMissing, true);
  const complete = classifyComplianceItem({ status: 'closed', dueDate: '2026-01-01', owner: 'Bursar', evidenceUrl: 'https://x/y' }, '2026-12-13');
  assert.equal(complete.evidenceMissing, false);
  assert.equal(complete.ownerMissing, false);
});

test('the compliance summary counts buckets and rates', () => {
  const records = [
    { status: 'open', dueDate: '2026-12-01', evidenceUrl: 'e' },
    { status: 'open', dueDate: '2026-12-02' },
    { status: 'open', dueDate: '2026-12-20' },
    { status: 'resolved', dueDate: '2026-11-01', evidenceUrl: 'e' },
    { status: 'rejected' },
  ];
  const summary = summariseCompliance(records, '2026-12-13');
  assert.equal(summary.total, 5);
  assert.equal(summary.overdue, 2);
  assert.equal(summary.dueSoon, 1);
  assert.equal(summary.completed, 1);
  assert.equal(summary.rejected, 1);
  assert.equal(summary.completionRate, 20);
  assert.equal(summary.overdueRate, 40);
  assert.equal(summariseCompliance([], '2026-12-13').completionRate, null);
});

test('branch comparison ranks complete work and excludes small groups', () => {
  const records = [
    ...['a', 'b', 'c'].map((id) => ({ id, branchId: 'A', status: 'open', dueDate: '2026-12-01' })),
    { id: 'd', branchId: 'A', status: 'resolved', dueDate: '2026-12-01' },
    ...['e', 'f', 'g'].map((id) => ({ id, branchId: 'B', status: 'closed', dueDate: '2026-12-01' })),
    { id: 'h', branchId: 'C', status: 'open', dueDate: '2026-12-01' },
  ];
  const comparison = compareComplianceBranches(records, '2026-12-13');
  const byBranch = Object.fromEntries(comparison.rows.map((row) => [row.branchId, row]));
  assert.equal(byBranch.B.rank, 1);
  assert.equal(byBranch.A.rank, 2);
  assert.equal(byBranch.C.comparable, false);
  assert.equal(byBranch.C.rank, null);
  assert.equal(comparison.suppressedCount, 1);
  assert.equal(comparison.comparableCount, 2);
  assert.equal(comparison.bestBranchId, 'B');
  assert.ok(comparison.medianCompletionRate > 60 && comparison.medianCompletionRate < 70);
});

test('the watchlist puts overdue first and leaves closed records out', () => {
  const rows = complianceWatchlist(
    [
      { id: '1', title: 'Later', branchId: 'A', status: 'open', dueDate: '2026-12-20' },
      { id: '2', title: 'Late', branchId: 'A', status: 'open', dueDate: '2026-12-01' },
      { id: '3', title: 'Done', branchId: 'A', status: 'closed', dueDate: '2026-12-01' },
    ],
    '2026-12-13'
  );
  assert.equal(rows.map((row) => row.title).join('|'), 'Late|Later');
});

test('the framework breakdown groups records and sorts by overdue count', () => {
  const rows = requirementBreakdown(
    [
      { status: 'open', framework: 'EPFO', dueDate: '2026-12-01' },
      { status: 'closed', framework: 'EPFO', dueDate: '2026-12-01' },
      { status: 'open', framework: 'CBSE', dueDate: '2026-12-20' },
      { status: 'open' },
    ],
    '2026-12-13'
  );
  assert.equal(rows[0].framework, 'EPFO');
  assert.equal(rows[0].total, 2);
  assert.equal(rows[0].overdue, 1);
  assert.equal(rows[0].completionRate, 50);
  assert.ok(rows.some((row) => row.framework === 'Framework not recorded'));
});

const contractDraft = {
  title: 'Generator AMC',
  counterpartyName: 'Vendor A',
  category: 'AMC',
  startDate: '2026-01-01',
  endDate: '2026-12-31',
  value: 120000,
  renewalNoticeDays: 30,
  milestones: [{ id: 'm1', title: 'Quarterly service', dueDate: '2026-06-30', status: 'Pending' }],
};

test('a contract needs a title, counterparty and ordered dates', () => {
  assert.equal(validateContract(contractDraft).valid, true);
  const empty = validateContract({ title: 'x', counterpartyName: '', startDate: '', endDate: 'bad-date' });
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.join(' ').includes('title'));
  assert.ok(empty.errors.join(' ').includes('counterparty'));
  assert.ok(empty.errors.join(' ').includes('start date'));
  assert.ok(empty.errors.join(' ').includes('end date'));
  const backward = validateContract({ ...contractDraft, startDate: '2026-05-01', endDate: '2026-04-01' });
  assert.equal(backward.valid, false);
  const badMilestone = validateContract({ ...contractDraft, milestones: [{ id: 'm1', title: 'Early', dueDate: '2025-12-01', status: 'Pending' }] });
  assert.equal(badMilestone.valid, false);
});

test('the version hash follows material terms, not progress', () => {
  const base = contractVersionHash(contractDraft);
  assert.equal(base, contractVersionHash({ ...contractDraft }));
  assert.equal(base, contractVersionHash({ ...contractDraft, status: 'Terminated' }));
  assert.equal(
    base,
    contractVersionHash({ ...contractDraft, milestones: [{ id: 'm1', title: 'Quarterly service', dueDate: '2026-06-30', status: 'Met' }] })
  );
  assert.notEqual(base, contractVersionHash({ ...contractDraft, value: 130000 }));
  assert.notEqual(base, contractVersionHash({ ...contractDraft, endDate: '2027-12-31' }));
});

test('an amendment raises the version and keeps the earlier hash', () => {
  const initial = nextContractVersion(null, contractDraft, '2026-01-01T00:00:00.000Z');
  assert.equal(initial.version, 1);
  assert.equal(initial.changed, true);

  const same = nextContractVersion({ ...contractDraft, version: 1, versionHash: initial.versionHash, versionHistory: [] }, contractDraft);
  assert.equal(same.version, 1);
  assert.equal(same.changed, false);
  assert.equal(same.versionHistory.length, 0);

  const amended = nextContractVersion(
    { ...contractDraft, version: 1, versionHash: initial.versionHash, versionHistory: [] },
    { ...contractDraft, value: 150000 },
    '2026-03-01T00:00:00.000Z'
  );
  assert.equal(amended.version, 2);
  assert.equal(amended.changed, true);
  assert.equal(amended.versionHistory.length, 1);
  assert.equal(amended.versionHistory[0].version, 1);
  assert.equal(amended.versionHistory[0].hash, initial.versionHash);
});

test('a contract is expiring, expired, open-ended or terminated by its dates', () => {
  const today = '2026-12-13';
  assert.equal(assessContract(contractDraft, today).bucket, 'Expiring');
  assert.equal(assessContract({ ...contractDraft, endDate: '2026-12-01' }, today).bucket, 'Expired');
  assert.equal(assessContract({ ...contractDraft, endDate: '' }, today).bucket, 'Active');
  assert.equal(assessContract({ ...contractDraft, endDate: '' }, today).hasEndDate, false);
  assert.equal(assessContract({ ...contractDraft, status: 'Draft', endDate: '2025-01-01' }, today).bucket, 'Draft');
  assert.equal(assessContract({ ...contractDraft, status: 'Terminated' }, today).bucket, 'Terminated');
  assert.equal(assessContract({ ...contractDraft, endDate: '2027-06-30' }, today).bucket, 'Active');
});

test('value at risk stays unavailable when no renewal has a value', () => {
  const missing = summariseContracts([
    { ...contractDraft, id: '1', value: null },
    { ...contractDraft, id: '2', endDate: '2026-11-01', value: null },
  ], '2026-12-13');
  assert.equal(missing.renewalDue, 2);
  assert.equal(missing.valueMissing, 2);
  assert.equal(missing.valueAtRisk, null);

  const known = summariseContracts([
    { ...contractDraft, id: '1', value: 1000 },
    { ...contractDraft, id: '2', endDate: '2026-11-01', value: null },
    { ...contractDraft, id: '3', endDate: '2027-11-01', value: 5000 },
  ], '2026-12-13');
  assert.equal(known.valueAtRisk, 1000);
  assert.equal(known.valueMissing, 1);
  assert.equal(known.active, 1);
});

test('the renewal watchlist leaves out active, draft and terminated contracts', () => {
  const rows = contractRenewalWatchlist([
    { ...contractDraft, id: 'a', title: 'Later', endDate: '2026-12-20' },
    { ...contractDraft, id: 'b', title: 'Earlier', endDate: '2026-12-01' },
    { ...contractDraft, id: 'c', title: 'Safe', endDate: '2027-12-01' },
    { ...contractDraft, id: 'd', title: 'Draft', status: 'Draft', endDate: '2026-12-01' },
    { ...contractDraft, id: 'e', title: 'Ended', status: 'Terminated', endDate: '2026-12-01' },
  ], '2026-12-13');
  assert.equal(rows.map((row) => row.title).join('|'), 'Earlier|Later');
});

test('overdue milestones come first and met ones last', () => {
  const rows = contractMilestoneRows(
    {
      ...contractDraft,
      milestones: [
        { id: 'done', title: 'Done', dueDate: '2026-12-01', status: 'Met' },
        { id: 'late', title: 'Late', dueDate: '2026-12-01', status: 'Pending' },
        { id: 'soon', title: 'Soon', dueDate: '2026-12-20', status: 'Pending' },
      ],
    },
    '2026-12-13'
  );
  assert.equal(rows.map((row) => row.title).join('|'), 'Late|Soon|Done');
  assert.equal(rows[0].overdue, true);
});

const projectDraft = {
  projectRecordId: 'proj-1',
  baselineCost: 100000,
  baselineStart: '2026-07-01',
  baselineEnd: '2026-12-31',
  variationCapPercent: 10,
  ledgerActual: 60000,
  milestones: [
    { id: 'm1', title: 'Foundation', dueDate: '2026-12-01', status: 'Planned' },
    { id: 'm2', title: 'Handover', dueDate: '2026-12-20', status: 'Planned' },
    { id: 'm3', title: 'Design', dueDate: '2026-08-01', status: 'Met' },
  ],
  variations: [
    { id: 'v1', title: 'Extra flooring', amount: 15000, approved: true },
    { id: 'v2', title: 'Signage', amount: 5000, approved: false },
  ],
  certifications: [
    { id: 'c1', date: '2026-11-01', amount: 40000 },
    { id: 'c2', date: '2026-12-01', amount: 10000 },
  ],
};

test('project control needs a project, valid cap and dated evidence', () => {
  assert.equal(validateProjectControl(projectDraft).valid, true);
  const empty = validateProjectControl({ projectRecordId: '', variationCapPercent: 200 });
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.join(' ').includes('construction project'));
  assert.ok(empty.errors.join(' ').includes('variation cap'));
  const badMilestone = validateProjectControl({ ...projectDraft, milestones: [{ id: 'm1', title: 'No date', dueDate: '', status: 'Planned' }] });
  assert.equal(badMilestone.valid, false);
  const badCert = validateProjectControl({ ...projectDraft, certifications: [{ id: 'c1', date: '2026-12-01', amount: 0 }] });
  assert.equal(badCert.valid, false);
});

test('only approved variations enter the revised budget', () => {
  const summary = summariseProjectControl(projectDraft, '2026-12-13');
  assert.equal(summary.baselineCost, 100000);
  assert.equal(summary.approvedVariations, 15000);
  assert.equal(summary.pendingVariations, 1);
  assert.equal(summary.revisedBudget, 115000);
  assert.equal(summary.variationPercent, 15);
  assert.equal(summary.capBreached, true);
  assert.equal(summary.certifiedTotal, 50000);
  assert.equal(summary.utilisation, 43.5);
  assert.equal(summary.variance, 65000);
});

test('a missing baseline or certification is unavailable, not zero', () => {
  const noBaseline = summariseProjectControl({ projectRecordId: 'p', certifications: projectDraft.certifications }, '2026-12-13');
  assert.equal(noBaseline.revisedBudget, null);
  assert.equal(noBaseline.variationPercent, null);
  assert.equal(noBaseline.capBreached, false);
  assert.equal(noBaseline.certifiedTotal, 50000);

  const noCertified = summariseProjectControl({ ...projectDraft, certifications: [] }, '2026-12-13');
  assert.equal(noCertified.certifiedTotal, null);
  assert.equal(noCertified.utilisation, null);
  assert.equal(noCertified.variance, null);
  assert.equal(noCertified.ledgerVariance, null);
});

test('the ledger actual cross-checks certified work', () => {
  const normal = summariseProjectControl(projectDraft, '2026-12-13');
  assert.equal(normal.ledgerActual, 60000);
  assert.equal(normal.ledgerVariance, 10000);
  assert.equal(normal.certificationExceedsLedger, false);

  const excess = summariseProjectControl({ ...projectDraft, ledgerActual: 30000 }, '2026-12-13');
  assert.equal(excess.ledgerVariance, -20000);
  assert.equal(excess.certificationExceedsLedger, true);
  assert.ok(projectControlAlerts({ ...projectDraft, ledgerActual: 30000 }, '2026-12-13').some((alert) => alert.includes('ledger actual')));
});

test('milestones and the baseline end raise control alerts', () => {
  const summary = summariseProjectControl(projectDraft, '2026-12-13');
  assert.equal(summary.milestonesTotal, 3);
  assert.equal(summary.milestonesMet, 1);
  assert.equal(summary.milestonesOverdue, 1);
  assert.equal(summary.nextMilestone.dueDate, '2026-12-01');
  const alerts = projectControlAlerts(projectDraft, '2026-12-13');
  assert.ok(alerts.some((alert) => alert.includes('variations')));
  assert.ok(alerts.some((alert) => alert.includes('milestone')));
  assert.ok(alerts.some((alert) => alert.includes('await approval')));

  const overdueEnd = projectControlAlerts({ ...projectDraft, baselineEnd: '2026-11-01' }, '2026-12-13');
  assert.ok(overdueEnd.some((alert) => alert.includes('baseline end date')));
});

test('student bands and normalised metrics use the existing counts', () => {
  assert.equal(studentBand(0), 'Unknown');
  assert.equal(studentBand(null), 'Unknown');
  assert.equal(studentBand(299), 'Small');
  assert.equal(studentBand(300), 'Medium');
  assert.equal(studentBand(1000), 'Large');
  const metrics = computeBranchMetrics({ branchId: 'B1', branchName: 'B1', students: 500, staff: 25, assets: 300, purchaseSpend: 100000 });
  assert.equal(metrics.staffPer100, 5);
  assert.equal(metrics.assetsPer100, 60);
  assert.equal(metrics.spendPerStudent, 200);
});

test('a missing or zero student count gives no ratio', () => {
  const zero = computeBranchMetrics({ branchId: 'B1', branchName: 'B1', students: 0, staff: 5, assets: 10, purchaseSpend: 1000 });
  assert.equal(zero.students, null);
  assert.equal(zero.staffPer100, null);
  assert.equal(zero.spendPerStudent, null);
  const missing = computeBranchMetrics({ branchId: 'B1', branchName: 'B1', students: 100, staff: null, assets: 10, purchaseSpend: null });
  assert.equal(missing.staffPer100, null);
  assert.equal(missing.assetsPer100, 10);
  assert.equal(missing.spendPerStudent, null);
});

test('the percentile is direction aware', () => {
  assert.equal(benchmarkPercentile(10, [10, 20, 30, 40], 'lower'), 87.5);
  assert.equal(benchmarkPercentile(40, [10, 20, 30, 40], 'lower'), 12.5);
  assert.equal(benchmarkPercentile(40, [10, 20, 30, 40], 'higher'), 87.5);
  assert.equal(benchmarkPercentile(20, [20, 20, 20], 'higher'), 50);
});

test('a cohort below four branches hides its median and rank', () => {
  const inputs = [
    { branchId: 'A', branchName: 'A', students: 400, staff: 20, assets: 100, purchaseSpend: 40000 },
    { branchId: 'B', branchName: 'B', students: 450, staff: 18, assets: 120, purchaseSpend: 45000 },
    { branchId: 'C', branchName: 'C', students: 500, staff: 30, assets: 90, purchaseSpend: 50000 },
  ];
  const result = buildInstitutionalBenchmark(inputs);
  const cohort = result.cohorts.find((entry) => entry.band === 'Medium');
  assert.ok(cohort);
  assert.equal(cohort.comparable, false);
  assert.equal(cohort.medians.staffPer100, null);
  assert.equal(cohort.rows.every((row) => row.rank === null), true);
  assert.equal(result.comparableBranchCount, 0);
});

test('a full cohort gets medians, scores and a rank', () => {
  const inputs = [
    { branchId: 'A', branchName: 'Alpha', students: 500, staff: 10, assets: 100, purchaseSpend: 50000 },
    { branchId: 'B', branchName: 'Beta', students: 520, staff: 20, assets: 100, purchaseSpend: 52000 },
    { branchId: 'C', branchName: 'Gamma', students: 540, staff: 30, assets: 100, purchaseSpend: 54000 },
    { branchId: 'D', branchName: 'Delta', students: 560, staff: 40, assets: 100, purchaseSpend: 56000 },
  ];
  const result = buildInstitutionalBenchmark(inputs);
  const cohort = result.cohorts.find((entry) => entry.band === 'Medium');
  assert.equal(cohort.comparable, true);
  assert.equal(cohort.rows[0].branchName, 'Alpha');
  assert.equal(cohort.rows[0].rank, 1);
  assert.ok(cohort.rows[0].score > cohort.rows[3].score);
  assert.ok(cohort.medians.staffPer100 !== null);
  assert.equal(result.comparableBranchCount, 4);
});

test('a small branch hides its ratios and is not ranked', () => {
  const inputs = [
    { branchId: 'A', branchName: 'Alpha', students: 100, staff: 10, assets: 100, purchaseSpend: 50000 },
    { branchId: 'B', branchName: 'Beta', students: 120, staff: 20, assets: 100, purchaseSpend: 52000 },
    { branchId: 'C', branchName: 'Gamma', students: 150, staff: 30, assets: 100, purchaseSpend: 54000 },
    { branchId: 'Tiny', branchName: 'Tiny', students: 10, staff: 2, assets: 40, purchaseSpend: 9000 },
  ];
  const result = buildInstitutionalBenchmark(inputs);
  const cohort = result.cohorts.find((entry) => entry.band === 'Small');
  const tiny = cohort.rows.find((row) => row.branchId === 'Tiny');
  assert.equal(tiny.suppressed, true);
  assert.equal(tiny.metrics.staffPer100, null);
  assert.equal(tiny.rank, null);
  assert.ok(tiny.suppressionReason.includes('20 students'));
  assert.equal(result.suppressedBranchCount, 1);
});

test('a missing metric lowers nothing else to zero', () => {
  const inputs = [
    { branchId: 'A', branchName: 'A', students: 500, staff: 10, assets: 100, purchaseSpend: null },
    { branchId: 'B', branchName: 'B', students: 500, staff: 20, assets: 100, purchaseSpend: 5000 },
    { branchId: 'C', branchName: 'C', students: 500, staff: 30, assets: 100, purchaseSpend: 6000 },
    { branchId: 'D', branchName: 'D', students: 500, staff: 40, assets: 100, purchaseSpend: 7000 },
  ];
  const cohort = buildInstitutionalBenchmark(inputs).cohorts.find((entry) => entry.band === 'Medium');
  const rowA = cohort.rows.find((row) => row.branchId === 'A');
  assert.equal(rowA.metrics.spendPerStudent, null);
  assert.equal(rowA.percentiles.spendPerStudent, null);
  assert.equal(rowA.score !== null, true);
  assert.equal(cohort.medians.spendPerStudent, 12);
  assert.equal(BENCHMARK_KPIS.length, 3);
});

test('simulation refuses a graph that would move money', () => {
  const result = simulateWorkflowGraph(
    {
      nodes: [
        { id: 'start', type: 'event' },
        { id: 'pay', type: 'action', actionId: 'salary.disburse' },
      ],
      edges: [{ from: 'start', to: 'pay' }],
    },
    actions,
    { event: {}, workflow: simulationIdentity }
  );
  assert.equal(result.status, 'blocked');
  assert.equal(result.plannedActions.length, 0);
});

const knowledgeDraft = {
  title: 'Leave policy',
  category: 'HR',
  body: 'Staff must apply for leave at least three days in advance through the branch office.',
  audience: ['staff', 'branch'],
  tags: ['leave', 'hr'],
};

test('a knowledge article needs a title and a body', () => {
  assert.equal(validateKnowledgeArticle(knowledgeDraft).valid, true);
  const empty = validateKnowledgeArticle({ title: 'x', body: 'short' });
  assert.equal(empty.valid, false);
  const joined = empty.errors.join(' ');
  assert.ok(joined.includes('title') || joined.includes('body'));
});

test('the knowledge version hash follows content, not status', () => {
  const base = knowledgeVersionHash(knowledgeDraft);
  assert.equal(base, knowledgeVersionHash({ ...knowledgeDraft, status: 'Archived' }));
  assert.notEqual(base, knowledgeVersionHash({ ...knowledgeDraft, body: 'Different body text for the policy.' }));
  assert.notEqual(base, knowledgeVersionHash({ ...knowledgeDraft, audience: ['admin'] }));
});

test('an amendment raises the version and keeps the earlier hash', () => {
  const initial = nextKnowledgeVersion(null, knowledgeDraft, '2026-01-01T00:00:00.000Z');
  assert.equal(initial.version, 1);
  assert.equal(initial.changed, true);

  const same = nextKnowledgeVersion({ ...knowledgeDraft, version: 1, versionHash: initial.versionHash, versionHistory: [] }, knowledgeDraft);
  assert.equal(same.version, 1);
  assert.equal(same.changed, false);

  const amended = nextKnowledgeVersion(
    { ...knowledgeDraft, version: 1, versionHash: initial.versionHash, versionHistory: [] },
    { ...knowledgeDraft, body: 'Updated leave policy body with new rules.' },
    '2026-03-01T00:00:00.000Z'
  );
  assert.equal(amended.version, 2);
  assert.equal(amended.changed, true);
  assert.equal(amended.versionHistory.length, 1);
  assert.equal(amended.versionHistory[0].hash, initial.versionHash);
});

test('audience control hides unpublished and restricted articles', () => {
  const published = { ...knowledgeDraft, status: 'Published', version: 1, versionHash: knowledgeVersionHash(knowledgeDraft) };
  const draft = { ...knowledgeDraft, status: 'Draft' };
  assert.equal(assessKnowledgeArticle(published).bucket, 'Published');
  assert.equal(canViewKnowledgeArticle(published, ['staff']), true);
  assert.equal(canViewKnowledgeArticle(published, ['student']), false);
  assert.equal(canViewKnowledgeArticle(draft, ['staff']), false);
  const open = { ...knowledgeDraft, status: 'Published', audience: [] };
  assert.equal(canViewKnowledgeArticle(open, ['student']), true);
});

test('cited retrieval returns matching passages with article and version', () => {
  const articles = [
    { ...knowledgeDraft, id: 'a1', branchId: 'B1', status: 'Published', version: 2, versionHash: 'hash1', publishedAt: '2026-12-01T00:00:00.000Z' },
    { title: 'Fee rules', category: 'Finance', body: 'Fees are due by the tenth of every month.', audience: ['all'], status: 'Published', version: 1, versionHash: 'hash2', id: 'a2', branchId: 'B1' },
  ];
  const citations = retrieveKnowledgeArticles(articles, 'leave advance', ['staff'], 5);
  assert.equal(citations.length, 1);
  assert.equal(citations[0].id, 'a1');
  assert.equal(citations[0].version, 2);
  assert.ok(citations[0].excerpt.includes('leave'));
  const all = retrieveKnowledgeArticles(articles, 'fees due', ['student'], 5);
  assert.equal(all.length, 1);
  assert.equal(all[0].id, 'a2');
});

test('the knowledge summary counts buckets and open articles', () => {
  const records = [
    { ...knowledgeDraft, status: 'Published', audience: [], tags: [] },
    { ...knowledgeDraft, status: 'Draft', audience: ['admin'], tags: [] },
    { ...knowledgeDraft, status: 'Archived', tags: ['x'], audience: ['admin'] },
  ];
  const summary = summariseKnowledge(records);
  assert.equal(summary.total, 3);
  assert.equal(summary.published, 1);
  assert.equal(summary.draft, 1);
  assert.equal(summary.archived, 1);
  assert.equal(summary.openToAll, 1);
  assert.equal(summary.tagged, 1);
});
