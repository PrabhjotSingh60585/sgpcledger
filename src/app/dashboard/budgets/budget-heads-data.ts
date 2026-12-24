export interface SgpcBudgetHeadTemplate {
  code: string;
  punjabiName: string;
  englishName: string;
  category: string;
  standardAllocation: number;
  warningThresholdPercent: number;
  hardStop: boolean;
  quarterlyPercent: [number, number, number, number]; // Q1, Q2, Q3, Q4 %
  notes: string;
  headType?: 'expense' | 'income';
  tier?: 'Gurdwara & Shrine' | 'Educational Institution' | 'Healthcare / Hospital' | 'Custom';
  isCustom?: boolean;
}

export const SGPC_PREDEFINED_BUDGET_HEADS: SgpcBudgetHeadTemplate[] = [
  // ==========================================
  // TIER 1: SGPC GURDWARA & SHRINE OPERATIONAL NORMS (14 Heads)
  // ==========================================
  {
    code: 'SGPC-BUD-01',
    punjabiName: 'ਗੁਰੂ ਕਾ ਲੰਗਰ ਰਸਦ ਅਤੇ ਦੁੱਧ',
    englishName: 'Guru Ka Langar Provisions, Flour, Rice, Pulses & Dairy',
    category: 'Langar & Provisions',
    standardAllocation: 2500000,
    warningThresholdPercent: 85,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Standard Langar Seva Allocation (Uninterrupted Supply Maryada)',
    headType: 'expense',
    tier: 'Gurdwara & Shrine'
  },
  {
    code: 'SGPC-BUD-02',
    punjabiName: 'ਇਮਾਰਤ ਉਸਾਰੀ, ਨਵੀਨੀਕਰਨ ਅਤੇ ਮੁਰੰਮਤ',
    englishName: 'Building Construction, Civil Works, Renovation & Maintenance',
    category: 'Infrastructure & Civil Works',
    standardAllocation: 2000000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [20, 40, 30, 10],
    notes: 'Approved under SGPC Ledger Engineering Wing MB Measurement Verification',
    headType: 'expense',
    tier: 'Gurdwara & Shrine'
  },
  {
    code: 'SGPC-BUD-03',
    punjabiName: 'ਸਟਾਫ਼ ਤਨਖ਼ਾਹਾਂ, ਭੱਤੇ ਅਤੇ ਈ.ਪੀ.ਐਫ਼.',
    englishName: 'Staff Salaries, Allowances, Gratuity & EPF Welfare',
    category: 'Establishment & Payroll',
    standardAllocation: 4000000,
    warningThresholdPercent: 90,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Permanent & Contractual Staff Remuneration as per SGPC Ledger Pay Scale',
    headType: 'expense',
    tier: 'Gurdwara & Shrine'
  },
  {
    code: 'SGPC-BUD-04',
    punjabiName: 'ਧਰਮ ਪ੍ਰਚਾਰ, ਕੀਰਤਨ ਪ੍ਰੋਗਰਾਮ ਤੇ ਧਾਰਮਿਕ ਸਾਹਿਤ',
    englishName: 'Dharmic Parchar, Missionary Missions, Kirtan & Gurbani Literature',
    category: 'Dharam Parchar & Mission',
    standardAllocation: 1000000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [20, 20, 30, 30],
    notes: 'Dharam Parchar Committee Annual Mission Strategy Allocation',
    headType: 'expense',
    tier: 'Gurdwara & Shrine'
  },
  {
    code: 'SGPC-BUD-05',
    punjabiName: 'ਵਿਦਿਅਕ ਅਦਾਰੇ, ਸਕੂਲ ਤੇ ਵਜ਼ੀਫ਼ੇ',
    englishName: 'Educational Institutions, Schools, Colleges & Student Scholarships',
    category: 'Education & Academics',
    standardAllocation: 1500000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [35, 25, 20, 20],
    notes: 'Directorate of Education SGPC Ledger Institutional Student Support',
    headType: 'expense',
    tier: 'Gurdwara & Shrine'
  },
  {
    code: 'SGPC-BUD-06',
    punjabiName: 'ਮੁਫ਼ਤ ਦਵਾਈਆਂ ਤੇ ਸਿਹਤ ਸੰਭਾਲ ਸੇਵਾ',
    englishName: 'Free Medical Dispensary, Healthcare Camp & Patient Relief',
    category: 'Healthcare & Medical Seva',
    standardAllocation: 800000,
    warningThresholdPercent: 85,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Charitable Healthcare & Emergency Patient Medicine Stock',
    headType: 'expense',
    tier: 'Gurdwara & Shrine'
  },
  {
    code: 'SGPC-BUD-07',
    punjabiName: 'ਬਿਜਲੀ, ਸੋਲਰ ਪਲਾਂਟ, ਪਾਣੀ ਤੇ ਜਨਰੇਟਰ',
    englishName: 'Electricity Bills, Solar Energy, Water Filtration & Generator Fuel',
    category: 'Utilities & Energy',
    standardAllocation: 1200000,
    warningThresholdPercent: 85,
    hardStop: false,
    quarterlyPercent: [30, 35, 20, 15],
    notes: 'Uninterrupted Power, Solar Inverter & Clean Water Supply Outlay',
    headType: 'expense',
    tier: 'Gurdwara & Shrine'
  },
  {
    code: 'SGPC-BUD-08',
    punjabiName: 'ਵਾਹਨ, ਬੱਸਾਂ, ਡੀਜ਼ਲ ਤੇ ਟਰਾਂਸਪੋਰਟੇਸ਼ਨ',
    englishName: 'Vehicles, Institutional Buses, Diesel & Maintenance',
    category: 'Logistics & Fleet',
    standardAllocation: 700000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Log-book Mandated Transportation & Vehicle Fleet Operation',
    headType: 'expense',
    tier: 'Gurdwara & Shrine'
  },
  {
    code: 'SGPC-BUD-09',
    punjabiName: 'ਸਟੇਸ਼ਨਰੀ, ਪ੍ਰਿੰਟਿੰਗ ਤੇ ਕੰਪਿਊਟਰ ਆਈ.ਟੀ.',
    englishName: 'Office Stationery, Official Registers, Printing & IT Software',
    category: 'Administration & IT',
    standardAllocation: 400000,
    warningThresholdPercent: 75,
    hardStop: true,
    quarterlyPercent: [30, 20, 25, 25],
    notes: 'Office Stationery, Ledger Link IT Hosting & Register Printing',
    headType: 'expense',
    tier: 'Gurdwara & Shrine'
  },
  {
    code: 'SGPC-BUD-10',
    punjabiName: 'ਸੁਰੱਖਿਆ, ਸੀ.ਸੀ.ਟੀ.ਵੀ. ਨਿਗਰਾਨੀ ਤੇ ਅੱਗ ਬੁਝਾਊ',
    englishName: 'Security Guard Force, CCTV Surveillance & Fire Safety Equipment',
    category: 'Security & Safety',
    standardAllocation: 600000,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Round-the-Clock Gurdwara Security & Surveillance Infrastructure',
    headType: 'expense',
    tier: 'Gurdwara & Shrine'
  },
  {
    code: 'SGPC-BUD-11',
    punjabiName: 'ਗੋਲਕ ਗਿਣਤੀ ਪ੍ਰਬੰਧ, ਬੈਂਕ ਚਾਰਜਿਜ਼ ਤੇ ਬੀਮਾ',
    englishName: 'Golak Counting Equipment, Cash Transit Insurance & Bank Charges',
    category: 'Treasury & Finance',
    standardAllocation: 350000,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Coin Sorting Machines, Transit Cash Insurance & Bank Reconciliation',
    headType: 'expense',
    tier: 'Gurdwara & Shrine'
  },
  {
    code: 'SGPC-BUD-12',
    punjabiName: 'ਸਰਾਂ, ਮਹਿਮਾਨ ਨਿਵਾਜ਼ੀ ਤੇ ਬਿਸਤਰੇ ਸਫ਼ਾਈ',
    englishName: 'Sarai Accommodations, Bedding Laundry & Guest Hospitality',
    category: 'Sarai & Hospitality',
    standardAllocation: 900000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [25, 30, 25, 20],
    notes: 'Pilgrim Boarding, Room Sanitation, Bedding Laundering & Upkeep',
    headType: 'expense',
    tier: 'Gurdwara & Shrine'
  },
  {
    code: 'SGPC-BUD-13',
    punjabiName: 'ਇਤਿਹਾਸਕ ਗੁਰਪੁਰਬ ਸਮਾਗਮ ਤੇ ਨਗਰ ਕੀਰਤਨ',
    englishName: 'Centenary Gurpurabs, Nagar Kirtan Stage, Sound & Religious Events',
    category: 'Centenaries & Events',
    standardAllocation: 1500000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [15, 20, 35, 30],
    notes: 'Annual Gurpurab Procession, Sound & Stage Lighting Sanction',
    headType: 'expense',
    tier: 'Gurdwara & Shrine'
  },
  {
    code: 'SGPC-BUD-14',
    punjabiName: 'ਕੁਦਰਤੀ ਆਫ਼ਤਾਂ ਤੇ ਲੋੜਵੰਦ ਰਾਹਤ ਫੰਡ',
    englishName: 'Natural Calamity Seva, Disaster Relief & Humanitarian Welfare',
    category: 'Disaster & Welfare Relief',
    standardAllocation: 500000,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Emergency Relief Reserve under SGPC Ledger Executive Committee Sanction',
    headType: 'expense',
    tier: 'Gurdwara & Shrine'
  },

  // ==========================================
  // TIER 2: SGPC EDUCATIONAL INSTITUTIONS & SCHOOLS TIER (26 Expense Heads)
  // Parsed from Official Budget Summary PDF & Budget Report Excel
  // Total Institutional Outlay: ₹1,37,09,000
  // ==========================================
  {
    code: 'SGPC-SCH-01',
    punjabiName: 'ਤਨਖ਼ਾਹ ਟੀਚਿੰਗ ਸਟਾਫ਼ (ਅਨਕਵਰਡ ਸਟਾਫ਼)',
    englishName: 'Teaching Faculty & Academic Staff Salaries (Uncovered)',
    category: 'School Payroll & Academics',
    standardAllocation: 4550000,
    warningThresholdPercent: 90,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Primary, Middle & Senior Secondary Academic Educators Monthly Payroll',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-02',
    punjabiName: 'ਤਨਖ਼ਾਹ ਨਾਨ-ਟੀਚਿੰਗ ਸਟਾਫ਼',
    englishName: 'Non-Teaching, Clerical & Lab Support Staff Salaries',
    category: 'School Payroll & Admin',
    standardAllocation: 1750000,
    warningThresholdPercent: 90,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Administrative, Accounting, Laboratory Assistants & Attendants Remuneration',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-03',
    punjabiName: 'ਪ੍ਰਾਈਵੇਟ ਬੱਸਾਂ ਦਾ ਖ਼ਰਚਾ / ਠੇਕਾ',
    englishName: 'Private Bus Fleet Hiring, Route Subcontracts & Drivers',
    category: 'Student Fleet & Transport',
    standardAllocation: 3500000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [20, 30, 25, 25],
    notes: 'Dedicated School Bus Route Fleets Contractual Commuting Operations',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-04',
    punjabiName: 'ਸਕੂਲ ਬੱਸਾਂ ਦਾ ਡੀਜ਼ਲ ਖ਼ਰਚਾ',
    englishName: 'Institutional Bus Diesel & Fleet Fuel Outlay',
    category: 'Student Fleet & Transport',
    standardAllocation: 200000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [25, 30, 25, 20],
    notes: 'Authorized Fuel Filling Station Vouchers with Meter Log Verification',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-05',
    punjabiName: 'ਸਕੂਲ ਬੱਸ ਰਿਪੇਅਰ, ਟੈਕਸ, ਬੀਮਾ ਤੇ ਪਰਮਿਟ',
    englishName: 'Vehicle Fleet Repairs, Insurance, Fitness & Road Tax',
    category: 'Student Fleet & Transport',
    standardAllocation: 65000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [30, 30, 20, 20],
    notes: 'RTO Punjab Statutory Fitness Certification, Comprehensive Insurance & Servicing',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-06',
    punjabiName: 'ਨਵੀਂ ਇਮਾਰਤ ਉਸਾਰੀ, ਨਵੀਨੀਕਰਨ ਤੇ ਹੋਸਟਲ',
    englishName: 'Building Construction, Campus Renovation & Student Hostel',
    category: 'Campus Infrastructure',
    standardAllocation: 100000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [20, 30, 30, 20],
    notes: 'Civil Works, Masonry, Whitewashing & Student Residential Block Renovation',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-07',
    punjabiName: 'ਮੁਰੰਮਤ (ਸੈਨੀਟੇਸ਼ਨ, ਹਾਰਡਵੇਅਰ ਤੇ ਪਲੰਬਿੰਗ)',
    englishName: 'Campus Sanitation, Plumbing & Hardware Maintenance',
    category: 'Campus Maintenance',
    standardAllocation: 100000,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Washroom Hygiene, Water Cooler Filtration, Taps & Pipe Fixture Overhaul',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-08',
    punjabiName: 'ਫ਼ਰਨੀਚਰ ਤੇ ਫ਼ਿਕਸਚਰ / ਪਲੇਅ ਸਟੇਸ਼ਨ / ਰਿਪੇਅਰ',
    englishName: 'Classroom Desks, Benches, Play Station & Furniture Repairs',
    category: 'Furniture & Fixtures',
    standardAllocation: 300000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [20, 40, 20, 20],
    notes: 'Dual Desk Wooden Benches, Teacher Podiums, Kindergarten Toys & Polish',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-09',
    punjabiName: 'ਸਮਾਰਟ ਕਲਾਸ ਰੂਮ, ਸਮਾਰਟ ਐਲ.ਈ.ਡੀ. ਤੇ ਮੁਰੰਮਤ',
    englishName: 'Smart Classrooms, Interactive LEDs & Digital Maintenance',
    category: 'Digital Education & IT',
    standardAllocation: 150000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [30, 30, 20, 20],
    notes: 'Audio-Visual Touch Interactive Panels, Projector Lamps & Digital Modules',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-10',
    punjabiName: 'ਕੰਪਿਊਟਰ, ਪ੍ਰਿੰਟਰ ਅਤੇ ਆਈ.ਟੀ. ਹਾਰਡਵੇਅਰ / ਸਾਫ਼ਟਵੇਅਰ',
    englishName: 'Computer Systems, Lab Hardware & Educational Software',
    category: 'Digital Education & IT',
    standardAllocation: 160000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [35, 25, 20, 20],
    notes: 'Computer Lab Workstations, Antivirus, Operating System Licences & Printers',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-11',
    punjabiName: 'ਬਿਜਲੀ ਦਾ ਬਿੱਲ ਅਤੇ ਇੰਟਰਨੈੱਟ / ਟੈਲੀਫ਼ੋਨ',
    englishName: 'Campus Electricity Bills, High-Speed Internet & Telecommunications',
    category: 'Utilities & Energy',
    standardAllocation: 220000,
    warningThresholdPercent: 85,
    hardStop: false,
    quarterlyPercent: [30, 35, 20, 15],
    notes: 'PSPCL Commercial Power Tariff Invoices, Fiber Broadband & Landlines',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-12',
    punjabiName: 'ਜਰਨੇਟਰ (ਡੀਜ਼ਲ ਤੇ ਮੁਰੰਮਤ)',
    englishName: 'Campus Backup Generator Fuel & Generator Repairs',
    category: 'Utilities & Energy',
    standardAllocation: 100000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [30, 30, 20, 20],
    notes: 'Silent DG Set Regular Servicing, Battery Replacement & Diesel Consumption',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-13',
    punjabiName: 'ਸਕੂਲ / ਕਾਲਜ ਪ੍ਰਾਈਵੇਟ ਸਕਿਓਰਿਟੀ (ਸੁਰੱਖਿਆ ਗਾਰਡ)',
    englishName: 'Campus Security Guards & CCTV Surveillance',
    category: 'Security & Safety',
    standardAllocation: 312000,
    warningThresholdPercent: 85,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: '24x7 Armed/Unarmed Institutional Gate Guards & Annual CCTV Storage Support',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-14',
    punjabiName: 'ਪ੍ਰਿੰਟਿੰਗ, ਸਟੇਸ਼ਨਰੀ, ਪ੍ਰਾਸਪੈਕਟਸ ਤੇ ਆਈ-ਕਾਰਡ',
    englishName: 'Examination Stationery, Student Prospectus & RFID ID Cards',
    category: 'School Administration',
    standardAllocation: 125000,
    warningThresholdPercent: 75,
    hardStop: true,
    quarterlyPercent: [40, 20, 20, 20],
    notes: 'Term Answer Booklets, Report Cards, Laminated Student Identity Badges & Registers',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-15',
    punjabiName: 'ਬੋਰਡ / ਯੂਨੀਵਰਸਿਟੀ ਮਾਨਤਾ (ਐਫੀਲੀਏਸ਼ਨ) ਅਤੇ ਐਨ.ਓ.ਸੀ. ਫ਼ੀਸ',
    englishName: 'CBSE / School Board Affiliation, Inspection & Statutory NOC Fees',
    category: 'Regulatory & Affiliation',
    standardAllocation: 155000,
    warningThresholdPercent: 85,
    hardStop: true,
    quarterlyPercent: [50, 20, 20, 10],
    notes: 'Central Board of Secondary Education (CBSE) Annual Affiliation Extension',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-16',
    punjabiName: 'ਡਾਇਰੈਕਟੋਰੇਟ ਆਫ਼ ਐਜੂਕੇਸ਼ਨ ਫ਼ੰਡ (ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ)',
    englishName: 'SGPC Ledger Central Directorate of Education Cess / Institutional Quota',
    category: 'SGPC Ledger Central Directorate',
    standardAllocation: 100000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Statutory Central Education Fund remittance to Central Office Amritsar',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-17',
    punjabiName: 'ਗ੍ਰੈਚੂਇਟੀ ਫ਼ੰਡ (ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਨਿਯਮਾਵਲੀ)',
    englishName: 'Staff Terminal Gratuity Statutory Sinking Fund',
    category: 'Employee Statutory Benefits',
    standardAllocation: 100000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Mandatory Gratuity Trust Sinking Reserve as per SGPC Ledger Service Regulations',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-18',
    punjabiName: 'ਰਿਜ਼ਰਵ ਫ਼ੰਡ (ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਸੁਰੱਖਿਆ ਫ਼ੰਡ)',
    englishName: 'SGPC Ledger Institutional Reserve Capital Fund / Emergency Corpus',
    category: 'Capital Reserves',
    standardAllocation: 1250000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Statutory 10% Fiscal Surplus Capital Corpus Reserve for Unforeseen Contingencies',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-19',
    punjabiName: 'ਵਿਸ਼ੇ-ਵਾਰ ਕਿਤਾਬਾਂ ਅਤੇ ਲਾਇਬ੍ਰੇਰੀ ਖ਼ਰਚਾ',
    englishName: 'Curriculum Books, Periodicals & Library Reading Resources',
    category: 'Library & Academics',
    standardAllocation: 25000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [30, 30, 20, 20],
    notes: 'NCERT Reference Volumes, Gurmat Encyclopaedias & Children Periodicals',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-20',
    punjabiName: 'ਖੇਡ ਸਮਾਗਮ, ਖੇਡਾਂ ਦਾ ਸਾਮਾਨ ਅਤੇ ਸਾਲਾਨਾ ਧਾਰਮਿਕ ਪ੍ਰੋਗਰਾਮ',
    englishName: 'Athletics Meet, Sports Goods, Religious Seminars & Functions',
    category: 'Sports & Culture',
    standardAllocation: 80000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [20, 20, 35, 25],
    notes: 'Annual Gurpurab Divas, Gatka Competitions, Medals, Tracksuits & Trophies',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-21',
    punjabiName: 'ਇੰਟਰਨਲ ਆਡਿਟ ਤੇ ਅਕਾਊਂਟਿੰਗ ਫੀਸ',
    englishName: 'SGPC Ledger Internal Audit Directorate Statutory Inspection',
    category: 'Audit & Governance',
    standardAllocation: 25000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Inspection Wing Travelling, Physical Ledger Verification & Audit Slip Sanctions',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-22',
    punjabiName: 'ਇਸ਼ਤਿਹਾਰਬਾਜ਼ੀ ਅਤੇ ਦਾਖ਼ਲਾ ਪ੍ਰਚਾਰ',
    englishName: 'Admissions Outreach, Newspaper Ads & Banners',
    category: 'Publicity & Admissions',
    standardAllocation: 50000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [60, 20, 10, 10],
    notes: 'Regional Vernacular Daily Newspapers, Flex Hoardings & Admission Pamphalets',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-23',
    punjabiName: 'ਵਿਗਿਆਨ ਪ੍ਰਯੋਗਸ਼ਾਲਾ ਤੇ ਸੰਗੀਤ ਸਾਜ਼',
    englishName: 'Science Labs (Physics/Chem/Bio) & Gurmat Sangeet Musical Instruments',
    category: 'Labs & Specialized Depts',
    standardAllocation: 60000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [30, 30, 20, 20],
    notes: 'Beakers, Microscope Slides, Chemicals, Harmoniums, Tablas & Tanpuras',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-24',
    punjabiName: 'ਬਾਗ਼ਬਾਨੀ, ਸਫ਼ਾਈ, ਡਾਕ ਅਤੇ ਪ੍ਰਾਹੁਣਾਚਾਰੀ',
    englishName: 'Campus Gardening, Sanitation Supplies, Postage & Hospitality',
    category: 'Campus Operations',
    standardAllocation: 57000,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Floor Disinfectants, Mops, Guest Dignitary Hospitality, Registered Postages',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-25',
    punjabiName: 'ਇਮਾਰਤ ਸੁਰੱਖਿਆ ਅਤੇ ਅੱਗ ਬੁਝਾਊ (ਫ਼ਾਇਰ ਸੇਫ਼ਟੀ) ਸਰਟੀਫ਼ਿਕੇਸ਼ਨ',
    englishName: 'Building Safety NOC & Fire Extinguisher Extant Compliance',
    category: 'Safety & Compliance',
    standardAllocation: 35000,
    warningThresholdPercent: 80,
    hardStop: true,
    quarterlyPercent: [40, 20, 20, 20],
    notes: 'PWD Structure Safety Certificate & Fire Department Annual Refilling Stamp',
    headType: 'expense',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-SCH-26',
    punjabiName: 'ਮੁੱਢਲੀ ਡਾਕਟਰੀ ਸਹਾਇਤਾ ਅਤੇ ਦਵਾਈਆਂ',
    englishName: 'School Infirmary, First Aid & Student Healthcare Dispensary',
    category: 'Healthcare & First Aid',
    standardAllocation: 20000,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Essential First Aid Bandages, Antiseptics, ORS & Emergency Student Medical Bed',
    headType: 'expense',
    tier: 'Educational Institution'
  },

  // ==========================================
  // TIER 2: SGPC EDUCATIONAL REVENUE / INCOME HEADS (6 Heads)
  // Parsed from Official Budget Summary PDF & Budget Report Excel
  // Total Institutional Receipts: ₹1,37,09,000
  // ==========================================
  {
    code: 'SGPC-INC-01',
    punjabiName: 'ਟਿਊਸ਼ਨ ਫ਼ੀਸ (ਵਿਦਿਆਰਥੀ ਤਿਮਾਹੀ ਫ਼ੀਸ)',
    englishName: 'Student Tuition Fee Collections (Quarterly Phased)',
    category: 'Academic Fee Revenue',
    standardAllocation: 7936800,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [25, 35, 20, 20],
    notes: 'Core Academic Tuition Receipts phased across academic terms',
    headType: 'income',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-INC-02',
    punjabiName: 'ਸਾਲਾਨਾ ਫ਼ੀਸ ਅਤੇ ਵਿਦਿਅਕ ਫ਼ੰਡ',
    englishName: 'Annual Composite Institutional & Development Fee',
    category: 'Academic Fee Revenue',
    standardAllocation: 1995000,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [50, 20, 15, 15],
    notes: 'Annual Institutional Building, Exam & Activity Composite Fee',
    headType: 'income',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-INC-03',
    punjabiName: 'ਦਾਖ਼ਲਾ ਫ਼ੀਸ (ਨਵੇਂ ਵਿਦਿਆਰਥੀ ਦਾਖ਼ਲੇ)',
    englishName: 'New Student Admission & Registration Fee',
    category: 'Admissions Revenue',
    standardAllocation: 560000,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [70, 20, 5, 5],
    notes: 'New Enrollment Registration Fee collections during admission quarters',
    headType: 'income',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-INC-04',
    punjabiName: 'ਪ੍ਰਾਈਵੇਟ ਬੱਸ ਕਿਰਾਇਆ ਫ਼ੀਸ',
    englishName: 'Student Fleet Transportation & Bus Service Fee',
    category: 'Transport Revenue',
    standardAllocation: 3097200,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [20, 35, 25, 20],
    notes: 'Transport Commuting Fees collected from route-registered students',
    headType: 'income',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-INC-05',
    punjabiName: 'ਸੇਵਿੰਗ ਬੈਂਕ ਖਾਤੇ ਦਾ ਵਿਆਜ਼ ਤੇ ਐਫ.ਡੀ.ਆਰ.',
    englishName: 'Bank Savings Account & Term Deposit (FDR) Accrued Interest',
    category: 'Treasury Interest',
    standardAllocation: 120000,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Official Institutional Bank Balances & Reserve Corpus Yields',
    headType: 'income',
    tier: 'Educational Institution'
  },
  {
    code: 'SGPC-INC-06',
    punjabiName: 'ਦਾਨ, ਗੋਲਕ ਭੇਟਾ ਤੇ ਸਹਿਯੋਗ',
    englishName: 'Charitable Donations, Religious Offerings & Philanthropy',
    category: 'Philanthropic Receipts',
    standardAllocation: 150000,
    warningThresholdPercent: 80,
    hardStop: false,
    quarterlyPercent: [25, 25, 25, 25],
    notes: 'Devotee Sangat Generous Philanthropic Contributions for School Welfare',
    headType: 'income',
    tier: 'Educational Institution'
  }
];

