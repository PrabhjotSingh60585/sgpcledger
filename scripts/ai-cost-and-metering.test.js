const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTs(relative) {
  const absolutePath = path.resolve(__dirname, '..', relative);
  const compiled = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

const cost = loadTs('src/lib/ai/cost-engine.ts');
const metering = loadTs('src/lib/ai/metering.ts');

const card = {
  id: 'rc-1',
  provider: 'openai',
  modelId: 'gpt-4o-mini',
  currency: 'USD',
  version: 3,
  effectiveFrom: '2026-04-01T00:00:00.000Z',
  effectiveTo: null,
  lines: [
    { dimension: 'input_tokens', pricePerUnitMicro: 0.15 },
    { dimension: 'output_tokens', pricePerUnitMicro: 0.6 },
    { dimension: 'cache_read_tokens', pricePerUnitMicro: 0.075 },
  ],
};

test('prices each dimension in integer micro units', () => {
  const estimate = cost.estimateInvocationCost({
    rateCard: card,
    quantities: [
      { dimension: 'input_tokens', quantity: 1000000, measurement: 'measured' },
      { dimension: 'output_tokens', quantity: 2000000, measurement: 'measured' },
    ],
  });
  assert.equal(estimate.status, 'estimated');
  assert.equal(estimate.currency, 'USD');
  // 1e6 * 0.15 + 2e6 * 0.6 = 1.35 USD = 1_350_000 micro
  assert.equal(estimate.microUnits, 1350000);
  assert.equal(estimate.lines.length, 2);
});

test('unknown dimension is partial, missing rate card is unknown, never zero-cost', () => {
  const partial = cost.estimateInvocationCost({
    rateCard: card,
    quantities: [
      { dimension: 'input_tokens', quantity: 1000, measurement: 'measured' },
      { dimension: 'audio_seconds', quantity: 12, measurement: 'measured' },
    ],
  });
  assert.equal(partial.status, 'partial');
  assert.deepEqual(partial.unpricedDimensions, ['audio_seconds']);

  const unknown = cost.estimateInvocationCost({
    rateCard: null,
    quantities: [{ dimension: 'input_tokens', quantity: 1000, measurement: 'measured' }],
  });
  assert.equal(unknown.status, 'unknown');
  assert.equal(unknown.currency, null);
  assert.equal(unknown.rateCardId, null);
});

test('credits are capped and an over-large credit is rejected', () => {
  const priced = cost.estimateInvocationCost({
    rateCard: card,
    quantities: [{ dimension: 'output_tokens', quantity: 100000, measurement: 'measured' }],
    creditsMicro: 10000,
  });
  assert.equal(priced.microUnits, 60000 - 10000);
  assert.throws(() => cost.estimateInvocationCost({
    rateCard: card,
    quantities: [{ dimension: 'output_tokens', quantity: 1000, measurement: 'measured' }],
    creditsMicro: 999999999,
  }), /Credit exceeds/);
});

test('effective dating picks the version that applied at request time', () => {
  const oldCard = {
    ...card, id: 'rc-0', version: 1,
    effectiveFrom: '2026-01-01T00:00:00.000Z', effectiveTo: '2026-04-01T00:00:00.000Z',
    lines: [{ dimension: 'input_tokens', pricePerUnitMicro: 0.3 }],
  };
  const cards = [oldCard, card];
  const february = cost.selectRateCard(cards, { provider: 'openai', modelId: 'gpt-4o-mini', at: '2026-02-15T10:00:00.000Z' });
  const may = cost.selectRateCard(cards, { provider: 'openai', modelId: 'gpt-4o-mini', at: '2026-05-15T10:00:00.000Z' });
  const before = cost.selectRateCard(cards, { provider: 'openai', modelId: 'gpt-4o-mini', at: '2025-12-15T00:00:00.000Z' });
  assert.equal(february.id, 'rc-0');
  assert.equal(may.id, 'rc-1');
  assert.equal(before, null);
});

test('overlapping rate cards resolve to the highest version, never a silent zero', () => {
  const overlap = { ...card, id: 'rc-2', version: 7, effectiveFrom: '2026-05-01T00:00:00.000Z', lines: [{ dimension: 'input_tokens', pricePerUnitMicro: 0.2 }] };
  const picked = cost.selectRateCard([card, overlap], { provider: 'openai', modelId: 'gpt-4o-mini', at: '2026-05-15T10:00:00.000Z' });
  assert.equal(picked.id, 'rc-2');
  assert.equal(picked.version, 7);
});

test('reconciled invoice amount replaces the estimate and keeps one currency', () => {
  const estimate = cost.estimateInvocationCost({ rateCard: card, quantities: [{ dimension: 'input_tokens', quantity: 10, measurement: 'measured' }] });
  const reconciled = cost.applyReconciledAmount(estimate, { microUnits: 4200, currency: 'USD' });
  assert.equal(reconciled.status, 'measured');
  assert.equal(reconciled.microUnits, 4200);
  assert.throws(() => cost.applyReconciledAmount(estimate, { microUnits: 4200, currency: 'INR' }), /currency differs/);
});

test('savings are signed, comparable-only and free of double counting', () => {
  const normal = cost.computeSavings({ baselineMicro: 100, selectedMicro: 150, currency: 'INR', method: 'routing', qualityComparable: true });
  assert.equal(normal.microUnits, -50);
  assert.equal(normal.claimable, true);
  const notComparable = cost.computeSavings({ baselineMicro: 100, selectedMicro: 40, currency: 'INR', method: 'routing', qualityComparable: false });
  assert.equal(notComparable.claimable, false);
  assert.equal(notComparable.microUnits, 0);
  const shared = cost.computeSavings({ baselineMicro: 100, selectedMicro: 40, currency: 'INR', method: 'cache', qualityComparable: true, alreadyCountedMicro: 30 });
  assert.equal(shared.microUnits, 30);
});

test('cost per successful task is not applicable without successes', () => {
  assert.equal(cost.costPerSuccessfulTask(1000, 0), null);
  assert.equal(cost.costPerSuccessfulTask(1000, 4), 250);
});

test('FX conversion keeps a dated source and returns INR micro units', () => {
  const result = cost.convertToInr(1000000, { inrPerUnitMicro: 83120000, source: 'RBI reference rate', date: '2026-12-01' });
  assert.equal(result.microUnits, 83120000);
  assert.equal(result.fx.date, '2026-12-01');
  assert.throws(() => cost.convertToInr(1000, { inrPerUnitMicro: 0, source: 'x', date: '2026-12-01' }), /positive/);
});

test('usage normalization does not add cache-read tokens twice', () => {
  const usage = metering.normalizeUsage({ prompt_tokens: 1000, completion_tokens: 200, cached_tokens: 400, total_tokens: 1200 });
  const input = usage.quantities.find((q) => q.dimension === 'input_tokens');
  const cache = usage.quantities.find((q) => q.dimension === 'cache_read_tokens');
  assert.equal(input.quantity, 600);
  assert.equal(cache.quantity, 400);
  assert.equal(usage.providerReportedTotalTokens, 1200);
  assert.equal(usage.totalMismatch, false);
});

test('unknown usage stays unknown, not zero', () => {
  const usage = metering.normalizeUsage(null);
  assert.deepEqual(usage.quantities, []);
  assert.equal(usage.providerReportedTotalTokens, null);
});

function baseEvent(overrides = {}) {
  return {
    taskId: 'task-1',
    attemptId: 'task-1__1__openai__gpt-4o-mini__2026-12-14T10:00:00.000Z',
    branchId: 'branch-a',
    actorRef: 'u_abc123',
    role: 'branch',
    module: 'copilot',
    functionId: 'analyseBudgetVariance',
    entrypoint: 'web',
    provider: 'openai',
    upstreamProvider: 'openai',
    modelId: 'gpt-4o-mini',
    modelVersion: '2024-07-18',
    deployment: null,
    routingReason: 'economy-approved',
    providerRequestId: 'req_1',
    rateCardId: 'rc-1',
    rateCardVersion: 3,
    attemptedAt: '2026-12-14T10:00:00.000Z',
    completedAt: '2026-12-14T10:00:02.000Z',
    latencyMs: 2000,
    retryCount: 0,
    isFallback: false,
    cacheType: 'none',
    status: 'complete',
    errorCategory: null,
    usage: metering.normalizeUsage({ prompt_tokens: 1000, completion_tokens: 200, cached_tokens: 0, total_tokens: 1200 }),
    dataClass: 'internal',
    cost: { status: 'estimated', currency: 'USD', microUnits: 240, unpricedDimensions: [] },
    ...overrides,
  };
}

test('meter rows are one per dimension with deterministic ids', () => {
  const rows = metering.buildMeterRows(baseEvent());
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.dimension).sort(), ['input_tokens', 'output_tokens']);
  for (const row of rows) assert.equal(row.unit, 'token');
  assert.equal(rows[0].id, `${baseEvent().attemptId}__input_tokens`);
});

