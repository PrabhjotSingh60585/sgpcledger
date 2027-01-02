/**
 * Synthetic DEMO transaction generator parameterized by unique testRunId.
 * Zero real financial records, student data, or payment credentials.
 */
'use strict';

const crypto = require('node:crypto');
const { DEMO_INSTITUTIONS, DEMO_USERS } = require('../demo-users/demo-users');

function makeTestRunId() {
  return `DEMO_RUN_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function createDemoTransactions(testRunId = makeTestRunId()) {
  const date = '2027-01-02';
  const branchId = DEMO_INSTITUTIONS.A.branchId;
  const attach = (label) => [
    {
      fileName: `${testRunId}_${label}.pdf`,
      mimeType: 'application/pdf',
      url: `https://demo.invalid/attachments/${testRunId}/${label}.pdf`,
      synthetic: true,
    },
  ];

  return {
    testRunId,
    items: [
      {
        code: 'DEMO_BILL_001',
        module: 'purchase bill',
        featureId: 'vendor_bill',
        title: `[${testRunId}] DEMO_BILL_001 Stationery Below Threshold`,
        amount: 4999,
        branchId,
        institutionId: branchId,
        staffUid: DEMO_USERS.staff_a.uid,
        sourceRecordId: `${testRunId}_BILL_001`,
        sourceRecordPath: `branches/${branchId}/expenses/${testRunId}_BILL_001`,
        expectedStages: ['principal', 'auditor'],
        attachments: attach('DEMO_BILL_001'),
        description: 'Synthetic bill at ₹4,999 (strictly below ₹5,000 Secretary threshold).',
        date,
      },
      {
        code: 'DEMO_BILL_002',
        module: 'purchase bill',
        featureId: 'vendor_bill',
        title: `[${testRunId}] DEMO_BILL_002 Lab Supplies At Threshold`,
        amount: 5000,
        branchId,
        institutionId: branchId,
        staffUid: DEMO_USERS.staff_a.uid,
        sourceRecordId: `${testRunId}_BILL_002`,
        sourceRecordPath: `branches/${branchId}/expenses/${testRunId}_BILL_002`,
        expectedStages: ['principal', 'auditor', 'secretary_education'],
        attachments: attach('DEMO_BILL_002'),
        description: 'Synthetic bill at ₹5,000 (inclusive Secretary Education threshold).',
        date,
      },
      {
        code: 'DEMO_ADVANCE_001',
        module: 'advance',
        featureId: 'staff_advance',
        title: `[${testRunId}] DEMO_ADVANCE_001 Tour Advance`,
        amount: 15000,
        branchId,
        institutionId: branchId,
        staffUid: DEMO_USERS.staff_a.uid,
        sourceRecordId: `${testRunId}_ADVANCE_001`,
        sourceRecordPath: `branches/${branchId}/advances/${testRunId}_ADVANCE_001`,
        expectedStages: ['principal', 'auditor'],
        attachments: attach('DEMO_ADVANCE_001'),
        description: 'Synthetic educational tour advance request.',
        date,
      },
      {
        code: 'DEMO_PURCHASE_001',
        module: 'purchase order',
        featureId: 'po_sanction',
        title: `[${testRunId}] DEMO_PURCHASE_001 Science Lab Equipment PO`,
        amount: 28500,
        branchId,
        institutionId: branchId,
        staffUid: DEMO_USERS.staff_a.uid,
        sourceRecordId: `${testRunId}_PURCHASE_001`,
        sourceRecordPath: `branches/${branchId}/purchase_orders/${testRunId}_PURCHASE_001`,
        expectedStages: ['principal', 'auditor', 'secretary_education'],
        attachments: attach('DEMO_PURCHASE_001'),
        description: 'Synthetic purchase order above ₹5,000 threshold.',
        date,
      },
      {
        code: 'DEMO_SALARY_001',
        module: 'salary',
        featureId: 'monthly_salary',
        title: `[${testRunId}] DEMO_SALARY_001 Monthly Payroll Batch`,
        amount: 4200,
        branchId,
        institutionId: branchId,
        staffUid: DEMO_USERS.staff_a.uid,
        sourceRecordId: `${testRunId}_SALARY_001`,
        sourceRecordPath: `branches/${branchId}/salaries/${testRunId}_SALARY_001`,
        expectedStages: ['principal', 'auditor', 'secretary_education'],
        attachments: attach('DEMO_SALARY_001'),
        description: 'Mandatory full-chain salary test even below ₹5,000.',
        date,
      },
      {
        code: 'DEMO_BUDGET_001',
        module: 'budget',
        featureId: 'annual_budget',
        title: `[${testRunId}] DEMO_BUDGET_001 Annual Budget Allocation`,
        amount: 125000,
        branchId,
        institutionId: branchId,
        staffUid: DEMO_USERS.staff_a.uid,
        sourceRecordId: `${testRunId}_BUDGET_001`,
        sourceRecordPath: `branches/${branchId}/budgets/${testRunId}_BUDGET_001`,
        expectedStages: ['principal', 'auditor', 'secretary_education'],
        attachments: attach('DEMO_BUDGET_001'),
        description: 'Mandatory full-chain annual budget allocation test.',
        date,
      },
    ],
  };
}

module.exports = { makeTestRunId, createDemoTransactions };