export const defaultHeads = SGPC_PREDEFINED_BUDGET_HEADS.map(
  h => `${h.punjabiName} (${h.englishName})`
);

export const STANDARD_TIERS = [
  'All Tiers',
  'Gurdwara & Shrine',
  'Educational Institution',
  'Custom'
] as const;

export const STANDARD_CATEGORIES = [
  'Langar & Provisions',
  'Infrastructure & Civil Works',
  'Establishment & Payroll',
  'School Payroll & Academics',
  'School Payroll & Admin',
  'Student Fleet & Transport',
  'Campus Infrastructure',
  'Campus Maintenance',
  'Furniture & Fixtures',
  'Digital Education & IT',
  'Utilities & Energy',
  'Security & Safety',
  'School Administration',
  'Regulatory & Affiliation',
  'SGPC Ledger Central Directorate',
  'Employee Statutory Benefits',
  'Capital Reserves',
  'Library & Academics',
  'Sports & Culture',
  'Audit & Governance',
  'Publicity & Admissions',
  'Labs & Specialized Depts',
  'Campus Operations',
  'Safety & Compliance',
  'Healthcare & First Aid',
  'Dharam Parchar & Mission',
  'Education & Academics',
  'Healthcare & Medical Seva',
  'Logistics & Fleet',
  'Administration & IT',
  'Treasury & Finance',
  'Sarai & Hospitality',
  'Centenaries & Events',
  'Disaster & Welfare Relief',
  'Academic Fee Revenue',
  'Admissions Revenue',
  'Transport Revenue',
  'Treasury Interest',
  'Philanthropic Receipts',
  'Other Custom Category'
] as const;
