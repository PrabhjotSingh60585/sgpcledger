#!/usr/bin/env node
/**
 * SGPC Institutional Ledger ERP — Heavy Multi-Slide Data Seeder
 * 
 * Fills realistic, enterprise-grade mock data across EVERY slide and module:
 *  1. Students, Classes, Fee Structures, Receipts, Online Payments & Student Houses
 *  2. Employees, Shifts, Groups, Salary Structures, Historical Payroll & Attendance
 *  3. Biometric Logs, Device Records & Institutional Holidays
 *  4. Leave Requests, Staff Dossiers & Profile Update Requests
 *  5. Cash Book, Day Book, Daily Closings, Expenses, Bills, Advances & Vendor Parties
 *  6. Bank Accounts, Bank Statements, Cheque Registers & BRS Reconciliations
 *  7. Stores, Inventory Stock Items, Stock/Store Ledgers, Fixed Assets & Stationery Kits
 *  8. Purchase Orders & Administrative Purchase Permissions
 *  9. Fleet Vehicles, Fuel Logs, Service Maintenance & Transport Routes
 * 10. Outward Dispatch Register, Inward Dak Letters & Official Communications
 * 11. Sarai Guest Rooms, Guest Bookings, Charitable Donations & Golak Counts
 * 12. Fiscal Budgets, Multi-tier Workflow Definitions & Approval Requests
 * 13. Team Members, Roles, Directory Profiles & Staff Grievances
 *
 * Usage:
 *   node scripts/seed-heavy-demo-data.js                  # Dry-run summary
 *   node scripts/seed-heavy-demo-data.js --apply          # Seeds DEMO-FILLED branch
 *   node scripts/seed-heavy-demo-data.js --apply --target=all # Seeds DEMO-FILLED & BAS
 */

const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');

for (const file of ['.env.local', '.env']) {
  const full = path.resolve(process.cwd(), file);
  if (fs.existsSync(full)) dotenv.config({ path: full, override: false });
}

// Production safety guard: block accidental seeding of real institutional branches.
if (process.argv.includes('--apply')) {
  const targetArg = process.argv.find((a) => a.startsWith('--target=')) || '';
  const targetVal = targetArg.split('=')[1] || 'demo';
  const allowReal = process.argv.includes('--allow-real-branch');
  if ((targetVal === 'all' || !/demo/i.test(targetVal)) && !allowReal) {
    console.error(
      `[BLOCKED] Refusing to seed demo data into non-demo target "${targetVal}". Only DEMO branches are permitted without --allow-real-branch.`
    );
    process.exit(1);
  }
}

const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

function formatPrivateKey(key) {
  if (!key) return undefined;
  let clean = key.trim();
  if ((clean.startsWith('"') && clean.endsWith('"')) || (clean.startsWith("'") && clean.endsWith("'"))) {
    clean = clean.slice(1, -1);
  }
  return clean.replace(/\\n/g, '\n');
}

function initFirebaseAdmin() {
  let app;
  if (getApps().length) {
    app = getApps()[0];
  } else {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'studio-2642813347-1f8c4';
    const serviceAccountPath = path.resolve(process.cwd(), 'service-account.json');
    let credential;
    if (fs.existsSync(serviceAccountPath)) {
      credential = cert(require(serviceAccountPath));
    } else if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
      credential = cert({
        projectId,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: formatPrivateKey(process.env.FIREBASE_PRIVATE_KEY),
      });
    }
    if (!credential) {
      throw new Error('Firebase Admin credentials missing. Configure service-account.json or FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY.');
    }
    app = initializeApp({ credential, projectId });
  }
  const db = getFirestore(app);
  try {
    db.settings({ ignoreUndefinedProperties: true });
  } catch (_) {}
  return db;
}

