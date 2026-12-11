const test = require('node:test');
const assert = require('node:assert/strict');
const { runAuditGate } = require('./audit-gate');

const logger = { log() {} };
const report = (vulnerabilities) => JSON.stringify({ vulnerabilities });

test('dependency audit gate accepts a clean report', () => {
  assert.deepEqual(runAuditGate({ execute: () => report({}), logger }), {
    criticalCount: 0,
    unapprovedHighCount: 0,
  });
});

test('dependency audit gate blocks critical vulnerabilities', () => {
  assert.throws(
    () => runAuditGate({ execute: () => report({ package: { severity: 'critical', via: [] } }), logger }),
    /CRITICAL.*package/i
  );
});

test('dependency audit gate blocks unapproved high vulnerabilities', () => {
  assert.throws(
    () => runAuditGate({ execute: () => report({ package: { severity: 'high', via: ['dependency'] } }), logger }),
    /HIGH.*package/i
  );
});

test('dependency audit gate permits a package whose high advisories are all explicitly exempt', () => {
  const auditReport = report({
    xlsx: {
      severity: 'high',
      via: [{ url: 'https://github.com/advisories/GHSA-4r6h-8v6p-xvw6' }],
    },
  });

  assert.deepEqual(runAuditGate({ execute: () => auditReport, logger }), {
    criticalCount: 0,
    unapprovedHighCount: 0,
  });
});

test('dependency audit gate does not let an exemption hide a second high advisory', () => {
  const auditReport = report({
    package: {
      severity: 'high',
      via: [
        { url: 'https://github.com/advisories/GHSA-4r6h-8v6p-xvw6' },
        { url: 'https://github.com/advisories/GHSA-unapproved' },
      ],
    },
  });

  assert.throws(() => runAuditGate({ execute: () => auditReport, logger }), /HIGH.*package/i);
});

test('dependency audit gate fails when npm audit cannot provide a report', () => {
  assert.throws(
    () => runAuditGate({ execute: () => { throw new Error('network unavailable'); }, logger }),
    /failed before returning a report/
  );
});

test('dependency audit gate fails on malformed and error-shaped reports', () => {
  assert.throws(() => runAuditGate({ execute: () => 'not json', logger }), /invalid JSON/);
  assert.throws(
    () => runAuditGate({ execute: () => JSON.stringify({ error: { summary: 'registry unavailable' } }), logger }),
    /registry unavailable/
  );
});

test('dependency audit gate parses findings from npm audit nonzero exit output', () => {
  const error = Object.assign(new Error('npm audit found vulnerabilities'), {
    stdout: report({ package: { severity: 'critical', via: [] } }),
  });

  assert.throws(() => runAuditGate({ execute: () => { throw error; }, logger }), /CRITICAL.*package/i);
});
