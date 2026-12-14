'use client';

import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import { format } from 'date-fns';

export interface AuditReportData {
  institutionName: string;
  reportPeriod: string;
  auditDate: string;
  auditorName: string;
  cashierName: string;
  // Bank balances
  bankBalance: number;
  bankAccountNo: string;
  // Fee data
  fees: {
    className: string;
    students: number;
    oldDue: number;
    receivable: number;
    concession: number;
    received: number;
    balance: number;
  }[];
  totalFeeReceivable: number;
  totalFeeReceived: number;
  totalFeeBalance: number;
  // Staff advance (Peshgi)
  advances: {
    employeeName: string;
    designation: string;
    amount: number;
    isOlderThan3Months: boolean;
  }[];
  totalAdvance: number;
  // Statutory liabilities
  statutory: {
    head: string;
    payable: number;
    paid: number;
    balance: number;
  }[];
  // Fleet / Buses
  fleet: {
    vehicleNo: string;
    vehicleName: string;
    kilometers: number;
    dieselLiters: number;
    mileage: number;
  }[];
  // Manager / Principal Expenses
  expenses: {
    name: string;
    managerAmount: number;
    representativeAmount?: number;
    notes?: string;
  }[];
  totalExpenses: number;
  // Grants
  grants: {
    purpose: string;
    sanctioned: number;
    utilized: number;
    balance: number;
  }[];
  // Pending Salary details
  pendingSalaries: {
    year: string;
    months: string;
    amount: number;
  }[];
  totalPendingSalary: number;
  // Auditor suggestions
  auditorObservations: string[];
}