// Deterministic datasets generation for a given branch
function generateHeavyBranchDataset(branchId, branchCode, branchName) {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayStr = nowIso.slice(0, 10);
  const currentMonth = nowIso.slice(0, 7);
  const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().slice(0, 7);
  const twoMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString().slice(0, 7);

  const baseMeta = {
    branchId,
    branchCode,
    demoRecord: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  // 1. Classes (10 classes)
  const classes = [
    { id: `${branchCode}-CLS-PREP1`, className: 'Prep-1', section: 'A', academicYear: '2026-27', studentCount: 15, status: 'active', roomNumber: 'Room 101' },
    { id: `${branchCode}-CLS-PREP2`, className: 'Prep-2', section: 'A', academicYear: '2026-27', studentCount: 15, status: 'active', roomNumber: 'Room 102' },
    { id: `${branchCode}-CLS-1A`, className: 'Class 1', section: 'A', academicYear: '2026-27', studentCount: 20, status: 'active', roomNumber: 'Room 103' },
    { id: `${branchCode}-CLS-2A`, className: 'Class 2', section: 'A', academicYear: '2026-27', studentCount: 22, status: 'active', roomNumber: 'Room 104' },
    { id: `${branchCode}-CLS-3A`, className: 'Class 3', section: 'A', academicYear: '2026-27', studentCount: 20, status: 'active', roomNumber: 'Room 105' },
    { id: `${branchCode}-CLS-4A`, className: 'Class 4', section: 'A', academicYear: '2026-27', studentCount: 25, status: 'active', roomNumber: 'Room 106' },
    { id: `${branchCode}-CLS-5A`, className: 'Class 5', section: 'A', academicYear: '2026-27', studentCount: 25, status: 'active', roomNumber: 'Room 107' },
    { id: `${branchCode}-CLS-6A`, className: 'Class 6', section: 'A', academicYear: '2026-27', studentCount: 28, status: 'active', roomNumber: 'Room 201' },
    { id: `${branchCode}-CLS-8A`, className: 'Class 8', section: 'A', academicYear: '2026-27', studentCount: 30, status: 'active', roomNumber: 'Room 203' },
    { id: `${branchCode}-CLS-10A`, className: 'Class 10', section: 'A', academicYear: '2026-27', studentCount: 32, status: 'active', roomNumber: 'Room 205' },
  ];

  // 2. Student Houses
  const studentHouses = [
    { id: `${branchCode}-HOUSE-AJIT`, name: 'Baba Ajit Singh House', houseCode: 'ASH', color: '#dc2626', motto: 'Courage & Valor', studentCount: 60, status: 'active' },
    { id: `${branchCode}-HOUSE-JUJHAR`, name: 'Baba Jujhar Singh House', houseCode: 'JSH', color: '#2563eb', motto: 'Duty & Honor', studentCount: 58, status: 'active' },
    { id: `${branchCode}-HOUSE-ZORAWAR`, name: 'Baba Zorawar Singh House', houseCode: 'ZSH', color: '#16a34a', motto: 'Faith & Resilience', studentCount: 56, status: 'active' },
    { id: `${branchCode}-HOUSE-FATEH`, name: 'Baba Fateh Singh House', houseCode: 'FSH', color: '#d97706', motto: 'Truth & Humility', studentCount: 58, status: 'active' },
  ];

  // 3. Students (50 students)
  const firstNames = ['Amanpreet', 'Simran', 'Arshdeep', 'Gurleen', 'Harpreet', 'Manjot', 'Jaspreet', 'Navneet', 'Paramveer', 'Ravneet', 'Sukhman', 'Taranpreet', 'Bhavneet', 'Daljeet', 'Ekamjot', 'Fateh', 'Gursharan', 'Harkirat', 'Ishmeet', 'Japneet'];
  const lastNames = ['Singh', 'Kaur'];
  const students = [];
  const houseIds = studentHouses.map(h => h.id);

  for (let i = 1; i <= 50; i++) {
    const numStr = String(i).padStart(3, '0');
    const isMale = i % 2 === 1;
    const fName = firstNames[(i - 1) % firstNames.length];
    const lName = isMale ? 'Singh' : 'Kaur';
    const fullName = `${fName} ${lName}`;
    const cls = classes[(i - 1) % classes.length];
    const houseId = houseIds[(i - 1) % houseIds.length];

    students.push({
      id: `${branchCode}-STU-${numStr}`,
      studentId: `${branchCode}-STU-${numStr}`,
      admissionNo: `ADM-2026-${numStr}`,
      rollNo: String((i % 25) + 1),
      name: fullName,
      firstName: fName,
      lastName: lName,
      fatherName: `Sardar ${firstNames[(i + 3) % firstNames.length]} Singh`,
      motherName: `Sardarni ${firstNames[(i + 5) % firstNames.length]} Kaur`,
      fatherPhone: `98765${String(10000 + i).slice(1)}`,
      gender: isMale ? 'Male' : 'Female',
      dob: `201${(i % 8) + 2}-0${((i % 9) + 1)}-15`,
      className: cls.className,
      section: cls.section,
      academicYear: '2026-27',
      category: i % 4 === 0 ? 'OBC' : i % 5 === 0 ? 'SC' : 'General',
      bloodGroup: ['A+', 'B+', 'O+', 'AB+'][i % 4],
      status: 'active',
      houseId,
      address: `VPO Dittupur, District Patiala, Punjab`,
      city: 'Patiala',
      busRoute: i % 3 === 0 ? 'Route 1 - Model Town' : i % 3 === 1 ? 'Route 2 - GT Road' : 'Self Walk',
      busStop: `Stop ${((i % 5) + 1)}`,
      emergencyContact: `98765${String(20000 + i).slice(1)}`,
      dateOfAdmission: '2026-04-01',
    });
  }

  // 4. Fee Structures & Class Fees
  const feeStructures = [
    { id: `${branchCode}-FS-PREP`, name: 'Prep Wing Composite Fee', className: 'Prep-1', academicYear: '2026-27', amount: 2500, frequency: 'monthly', tuitionFee: 2000, computerFee: 300, sportsFee: 200, status: 'active' },
    { id: `${branchCode}-FS-PRI`, name: 'Primary Composite Fee', className: 'Class 1', academicYear: '2026-27', amount: 2800, frequency: 'monthly', tuitionFee: 2200, computerFee: 400, sportsFee: 200, status: 'active' },
    { id: `${branchCode}-FS-MID`, name: 'Middle Wing Composite Fee', className: 'Class 6', academicYear: '2026-27', amount: 3200, frequency: 'monthly', tuitionFee: 2500, computerFee: 450, sportsFee: 250, status: 'active' },
    { id: `${branchCode}-FS-SEC`, name: 'Secondary Composite Fee', className: 'Class 10', academicYear: '2026-27', amount: 3800, frequency: 'monthly', tuitionFee: 3000, computerFee: 500, sportsFee: 300, status: 'active' },
    { id: `${branchCode}-FS-EXAM`, name: 'Annual Examination & Stationery Fee', className: 'All Classes', academicYear: '2026-27', amount: 1200, frequency: 'annual', status: 'active' },
  ];

  const classFees = classes.map(c => ({
    id: `${branchCode}-CF-${c.className.replace(/\s+/g, '')}`,
    className: c.className,
    academicYear: '2026-27',
    monthlyFee: c.className.includes('10') ? 3800 : c.className.includes('6') || c.className.includes('8') ? 3200 : c.className.includes('Prep') ? 2500 : 2800,
    annualCharges: 1500,
    status: 'active',
  }));

  const feeDiscounts = [
    { id: `${branchCode}-FDISC-001`, studentId: `${branchCode}-STU-001`, studentName: students[0].name, discountType: 'Merit Scholarship', amount: 500, status: 'approved', approvedBy: 'Director of Education' },
    { id: `${branchCode}-FDISC-002`, studentId: `${branchCode}-STU-002`, studentName: students[1].name, discountType: 'Sibling Concession', amount: 400, status: 'approved', approvedBy: 'Principal' },
    { id: `${branchCode}-FDISC-003`, studentId: `${branchCode}-STU-003`, studentName: students[2].name, discountType: 'Staff Child Concession', amount: 1000, status: 'approved', approvedBy: 'SGPC Head Office' },
    { id: `${branchCode}-FDISC-004`, studentId: `${branchCode}-STU-004`, studentName: students[3].name, discountType: 'EWS Support', amount: 750, status: 'pending', approvedBy: null },
  ];

  // 5. Student Receipts (40 receipts)
  const studentReceipts = [];
  for (let i = 1; i <= 40; i++) {
    const numStr = String(i).padStart(3, '0');
    const stu = students[i - 1];
    const amount = (i % 3 === 0) ? 5000 : 2800;
    const paidDate = `2026-0${(i % 6) + 4}-${String((i % 25) + 1).padStart(2, '0')}`;
    studentReceipts.push({
      id: `${branchCode}-RCP-${numStr}`,
      receiptNo: `${branchCode}-RCP-${numStr}`,
      studentId: stu.studentId,
      studentName: stu.name,
      admissionNo: stu.admissionNo,
      className: stu.className,
      section: stu.section,
      feeType: 'Tuition Fee + Composite',
      amount,
      paidAmount: amount,
      balance: 0,
      paymentMode: ['Cash', 'UPI', 'NetBanking', 'Cheque'][i % 4],
      paymentDate: paidDate,
      period: `Month ${(i % 6) + 4}/2026`,
      status: 'paid',
      collectedBy: 'Chief Accountant',
      remarks: 'Full clearance against official SGPC fee counter',
    });
  }

  // 6. Online Fee Payments (20 records)
  const onlineFeePayments = [];
  for (let i = 1; i <= 20; i++) {
    const numStr = String(i).padStart(3, '0');
    const stu = students[i + 5];
    onlineFeePayments.push({
      id: `${branchCode}-ONL-${numStr}`,
      studentId: stu.studentId,
      studentName: stu.name,
      admissionNo: stu.admissionNo,
      className: stu.className,
      section: stu.section,
      amount: 2800,
      amountPaise: 280000,
      utrNumber: `SGPCUPI${Date.now().toString().slice(-6)}${numStr}`,
      payerName: stu.fatherName,
      payerPhone: stu.fatherPhone,
      payerEmail: `parent${numStr}@gmail.com`,
      paymentDate: todayStr,
      gateway: i % 2 === 0 ? 'razorpay' : 'upi',
      status: i % 5 === 0 ? 'pending' : 'verified',
      verifiedBy: i % 5 === 0 ? undefined : 'Automatic Instant Gate',
      verifiedAt: i % 5 === 0 ? undefined : nowIso,
      receiptId: i % 5 === 0 ? undefined : `${branchCode}-RCP-ONL-${numStr}`,
      narration: `Term Fee Clearance for ${stu.name}`,
    });
  }

  // 7. Employees (25 staff members across Academic, Admin, Transport, Support)
  const employeeData = [
    { name: 'Dr. Gurmeet Singh', designation: 'Principal', dept: 'Administration', salary: 65000, nature: 'Permanent', contract: 'Regular' },
    { name: 'Mrs. Harjit Kaur', designation: 'Vice Principal', dept: 'Academic', salary: 48000, nature: 'Permanent', contract: 'Regular' },
    { name: 'S. Sukhdev Singh', designation: 'Head Accountant', dept: 'Accounts', salary: 38000, nature: 'Permanent', contract: 'Regular' },
    { name: 'Mrs. Manjit Kaur', designation: 'PGT Punjabi & Divinity', dept: 'Academic', salary: 32000, nature: 'Permanent', contract: 'Regular' },
    { name: 'Mrs. Paramjit Kaur', designation: 'PGT English', dept: 'Academic', salary: 32000, nature: 'Permanent', contract: 'Regular' },
    { name: 'S. Jagtar Singh', designation: 'PGT Mathematics', dept: 'Academic', salary: 34000, nature: 'Permanent', contract: 'Regular' },
    { name: 'Mrs. Kamaljeet Kaur', designation: 'PGT Physics', dept: 'Academic', salary: 33000, nature: 'Permanent', contract: 'Regular' },
    { name: 'S. Baljit Singh', designation: 'PGT Chemistry', dept: 'Academic', salary: 33000, nature: 'Permanent', contract: 'Regular' },
    { name: 'Mrs. Ravinder Kaur', designation: 'TGT Social Sciences', dept: 'Academic', salary: 28000, nature: 'Permanent', contract: 'Regular' },
    { name: 'S. Amritpal Singh', designation: 'TGT Computer Science', dept: 'Academic', salary: 29000, nature: 'Permanent', contract: 'Regular' },
    { name: 'Mrs. Surinder Kaur', designation: 'PRT Hindi & Art', dept: 'Academic', salary: 24000, nature: 'Permanent', contract: 'Regular' },
    { name: 'Mrs. Balwinder Kaur', designation: 'Primary Teacher', dept: 'Academic', salary: 22000, nature: 'Contractual', contract: '89 Days' },
    { name: 'Mrs. Sandeep Kaur', designation: 'Primary Teacher', dept: 'Academic', salary: 22000, nature: 'Contractual', contract: '89 Days' },
    { name: 'S. Kulwant Singh', designation: 'Librarian', dept: 'Academic', salary: 27000, nature: 'Permanent', contract: 'Regular' },
    { name: 'S. Satnam Singh', designation: 'Physical Education Coach', dept: 'Sports', salary: 28000, nature: 'Permanent', contract: 'Regular' },
    { name: 'S. Darshan Singh', designation: 'Senior Clerk / Dispatch Incharge', dept: 'Administration', salary: 26000, nature: 'Permanent', contract: 'Regular' },
    { name: 'S. Harinder Singh', designation: 'Cashier & Daybook Clerk', dept: 'Accounts', salary: 25000, nature: 'Permanent', contract: 'Regular' },
    { name: 'S. Manpreet Singh', designation: 'Science Lab Assistant', dept: 'Academic', salary: 19000, nature: 'Contractual', contract: 'Adhoc' },
    { name: 'S. Jaspal Singh', designation: 'Senior Bus Driver (Bus 01)', dept: 'Transport', salary: 21000, nature: 'Permanent', contract: 'Regular' },
    { name: 'S. Gurmukh Singh', designation: 'Bus Driver (Bus 02)', dept: 'Transport', salary: 20000, nature: 'Permanent', contract: 'Regular' },
    { name: 'S. Hardeep Singh', designation: 'Bus Driver (Van 03)', dept: 'Transport', salary: 19500, nature: 'Permanent', contract: 'Regular' },
    { name: 'S. Tarsem Singh', designation: 'Electrician & Generator Operator', dept: 'Maintenance', salary: 18000, nature: 'Permanent', contract: 'Regular' },
    { name: 'S. Gurbachan Singh', designation: 'Head Security Guard', dept: 'Security', salary: 16500, nature: 'Permanent', contract: 'Regular' },
    { name: 'S. Nirmal Singh', designation: 'Campus Peon & Dak Courier', dept: 'Support', salary: 15000, nature: 'Permanent', contract: 'Regular' },
    { name: 'Mrs. Amarjit Kaur', designation: 'Aayah & Sanitor', dept: 'Support', salary: 14000, nature: 'Permanent', contract: 'Regular' },
  ];

  const employees = employeeData.map((emp, idx) => {
    const numStr = String(idx + 1).padStart(3, '0');
    const isMale = !emp.name.includes('Kaur');
    return {
      id: `${branchCode}-EMP-${numStr}`,
      employeeId: `SGPC-EMP-${numStr}`,
      staffId: `SGPC-EMP-${numStr}`,
      biometricId: `580${String(idx + 10).padStart(3, '0')}`,
      name: emp.name,
      firstName: emp.name.split(' ')[1] || emp.name,
      lastName: emp.name.split(' ').slice(2).join(' ') || (isMale ? 'Singh' : 'Kaur'),
      designation: emp.designation,
      department: emp.dept,
      basicSalary: emp.salary,
      amount: emp.salary,
      calculationSource: 'Basic Salary',
      status: 'Active',
      employmentNature: emp.nature,
      contractType: emp.contract,
      gender: isMale ? 'Male' : 'Female',
      phoneNumber: `98140${String(50000 + idx).slice(1)}`,
      officialEmail: `staff.${numStr.toLowerCase()}@sgpcledger.org`,
      personalEmail: `staff${numStr}@gmail.com`,
      bankName: 'State Bank of India',
      accountNumber: `38491028${String(4000 + idx)}`,
      ifscCode: 'SBIN0001234',
      allowedCL: 10,
      remainingCL: 8,
      allowedML: 5,
      remainingML: 5,
      usedCL: 2,
      usedML: 0,
      verificationStatus: 'verified',
      dossierStatus: 'Submitted',
      appointmentDate: '2022-04-01T00:00:00.000Z',
    };
  });

  // 8. Shifts & Employee Groups & Salary Structures
  const shifts = [
    { id: `${branchCode}-SHIFT-MORN`, name: 'Morning Academic Shift (08:00 - 14:00)', timing: '08:00 AM - 02:00 PM', isLocked: false },
    { id: `${branchCode}-SHIFT-GEN`, name: 'General Administrative Shift (09:00 - 17:00)', timing: '09:00 AM - 05:00 PM', isLocked: false },
    { id: `${branchCode}-SHIFT-SEC`, name: 'Round-the-clock Security Shift (12 Hours)', timing: '07:00 AM - 07:00 PM', isLocked: false },
  ];

  const employeeGroups = [
    { id: `${branchCode}-GRP-TEACH`, name: 'Teaching Faculty (PGT / TGT / PRT)', description: 'All academic classroom instructors', branchId },
    { id: `${branchCode}-GRP-ADMIN`, name: 'Administrative & Accounts Staff', description: 'Office management, accounting and IT personnel', branchId },
    { id: `${branchCode}-GRP-OPS`, name: 'Transport, Maintenance & Auxiliary Staff', description: 'Drivers, conductors, electricians and security', branchId },
  ];

  const salaryStructures = [
    {
      id: `${branchCode}-SALSTRUCT-SGPC-REG`,
      name: 'SGPC Institutional Grade Regular Structure',
      description: 'Standard SGPC DA 38%, HRA 16%, EPF 12%, Medical Allowance ₹500',
      branchId,
      earnings: [
        { name: 'Dearness Allowance (DA)', type: 'percentage', value: 38, isTaxable: true },
        { name: 'House Rent Allowance (HRA)', type: 'percentage', value: 16, isTaxable: true },
        { name: 'Medical Allowance', type: 'fixed', value: 500, isTaxable: false },
      ],
      deductions: [
        { name: 'Employees Provident Fund (EPF)', type: 'percentage', value: 12 },
        { name: 'Professional Tax', type: 'fixed', value: 200 },
        { name: 'TDS (Income Tax)', type: 'fixed', value: 1000 },
      ],
    },
    {
      id: `${branchCode}-SALSTRUCT-ADHOC`,
      name: 'Contractual / 89-Day Fixed Structure',
      description: 'Consolidated basic pay with statutory EPF',
      branchId,
      earnings: [{ name: 'Conveyance Allowance', type: 'fixed', value: 1000, isTaxable: false }],
      deductions: [{ name: 'EPF Deduction', type: 'percentage', value: 12 }],
    },
  ];

  // 9. Historical Salaries (Monthly payroll for 25 employees across 3 months = 75 payroll slips)
  const salaries = [];
  const payrollMonths = [twoMonthsAgo, prevMonth, currentMonth];
  payrollMonths.forEach((mStr) => {
    employees.forEach((emp, eIdx) => {
      const basic = emp.basicSalary;
      const da = Math.round(basic * 0.38);
      const hra = Math.round(basic * 0.16);
      const epf = Math.round(basic * 0.12);
      const gross = basic + da + hra;
      const net = gross - epf;
      const isCurrent = mStr === currentMonth;

      salaries.push({
        id: `${branchCode}-SAL-${mStr}-${emp.employeeId}`,
        employeeId: emp.employeeId,
        staffId: emp.employeeId,
        employeeName: emp.name,
        designation: emp.designation,
        department: emp.department,
        month: mStr,
        basicSalary: basic,
        allowances: da + hra,
        deductions: epf,
        grossSalary: gross,
        netSalary: net,
        status: isCurrent ? 'submitted' : 'approved',
        paymentStatus: isCurrent ? 'pending' : 'paid',
        paymentDate: isCurrent ? null : `${mStr}-28`,
        bankAccount: emp.accountNumber,
        ifscCode: emp.ifscCode,
        remarks: `Official Monthly Compensation for ${mStr}`,
      });
    });
  });

  // 10. Biometric Attendance Logs (100 logs in attendance_logs + aggregated in biometricData)
  const attendanceLogs = [];
  const biometricRecords = [];
  employees.slice(0, 15).forEach((emp) => {
    for (let day = 1; day <= 7; day++) {
      const dStr = `2026-10-${String(day + 15).padStart(2, '0')}`;
      const logId = `${branchCode}-ATT-${emp.biometricId}-${dStr.replace(/-/g, '')}`;
      attendanceLogs.push({
        id: logId,
        branchId,
        employeeId: emp.id,
        biometricId: emp.biometricId,
        name: emp.name,
        punchTime: `${dStr} 07:55:12`,
        punchType: 'In',
        source: 'biometric_api',
        deviceName: 'FacePass T304F - Main Gate',
        syncStatus: 'success',
        createdAt: nowIso,
      });
      biometricRecords.push({
        employeeId: emp.id,
        biometricId: emp.biometricId,
        employeeName: emp.name,
        date: dStr,
        timeIn: '07:55:12',
        timeOut: '14:05:30',
        status: 'present',
        hoursWorked: 6.17,
      });
    }
  });

  // 11. Leave Requests (15 requests)
  const leaveRequests = [
    { id: `${branchCode}-LV-001`, employeeId: employees[0].id, employeeName: employees[0].name, leaveType: 'Casual Leave', fromDate: `${todayStr}`, toDate: `${todayStr}`, days: 1, reason: 'Personal family religious function', status: 'Pending' },
    { id: `${branchCode}-LV-002`, employeeId: employees[1].id, employeeName: employees[1].name, leaveType: 'Medical Leave', fromDate: '2026-10-10', toDate: '2026-10-12', days: 3, reason: 'Viral fever prescribed by civil hospital doctor', status: 'Approved', approvedBy: 'Dr. Gurmeet Singh' },
    { id: `${branchCode}-LV-003`, employeeId: employees[2].id, employeeName: employees[2].name, leaveType: 'Casual Leave', fromDate: '2026-10-05', toDate: '2026-10-06', days: 2, reason: 'Property registration at tehsil', status: 'Approved', approvedBy: 'Principal' },
    { id: `${branchCode}-LV-004`, employeeId: employees[3].id, employeeName: employees[3].name, leaveType: 'Duty Leave', fromDate: '2026-10-18', toDate: '2026-10-19', days: 2, reason: 'SGPC Inter-School Gurbani Kanth competition judge', status: 'Approved', approvedBy: 'Director of Education' },
    { id: `${branchCode}-LV-005`, employeeId: employees[4].id, employeeName: employees[4].name, leaveType: 'Casual Leave', fromDate: `${todayStr}`, toDate: `${todayStr}`, days: 1, reason: 'Urgent domestic emergency', status: 'Pending' },
  ];

  // 12. Staff Documents & Verification Dossiers (20 docs)
  const staffDocuments = [];
  employees.slice(0, 10).forEach((emp, eIdx) => {
    staffDocuments.push(
      {
        id: `${branchCode}-DOC-AADHAAR-${eIdx}`,
        employeeId: emp.employeeId,
        staffUserId: emp.id,
        staffName: emp.name,
        documentType: 'Aadhaar Card',
        fileName: `${emp.name.replace(/\s+/g, '_')}_Aadhaar.pdf`,
        fileUrl: `https://storage.googleapis.com/sgpc-dossiers/${branchCode}/aadhaar_${eIdx}.pdf`,
        uploadedBy: emp.id,
        status: 'Verified',
        verifiedBy: 'S. Sukhdev Singh',
        verifiedAt: nowIso,
      },
      {
        id: `${branchCode}-DOC-DEGREE-${eIdx}`,
        employeeId: emp.employeeId,
        staffUserId: emp.id,
        staffName: emp.name,
        documentType: 'Degree Certificate',
        fileName: `${emp.name.replace(/\s+/g, '_')}_Degree_BEd.pdf`,
        fileUrl: `https://storage.googleapis.com/sgpc-dossiers/${branchCode}/degree_${eIdx}.pdf`,
        uploadedBy: emp.id,
        status: 'Verified',
        verifiedBy: 'S. Sukhdev Singh',
        verifiedAt: nowIso,
      }
    );
  });

  // 13. Advances (Staff advances)
  const advances = [
    { id: `${branchCode}-ADV-001`, employeeId: employees[3].id, employeeName: employees[3].name, amount: 20000, monthlyDeduction: 2000, reason: 'House roof minor renovation', status: 'Disbursed', approvedBy: 'Secretary Education', disbursedDate: '2026-08-01', balanceRemaining: 14000 },
    { id: `${branchCode}-ADV-002`, employeeId: employees[5].id, employeeName: employees[5].name, amount: 15000, monthlyDeduction: 1500, reason: 'Daughter college admission installment', status: 'Disbursed', approvedBy: 'Secretary Education', disbursedDate: '2026-09-01', balanceRemaining: 12000 },
    { id: `${branchCode}-ADV-003`, employeeId: employees[9].id, employeeName: employees[9].name, amount: 10000, monthlyDeduction: 2000, reason: 'Medical emergency checkup', status: 'Approved', approvedBy: 'Principal', disbursedDate: null, balanceRemaining: 10000 },
    { id: `${branchCode}-ADV-004`, employeeId: employees[12].id, employeeName: employees[12].name, amount: 25000, monthlyDeduction: 2500, reason: 'Brother wedding festival expenses', status: 'Pending', approvedBy: null, balanceRemaining: 25000 },
  ];

  // 14. Parties / Vendors (10 vendors)
  const parties = [
    { id: `${branchCode}-PARTY-001`, name: 'M/s Guru Nanak Stationery Mart', contactPerson: 'S. Harinder Singh', phone: '9815012345', email: 'gnstationers@gmail.com', gstin: '03AAAAA1234A1Z5', category: 'Stationery & Printing', city: 'Nabha', balance: 14500 },
    { id: `${branchCode}-PARTY-002`, name: 'Dashmesh Uniform & Tailoring Store', contactPerson: 'S. Jagdish Singh', phone: '9814234567', email: 'dashmeshuniforms@gmail.com', gstin: '03BBBBB2345B1Z4', category: 'Uniforms & Apparel', city: 'Patiala', balance: 28000 },
    { id: `${branchCode}-PARTY-003`, name: 'Khalsa IT & Computer Hardware Hub', contactPerson: 'S. Amanjit Singh', phone: '9872045678', email: 'khalsacomputers@gmail.com', gstin: '03CCCCC3456C1Z3', category: 'Hardware & Networking', city: 'Patiala', balance: 6500 },
    { id: `${branchCode}-PARTY-004`, name: 'Punjab Science Instruments & Glassware', contactPerson: 'Dr. R. K. Sharma', phone: '9888056789', email: 'punjabscience@gmail.com', gstin: '03DDDDD4567D1Z2', category: 'Laboratory Equipment', city: 'Amritsar', balance: 0 },
    { id: `${branchCode}-PARTY-005`, name: 'Malwa School Bus Spares & Tyre House', contactPerson: 'S. Jaswinder Singh', phone: '9855067890', email: 'malwaspares@gmail.com', gstin: '03EEEEE5678E1Z1', category: 'Fleet Maintenance', city: 'Nabha', balance: 18200 },
    { id: `${branchCode}-PARTY-006`, name: 'Nabha Modern Book Binding & Press', contactPerson: 'S. Balwant Singh', phone: '9815078901', email: 'nabhabindings@gmail.com', gstin: '03FFFFF6789F1Z0', category: 'Printing & Registers', city: 'Nabha', balance: 4500 },
  ];

  // 15. Bills & Purchases
  const bills = [
    { id: `${branchCode}-BILL-001`, billNumber: 'GNS-2026-081', partyId: parties[0].id, partyName: parties[0].name, amount: 14500, billDate: '2026-10-15', dueDate: '2026-11-15', description: 'Supply of Examination Answer Booklets & A4 Xerox Reams', status: 'submitted', paymentStatus: 'pending' },
    { id: `${branchCode}-BILL-002`, billNumber: 'DUT-2026-042', partyId: parties[1].id, partyName: parties[1].name, amount: 28000, billDate: '2026-10-10', dueDate: '2026-11-10', description: 'Winter sweaters & blazers for newly enrolled students', status: 'submitted', paymentStatus: 'pending' },
    { id: `${branchCode}-BILL-003`, billNumber: 'KIT-2026-119', partyId: parties[2].id, partyName: parties[2].name, amount: 18500, billDate: '2026-09-25', dueDate: '2026-10-25', description: 'Repair & replacement of Computer Lab UPS batteries', status: 'approved', paymentStatus: 'paid' },
    { id: `${branchCode}-BILL-004`, billNumber: 'PSPCL-OCT-2026', partyId: `${branchCode}-PARTY-PSPCL`, partyName: 'Punjab State Power Corporation Limited', amount: 34500, billDate: todayStr, dueDate: '2026-11-10', description: 'Electricity Consumption Charges for October 2026', status: 'submitted', paymentStatus: 'pending' },
  ];

  // 16. Purchase Orders
  const purchaseOrders = [
    { id: `${branchCode}-PO-001`, orderNumber: `${branchCode}-PO-2026-001`, supplierName: parties[0].name, partyId: parties[0].id, description: '100 reams JK Copier A4 Paper & Whiteboard Markers Pack', amount: 32000, status: 'approved', orderDate: '2026-10-01' },
    { id: `${branchCode}-PO-002`, orderNumber: `${branchCode}-PO-2026-002`, supplierName: parties[2].name, partyId: parties[2].id, description: '10 Dell All-in-One Desktop PCs for Middle School IT Lab', amount: 350000, status: 'approved', orderDate: '2026-09-15' },
    { id: `${branchCode}-PO-003`, orderNumber: `${branchCode}-PO-2026-003`, supplierName: parties[3].name, partyId: parties[3].id, description: 'Chemical reagents & compound microscopes for Chemistry/Bio Labs', amount: 48000, status: 'ordered', orderDate: '2026-10-18' },
    { id: `${branchCode}-PO-004`, orderNumber: `${branchCode}-PO-2026-004`, supplierName: parties[4].name, partyId: parties[4].id, description: '4 Apollo Tyres 9.00x20 for School Bus PB-02-AB-1234', amount: 56000, status: 'delivered', orderDate: '2026-09-20' },
  ];

  // 17. Purchase Permissions (High-value requisitions)
  const purchasePermissions = [
    { id: `${branchCode}-PPERM-001`, title: 'Interactive Touch Smart Board Panels for 5 Classrooms', estimatedCost: 450000, department: 'Academic IT', justification: 'Upgrading smart multimedia classrooms as per SGPC IT mandate', status: 'approved', approvedBy: 'Secretary Education, SGPC' },
    { id: `${branchCode}-PPERM-002`, title: 'Campus Solar Energy Rooftop System 25kW', estimatedCost: 850000, department: 'Infrastructure', justification: 'Permanent reduction of monthly power bills and continuous uninterrupted lab supply', status: 'pending', approvedBy: null },
  ];

  // 18. Stores & Inventory Stock
  const stores = [
    { id: `${branchCode}-STORE-CENTRAL`, name: 'Central Campus Stationery & General Store', inchargeName: 'S. Kulwant Singh', location: 'Ground Floor Block B', status: 'active' },
    { id: `${branchCode}-STORE-SCIENCE`, name: 'Physics, Chemistry & Biology Lab Repository', inchargeName: 'S. Manpreet Singh', location: 'First Floor Science Wing', status: 'active' },
    { id: `${branchCode}-STORE-SPORTS`, name: 'Sports Goods & Gymnastic Equipment Store', inchargeName: 'S. Satnam Singh', location: 'Sports Complex Pavilion', status: 'active' },
  ];

  const stockCategories = [
    { id: `${branchCode}-SCAT-PAPER`, name: 'Paper & Printing Stationery', description: 'Photocopy sheets, answer sheets, attendance registers' },
    { id: `${branchCode}-SCAT-LAB`, name: 'Scientific Chemicals & Glassware', description: 'Beakers, test tubes, reagents, optical lenses' },
    { id: `${branchCode}-SCAT-SPORTS`, name: 'Physical Sports & Athletics', description: 'Footballs, cricket kits, badminton rackets, nets' },
    { id: `${branchCode}-SCAT-MAINT`, name: 'Campus Maintenance & Electrical Consumables', description: 'LED tubes, switches, plumbing hardware, generator oil' },
  ];

  const stockItems = [
    { id: `${branchCode}-STK-001`, name: 'JK Copier A4 75GSM Paper (Ream)', category: 'Paper & Printing Stationery', storeId: stores[0].id, quantity: 180, unit: 'Ream', unitPrice: 280, minThreshold: 30 },
    { id: `${branchCode}-STK-002`, name: 'Camlin Whiteboard Markers (Assorted 10-pack)', category: 'Paper & Printing Stationery', storeId: stores[0].id, quantity: 45, unit: 'Pack', unitPrice: 220, minThreshold: 10 },
    { id: `${branchCode}-STK-003`, name: 'SGPC Student Assessment Examination Answer Booklets', category: 'Paper & Printing Stationery', storeId: stores[0].id, quantity: 2500, unit: 'Pieces', unitPrice: 8, minThreshold: 500 },
    { id: `${branchCode}-STK-004`, name: 'Borosil Glass Beakers 500ml', category: 'Scientific Chemicals & Glassware', storeId: stores[1].id, quantity: 40, unit: 'Pieces', unitPrice: 150, minThreshold: 10 },
    { id: `${branchCode}-STK-005`, name: 'Nivia Dominator Football Size 5', category: 'Physical Sports & Athletics', storeId: stores[2].id, quantity: 25, unit: 'Pieces', unitPrice: 850, minThreshold: 5 },
    { id: `${branchCode}-STK-006`, name: 'Yonex Carbon Graphite Badminton Rackets', category: 'Physical Sports & Athletics', storeId: stores[2].id, quantity: 18, unit: 'Pieces', unitPrice: 1200, minThreshold: 4 },
    { id: `${branchCode}-STK-007`, name: 'Philips 20W LED Tubelight Batten', category: 'Campus Maintenance & Electrical Consumables', storeId: stores[0].id, quantity: 35, unit: 'Pieces', unitPrice: 190, minThreshold: 10 },
  ];

  const stockLedgerEntries = [
    { id: `${branchCode}-SLED-001`, itemId: stockItems[0].id, itemName: stockItems[0].name, type: 'IN', quantity: 200, unitPrice: 280, totalValue: 56000, referenceVoucher: 'PO-2026-001', entryDate: '2026-10-02', remarks: 'Received from Guru Nanak Stationery' },
    { id: `${branchCode}-SLED-002`, itemId: stockItems[0].id, itemName: stockItems[0].name, type: 'OUT', quantity: 20, unitPrice: 280, totalValue: 5600, referenceVoucher: 'ISSUE-014', entryDate: '2026-10-10', issuedTo: 'Examination Cell', remarks: 'Mid-term question paper printing' },
    { id: `${branchCode}-SLED-003`, itemId: stockItems[1].id, itemName: stockItems[1].name, type: 'IN', quantity: 50, unitPrice: 220, totalValue: 11000, referenceVoucher: 'PO-2026-001', entryDate: '2026-10-02', remarks: 'Store replenishment' },
  ];

  // 19. Fixed Assets (Capital Inventory)
  const fixedAssets = [
    { id: `${branchCode}-ASSET-001`, name: 'Tata Marcopolo 42-Seater School Bus (PB-02-AB-1234)', category: 'Heavy Vehicles', purchaseDate: '2023-05-10', purchaseValue: 2450000, currentValue: 1850000, location: 'Campus Bus Yard', condition: 'Excellent' },
    { id: `${branchCode}-ASSET-002`, name: 'Eicher Starline 32-Seater Bus (PB-02-CD-5678)', category: 'Heavy Vehicles', purchaseDate: '2024-02-15', purchaseValue: 1980000, currentValue: 1650000, location: 'Campus Bus Yard', condition: 'Good' },
    { id: `${branchCode}-ASSET-003`, name: 'Cummins Silent Diesel Generator 50 kVA', category: 'Electrical Equipment', purchaseDate: '2022-11-20', purchaseValue: 680000, currentValue: 490000, location: 'Powerhouse Bay', condition: 'Excellent' },
    { id: `${branchCode}-ASSET-004`, name: 'ViewSonic 65" 4K Interactive Touch Smart Boards (Qty 10)', category: 'Multimedia IT', purchaseDate: '2025-04-10', purchaseValue: 1150000, currentValue: 920000, location: 'High School Classrooms', condition: 'Excellent' },
    { id: `${branchCode}-ASSET-005`, name: 'Commercial RO Water Filtration Plant 500 LPH', category: 'Sanitation', purchaseDate: '2023-08-15', purchaseValue: 220000, currentValue: 160000, location: 'Cafeteria Water Station', condition: 'Good' },
  ];

  // 20. Stationery Sets
  const stationerySets = [
    { id: `${branchCode}-SET-PREP`, name: 'Prep-1 Induction Learning Kit', className: 'Prep-1', itemsCount: 8, costPrice: 450, salePrice: 500, description: 'Notebooks, crayons, safety scissors, activity workbook, student diary' },
    { id: `${branchCode}-SET-PRI`, name: 'Primary Standard Academic Kit', className: 'Class 1', itemsCount: 12, costPrice: 750, salePrice: 850, description: 'English four-line notebooks, Punjabi five-line notebooks, maths grid books, geometry pencil kit' },
    { id: `${branchCode}-SET-MID`, name: 'Middle School STEM Kit', className: 'Class 6', itemsCount: 15, costPrice: 1100, salePrice: 1250, description: 'Register bundle, graph books, scientific laboratory observation files, geometry instruments' },
  ];

  // 21. Bank Details & Cash Book & BRS Reconciliations
  const bankDetails = [
    { id: `${branchCode}-BNK-001`, bankName: 'State Bank of India', accountName: `${branchName} Operational Account`, accountNumber: '38492019482', ifscCode: 'SBIN0001234', branchAddress: 'Court Road, Nabha', accountType: 'Current', currentBalance: 485200, status: 'Active' },
    { id: `${branchCode}-BNK-002`, bankName: 'Punjab National Bank', accountName: `${branchName} Fee Collection Account`, accountNumber: '0392002100049281', ifscCode: 'PUNB0039200', branchAddress: 'Main Bazar, Nabha', accountType: 'Savings', currentBalance: 320400, status: 'Active' },
  ];

  const cashBookEntries = [];
  for (let i = 1; i <= 30; i++) {
    const numStr = String(i).padStart(3, '0');
    const isReceipt = i % 2 === 1;
    cashBookEntries.push({
      id: `${branchCode}-CB-${numStr}`,
      voucherNo: isReceipt ? `RCP-${numStr}` : `PAY-${numStr}`,
      entryDate: `2026-10-${String((i % 25) + 1).padStart(2, '0')}`,
      type: isReceipt ? 'receipt' : 'payment',
      category: isReceipt ? 'Student Tuition Fee Collection' : 'Petty Operational Expense',
      description: isReceipt ? `Cash student fee collection counter slip #${numStr}` : `Petty stationery, electrical repair & courier expenses voucher #${numStr}`,
      amount: isReceipt ? 2800 : 1250,
      paymentMode: 'Cash',
      balanceAfter: isReceipt ? 45000 + (i * 1500) : 45000 - (i * 500),
      isMatched: true,
      verifiedBy: 'S. Sukhdev Singh',
    });
  }

  const dailyClosings = [];
  for (let d = 1; d <= 15; d++) {
    const dStr = `2026-10-${String(d).padStart(2, '0')}`;
    dailyClosings.push({
      id: `${branchCode}-CLOSING-${dStr}`,
      date: dStr,
      openingBalance: 35000,
      totalReceipts: 28400,
      totalPayments: 12600,
      closingBalance: 50800,
      cashInHand: 15800,
      bankDeposits: 35000,
      status: 'closed',
      closedBy: 'Head Accountant',
      closedAt: `${dStr}T17:30:00.000Z`,
      denominations: { '500': 20, '200': 20, '100': 15, '50': 6, '20': 0, '10': 0 },
    });
  }

  const bankStatementTransactions = [];
  for (let i = 1; i <= 25; i++) {
    const numStr = String(i).padStart(3, '0');
    const isCredit = i % 2 === 1;
    bankStatementTransactions.push({
      id: `${branchCode}-STMT-TX-${numStr}`,
      bankDetailId: bankDetails[0].id,
      transactionDate: `2026-10-${String((i % 25) + 1).padStart(2, '0')}`,
      type: isCredit ? 'Credit' : 'Debit',
      description: isCredit ? `NEFT / UPI Fee Credit ref ${numStr}` : `NEFT Vendor payment ref ${numStr}`,
      amount: isCredit ? 28000 : 14500,
      balance: isCredit ? 485000 : 470500,
      referenceNo: `UTR${Date.now().toString().slice(-6)}${numStr}`,
      isReconciled: true,
    });
  }

  const cheques = [
    { id: `${branchCode}-CHQ-001`, chequeNumber: '482911', bankName: 'State Bank of India', payeeName: parties[0].name, amount: 14500, issueDate: '2026-10-15', clearanceDate: '2026-10-18', status: 'Cleared', type: 'Issued' },
    { id: `${branchCode}-CHQ-002`, chequeNumber: '482912', bankName: 'State Bank of India', payeeName: parties[1].name, amount: 28000, issueDate: '2026-10-16', clearanceDate: null, status: 'Pending', type: 'Issued' },
    { id: `${branchCode}-CHQ-003`, chequeNumber: '109283', bankName: 'Punjab National Bank', payeeName: branchName, amount: 15000, issueDate: '2026-10-14', clearanceDate: '2026-10-17', status: 'Cleared', type: 'Received' },
  ];

  // 22. Fleet & Vehicles
  const fleetVehicles = [
    { id: `${branchCode}-VEH-001`, registrationNumber: 'PB-02-AB-1234', vehicleType: 'School Bus (42 Seater)', makeModel: 'Tata Marcopolo', year: 2023, driverName: 'S. Jaspal Singh', driverPhone: '9814011223', conductorName: 'S. Harpal Singh', routeName: 'Route 1 - Model Town to School', insuranceValidTill: '2027-05-15', fitnessValidTill: '2027-04-10', status: 'active', fuelType: 'Diesel', averageKmpl: 5.2 },
    { id: `${branchCode}-VEH-002`, registrationNumber: 'PB-02-CD-5678', vehicleType: 'School Bus (32 Seater)', makeModel: 'Eicher Starline', year: 2024, driverName: 'S. Gurmukh Singh', driverPhone: '9814022334', conductorName: 'S. Jagtar Singh', routeName: 'Route 2 - GT Road to School', insuranceValidTill: '2027-08-20', fitnessValidTill: '2027-07-15', status: 'active', fuelType: 'Diesel', averageKmpl: 5.8 },
    { id: `${branchCode}-VEH-003`, registrationNumber: 'PB-02-EF-9012', vehicleType: 'School Van (24 Seater)', makeModel: 'Force Traveller', year: 2023, driverName: 'S. Hardeep Singh', driverPhone: '9814033445', conductorName: 'S. Kuldeep Singh', routeName: 'Route 3 - Bhadson Road', insuranceValidTill: '2027-03-30', fitnessValidTill: '2027-02-28', status: 'active', fuelType: 'Diesel', averageKmpl: 8.5 },
    { id: `${branchCode}-VEH-004`, registrationNumber: 'PB-02-GH-3456', vehicleType: 'Staff Utility Van', makeModel: 'Maruti Suzuki Eeco', year: 2022, driverName: 'S. Nirmal Singh', driverPhone: '9814044556', conductorName: null, routeName: 'Administrative & Courier Run', insuranceValidTill: '2026-12-31', fitnessValidTill: '2026-11-30', status: 'active', fuelType: 'CNG / Petrol', averageKmpl: 16.0 },
  ];

  const fleetFuelLogs = [];
  fleetVehicles.forEach((veh, vIdx) => {
    for (let f = 1; f <= 5; f++) {
      const numStr = String((vIdx * 5) + f).padStart(3, '0');
      fleetFuelLogs.push({
        id: `${branchCode}-FUEL-${numStr}`,
        vehicleId: veh.id,
        registrationNumber: veh.registrationNumber,
        fuelDate: `2026-10-${String(f * 5).padStart(2, '0')}`,
        litresFilled: veh.vehicleType.includes('42') ? 80 : 50,
        ratePerLitre: 89.5,
        totalCost: Math.round((veh.vehicleType.includes('42') ? 80 : 50) * 89.5),
        odometerReading: 42000 + (f * 350),
        fuelPumpName: 'Indian Oil Retail Outlet, Nabha Bypass',
        filledBy: veh.driverName,
        slipNumber: `IOC-${numStr}`,
      });
    }
  });

  const fleetMaintenance = [
    { id: `${branchCode}-MAINT-001`, vehicleId: fleetVehicles[0].id, registrationNumber: fleetVehicles[0].registrationNumber, serviceDate: '2026-09-15', serviceType: 'Quarterly Periodic Service', cost: 14500, workshopName: 'Malwa Auto Garage, Nabha', partsReplaced: 'Engine Oil, Oil Filter, Fuel Filter, Brake Shoe Liner', status: 'Completed', approvedBy: 'Principal' },
    { id: `${branchCode}-MAINT-002`, vehicleId: fleetVehicles[1].id, registrationNumber: fleetVehicles[1].registrationNumber, serviceDate: '2026-08-20', serviceType: 'Brake Overhaul & Electricals', cost: 8200, workshopName: 'Standard Diesel Workshop', partsReplaced: 'Brake cylinder overhaul, headlamp relay', status: 'Completed', approvedBy: 'Principal' },
  ];

  const transportRoutes = [
    { id: `${branchCode}-ROUTE-01`, routeName: 'Route 1 - Model Town & Circular Road', vehicleNumber: fleetVehicles[0].registrationNumber, driverName: fleetVehicles[0].driverName, conductorName: fleetVehicles[0].conductorName, totalStops: 8, morningPickupTime: '06:45 AM', afternoonDropTime: '02:30 PM', studentCount: 38, monthlyFee: 800, stopsList: ['Nabha Bus Stand', 'Model Town Chowk', 'Patiala Gate', 'Mehs Gate', 'Duladdi Crossing', 'School Gate'] },
    { id: `${branchCode}-ROUTE-02`, routeName: 'Route 2 - Bhadson Road & Rohti Chhanna', vehicleNumber: fleetVehicles[1].registrationNumber, driverName: fleetVehicles[1].driverName, conductorName: fleetVehicles[1].conductorName, totalStops: 6, morningPickupTime: '06:50 AM', afternoonDropTime: '02:35 PM', studentCount: 30, monthlyFee: 850, stopsList: ['Bhadson Bus Stand', 'Rohti Chhanna Chowk', 'Alhoran Gate', 'School Gate'] },
  ];

  // 23. Official Communications & Dispatch
  const dispatchLetters = [
    { id: `${branchCode}-DISP-001`, dispatchNumber: `SGPC/${branchCode}/2026/041`, recipientName: 'Director of Education, SGPC, Amritsar', subject: 'Submission of Second Quarter Audited Income & Expenditure Statement', dispatchDate: '2026-10-15', dispatchMethod: 'Registered Speed Post', postalCharges: 45, status: 'dispatched', trackingNumber: 'EP948201948IN' },
    { id: `${branchCode}-DISP-002`, dispatchNumber: `SGPC/${branchCode}/2026/042`, recipientName: 'District Education Officer (Secondary), Patiala', subject: 'Annual School Safety, Fire & Building Fitness NOC Renewal Verification', dispatchDate: '2026-10-12', dispatchMethod: 'Special Courier by Peon', postalCharges: 0, status: 'delivered', trackingNumber: 'HAND-DELIVERED' },
    { id: `${branchCode}-DISP-003`, dispatchNumber: `SGPC/${branchCode}/2026/043`, recipientName: 'Regional Officer, Central Board of Secondary Education', subject: 'Final List of Enrolled Students for Class 10 Board Examinations 2027', dispatchDate: '2026-10-08', dispatchMethod: 'Speed Post', postalCharges: 60, status: 'dispatched', trackingNumber: 'EP849201921IN' },
    { id: `${branchCode}-DISP-004`, dispatchNumber: `SGPC/${branchCode}/2026/044`, recipientName: 'All Respected Parents / Guardians', subject: 'Intimation of Mid-Term Parent-Teacher Meeting & Academic Progress Cards', dispatchDate: todayStr, dispatchMethod: 'Digital Broadcast & Handout', postalCharges: 0, status: 'draft', trackingNumber: 'PORTAL-DISPATCH' },
  ];

  const receiptLetters = [
    { id: `${branchCode}-REC-001`, receiptNumber: `DAK-IN-2026-089`, senderName: 'SGPC Directorate of Education, Amritsar', subject: 'Guidelines for Celebration of Prakash Purab of Sri Guru Ramdas Ji', receivedDate: '2026-10-10', dakCategory: 'Executive Circular', status: 'processed', assignedOfficer: 'Dr. Gurmeet Singh' },
    { id: `${branchCode}-REC-002`, receiptNumber: `DAK-IN-2026-090`, senderName: 'Office of Deputy Commissioner, Patiala', subject: 'Advisory on Smog & Ambient Air Quality Precautionary Measures', receivedDate: '2026-10-18', dakCategory: 'Government Order', status: 'processed', assignedOfficer: 'Vice Principal' },
    { id: `${branchCode}-REC-003`, receiptNumber: `DAK-IN-2026-091`, senderName: 'Chief Auditor, SGPC Audit Wing', subject: 'Annual Financial Inspection Schedule for Financial Year 2025-26', receivedDate: '2026-10-22', dakCategory: 'Audit Circular', status: 'pending_action', assignedOfficer: 'Head Accountant' },
  ];

  const officialCommunications = [
    { id: `${branchCode}-COMM-001`, title: 'Staff Orientation & Academic Review Meeting', issuedBy: 'Principal Office', date: todayStr, audience: 'All Teaching Faculty', priority: 'High', content: 'All teachers are requested to attend the monthly academic review meeting at 02:15 PM in Conference Hall.' },
    { id: `${branchCode}-COMM-002`, title: 'Disbursement of Approved October 2026 Staff Salaries', issuedBy: 'Accounts Branch', date: '2026-10-26', audience: 'All Staff', priority: 'Normal', content: 'Monthly salaries for October 2026 have been credited to individual SBI bank accounts.' },
  ];

  // 24. Sarai Guest Rooms, Bookings, Donations & Golak Counts
  const saraiRooms = [
    { id: `${branchCode}-ROOM-101`, roomNumber: '101', floor: 'Ground Floor', roomType: 'AC Double Bed', capacity: 2, tariffPerDay: 800, status: 'Occupied', branchId },
    { id: `${branchCode}-ROOM-102`, roomNumber: '102', floor: 'Ground Floor', roomType: 'AC Double Bed', capacity: 2, tariffPerDay: 800, status: 'Available', branchId },
    { id: `${branchCode}-ROOM-201`, roomNumber: '201', floor: 'First Floor', roomType: 'VIP Deluxe Suite', capacity: 3, tariffPerDay: 1500, status: 'Available', branchId },
    { id: `${branchCode}-ROOM-301`, roomNumber: '301', floor: 'Second Floor', roomType: 'Dormitory Hall (10 Beds)', capacity: 10, tariffPerDay: 2000, status: 'Available', branchId },
  ];

  const saraiGuests = [
    { id: `${branchCode}-GST-001`, guestName: 'Bhai Gursewak Singh', phone: '9815099887', city: 'Amritsar', idProofType: 'Aadhaar Card', idProofNumber: 'XXXX-XXXX-8921', status: 'CheckedIn' },
    { id: `${branchCode}-GST-002`, guestName: 'Prof. Harinder Singh', phone: '9872088776', city: 'Delhi', idProofType: 'PAN Card', idProofNumber: 'ABCDE1234F', status: 'CheckedOut' },
  ];

  const saraiBookings = [
    { id: `${branchCode}-BOOK-001`, guestId: saraiGuests[0].id, guestName: saraiGuests[0].guestName, roomId: saraiRooms[0].id, roomNumber: saraiRooms[0].roomNumber, checkInDate: todayStr, checkOutDate: '2026-10-30', amountPaid: 1600, status: 'active', branchId },
  ];

  const donations = [
    { id: `${branchCode}-DON-001`, receiptNo: `DON-${branchCode}-001`, donorName: 'Sardar Manjit Singh Sethi', donorPhone: '9814055443', address: 'Patiala', amount: 21000, fundType: 'Langar Sewa & Gurmat Education Fund', paymentMode: 'Cheque', donationDate: '2026-10-15', panNumber: 'AAAPM1234K' },
    { id: `${branchCode}-DON-002`, receiptNo: `DON-${branchCode}-002`, donorName: 'Bibi Jasbir Kaur UK', donorPhone: '00447911122233', address: 'London, United Kingdom', amount: 51000, fundType: 'Student Meritorious Scholarship Fund', paymentMode: 'Bank Transfer', donationDate: '2026-10-10', panNumber: null },
    { id: `${branchCode}-DON-003`, receiptNo: `DON-${branchCode}-003`, donorName: 'Sardar Harpal Singh Sandhu', donorPhone: '9876543210', address: 'Nabha', amount: 11000, fundType: 'Campus Building Repair Sewa', paymentMode: 'Cash', donationDate: '2026-10-20', panNumber: null },
  ];

  const golakCounts = [
    { id: `${branchCode}-GOLAK-2026-10`, openingDate: '2026-10-24', totalAmount: 48500, bankDepositChallan: 'SBI-CHALLAN-9482', countingCommittee: ['Dr. Gurmeet Singh', 'S. Sukhdev Singh', 'S. Manjit Kaur'], denominations: { '500': 60, '200': 50, '100': 70, '50': 20, '10': 50 } },
    { id: `${branchCode}-GOLAK-2026-09`, openingDate: '2026-09-25', totalAmount: 52400, bankDepositChallan: 'SBI-CHALLAN-8391', countingCommittee: ['Dr. Gurmeet Singh', 'S. Sukhdev Singh', 'S. Harinder Singh'], denominations: { '500': 70, '200': 55, '100': 50, '50': 24, '10': 100 } },
  ];

  // 25. Fiscal Budgets
  const fiscalBudgets = [
    { id: `${branchCode}-BUD-001`, fiscalYear: '2026-27', budgetHead: 'Staff Salaries & Compensations', allocatedAmount: 4800000, spentAmount: 2650000, remainingAmount: 2150000, status: 'active', approvedBy: 'SGPC General House' },
    { id: `${branchCode}-BUD-002`, fiscalYear: '2026-27', budgetHead: 'School Bus Fleet Fuel & Maintenance', allocatedAmount: 950000, spentAmount: 540000, remainingAmount: 410000, status: 'active', approvedBy: 'SGPC General House' },
    { id: `${branchCode}-BUD-003`, fiscalYear: '2026-27', budgetHead: 'Science, IT Laboratories & Smart Classrooms', allocatedAmount: 750000, spentAmount: 420000, remainingAmount: 330000, status: 'active', approvedBy: 'SGPC General House' },
    { id: `${branchCode}-BUD-004`, fiscalYear: '2026-27', budgetHead: 'Stationery, Printing & Examination Expenses', allocatedAmount: 450000, spentAmount: 240000, remainingAmount: 210000, status: 'active', approvedBy: 'SGPC General House' },
    { id: `${branchCode}-BUD-005`, fiscalYear: '2026-27', budgetHead: 'Electricity, Water & Utilities', allocatedAmount: 500000, spentAmount: 290000, remainingAmount: 210000, status: 'active', approvedBy: 'SGPC General House' },
  ];

  // 26. Workflow Definitions & Approval Requests
  const workflowDefinitions = [
    { id: `${branchCode}-WF-PURCHASE`, name: 'Capital Purchase Approval Workflow', module: 'purchase_orders', steps: [{ level: 1, role: 'Chief Accountant' }, { level: 2, role: 'Principal' }, { level: 3, role: 'Secretary Education, SGPC' }] },
    { id: `${branchCode}-WF-LEAVE`, name: 'Staff Leave Sanction Workflow', module: 'leave_requests', steps: [{ level: 1, role: 'Vice Principal' }, { level: 2, role: 'Principal' }] },
  ];

  const approvalRequests = [
    { id: `${branchCode}-REQ-001`, workflowId: workflowDefinitions[0].id, title: 'Requisition for 10 Dell Desktop PCs for Computer Lab', requesterName: 'S. Amritpal Singh', amount: 350000, currentLevel: 3, status: 'pending', submittedAt: '2026-10-15' },
    { id: `${branchCode}-REQ-002`, workflowId: workflowDefinitions[1].id, title: 'Medical Leave Sanction Request (3 Days)', requesterName: employees[1].name, amount: 0, currentLevel: 2, status: 'approved', submittedAt: '2026-10-10' },
  ];

  // 27. Team Members & Directory Profiles
  const teamMembers = [
    { id: `${branchCode}-TM-001`, name: 'Dr. Gurmeet Singh', email: 'principal.demo@sgpcledger.org', role: 'Principal', systemRole: 'principal', branchId, designation: 'Principal' },
    { id: `${branchCode}-TM-002`, name: 'Mrs. Harjit Kaur', email: 'vp.demo@sgpcledger.org', role: 'Vice Principal', systemRole: 'user', branchId, designation: 'Vice Principal' },
    { id: `${branchCode}-TM-003`, name: 'S. Sukhdev Singh', email: 'accountant.demo@sgpcledger.org', role: 'Accountant', systemRole: 'user', branchId, designation: 'Head Accountant' },
    { id: `${branchCode}-TM-004`, name: 'S. Darshan Singh', email: 'clerk.demo@sgpcledger.org', role: 'Clerk', systemRole: 'user', branchId, designation: 'Senior Clerk' },
  ];

  // 28. Staff Grievances / Feedback
  const staffGrievances = [
    { id: `${branchCode}-GRV-001`, ticketNo: `TKT-${branchCode}-001`, employeeName: employees[6].name, department: 'Academic', subject: 'Projector bulb replacement in Physics Lab', description: 'The projector bulb has burned out causing hindrance in digital smart classes.', priority: 'High', status: 'Resolved', resolvedAt: todayStr },
    { id: `${branchCode}-GRV-002`, ticketNo: `TKT-${branchCode}-002`, employeeName: employees[18].name, department: 'Transport', subject: 'Bus Route 1 Alhoran Gate road repair detour', description: 'Road construction at Alhoran gate requires temporary detour for safe bus operation.', priority: 'Medium', status: 'Open', resolvedAt: null },
  ];

  // Combine top-level collections
  const topLevel = [
    ['classes', classes],
    ['student_houses', studentHouses],
    ['students', students],
    ['fee_structures', feeStructures],
    ['class_fees', classFees],
    ['fee_discounts', feeDiscounts],
    ['student_receipts', studentReceipts],
    ['online_fee_payments', onlineFeePayments],
    ['employees', employees],
    ['shifts', shifts],
    ['employee_groups', employeeGroups],
    ['salary_structures', salaryStructures],
    ['salaries', salaries],
    ['attendance_logs', attendanceLogs],
    ['leave_requests', leaveRequests],
    ['staff_documents', staffDocuments],
    ['purchase_orders', purchaseOrders],
    ['dispatch_letters', dispatchLetters],
    ['receipt_letters', receiptLetters],
    ['official_communications', officialCommunications],
    ['fleet_vehicles', fleetVehicles],
    ['fleet_fuel_logs', fleetFuelLogs],
    ['fleet_maintenance', fleetMaintenance],
    ['transport_routes', transportRoutes],
    ['sarai_rooms', saraiRooms],
    ['sarai_guests', saraiGuests],
    ['sarai_bookings', saraiBookings],
    ['donations', donations],
    ['golak_counts', golakCounts],
    ['fiscal_budgets', fiscalBudgets],
    ['workflow_definitions', workflowDefinitions],
    ['approval_requests', approvalRequests],
    ['staff_grievances', staffGrievances],
  ];

  // Combine branch-scoped subcollections under users/{branchId}/...
  const subcollections = [
    ['parties', parties],
    ['bills', bills],
    ['advances', advances],
    ['stores', stores],
    ['stock_categories', stockCategories],
    ['stock_items', stockItems],
    ['stock_ledger', stockLedgerEntries],
    ['fixed_assets', fixedAssets],
    ['stationery_sets', stationerySets],
    ['purchase_permissions', purchasePermissions],
    ['bank_details', bankDetails],
    ['cashBookEntries', cashBookEntries],
    ['bankStatementTransactions', bankStatementTransactions],
    ['cheques', cheques],
    ['team_members', teamMembers],
  ];

  // Specific single docs
  const singleDocs = [
    {
      collection: 'biometricData',
      docId: branchId,
      data: {
        userId: branchId,
        branchId,
        data: biometricRecords,
        updatedAt: nowIso,
      },
    },
    {
      collection: 'daily_closings',
      docId: `${branchCode}-CLOSING-TODAY`,
      data: dailyClosings[dailyClosings.length - 1],
    },
  ];

  return {
    topLevel: topLevel.map(([col, items]) => ({
      collectionName: col,
      items: items.map(item => ({ ...baseMeta, ...item })),
    })),
    subcollections: subcollections.map(([col, items]) => ({
      collectionName: col,
      items: items.map(item => ({ ...baseMeta, ...item })),
    })),
    singleDocs,
    totalRecords: topLevel.reduce((acc, [, items]) => acc + items.length, 0) +
                  subcollections.reduce((acc, [, items]) => acc + items.length, 0) +
                  singleDocs.length,
  };
}

async function commitInChunks(db, operations, batchSize = 400) {
  let batch = db.batch();
  let count = 0;
  let totalCommitted = 0;

  for (const op of operations) {
    if (op.type === 'set') {
      batch.set(op.ref, op.data, { merge: true });
    } else if (op.type === 'delete') {
      batch.delete(op.ref);
    }
    count++;
    if (count === batchSize) {
      await batch.commit();
      totalCommitted += count;
      batch = db.batch();
      count = 0;
    }
  }
  if (count > 0) {
    await batch.commit();
    totalCommitted += count;
  }
  return totalCommitted;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const targetAll = process.argv.includes('--target=all');
  const db = initFirebaseAdmin();

  // STRICT ISOLATION GUARD: Only target isolated demo branch accounts (demoAccount === true)
  const branchesToSeed = [];
  const branchesSnap = await db.collection('branches').get();
  branchesSnap.forEach(docSnap => {
    const data = docSnap.data();
    const isDemo = data.demoAccount === true || (data.branchCode || data.code || '').startsWith('DEMO-');
    if (!isDemo) return; // Absolutely never seed non-demo real IDs

    if (data.branchCode === 'DEMO-FILLED' || data.code === 'DEMO-FILLED') {
      branchesToSeed.push({ id: docSnap.id, code: 'DEMO-FILLED', name: data.branchName || 'SGPC Demo School — Filled Data' });
    }
  });

  if (branchesToSeed.length === 0) {
    branchesToSeed.push({
      id: 'ytWjHIuvc9YtnwmVU1RULD7Ynys1',
      code: 'DEMO-FILLED',
      name: 'SGPC Demo School — Filled Data',
    });
  }

  console.log('===========================================================');
  console.log(' SGPC Institutional Ledger — Heavy Multi-Slide Seeder');
  console.log(` Mode: ${apply ? 'APPLY (Active Cloud Write)' : 'DRY-RUN (Summary Only)'}`);
  console.log(` Target Branches: ${branchesToSeed.map(b => `${b.code} (${b.id})`).join(', ')}`);
  console.log('===========================================================\n');

  for (const target of branchesToSeed) {
    console.log(`\n▶ Preparing heavy dataset for branch: ${target.name} [${target.code}]`);
    const dataset = generateHeavyBranchDataset(target.id, target.code, target.name);

    console.log(`  Total Slides/Modules Covered: 13`);
    console.log(`  Top-Level Collections: ${dataset.topLevel.length} collections`);
    console.log(`  Branch Subcollections: ${dataset.subcollections.length} collections`);
    console.log(`  Total Dataset Size: ${dataset.totalRecords} records\n`);

    console.log('  Top-Level Collections Breakdown:');
    for (const group of dataset.topLevel) {
      console.log(`    - ${group.collectionName.padEnd(25)} : ${group.items.length} records`);
    }

    console.log('\n  Branch Subcollections Breakdown:');
    for (const group of dataset.subcollections) {
      console.log(`    - users/${target.id}/${group.collectionName.padEnd(25)} : ${group.items.length} records`);
    }

    if (!apply) {
      console.log(`\n[DRY RUN] No writes made. Run with '--apply' to commit ${dataset.totalRecords} records to Firebase.`);
      continue;
    }

    // Build batch operations
    const operations = [];

    // Top level
    for (const group of dataset.topLevel) {
      for (const item of group.items) {
        const ref = db.collection(group.collectionName).doc(String(item.id));
        operations.push({ type: 'set', ref, data: item });
      }
    }

    // Subcollections
    for (const group of dataset.subcollections) {
      for (const item of group.items) {
        const ref = db.collection('users').doc(target.id).collection(group.collectionName).doc(String(item.id));
        operations.push({ type: 'set', ref, data: item });
      }
    }

    // Single docs
    for (const sDoc of dataset.singleDocs) {
      const ref = db.collection(sDoc.collection).doc(sDoc.docId);
      operations.push({ type: 'set', ref, data: sDoc.data });
    }

    console.log(`\n  Committing ${operations.length} records to Firestore...`);
    const start = Date.now();
    const committed = await commitInChunks(db, operations, 400);
    const duration = ((Date.now() - start) / 1000).toFixed(2);
    console.log(`  ✓ Successfully committed ${committed} documents in ${duration}s!`);
  }

  console.log('\n===========================================================');
  console.log(' Heavy Seeding Complete!');
  console.log(' All slides and modules now contain rich, connected data for heavy load and flow verification.');
  console.log('===========================================================');
}

main().catch(err => {
  console.error('[Heavy Seed Failed]', err);
  process.exitCode = 1;
});
