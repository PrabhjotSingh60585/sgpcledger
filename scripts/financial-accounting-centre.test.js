import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  FINANCIAL_ACCOUNTING_SECTIONS_META as FINANCIAL_ACCOUNTING_SECTIONS,
  resolveLegacyAccountingIntegrationTarget,
  sectionToInternalTab,
} from '../src/lib/financial-accounting-centre.ts';
import { parseLocalAssistantIntent } from '../src/lib/ai/floating-assistant-commands.ts';

test('Financial Accounting Centre exposes exactly 10 canonical workspace sections', () => {
  assert.equal(FINANCIAL_ACCOUNTING_SECTIONS.length, 10);
  const keys = FINANCIAL_ACCOUNTING_SECTIONS.map((s) => s.key);
  assert.deepEqual(keys, [
    'overview',
    'coa',
    'tally',
    'vouchers',
    'ledgers',
    'bank_cash',
    'reconciliation',
    'controls',
    'periods',
    'reports',
  ]);
  assert.equal(sectionToInternalTab('tally'), 'tally_gateway');
  assert.equal(sectionToInternalTab('coa'), 'chart_of_accounts');
  assert.equal(sectionToInternalTab('reconciliation'), 'tally_reconciliation');
});

test('legacy /dashboard/accounting-integration params map to exact unified sections', () => {
  assert.equal(
    resolveLegacyAccountingIntegrationTarget({ workspace: 'tally', tab: 'three-way-recon' }),
    '/dashboard/accounts?section=reconciliation'
  );
  assert.equal(
    resolveLegacyAccountingIntegrationTarget({ workspace: 'tally' }),
    '/dashboard/accounts?section=tally'
  );
  assert.equal(
    resolveLegacyAccountingIntegrationTarget({ view: 'mapping' }),
    '/dashboard/accounts?section=coa&tab=mapping'
  );
  assert.equal(
    resolveLegacyAccountingIntegrationTarget({ view: 'exceptions' }),
    '/dashboard/accounts?section=controls'
  );
  assert.equal(
    resolveLegacyAccountingIntegrationTarget({}),
    '/dashboard/accounts?section=tally&tab=financial_centre'
  );
});

test('sidebar removes duplicate Accounting Integration slide and shows Financial Accounting Centre', () => {
  const sidebar = fs.readFileSync(path.join(process.cwd(), 'src/components/layout/sidebar.tsx'), 'utf8');
  assert.equal(sidebar.includes("href: '/dashboard/accounting-integration'"), false);
  assert.equal(sidebar.includes("'/dashboard/accounting-integration'"), false);
  assert.equal(sidebar.includes('Financial Accounting Centre'), true);
  assert.equal(sidebar.includes('ਵਿੱਤੀ ਲੇਖਾ ਕੇਂਦਰ'), true);
});

test('AI Assistant merges Accounting Integration and Accounts into one route', () => {
  assert.equal(parseLocalAssistantIntent('Open Tally Integration', 'admin')?.route, '/dashboard/accounts?section=tally');
  assert.equal(parseLocalAssistantIntent('Open Chart of Accounts', 'branch')?.route, '/dashboard/accounts?section=coa');
  assert.equal(parseLocalAssistantIntent('Open Day Book', 'branch')?.route, '/dashboard/accounts?section=ledgers');
  assert.equal(parseLocalAssistantIntent('Show reconciliation', 'admin')?.route, '/dashboard/accounts?section=reconciliation');
});