test('a completed attempt must meter at least one row', () => {
  assert.throws(() => metering.assertInvocationEvent(baseEvent({
    usage: { quantities: [], providerReportedTotalTokens: null, totalMismatch: false },
  })), /at least one meter row/);
});

test('a duplicate attempt id is ignored, so retries never double bill', async () => {
  const created = new Set();
  const store = {
    async createDocument(collection, id) {
      const key = `${collection}/${id}`;
      if (created.has(key)) return 'exists';
      created.add(key);
      return 'created';
    },
  };
  const first = await metering.recordInvocation(store, baseEvent());
  const second = await metering.recordInvocation(store, baseEvent());
  assert.equal(first.written, true);
  assert.equal(first.meterRows, 2);
  assert.equal(second.written, false);
  assert.equal(second.meterRows, 0);
  assert.equal(created.size, 3); // 1 invocation + 2 meter rows
});

test('invalid dimension or negative quantity is rejected', () => {
  assert.throws(() => metering.assertInvocationEvent(baseEvent({
    usage: { quantities: [{ dimension: 'tokens', quantity: 5, measurement: 'measured' }], providerReportedTotalTokens: null, totalMismatch: false },
  })), /Unknown meter dimension/);
  assert.throws(() => metering.assertInvocationEvent(baseEvent({
    usage: { quantities: [{ dimension: 'input_tokens', quantity: -5, measurement: 'measured' }], providerReportedTotalTokens: null, totalMismatch: false },
  })), /Invalid quantity/);
});

test('logical task id is stable for the same tenant idempotency key', async () => {
  const a = await metering.taskIdFor('branch-a', 'fee-report-2026-12');
  const b = await metering.taskIdFor('branch-a', 'fee-report-2026-12');
  const c = await metering.taskIdFor('branch-b', 'fee-report-2026-12');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(a.length, 32);
});