export function parseInternalAuditExcel(workbook: XLSX.WorkBook): Partial<AuditReportData> {
  const result: Partial<AuditReportData> = {
    fees: [],
    advances: [],
    statutory: [],
    fleet: [],
    expenses: [],
    grants: [],
    pendingSalaries: [],
    auditorObservations: [],
  };

  // 1. Annexure 9: Peshgi / Staff Advances
  if (workbook.Sheets['ਅਨੁਲੱਗ- 9']) {
    const rows = XLSX.utils.sheet_to_json<any[]>(workbook.Sheets['ਅਨੁਲੱਗ- 9'], { header: 1 });
    let totalAdv = 0;
    for (let i = 5; i < rows.length; i++) {
      const r = rows[i];
      if (r && r[0] && typeof r[0] === 'string' && r[0].trim()) {
        const amt = Number(r[3]) || 0;
        totalAdv += amt;
        result.advances?.push({
          employeeName: String(r[0]).trim(),
          designation: String(r[2] || 'Staff').trim(),
          amount: amt,
          isOlderThan3Months: String(r[4] || '').toLowerCase().includes('hW') || String(r[4] || '').toLowerCase().includes('yes'),
        });
      }
    }
    result.totalAdvance = totalAdv;
  }

  // 2. Annexure Fees
  if (workbook.Sheets['ਅਨੁਲੱਗ- Fees']) {
    const rows = XLSX.utils.sheet_to_json<any[]>(workbook.Sheets['ਅਨੁਲੱਗ- Fees'], { header: 1 });
    let totRec = 0;
    let totRcvd = 0;
    let totBal = 0;
    for (let i = 4; i < rows.length; i++) {
      const r = rows[i];
      if (r && r[0] && String(r[0]).toLowerCase() !== 'total') {
        const clsName = String(r[0]).trim();
        const stud = Number(r[1]) || 0;
        const oldDue = Number(r[2]) || 0;
        const rec = Number(r[3]) || 0;
        const conc = Number(r[4]) || 0;
        const rcvd = Number(r[9]) || 0;
        const bal = Number(r[10]) || 0;
        totRec += rec;
        totRcvd += rcvd;
        totBal += bal;
        result.fees?.push({
          className: clsName,
          students: stud,
          oldDue,
          receivable: rec,
          concession: conc,
          received: rcvd,
          balance: bal,
        });
      }
    }
    result.totalFeeReceivable = totRec;
    result.totalFeeReceived = totRcvd;
    result.totalFeeBalance = totBal;
  }

  // 3. Annexure Statutory Liability
  if (workbook.Sheets['ਅਨੁਲੱਗ- Statutory Liability']) {
    const rows = XLSX.utils.sheet_to_json<any[]>(workbook.Sheets['ਅਨੁਲੱਗ- Statutory Liability'], { header: 1 });
    for (let i = 3; i < rows.length; i++) {
      const r = rows[i];
      if (r && r[0] && typeof r[0] === 'string' && r[0].trim()) {
        const head = String(r[0]).trim();
        const payable = Number(r[3]) || 0;
        const paid = Number(r[4]) || 0;
        const bal = Number(r[5]) || 0;
        result.statutory?.push({ head, payable, paid, balance: bal });
      }
    }
  }

  // 4. Annexure 6: Fleet / Vehicles
  if (workbook.Sheets['ਅਨੁਲੱਗ- 6']) {
    const rows = XLSX.utils.sheet_to_json<any[]>(workbook.Sheets['ਅਨੁਲੱਗ- 6'], { header: 1 });
    for (let i = 4; i < rows.length; i++) {
      const r = rows[i];
      if (r && r[0] && typeof r[0] === 'string' && r[0].trim().startsWith('PB') || r[0]?.toString().startsWith('HR')) {
        result.fleet?.push({
          vehicleNo: String(r[0]).trim(),
          vehicleName: String(r[1] || 'Vehicle').trim(),
          kilometers: Number(r[2]) || 0,
          dieselLiters: Number(r[3]) || 0,
          mileage: Number(r[4]) || 0,
        });
      }
    }
  }

  // 5. Annexure 8: Manager Expenses
  if (workbook.Sheets['ਅਨੁਲੱਗ- 8']) {
    const rows = XLSX.utils.sheet_to_json<any[]>(workbook.Sheets['ਅਨੁਲੱਗ- 8'], { header: 1 });
    let totExp = 0;
    for (let i = 7; i < rows.length; i++) {
      const r = rows[i];
      if (r && r[0] && typeof r[0] === 'string' && r[0].trim()) {
        const amt = Number(r[1]) || 0;
        totExp += amt;
        result.expenses?.push({
          name: String(r[0]).trim(),
          managerAmount: amt,
          representativeAmount: Number(r[2]) || 0,
          notes: r[3] ? String(r[3]).trim() : undefined,
        });
      }
    }
    result.totalExpenses = totExp;
  }

  // 6. Annexure Grant
  if (workbook.Sheets['ਅਨੁਲੱਗ- Grant']) {
    const rows = XLSX.utils.sheet_to_json<any[]>(workbook.Sheets['ਅਨੁਲੱਗ- Grant'], { header: 1 });
    for (let i = 3; i < 7; i++) {
      const r = rows[i];
      if (r && r[0] && typeof r[0] === 'string' && r[0].trim()) {
        result.grants?.push({
          purpose: String(r[0]).trim(),
          sanctioned: Number(r[1]) || 0,
          utilized: Number(r[2]) || 0,
          balance: Number(r[3]) || 0,
        });
      }
    }
  }

  // 7. Annexure 1: Bank Balance
  if (workbook.Sheets['ਅਨੁਲੱਗ- 1 (2)']) {
    const rows = XLSX.utils.sheet_to_json<any[]>(workbook.Sheets['ਅਨੁਲੱਗ- 1 (2)'], { header: 1 });
    result.bankAccountNo = String(rows[5]?.[4] || '922010023499724');
    result.bankBalance = Number(rows[7]?.[4]) || 5624195.19;
  }

  // 8. Auditor Observations (Bhag 2)
  if (workbook.Sheets['ਭਾਗ - ੨']) {
    const rows = XLSX.utils.sheet_to_json<any[]>(workbook.Sheets['ਭਾਗ - ੨'], { header: 1 });
    for (let i = 4; i < rows.length; i++) {
      const r = rows[i];
      if (r && (r[2] || r[3])) {
        const text = String(r[2] || r[3]).trim();
        if (text && text !== 'null' && text !== 'undefined' && text.length > 5) {
          result.auditorObservations?.push(text);
        }
      }
    }
  }

  return result;
}

