#!/usr/bin/env node
/**
 * Creates two isolated SGPC Ledger branch demo accounts in Firebase:
 *   DEMO-FILLED / demo.branch.filled@sgpcledger.org — sample operational records
 *   DEMO-EMPTY  / demo.branch.empty@sgpcledger.org  — no operational records
 *
 * Safe by default: dry-run unless --apply is supplied. Requires a Firebase Admin
 * service account through service-account.json or FIREBASE_CLIENT_EMAIL /
 * FIREBASE_PRIVATE_KEY. Set DEMO_BRANCH_PASSWORD in the environment; never commit
 * passwords or service-account credentials. Existing Auth accounts are not changed.
 */
const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');

for (const file of ['.env.local', '.env']) {
  const full = path.resolve(process.cwd(), file);
  if (fs.existsSync(full)) dotenv.config({ path: full, override: false });
}

const DEMOS = [
  {
    key: 'filled',
    email: 'demo.branch.filled@sgpcledger.org',
    branchCode: 'DEMO-FILLED',
    branchName: 'SGPC Demo School — Filled Data',
    withData: true,
  },
  {
    key: 'empty',
    email: 'demo.branch.empty@sgpcledger.org',
    branchCode: 'DEMO-EMPTY',
    branchName: 'SGPC Demo School — Empty',
    withData: false,
  },
];

function sampleRecords(branchId, branchCode) {
  const now = new Date().toISOString();
  const base = { branchId, branchCode, demoRecord: true, createdAt: now, updatedAt: now };
  const students = [
    { id: 'DEMO-STU-001', studentId: 'DEMO-STU-001', name: 'Amanpreet Singh', firstName: 'Amanpreet', lastName: 'Singh', fatherName: 'Gurpreet Singh', className: 'Prep-1', section: 'A', rollNo: '1', status: 'active' },
    { id: 'DEMO-STU-002', studentId: 'DEMO-STU-002', name: 'Simran Kaur', firstName: 'Simran', lastName: 'Kaur', fatherName: 'Harjit Singh', className: 'Prep-1', section: 'A', rollNo: '2', status: 'active' },
    { id: 'DEMO-STU-003', studentId: 'DEMO-STU-003', name: 'Arshdeep Singh', firstName: 'Arshdeep', lastName: 'Singh', fatherName: 'Balwinder Singh', className: 'Class 1', section: 'A', rollNo: '3', status: 'active' },
  ];
  const employees = [
    { id: 'DEMO-EMP-001', employeeId: 'DEMO-EMP-001', name: 'Gurpreet Kaur', designation: 'Teacher', department: 'Academic', phone: '0000000001', status: 'active', basicSalary: 22000 },
    { id: 'DEMO-EMP-002', employeeId: 'DEMO-EMP-002', name: 'Maninder Singh', designation: 'Accountant', department: 'Administration', phone: '0000000002', status: 'active', basicSalary: 25000 },
  ];
  const classes = [
    { id: 'DEMO-CLASS-PREP1', className: 'Prep-1', section: 'A', academicYear: '2026-27', studentCount: 2, status: 'active' },
    { id: 'DEMO-CLASS-1A', className: 'Class 1', section: 'A', academicYear: '2026-27', studentCount: 1, status: 'active' },
  ];
  const fees = [
    { id: 'DEMO-FEE-001', studentId: 'DEMO-STU-001', studentName: 'Amanpreet Singh', className: 'Prep-1', feeType: 'Monthly Fee', amount: 2500, paidAmount: 2500, balance: 0, status: 'paid', paymentDate: now.slice(0, 10) },
    { id: 'DEMO-FEE-002', studentId: 'DEMO-STU-002', studentName: 'Simran Kaur', className: 'Prep-1', feeType: 'Monthly Fee', amount: 2500, paidAmount: 1000, balance: 1500, status: 'partial', paymentDate: now.slice(0, 10) },
    { id: 'DEMO-FEE-003', studentId: 'DEMO-STU-003', studentName: 'Arshdeep Singh', className: 'Class 1', feeType: 'Monthly Fee', amount: 2800, paidAmount: 0, balance: 2800, status: 'pending' },
  ];
  const purchaseOrders = [
    { id: 'DEMO-PO-001', orderNumber: 'DEMO-PO-001', supplierName: 'Demo Stationery Supplier', description: 'Notebooks and classroom stationery', amount: 4500, status: 'draft', orderDate: now.slice(0, 10) },
  ];
  const salaries = [
    { id: 'DEMO-SAL-001', employeeId: 'DEMO-EMP-001', employeeName: 'Gurpreet Kaur', month: now.slice(0, 7), basicSalary: 22000, deductions: 1000, netSalary: 21000, status: 'pending' },
    { id: 'DEMO-SAL-002', employeeId: 'DEMO-EMP-002', employeeName: 'Maninder Singh', month: now.slice(0, 7), basicSalary: 25000, deductions: 1200, netSalary: 23800, status: 'pending' },
  ];
  const attendance = [
    { id: 'DEMO-ATT-001', employeeId: 'DEMO-EMP-001', employeeName: 'Gurpreet Kaur', date: now.slice(0, 10), status: 'present', source: 'demo' },
    { id: 'DEMO-ATT-002', employeeId: 'DEMO-EMP-002', employeeName: 'Maninder Singh', date: now.slice(0, 10), status: 'present', source: 'demo' },
  ];
  const feeStructures = [
    { id: 'DEMO-FS-PREP1', name: 'Prep-1 Monthly Fee', className: 'Prep-1', academicYear: '2026-27', amount: 2500, frequency: 'monthly', status: 'active' },
    { id: 'DEMO-FS-CLASS1', name: 'Class 1 Monthly Fee', className: 'Class 1', academicYear: '2026-27', amount: 2800, frequency: 'monthly', status: 'active' },
  ];
  const records = [
    ['students', students],
    ['employees', employees],
    ['classes', classes],
    ['student_receipts', fees.filter((x) => x.status === 'paid').map((x) => ({ ...x, receiptNo: x.id }))],
    ['fee_structures', feeStructures],
    ['purchase_orders', purchaseOrders],
    ['salaries', salaries],
    ['attendance', attendance],
    ['fee_discounts', [{ id: 'DEMO-DISCOUNT-001', studentId: 'DEMO-STU-001', studentName: 'Amanpreet Singh', discountType: 'Sibling/merit demo', amount: 250, status: 'pending' }]],
    ['leave_requests', [{ id: 'DEMO-LEAVE-001', employeeId: 'DEMO-EMP-001', employeeName: 'Gurpreet Kaur', leaveType: 'Casual Leave', fromDate: now.slice(0, 10), toDate: now.slice(0, 10), days: 1, status: 'pending' }]],
    ['dispatch_letters', [{ id: 'DEMO-DISPATCH-001', subject: 'Demo circular', recipient: 'Parents', date: now.slice(0, 10), status: 'draft' }]],
  ];
  return records.map(([collectionName, items]) => ({
    collectionName,
    items: items.map((item) => ({ ...base, ...item })),
  }));
}

