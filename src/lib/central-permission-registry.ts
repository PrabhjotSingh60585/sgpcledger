/**
 * Central Slide and Feature Registry for SGPC Ledger
 * 
 * Maps genuine sidebar slides to their underlying features, action capabilities,
 * and associated application routes.
 */

export interface FeatureCapability {
  id: string;
  label: string;
  description: string;
  route?: string;
  supportsSubmit?: boolean; // Can be submitted to branch review queue
  supportsPrint?: boolean;  // Has printable reports/slips/PDF exports
  supportsApprove?: boolean; // Can be approved by branch/admin
}

export interface SlideDefinition {
  id: string;
  label: string;
  category: 'HR' | 'FINANCE' | 'ACADEMICS' | 'CAMPUS' | 'COMMUNICATION' | 'REPORTS' | 'SYSTEM';
  description: string;
  primaryRoute: string;
  defaultRoles: ('super-admin' | 'admin' | 'branch' | 'staff' | 'user')[];
  features: FeatureCapability[];
}

export const CENTRAL_SLIDE_REGISTRY: SlideDefinition[] = [
  {
    id: 'accounts',
    label: 'Accounts Management',
    category: 'FINANCE',
    description: 'Day book, cash book, journal vouchers, bank registry, and chart of accounts',
    primaryRoute: '/dashboard/accounts',
    defaultRoles: ['admin', 'branch'],
    features: [
      { id: 'vouchers', label: 'Journal & Payment Vouchers', description: 'Create and audit double-entry debit/credit vouchers', route: '/dashboard/accounts/journal-vouchers', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
      { id: 'day_book', label: 'Day Book Ledger', description: 'Daily receipts and payments transactions', route: '/dashboard/accounts/day-book', supportsSubmit: false, supportsPrint: true },
      { id: 'cash_book', label: 'Cash Book & Cash in Hand', description: 'Daily opening, closing, and cash transaction log', route: '/dashboard/accounts/day-book?tab=cash', supportsSubmit: false, supportsPrint: true },
      { id: 'chart_of_accounts', label: 'Chart of Accounts', description: 'Account heads, groups, and ledger structure', route: '/dashboard/accounts/chart-of-accounts', supportsSubmit: false, supportsPrint: true },
      { id: 'reports', label: 'Trial Balance & Financial Statements', description: 'Income statement, balance sheet, and trial balance', route: '/dashboard/accounts/reports', supportsSubmit: false, supportsPrint: true },
    ],
  },
  {
    id: 'fee',
    label: 'Fee Management',
    category: 'FINANCE',
    description: 'Student fee counter, concession waivers, bank reconciliations, and fee structures',
    primaryRoute: '/dashboard/fee-management',
    defaultRoles: ['admin', 'branch', 'staff'],
    features: [
      { id: 'collection', label: 'Fee Counter & Collection', description: 'Collect student dues and issue verified fee receipts', route: '/dashboard/fee-management', supportsSubmit: true, supportsPrint: true },
      { id: 'structures', label: 'Fee Structures & Slabs', description: 'Class-wise fee templates and concession rules', route: '/dashboard/fee-management?tab=structures', supportsSubmit: false, supportsPrint: true },
      { id: 'dues', label: 'Student Dues & Arrears', description: 'Outstanding student fees and automated balance tracking', route: '/dashboard/fee-management?tab=dues', supportsSubmit: false, supportsPrint: true },
      { id: 'discounts', label: 'Concessions & Waivers', description: 'Special scholarship waivers and administrative discounts', route: '/dashboard/fee-management?tab=discounts', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
      { id: 'bank_matching', label: 'Fee Bank Reconciliations', description: 'Match bank credits with student fee challans', route: '/dashboard/fee-management?tab=bank-reconciliation', supportsSubmit: false, supportsPrint: true },
    ],
  },
  {
    id: 'salary',
    label: 'Staff & Salary Matrix',
    category: 'HR',
    description: 'Faculty and staff monthly payroll calculation, drafts, attendance, and pay records',
    primaryRoute: '/dashboard/salary',
    defaultRoles: ['admin', 'branch'],
    features: [
      { id: 'ledger', label: 'Salary Calculation & Ledger', description: 'Compute and preview monthly staff salaries', route: '/dashboard/salary?tab=process', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
      { id: 'attendance', label: 'Staff Attendance & Muster Roll', description: 'Monthly muster roll, leave debits, and payable days', route: '/dashboard/salary?tab=attendance', supportsSubmit: true, supportsPrint: true },
      { id: 'drafts', label: 'Salary Drafts & Proposals', description: 'Draft salary batches submitted to branch principal', route: '/dashboard/salary?tab=drafts', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
      { id: 'review', label: 'Final Salary Review', description: 'Review existing salary records', route: '/dashboard/salary?tab=review', supportsSubmit: false, supportsPrint: true, supportsApprove: true },
      { id: 'audit', label: 'Salary Audit & Matching', description: 'Compliance audit and bank transfer disbursement sheets', route: '/dashboard/salary?tab=audit', supportsSubmit: false, supportsPrint: true },
      { id: 'arrears', label: 'Salary Arrears Processing', description: 'Retroactive allowance and grade pay increments', route: '/dashboard/salary?tab=arrears', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
    ],
  },
  {
    id: 'leave',
    label: 'Leaves & Sanctions',
    category: 'HR',
    description: 'Employee leave applications, sanction workflow, and institutional balance records',
    primaryRoute: '/dashboard/leaves',
    defaultRoles: ['admin', 'branch', 'staff', 'user'],
    features: [
      { id: 'apply', label: 'Apply for Leave', description: 'Submit CL, ML, or earned leave request', route: '/dashboard/leaves', supportsSubmit: true, supportsPrint: true },
      { id: 'sanctions', label: 'Leave Sanction Desk', description: 'Branch principal approval and recommendation desk', route: '/dashboard/leaves?tab=sanctions', supportsSubmit: false, supportsPrint: true, supportsApprove: true },
      { id: 'register', label: 'Institutional Leave Register', description: 'Annual leave ledger and balance audit sheets', route: '/dashboard/leaves?tab=register', supportsSubmit: false, supportsPrint: true },
    ],
  },
  {
    id: 'advances',
    label: 'Staff Advances',
    category: 'FINANCE',
    description: 'Staff personal and festival loans, advance disbursement, and monthly recovery installments',
    primaryRoute: '/dashboard/advances',
    defaultRoles: ['admin', 'branch'],
    features: [
      { id: 'request', label: 'Advance Requisition', description: 'Staff advance application and required documentation', route: '/dashboard/advances', supportsSubmit: true, supportsPrint: true },
      { id: 'approval', label: 'Advance Sanction & Review', description: 'Branch approval and recovery schedule verification', route: '/dashboard/advances?tab=approvals', supportsSubmit: false, supportsPrint: true, supportsApprove: true },
      { id: 'recovery', label: 'Advance Recovery & Ledger', description: 'Monthly salary deduction and settlement history', route: '/dashboard/advances?tab=history', supportsSubmit: false, supportsPrint: true },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory & Store Depot',
    category: 'FINANCE',
    description: 'Central stock ledger, branch store depot, stationery sets, and asset movements',
    primaryRoute: '/dashboard/inventory',
    defaultRoles: ['admin', 'branch'],
    features: [
      { id: 'stock_items', label: 'Stock Master & Quantity', description: 'Item master, minimum stock thresholds and pricing', route: '/dashboard/stock', supportsSubmit: false, supportsPrint: true },
      { id: 'store_depot', label: 'Store Issues & Indents', description: 'Issue store materials to departments and teachers', route: '/dashboard/store', supportsSubmit: true, supportsPrint: true },
      { id: 'ledger', label: 'Stock Movement Audit Log', description: 'Inward/outward movement history and physical count', route: '/dashboard/stock?tab=ledger', supportsSubmit: false, supportsPrint: true },
    ],
  },
  {
    id: 'procurement',
    label: 'Procurement (PO) & Bills',
    category: 'FINANCE',
    description: 'Direct operational expenses, purchase requisitions, and vendor bill reviews',
    primaryRoute: '/dashboard/bill-management',
    defaultRoles: ['admin', 'branch'],
    features: [
      { id: 'purchase_orders', label: 'Purchase Requisitions (PO)', description: 'Generate purchase orders and quotation comparative charts', route: '/dashboard/bill-management?tab=po', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
      { id: 'store_receipt', label: 'Goods Inward Receiving', description: 'Physical inspection and store receipt verification', route: '/dashboard/bill-management?tab=receipt', supportsSubmit: true, supportsPrint: true },
      { id: 'bill_verification', label: 'Bill Audit & Sanction', description: 'Audit vendor bills against purchase orders', route: '/dashboard/bill-management?tab=review', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
      { id: 'expenses', label: 'Operational Direct Expenses', description: 'Direct petty cash vouchers and branch expenses', route: '/dashboard/expenses', supportsSubmit: true, supportsPrint: true },
    ],
  },
  {
    id: 'fleet',
    label: 'Fleet & Vehicle Transport',
    category: 'CAMPUS',
    description: 'School buses, vans, driver allocations, fuel consumption logs, and maintenance',
    primaryRoute: '/dashboard/fleet',
    defaultRoles: ['admin', 'branch'],
    features: [
      { id: 'vehicles', label: 'Vehicle Master & Fitness', description: 'Bus registration, insurance, and road fitness renewals', route: '/dashboard/fleet', supportsSubmit: false, supportsPrint: true },
      { id: 'fuel', label: 'Fuel Logs & Meter Readings', description: 'Submit fuel receipts and mileage audit records', route: '/dashboard/fleet?tab=fuel', supportsSubmit: true, supportsPrint: true },
      { id: 'routes', label: 'Transport Routes & Stops', description: 'Bus pickup routes, conductor rosters, and schedules', route: '/dashboard/fleet?tab=routes', supportsSubmit: false, supportsPrint: true },
    ],
  },
  {
    id: 'reception',
    label: 'Campus Reception Desk',
    category: 'CAMPUS',
    description: 'Student admission enquiries, visitor management, gate passes, and phone logs',
    primaryRoute: '/dashboard/reception',
    defaultRoles: ['admin', 'branch', 'staff'],
    features: [
      { id: 'enquiry', label: 'Admission Enquiries & Leads', description: 'Record student admission inquiries and follow-up status', route: '/dashboard/reception', supportsSubmit: true, supportsPrint: true },
      { id: 'visitor', label: 'Visitor Logs & Badges', description: 'Campus visitor check-in, check-out, and badges', route: '/dashboard/reception?tab=visitors', supportsSubmit: false, supportsPrint: true },
      { id: 'gate_pass', label: 'Authorized Gate Passes', description: 'Issue student and staff authorized exit gate passes', route: '/dashboard/reception?tab=gatepass', supportsSubmit: true, supportsPrint: true },
    ],
  },
  {
    id: 'library',
    label: 'Central Library',
    category: 'CAMPUS',
    description: 'Library catalogue, accession registry, book issue/return desk, and overdue fines',
    primaryRoute: '/dashboard/library',
    defaultRoles: ['admin', 'branch', 'staff'],
    features: [
      { id: 'catalog', label: 'Book Catalogue & Accession', description: 'Master book repository and shelf allocation', route: '/dashboard/library', supportsSubmit: false, supportsPrint: true },
      { id: 'circulation', label: 'Issue & Return Desk', description: 'Issue books to students/staff and track due dates', route: '/dashboard/library?tab=circulation', supportsSubmit: true, supportsPrint: true },
      { id: 'fines', label: 'Library Fines & Overdues', description: 'Overdue books register and fine payment receipts', route: '/dashboard/library?tab=fines', supportsSubmit: false, supportsPrint: true },
    ],
  },
  {
    id: 'communication',
    label: 'Communication & Dispatch',
    category: 'COMMUNICATION',
    description: 'Outward dispatch register, inbound letters, surveys, circulars, and grievance desk',
    primaryRoute: '/dashboard/dispatch',
    defaultRoles: ['admin', 'branch', 'staff'],
    features: [
      { id: 'inbox', label: 'Internal Messages & Letters', description: 'Official memos and inter-department communications', route: '/dashboard/dispatch?tab=inbox', supportsSubmit: false, supportsPrint: true },
      { id: 'dispatch', label: 'Outward Dispatch Register', description: 'Issue official dispatch numbers and track mail', route: '/dashboard/dispatch?tab=register', supportsSubmit: true, supportsPrint: true },
      { id: 'surveys', label: 'Surveys & Compliance Forms', description: 'Institutional data collection forms and surveys', route: '/dashboard/dispatch?tab=surveys', supportsSubmit: true, supportsPrint: true },
      { id: 'feedback', label: 'Feedback & Grievances', description: 'Staff and student grievance and suggestion tickets', route: '/dashboard/dispatch?tab=feedback', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
      { id: 'sms', label: 'SMS & Messaging Broadcasts', description: 'Send SMS announcements and notification alerts', route: '/dashboard/dispatch?tab=sms', supportsSubmit: true, supportsPrint: true },
    ],
  },
  {
    id: 'academics',
    label: 'Academic Services & Scheduling',
    category: 'ACADEMICS',
    description: 'Class timetables, teacher substitution, digital diary, homework, and certificates',
    primaryRoute: '/dashboard/timetable',
    defaultRoles: ['admin', 'branch', 'staff'],
    features: [
      { id: 'timetable', label: 'Master Class Timetables', description: 'Class period allocations and weekly schedules', route: '/dashboard/timetable', supportsSubmit: false, supportsPrint: true },
      { id: 'substitution', label: "Teacher's Substitution", description: 'Proxy teacher assignments for absent staff', route: '/dashboard/timetable?tab=substitution', supportsSubmit: true, supportsPrint: true },
      { id: 'digital_diary', label: 'Digital Diary & Homework', description: 'Daily class homework, syllabus progress, and notices', route: '/dashboard/digital-diary', supportsSubmit: true, supportsPrint: true },
      { id: 'academic_planner', label: 'Academic Planner & Syllabus', description: 'Syllabus completion timeline and lesson plans', route: '/dashboard/academic-planner', supportsSubmit: true, supportsPrint: true },
      { id: 'id_cards', label: 'ID Cards & Passes', description: 'Student and faculty ID card generation and print studio', route: '/dashboard/id-cards', supportsSubmit: false, supportsPrint: true },
      { id: 'certificates', label: 'Institutional Certificates', description: 'Character, Bonafide, and Transfer certificates', route: '/dashboard/certificates', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
    ],
  },
  {
    id: 'examinations',
    label: 'Examination Centre',
    category: 'ACADEMICS',
    description: 'Examination planning, schedules, student registration, marks entry, result verification, report cards, performance analytics, invigilation and archives',
    primaryRoute: '/dashboard/examinations',
    defaultRoles: ['admin', 'branch', 'staff'],
    features: [
      { id: 'exam_dashboard', label: 'Examination Dashboard', description: 'Live examination pipeline and academic status', route: '/dashboard/examinations?tab=overview', supportsPrint: true },
      { id: 'exam_planning', label: 'Examination Planning & Configuration', description: 'Create examinations, assessment rules, marks and dates', route: '/dashboard/examinations?tab=planning', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
      { id: 'exam_marks', label: 'Marks Entry & Assessment', description: 'Class roster, attendance, marks entry and submission', route: '/dashboard/examinations?tab=marks', supportsSubmit: true, supportsPrint: true },
      { id: 'exam_results', label: 'Result Processing & Publication', description: 'Verify results and publish approved result snapshots', route: '/dashboard/examinations?tab=results', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
      { id: 'exam_report_cards', label: 'Report Card Centre', description: 'Published result records and report-card workflow', route: '/dashboard/examinations?tab=cards', supportsPrint: true },
      { id: 'exam_analytics', label: 'Performance Analytics', description: 'Class and subject performance indicators', route: '/dashboard/examinations?tab=analytics', supportsPrint: true },
      { id: 'exam_timetable', label: 'Examination Timetable', description: 'Exam schedules with class, room and invigilator conflict checks', route: '/dashboard/examinations?tab=timetable', supportsSubmit: true, supportsPrint: true },
      { id: 'exam_duty', label: 'Invigilation & Seating', description: 'Room capacity, invigilator assignments and student seating plans', route: '/dashboard/examinations?tab=duty', supportsSubmit: true, supportsPrint: true },
      { id: 'exam_papers', label: 'Question Bank & Paper Designer', description: 'Reusable question bank, answer-key separation and paper moderation', route: '/dashboard/examinations?tab=papers', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
      { id: 'exam_admit_cards', label: 'QR Admit Cards', description: 'Issue and print student examination admit cards with unique QR tokens', route: '/dashboard/examinations?tab=admit', supportsPrint: true },
      { id: 'student_promotion', label: 'Student Promotion', description: 'Prepare and approve class promotion batches with audit history', route: '/dashboard/examinations?tab=promotion', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
      { id: 'student_academic_history', label: 'Student Academic History', description: 'Published results and approved student progression records', route: '/dashboard/examinations?tab=history', supportsPrint: true },
      { id: 'exam_archive', label: 'Examination Archive & Audit', description: 'Historical examination records and audit trail', route: '/dashboard/examinations?tab=archive', supportsPrint: true },
    ],
  },
  {
    id: 'institutional_operations',
    label: 'Institutional Operations',
    category: 'CAMPUS',
    description: 'Student welfare, campus maintenance work orders, and institutional compliance registers',
    primaryRoute: '/dashboard/institutional-operations',
    defaultRoles: ['admin', 'branch'],
    features: [
      { id: 'student_welfare', label: 'Student Welfare & Safeguarding', description: 'Restricted student welfare, counselling and safeguarding case register', route: '/dashboard/institutional-operations?tab=welfare', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
      { id: 'facilities', label: 'Facilities & Maintenance', description: 'Campus maintenance requests, repairs and work orders', route: '/dashboard/institutional-operations?tab=facilities', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
      { id: 'compliance', label: 'Institutional Compliance', description: 'Compliance requirements, due dates, evidence and responsible owners', route: '/dashboard/institutional-operations?tab=compliance', supportsSubmit: true, supportsPrint: true, supportsApprove: true },
    ],
  },
  {
    id: 'report',
    label: 'Report Centre',
    category: 'REPORTS',
    description: 'Consolidated audit reports, salary statements, finance summaries, and data exports',
    primaryRoute: '/dashboard/reports',
    defaultRoles: ['admin', 'branch'],
    features: [
      { id: 'salary_reports', label: 'Salary & Staff Audit Reports', description: 'Monthly payslips, bank transfer sheets, and audit registers', route: '/dashboard/reports?category=Salary%20%26%20Staff', supportsSubmit: false, supportsPrint: true },
      { id: 'finance_reports', label: 'Advances & Finance Reports', description: 'Staff advance summaries and financial balance statements', route: '/dashboard/reports?category=Advances%20%26%20Finance', supportsSubmit: false, supportsPrint: true },
      { id: 'governance_reports', label: 'Surveys & Governance Reports', description: 'Institutional inspection reports and survey results', route: '/dashboard/reports?category=Surveys%20%26%20Governance', supportsSubmit: false, supportsPrint: true },
      { id: 'academic_reports', label: 'Academic & Revenue Reports', description: 'Student fee collection and enrollment reports', route: '/dashboard/reports?category=Academic%20%26%20Revenue', supportsSubmit: false, supportsPrint: true },
      { id: 'audit_reports', label: 'Audit & Inventory Reports', description: 'Stock ledger, fixed assets, and audit reconciliations', route: '/dashboard/reports?category=Audit%20%26%20Inventory', supportsSubmit: false, supportsPrint: true },
    ],
  },
];

/**
 * Returns all slide IDs
 */
export function getAllSlideIds(): string[] {
  return CENTRAL_SLIDE_REGISTRY.map((s) => s.id);
}

/**
 * Find a slide definition by its ID or route
 */
export function findSlideById(slideId: string): SlideDefinition | undefined {
  return CENTRAL_SLIDE_REGISTRY.find((s) => s.id === slideId);
}

/**
 * Find a specific feature inside a slide
 */
export function findSlideFeature(slideId: string, featureId: string): FeatureCapability | undefined {
  const slide = findSlideById(slideId);
  return slide?.features.find((f) => f.id === featureId);
}