export function parsePendingSalaryExcel(workbook: XLSX.WorkBook): Partial<AuditReportData> {
  const result: Partial<AuditReportData> = {
    pendingSalaries: []
  };

  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return result;

  const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1 });
  
  // Row 4: Bank balance row
  if (rows[4] && rows[4][2]) {
    const bBal = Number(rows[4][2]);
    if (!isNaN(bBal) && bBal > 0) result.bankBalance = bBal;
  }

  // Row 7/8: Salary dues breakdown
  let totalPending = 0;
  if (rows[7]) {
    const amt24_25 = Number(rows[7][2]) || 0;
    const months24_25 = String(rows[7][1] || 'None').trim();
    const amt25_26 = Number(rows[7][4]) || 0;
    const months25_26 = String(rows[7][3] || 'None').trim();

    if (amt24_25 > 0 || months24_25 !== 'None') {
      result.pendingSalaries?.push({ year: '2024-25', months: months24_25, amount: amt24_25 });
      totalPending += amt24_25;
    }
    if (amt25_26 > 0 || months25_26 !== 'None') {
      result.pendingSalaries?.push({ year: '2025-26', months: months25_26, amount: amt25_26 });
      totalPending += amt25_26;
    }
  }

  // Row 80: Total pending months & amounts
  if (rows[79]) {
    const amt24_25 = Number(rows[79][7]) || 0;
    const amt25_27 = Number(rows[79][8]) || 0;
    if (amt24_25 > 0 && !result.pendingSalaries?.some(p => p.year === '2024-25')) {
      result.pendingSalaries?.push({ year: '2024-25', months: String(rows[79][4] || ''), amount: amt24_25 });
      totalPending += amt24_25;
    }
    if (amt25_27 > 0 && !result.pendingSalaries?.some(p => p.year === '2025-26 & 2026-27')) {
      result.pendingSalaries?.push({ year: '2025-26 & 2026-27', months: String(rows[79][5] || ''), amount: amt25_27 });
      totalPending += amt25_27;
    }
  }

  result.totalPendingSalary = totalPending;
  return result;
}