async function main() {
  const apply = process.argv.includes('--apply');
  const password = process.env.DEMO_BRANCH_PASSWORD;
  if (apply && (!password || password.length < 6)) {
    throw new Error('Set DEMO_BRANCH_PASSWORD (at least 6 characters) before using --apply.');
  }

  const { initializeApp, cert, getApps } = require('firebase-admin/app');
  const { getAuth } = require('firebase-admin/auth');
  const { getFirestore, FieldValue } = require('firebase-admin/firestore');
  let app;
  if (getApps().length) app = getApps()[0];
  else {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'studio-2642813347-1f8c4';
    const keyPath = path.resolve(process.cwd(), 'service-account.json');
    let credential;
    if (fs.existsSync(keyPath)) credential = cert(require(keyPath));
    else if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
      credential = cert({ projectId, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') });
    }
    if (!credential) throw new Error('Firebase Admin credentials not found. Configure service-account.json or FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY.');
    app = initializeApp({ credential, projectId });
  }
  const auth = getAuth(app);
  const db = getFirestore(app);
  const results = [];

  for (const demo of DEMOS) {
    const existing = await auth.getUserByEmail(demo.email).catch((error) => {
      if (error.code === 'auth/user-not-found') return null;
      throw error;
    });
    const existingProfile = existing ? await db.collection('users').doc(existing.uid).get() : null;
    if (existing && !(existingProfile?.exists && existingProfile.data()?.demoAccount === true)) {
      throw new Error(`Refusing to overwrite existing non-demo account ${demo.email}. Resolve manually before rerunning.`);
    }
    results.push({ branchCode: demo.branchCode, email: demo.email, dataMode: demo.withData ? 'sample data' : 'empty', status: apply ? (existing ? 'repaired/reseeded' : 'created') : 'dry-run' });
    if (!apply) continue;

    const user = existing || await auth.createUser({ email: demo.email, password, displayName: demo.branchName, emailVerified: true, disabled: false });
    if (existing) await auth.updateUser(existing.uid, { password, disabled: false, displayName: demo.branchName });
    const now = new Date().toISOString();
    const profile = {
      uid: user.uid, id: user.uid, name: demo.branchName, displayName: demo.branchName,
      email: demo.email, role: 'branch', secondaryRole: 'branch', status: 'active',
      branchId: user.uid, branchCode: demo.branchCode, institutionId: demo.branchCode,
      username: demo.branchCode.toLowerCase(), branchName: demo.branchName, schoolName: demo.branchName,
      branchType: 'School/College', createdAt: now, createdBy: 'demo-seed-script',
      demoAccount: true, demoDataMode: demo.withData ? 'filled' : 'empty',
      twoFactorEnabled: false, mustChangePassword: false,
    };
    const branch = {
      id: user.uid, branchId: user.uid, branchCode: demo.branchCode, code: demo.branchCode,
      branchName: demo.branchName, name: demo.branchName, branchType: 'School/College',
      city: 'Demo City', status: 'active', createdAt: now, createdBy: 'demo-seed-script',
      demoAccount: true,
    };
    const batch = db.batch();
    batch.set(db.collection('users').doc(user.uid), profile);
    batch.set(db.collection('branches').doc(user.uid), branch);
    batch.set(db.collection('audit_logs').doc(), {
      userId: 'demo-seed-script', action: 'BRANCH_CREATED', resource: 'demo-account',
      resourceId: user.uid, branchId: user.uid, success: true, timestamp: FieldValue.serverTimestamp(),
      details: { demoAccount: true, branchCode: demo.branchCode, dataMode: demo.withData ? 'filled' : 'empty' },
    });
    await batch.commit();

    if (demo.withData) {
      for (const group of sampleRecords(user.uid, demo.branchCode)) {
        let chunk = db.batch();
        let count = 0;
        for (const item of group.items) {
          const ref = db.collection(group.collectionName).doc(String(item.id));
          chunk.set(ref, item);
          count++;
          if (count === 400) {
            await chunk.commit();
            chunk = db.batch();
            count = 0;
          }
        }
        if (count) await chunk.commit();
      }
    }
    if (!demo.withData) {
      await db.collection('system_settings').doc(`demo_setup_${user.uid}`).set({
        branchId: user.uid, demoAccount: true, title: 'Demo Branch Setup Guide',
        steps: [
          { step: 1, title: 'Confirm branch profile', description: 'Open Settings/Profile and verify school name, branch code, contact details and academic year.' },
          { step: 2, title: 'Set up classes', description: 'Create classes and sections before adding students.' },
          { step: 3, title: 'Add employees and roles', description: 'Create employee records and assign only the duties each staff member needs.' },
          { step: 4, title: 'Configure fee structures', description: 'Set class-wise fees and concessions before generating student receipts.' },
          { step: 5, title: 'Configure bank accounts', description: 'Add demo/test accounts first. Do not enter real bank credentials or use live payment gateways for testing.' },
          { step: 6, title: 'Test approvals', description: 'Create a low-value draft bill and a bill above the approval threshold; verify the expected approval chain.' },
          { step: 7, title: 'Check reports and isolation', description: 'Run reports and verify this branch can see only its own records.' },
          { step: 8, title: 'Prepare for go-live', description: 'Remove demo data, verify permissions and backups, and switch payment integrations to production only after approval.' },
        ], updatedAt: now,
      }, { merge: true });
    }
    results[results.length - 1].uid = user.uid;
  }
  console.log(JSON.stringify({ applied: apply, accounts: results }, null, 2));
  if (!apply) console.log('Dry run only. Set DEMO_BRANCH_PASSWORD and rerun with --apply to create accounts.');
}

main().catch((error) => {
  console.error('[Demo branch seed failed]', error.message);
  process.exitCode = 1;
});