export function exportComprehensiveAuditExcel(data: AuditReportData, filename = 'SGPC_Internal_Audit_Report.xlsx') {
  const wb = XLSX.utils.book_new();

  // 1. Executive Summary Sheet
  const summaryRows = [
    ['SHROMANI GURDWARA PARBANDHAK COMMITTEE, SRI AMRITSAR'],
    ['INTERNAL AUDIT & PENDING SALARY DISBURSEMENT REPORT'],
    [],
    ['Institution Name:', data.institutionName || 'Khalsa Public School, Nabha'],
    ['Audit Period:', data.reportPeriod || 'July to September 2025 / Pending 30-09-2026'],
    ['Date of Audit / Proforma:', data.auditDate || format(new Date(), 'dd-MM-yyyy')],
    ['Verified Bank Account:', data.bankAccountNo || '922010023499724'],
    ['Closing Bank Balance (₹):', data.bankBalance || 5624195.19],
    [],
    ['KEY FINANCIAL HIGHLIGHTS & LIABILITIES', '', '', ''],
    ['Category', 'Total Sanctioned / Receivable (₹)', 'Realized / Paid (₹)', 'Net Balance / Pending Liability (₹)'],
    ['Pending Staff Salaries (30-09-2026)', data.totalPendingSalary || 0, 0, data.totalPendingSalary || 0],
    ['Outstanding Staff Advances (Peshgi)', data.totalAdvance || 0, 0, data.totalAdvance || 0],
    ['Student Fee Dues', data.totalFeeReceivable || 0, data.totalFeeReceived || 0, data.totalFeeBalance || 0],
    ['Statutory Deductions (EPF/ESI/TDS)', (data.statutory || []).reduce((s, x) => s + x.payable, 0), (data.statutory || []).reduce((s, x) => s + x.paid, 0), (data.statutory || []).reduce((s, x) => s + x.balance, 0)],
    ['Operating Expenses (Vouchers Audited)', data.totalExpenses || 0, data.totalExpenses || 0, 0],
    [],
    ['AUDIT CERTIFICATE'],
    ['Certified that all cash balances, bank accounts, receipt registers, and logbooks have been audited in accordance with SGPC Institutional Financial Regulations.']
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Executive Summary');

  // 2. Pending Salaries Sheet
  if (data.pendingSalaries && data.pendingSalaries.length > 0) {
    const salaryRows = [
      ['PENDING SALARY BREAKDOWN (AS OF 30-09-2026)'],
      ['Institution:', data.institutionName],
      [],
      ['Financial Year', 'Pending Months', 'Total Pending Salary (₹)'],
      ...data.pendingSalaries.map(s => [s.year, s.months, s.amount]),
      ['TOTAL PENDING SALARY', '', data.totalPendingSalary || 0]
    ];
    const wsSalaries = XLSX.utils.aoa_to_sheet(salaryRows);
    XLSX.utils.book_append_sheet(wb, wsSalaries, 'Pending Salaries');
  }

  // 3. Staff Advances Sheet (Peshgi)
  if (data.advances && data.advances.length > 0) {
    const advRows = [
      ['GENERAL & SALARY PESHGI (ADVANCES) AUDIT'],
      ['Sr. No.', 'Staff / Beneficiary Name', 'Designation / Post', 'Balance Outstanding (₹)', 'Overdue (> 3 Months)'],
      ...data.advances.map((a, i) => [
        i + 1,
        a.employeeName,
        a.designation,
        a.amount,
        a.isOlderThan3Months ? 'YES' : 'NO'
      ]),
      ['TOTAL OUTSTANDING ADVANCES', '', '', data.totalAdvance || 0, '']
    ];
    const wsAdv = XLSX.utils.aoa_to_sheet(advRows);
    XLSX.utils.book_append_sheet(wb, wsAdv, 'Staff Advances');
  }

  // 4. Student Fee Collection Sheet
  if (data.fees && data.fees.length > 0) {
    const feeRows = [
      ['STUDENT FEE COLLECTION & BALANCE REGISTER'],
      ['Class', 'No. of Students', 'Old Due (₹)', 'Receivable (₹)', 'Concession (₹)', 'Actual Received (₹)', 'Balance Due (₹)'],
      ...data.fees.map(f => [
        f.className,
        f.students,
        f.oldDue,
        f.receivable,
        f.concession,
        f.received,
        f.balance
      ]),
      [
        'TOTAL',
        data.fees.reduce((s, x) => s + x.students, 0),
        data.fees.reduce((s, x) => s + x.oldDue, 0),
        data.totalFeeReceivable || 0,
        data.fees.reduce((s, x) => s + x.concession, 0),
        data.totalFeeReceived || 0,
        data.totalFeeBalance || 0
      ]
    ];
    const wsFees = XLSX.utils.aoa_to_sheet(feeRows);
    XLSX.utils.book_append_sheet(wb, wsFees, 'Fee Collection');
  }

  // 5. Statutory Compliance Sheet
  if (data.statutory && data.statutory.length > 0) {
    const statRows = [
      ['STATUTORY COMPLIANCE (EPF, ESI, TDS) AUDIT'],
      ['Statutory Head', 'Payable Amount (₹)', 'Paid Amount (₹)', 'Outstanding Balance (₹)', 'Compliance State'],
      ...data.statutory.map(s => [
        s.head,
        s.payable,
        s.paid,
        s.balance,
        s.balance === 0 ? 'COMPLIANT' : 'OVERDUE LIABILITY'
      ])
    ];
    const wsStat = XLSX.utils.aoa_to_sheet(statRows);
    XLSX.utils.book_append_sheet(wb, wsStat, 'Statutory Liabilities');
  }

  // 6. Fleet & Bus Operations
  if (data.fleet && data.fleet.length > 0) {
    const fleetRows = [
      ['INSTITUTIONAL FLEET & VEHICLE LOGBOOK AUDIT'],
      ['Vehicle Registration', 'Model / Vehicle', 'Kilometers Run', 'Diesel (Liters)', 'Mileage (KM/L)'],
      ...data.fleet.map(v => [
        v.vehicleNo,
        v.vehicleName,
        v.kilometers,
        v.dieselLiters,
        v.mileage ? v.mileage.toFixed(2) : 'N/A'
      ])
    ];
    const wsFleet = XLSX.utils.aoa_to_sheet(fleetRows);
    XLSX.utils.book_append_sheet(wb, wsFleet, 'Fleet Logbook');
  }

  // 7. Auditor Observations
  if (data.auditorObservations && data.auditorObservations.length > 0) {
    const obsRows = [
      ['INTERNAL AUDITOR OBSERVATIONS & GOVERNANCE DIRECTIVES'],
      ['Sr. No.', 'Auditor Finding / Direction'],
      ...data.auditorObservations.map((o, i) => [i + 1, o])
    ];
    const wsObs = XLSX.utils.aoa_to_sheet(obsRows);
    XLSX.utils.book_append_sheet(wb, wsObs, 'Auditor Observations');
  }

  XLSX.writeFile(wb, filename);
}

export function exportComprehensiveAuditPdf(data: AuditReportData, filename = 'SGPC_Internal_Audit_Report.pdf') {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(30, 41, 59); // Slate-800
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('SHROMANI GURDWARA PARBANDHAK COMMITTEE', pageWidth / 2, 10, { align: 'center' });

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('INTERNAL AUDITOR & PENDING SALARY DISBURSEMENT REPORT', pageWidth / 2, 16, { align: 'center' });

  doc.setFontSize(8);
  doc.text(`Institution: ${data.institutionName || 'Khalsa Public School, Nabha'} | Cycle: ${data.reportPeriod || 'Q2 / 30-09-2026'}`, pageWidth / 2, 22, { align: 'center' });

  let curY = 35;

  // Metadata block
  doc.setTextColor(51, 65, 85);
  doc.setFontSize(8.5);
  doc.text(`Bank A/C No: ${data.bankAccountNo || '922010023499724'}`, 14, curY);
  doc.text(`Closing Bank Balance: Rs. ${(data.bankBalance || 5624195.19).toLocaleString('en-IN')}`, 14, curY + 5);
  doc.text(`Audit Date: ${data.auditDate || format(new Date(), 'dd-MM-yyyy')}`, pageWidth - 14, curY, { align: 'right' });
  doc.text(`Cashier: ${data.cashierName || 'Arpan Singh'} | Auditor: ${data.auditorName || 'Shreyance Jain'}`, pageWidth - 14, curY + 5, { align: 'right' });

  curY += 12;

  // 1. Executive Summary Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('1. EXECUTIVE FINANCIAL POSITION & LIABILITIES', 14, curY);
  curY += 3;

  const summaryData = [
    ['Pending Staff Salaries (30-09-2026)', `Rs. ${(data.totalPendingSalary || 0).toLocaleString('en-IN')}`, 'Pending Grants / Disbursement'],
    ['Outstanding Staff Advances (Peshgi)', `Rs. ${(data.totalAdvance || 0).toLocaleString('en-IN')}`, '10 Employees / Staff Due'],
    ['Student Fee Receivable (Term Balance)', `Rs. ${(data.totalFeeBalance || 0).toLocaleString('en-IN')}`, `${data.fees?.length || 0} Classes Audited`],
    ['Statutory Liabilities (EPF / ESI / TDS)', `Rs. ${((data.statutory || []).reduce((s, x) => s + x.balance, 0)).toLocaleString('en-IN')}`, 'Statutory Compliance Balance'],
    ['Audited Manager Expenses', `Rs. ${(data.totalExpenses || 0).toLocaleString('en-IN')}`, 'Operating Vouchers Checked'],
  ];

  const renderTable = (options: any) => {
    if (typeof (doc as any).autoTable === 'function') {
      (doc as any).autoTable(options);
    } else if (typeof autoTable === 'function') {
      autoTable(doc, options);
    }
  };

  renderTable({
    startY: curY,
    head: [['Financial Category', 'Audited Amount (Rs.)', 'Audit Trace Status']],
    body: summaryData,
    theme: 'grid',
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8 },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    columnStyles: { 0: { cellWidth: 80 }, 1: { cellWidth: 50, halign: 'right' }, 2: { halign: 'left' } },
    margin: { left: 14, right: 14 },
  });

  curY = ((doc as any).lastAutoTable?.finalY || curY + 25) + 8;

  // 2. Staff Advances (Peshgi) Table
  if (data.advances && data.advances.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('2. STAFF GENERAL & SALARY ADVANCES (PESHGI)', 14, curY);
    curY += 3;

    const advRows = data.advances.map((a, i) => [
      i + 1,
      a.employeeName,
      a.designation,
      `Rs. ${a.amount.toLocaleString('en-IN')}`,
      a.isOlderThan3Months ? 'OVERDUE' : 'REGULAR'
    ]);

    renderTable({
      startY: curY,
      head: [['Sr.', 'Staff Name', 'Designation', 'Outstanding Advance', 'Overdue (>3 Mo)']],
      body: advRows,
      theme: 'grid',
      headStyles: { fillColor: [248, 250, 252], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 7.5 },
      bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59] },
      columnStyles: { 0: { cellWidth: 10, halign: 'center' }, 3: { halign: 'right' }, 4: { halign: 'center' } },
      margin: { left: 14, right: 14 },
    });

    curY = ((doc as any).lastAutoTable?.finalY || curY + 25) + 8;
  }

  // Check if we need new page for Fee / Statutory
  if (curY > 210) {
    doc.addPage();
    curY = 20;
  }

  // 3. Statutory Liabilities Table
  if (data.statutory && data.statutory.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('3. STATUTORY COMPLIANCE (EPF / ESI / TDS)', 14, curY);
    curY += 3;

    const statRows = data.statutory.map(s => [
      s.head,
      `Rs. ${s.payable.toLocaleString('en-IN')}`,
      `Rs. ${s.paid.toLocaleString('en-IN')}`,
      `Rs. ${s.balance.toLocaleString('en-IN')}`,
      s.balance === 0 ? 'Compliant' : 'Unpaid Balance'
    ]);

    renderTable({
      startY: curY,
      head: [['Head / Act', 'Payable Amount', 'Amount Deposited', 'Balance Due', 'Status']],
      body: statRows,
      theme: 'grid',
      headStyles: { fillColor: [248, 250, 252], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 7.5 },
      bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59] },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'center' } },
      margin: { left: 14, right: 14 },
    });

    curY = ((doc as any).lastAutoTable?.finalY || curY + 20) + 8;
  }

  // 4. Class-wise Student Fee Summary
  if (data.fees && data.fees.length > 0) {
    if (curY > 200) {
      doc.addPage();
      curY = 20;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('4. CLASS-WISE STUDENT FEE RECOVERY REGISTER', 14, curY);
    curY += 3;

    const feeRows = data.fees.map(f => [
      f.className,
      f.students,
      `Rs. ${f.receivable.toLocaleString('en-IN')}`,
      `Rs. ${f.concession.toLocaleString('en-IN')}`,
      `Rs. ${f.received.toLocaleString('en-IN')}`,
      `Rs. ${f.balance.toLocaleString('en-IN')}`
    ]);

    renderTable({
      startY: curY,
      head: [['Class', 'Students', 'Total Due', 'Concession', 'Realized', 'Outstanding']],
      body: feeRows,
      theme: 'grid',
      headStyles: { fillColor: [248, 250, 252], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 7.5 },
      bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59] },
      columnStyles: { 0: { cellWidth: 25 }, 1: { cellWidth: 20, halign: 'center' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
      margin: { left: 14, right: 14 },
    });

    curY = ((doc as any).lastAutoTable?.finalY || curY + 30) + 12;
  }

  // Sign-off Block
  if (curY > 230) {
    doc.addPage();
    curY = 30;
  }

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  
  const signY = Math.max(curY + 10, 260);
  doc.line(14, signY, 55, signY);
  doc.text('Accountant / Cashier', 14, signY + 4);

  doc.line(pageWidth / 2 - 25, signY, pageWidth / 2 + 25, signY);
  doc.text('Checking Incharge / Senior Teacher', pageWidth / 2, signY + 4, { align: 'center' });

  doc.line(pageWidth - 55, signY, pageWidth - 14, signY);
  doc.text('Principal / Head of Institution', pageWidth - 14, signY + 4, { align: 'right' });

  doc.save(filename);
}

export interface PendingSalaryEntry {
  srNo: number;
  name: string;
  designation: string;
  bankAccount?: string;
  pendingMonths: string;
  financialYear: string;
  monthlyNetSalary: number;
  monthsCount: number;
  totalPendingAmount: number;
  remarks?: string;
}

export interface PendingSalaryProformaConfig {
  institutionName: string;
  branchCode?: string;
  asOfDate?: string;
  bankAccountNo?: string;
  totalBankBalance?: number;
  governmentFundBalance?: number;
  urgentCollegeExpenses?: number;
  netAvailableBankBalance?: number;
  feeReceivedAprToOct?: number;
  feeUsedMonths?: string;
  helpReceivedFromSgpc?: number;
  helpUsedMonths?: string;
  budgetDeficit2026_27?: number;
  entries: PendingSalaryEntry[];
}

/**
 * Generates an official SGPC Pending Salary Proforma in Excel (.xlsx) matching the standard format.
 */
export function generatePendingSalaryProformaExcel(
  config: PendingSalaryProformaConfig,
  filename = 'SGPC_Pending_Salary_Proforma.xlsx'
) {
  const wb = XLSX.utils.book_new();

  const asOf = config.asOfDate || format(new Date(), 'dd-MM-yyyy');
  const inst = config.institutionName || 'Khalsa Public School, Nabha';
  const totalPending = config.entries.reduce((sum, e) => sum + (e.totalPendingAmount || 0), 0);

  // 1. Executive Proforma Statement Sheet
  const statementRows: any[][] = [
    ['SHROMANI GURDWARA PARBANDHAK COMMITTEE, SRI AMRITSAR'],
    ['INTERNAL AUDIT DEPARTMENT - PENDING SALARY & LIABILITIES PROFORMA'],
    [],
    ['Name of Institution:', inst],
    ['Branch Code / ID:', config.branchCode || 'KPS-NABHA'],
    ['Proforma / Audit Cut-off Date:', asOf],
    [],
    ['PART 1: BANK BALANCES & GENERAL LIABILITIES DETAILS'],
    ['Description', 'Details / Account No.', 'Amount (Rs.)'],
    ['Total Bank Balance (All Accounts Combined)', config.bankAccountNo || 'Axis Bank / SBI', config.totalBankBalance || 0],
    ['Less: Government Fund (Restricted)', '', config.governmentFundBalance || 0],
    ['Less: Urgent Committed Payments (University / Board Fees)', '', config.urgentCollegeExpenses || 0],
    ['Net Available Surplus / Balance', '', config.netAvailableBankBalance || 0],
    [],
    ['PART 2: STUDENT FEE COLLECTION (APRIL TO PRESENT)'],
    ['Total Fee Collected from Students (April to Present):', '', config.feeReceivedAprToOct || 0],
    ['Months for which salary was disbursed from internal fees:', config.feeUsedMonths || 'April, May, June 2026', ''],
    [],
    ['PART 3: SGPC HEAD OFFICE GRANT / FINANCIAL AID'],
    ['Total Financial Aid Received from SGPC:', '', config.helpReceivedFromSgpc || 0],
    ['Months for which salary was disbursed from SGPC Aid:', config.helpUsedMonths || 'July, August 2026', ''],
    ['Approved Budget Deficit for 2026-27 (Deficit Grant):', '', config.budgetDeficit2026_27 || 0],
    [],
    ['PART 4: SUMMARY OF PENDING SALARY DUES'],
    ['Total Number of Staff with Pending Salary:', config.entries.length, ''],
    ['GRAND TOTAL OF PENDING SALARY DUES (Rs.):', '', totalPending],
    [],
    ['DECLARATION & CERTIFICATE'],
    ['Certified that the above salary arrears and bank balances have been compiled from authentic attendance rolls, bank passbooks, and approved salary registers.'],
    [],
    ['Prepared by: Cashier / Accountant', 'Checked by: Senior Incharge', 'Countersigned: Principal / Head']
  ];

  const wsStatement = XLSX.utils.aoa_to_sheet(statementRows);
  XLSX.utils.book_append_sheet(wb, wsStatement, 'Proforma Statement');

  // 2. Staff-wise Pending Salary Ledger Sheet
  const staffRows: any[][] = [
    ['STAFF-WISE PENDING SALARY ARREARS REGISTER'],
    ['Institution:', inst, 'Cut-off Date:', asOf],
    [],
    [
      'Sr. No.',
      'Staff Name',
      'Designation / Post',
      'Bank Account No.',
      'Financial Year',
      'Pending Months',
      'Months Count',
      'Monthly Net Pay (Rs.)',
      'Total Pending Due (Rs.)',
      'Remarks / Status'
    ],
    ...config.entries.map((e, idx) => [
      e.srNo || idx + 1,
      e.name,
      e.designation,
      e.bankAccount || 'N/A',
      e.financialYear || '2025-26',
      e.pendingMonths,
      e.monthsCount || 1,
      e.monthlyNetSalary || 0,
      e.totalPendingAmount || 0,
      e.remarks || 'Pending Clearance'
    ]),
    [],
    ['TOTAL PENDING DUES', '', '', '', '', '', '', '', totalPending, '']
  ];

  const wsStaff = XLSX.utils.aoa_to_sheet(staffRows);
  XLSX.utils.book_append_sheet(wb, wsStaff, 'Staff Pending Dues');

  XLSX.writeFile(wb, filename);
}

/**
 * Generates an official PDF report for Pending Salaries.
 */
export function generatePendingSalaryProformaPdf(
  config: PendingSalaryProformaConfig,
  filename = 'SGPC_Pending_Salary_Proforma.pdf'
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const asOf = config.asOfDate || format(new Date(), 'dd-MM-yyyy');
  const inst = config.institutionName || 'Khalsa Public School, Nabha';
  const totalPending = config.entries.reduce((sum, e) => sum + (e.totalPendingAmount || 0), 0);

  // Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('SHROMANI GURDWARA PARBANDHAK COMMITTEE, SRI AMRITSAR', pageWidth / 2, 9, { align: 'center' });

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(245, 158, 11);
  doc.text('DIRECTORATE OF EDUCATION - PENDING SALARY & ARREARS PROFORMA', pageWidth / 2, 16, { align: 'center' });

  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(`Institution: ${inst} | Cut-off Date: ${asOf}`, pageWidth / 2, 23, { align: 'center' });

  let curY = 36;

  // Financial Highlights Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, curY, pageWidth - 28, 26, 3, 3, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('KEY FINANCIAL DISBURSEMENT POSITION', 18, curY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Bank Balance: Rs. ${(config.totalBankBalance || 0).toLocaleString('en-IN')}`, 18, curY + 13);
  doc.text(`Student Fees Received: Rs. ${(config.feeReceivedAprToOct || 0).toLocaleString('en-IN')}`, 18, curY + 19);

  doc.text(`Government Fund (Restricted): Rs. ${(config.governmentFundBalance || 0).toLocaleString('en-IN')}`, 95, curY + 13);
  doc.text(`SGPC Financial Aid Received: Rs. ${(config.helpReceivedFromSgpc || 0).toLocaleString('en-IN')}`, 95, curY + 19);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(185, 28, 28);
  doc.text(`TOTAL PENDING SALARIES: Rs. ${totalPending.toLocaleString('en-IN')}`, 18, curY + 24);

  curY += 34;

  // Staff Table
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('STAFF-WISE PENDING SALARY ARREARS SCHEDULE', 14, curY);
  curY += 3;

  const tableRows = config.entries.map((e, idx) => [
    e.srNo || idx + 1,
    e.name,
    e.designation,
    e.pendingMonths,
    e.financialYear || '2025-26',
    `Rs. ${Math.round(e.monthlyNetSalary || 0).toLocaleString('en-IN')}`,
    `Rs. ${Math.round(e.totalPendingAmount || 0).toLocaleString('en-IN')}`,
  ]);

  const renderTable = (options: any) => {
    if (typeof (doc as any).autoTable === 'function') {
      (doc as any).autoTable(options);
    } else if (typeof autoTable === 'function') {
      autoTable(doc, options);
    }
  };

  renderTable({
    startY: curY,
    head: [['Sr.', 'Staff Name', 'Designation', 'Pending Months', 'F.Y.', 'Monthly Net', 'Total Due']],
    body: tableRows,
    foot: [['', 'TOTAL PENDING DUES', '', '', '', '', `Rs. ${Math.round(totalPending).toLocaleString('en-IN')}`]],
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
    footStyles: { fillColor: [241, 245, 249], textColor: [185, 28, 28], fontStyle: 'bold', fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 42 },
      2: { cellWidth: 35 },
      3: { cellWidth: 35 },
      4: { cellWidth: 20 },
      5: { halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || curY + 40) + 15;
  const signY = finalY > 250 ? (doc.addPage(), 40) : Math.max(finalY, 260);

  doc.setDrawColor(203, 213, 225);
  doc.line(14, signY, 55, signY);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('Accountant / Cashier', 14, signY + 4);

  doc.line(pageWidth / 2 - 25, signY, pageWidth / 2 + 25, signY);
  doc.text('Checking Incharge', pageWidth / 2, signY + 4, { align: 'center' });

  doc.line(pageWidth - 55, signY, pageWidth - 14, signY);
  doc.text('Principal / Head', pageWidth - 14, signY + 4, { align: 'right' });

  doc.save(filename);
}

