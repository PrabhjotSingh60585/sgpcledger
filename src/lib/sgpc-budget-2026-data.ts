// Official SGPC 2026-27 Multi-Part Budget Proforma Reference Data
// Extracted and aligned with scanned official SGPC budget schedule: Budget files 2026-27_

export interface SgpcBudgetSectionStaff {
  srNo: number;
  categoryNamePa: string;
  categoryNameEn: string;
  regularCount: number;
  contractualCount: number;
  eightyNineDayCount: number;
  dailyWageCount: number;
  totalCount: number;
  monthlySalaryNov2025: number;
  estimatedMonthlySalaryApr2026: number;
}

export interface SgpcBudgetBusVerva {
  srNo: number;
  busNumberPlate: string;
  companyModel: string;
  makingYear: string;
  roadTaxValidUpto: string;
  insuranceValidUpto: string;
  permitValidUpto: string;
  driverName: string;
  conductorName: string;
  dieselConsumptionPerMonthLtrs: number;
  kmPerMonth: number;
  mileageKmPerLtr: number;
  monthlyDieselExp: number;
  monthlyRoadTaxPassingExp: number;
  monthlyRepairMaintenanceExp: number;
  monthlyDriverConductorSalary: number;
  monthlyUniformAllowance: number;
  monthlyDepreciationExp: number;
  totalMonthlyExp: number;
  totalStudentsAvailing: number;
  totalMonthlyBusFeeReceived: number;
  netMonthlyProfitOrLoss: number;
}

export interface SgpcBudgetBankBalanceItem {
  srNo: number;
  bankName: string;
  accountNumber: string;
  balanceAsOfCutoff: number; // as of 31-12-2025
  purposeOrAccountType: string;
}

export interface SgpcBudgetInfrastructureEstimate {
  srNo: number;
  requirementItemPa: string;
  requirementItemEn: string;
  quantityOrCount: string;
  estimatedCost: string;
  estimatedCostNumeric: number;
  fundSource: string;
  remarks: string;
}

export const SGPC_OFFICIAL_BUDGET_2026_27_ANNEXURES = {
  institutionDetails: {
    institutionNamePa: 'ਬਾਬਾ ਅਜਾਪਾਲ ਸਿੰਘ ਖਾਲਸਾ ਪਬਲਿਕ ਸਕੂਲ, ਨਾਭਾ',
    institutionNameEn: 'Baba Ajapal Singh Khalsa Public School, Nabha',
    principalName: 'Mrs. Tejinder Kaur (Patiala, 9781228127)',
    boardAffiliation: 'ICSE (ਸੈਲਫ ਫਾਈਨਾਂਸਿੰਗ)',
    coveredAreaSqFt: 'ਅੰਡਰ ਕੰਸਟਰਕਸ਼ਨ / ਕੈਂਪਸ ਜ਼ਮੀਨ',
    totalStudents: 430,
    boysCount: 236,
    girlsCount: 194,
    financialYear: '2026-27',
    cutoffDate: '31-12-2025'
  },

  // Part A (ਭਾਗ- ੳ): Staff Strength & Monthly Salary (Tables 2, 3, 4)
  staffStrengthAndSalary: [
    {
      srNo: 1,
      categoryNamePa: 'ਪ੍ਰਿੰਸੀਪਲ (Principal)',
      categoryNameEn: 'Principal',
      regularCount: 1,
      contractualCount: 0,
      eightyNineDayCount: 0,
      dailyWageCount: 0,
      totalCount: 1,
      monthlySalaryNov2025: 58700,
      estimatedMonthlySalaryApr2026: 60000
    },
    {
      srNo: 2,
      categoryNamePa: 'ਟੀਚਿੰਗ ਸਟਾਫ ਰੈਗੂਲਰ (Teaching Staff Regular)',
      categoryNameEn: 'Teaching Staff Regular',
      regularCount: 1,
      contractualCount: 0,
      eightyNineDayCount: 0,
      dailyWageCount: 0,
      totalCount: 1,
      monthlySalaryNov2025: 16037,
      estimatedMonthlySalaryApr2026: 17000
    },
    {
      srNo: 3,
      categoryNamePa: 'ਐਡਹਾਕ / ਕੰਟਰੈਕਟ / 89 ਦਿਨਾਂ ਟੀਚਿੰਗ ਸਟਾਫ',
      categoryNameEn: 'Adhoc / Contractual / 89-day Teaching Staff',
      regularCount: 0,
      contractualCount: 9,
      eightyNineDayCount: 8,
      dailyWageCount: 0,
      totalCount: 17,
      monthlySalaryNov2025: 242582,
      estimatedMonthlySalaryApr2026: 250000
    },
    {
      srNo: 4,
      categoryNamePa: 'ਨਾਨ-ਟੀਚਿੰਗ ਸਟਾਫ ਰੈਗੂਲਰ (Non-Teaching Staff Regular)',
      categoryNameEn: 'Non-Teaching Staff Regular',
      regularCount: 0,
      contractualCount: 0,
      eightyNineDayCount: 0,
      dailyWageCount: 0,
      totalCount: 0,
      monthlySalaryNov2025: 0,
      estimatedMonthlySalaryApr2026: 0
    },
    {
      srNo: 5,
      categoryNamePa: 'ਐਡਹਾਕ / ਕੰਟਰੈਕਟ / 89 ਦਿਨਾਂ ਨਾਨ-ਟੀਚਿੰਗ ਸਟਾਫ',
      categoryNameEn: 'Adhoc / Contractual Non-Teaching Staff',
      regularCount: 0,
      contractualCount: 6,
      eightyNineDayCount: 4,
      dailyWageCount: 0,
      totalCount: 10,
      monthlySalaryNov2025: 72101,
      estimatedMonthlySalaryApr2026: 75000
    }
  ],

  // Section 6.1 & 6.2: Pending Salary Details
  pendingSalaryDec2025: {
    month: 'ਦਸੰਬਰ, 2025 (December 2025)',
    teachingStaffPending: 327196,
    nonTeachingStaffPending: 59387,
    totalPendingSalary: 386583,
    asOfDate: '31-12-2025'
  },

  // Section 6.3: SGPC Central Aid Received (Apr-25 to Dec-25)
  sgpcAidReceived: [
    { purpose: 'ਜਨਰੇਟਰ ਅਤੇ ਡੀਜ਼ਲ ਖਰੀਦ ਸਹਾਇਤਾ (Generator & Diesel Aid)', amount: 588230, date: 'Apr-25' },
    { purpose: 'ਜਨਰੇਟਰ ਅਤੇ ਪੈਨਲ ਖਰੀਦ ਸਹਾਇਤਾ (Generator & Panel Aid)', amount: 580270, date: 'Sep-25' }
  ],
  totalSgpcAid: 1168500,

  // Section 6.4: Monthly Salary Disbursed (Apr-25 to Nov-25)
  salaryDisbursementMonthly: [
    { month: 'April 2025', ownFunds: 411813, sgpcAid: 0, total: 411813 },
    { month: 'May 2025', ownFunds: 381117, sgpcAid: 0, total: 381117 },
    { month: 'June 2025', ownFunds: 400225, sgpcAid: 0, total: 400225 },
    { month: 'July 2025', ownFunds: 412979, sgpcAid: 0, total: 412979 },
    { month: 'August 2025', ownFunds: 413133, sgpcAid: 0, total: 413133 },
    { month: 'September 2025', ownFunds: 416554, sgpcAid: 0, total: 416554 },
    { month: 'October 2025', ownFunds: 443814, sgpcAid: 0, total: 443814 },
    { month: 'November 2025', ownFunds: 397954, sgpcAid: 0, total: 397954 },
    { month: 'December 2025 (Paid in Jan)', ownFunds: 389435, sgpcAid: 0, total: 389435 }
  ],
  totalSalaryDisbursed: 3667024,

  // Part B (ਭਾਗ- ਅ): Income and Expenditure Comparative Statement
  incomeStatement: {
    headers: ['ਖਾਤਾ/ਮੱਦ (Account Head)', '2023-24 (Actual)', '2024-25 (Actual)', '2025-26 (9 Months to 31-12)', '2025-26 (3 Months Est.)', '2025-26 (Full Year)', '2026-27 (Proposed)'],
    incomeRows: [
      { namePa: 'ਟਿਊਸ਼ਨ ਫੀਸ ਅਤੇ ਹੋਰ ਫੀਸਾਂ (Tuition & Class Fees)', y23: 6916180, y24: 8353574, m9: 5728780, m3: 2657808, fy25: 8927199, demand26: 10450000 },
      { namePa: 'ਦਾਖ਼ਲਾ ਫ਼ੀਸਾਂ (Admission Fees)', y23: 0, y24: 0, m9: 624500, m3: 729500, fy25: 729500, demand26: 800000 },
      { namePa: 'ਬੱਸ ਕਿਰਾਇਆ / ਟ੍ਰਾਂਸਪੋਰਟ ਫੀਸ (Transport Fee)', y23: 369786, y24: 152250, m9: 1900341, m3: 2813830, fy25: 2813830, demand26: 3100000 },
      { namePa: 'ਕੋਈ ਹੋਰ ਆਮਦਨ (Other Funds/Misc)', y23: 0, y24: 0, m9: 0, m3: 913489, fy25: 92966, demand26: 120000 },
      { namePa: 'ਕੁੱਲ ਆਮਦਨ (TOTAL REVENUE)', y23: 7285966, y24: 8505824, m9: 8887198, m3: 3676297, fy25: 12563495, demand26: 14470000 },
      { namePa: 'ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਤੋਂ ਪ੍ਰਾਪਤ ਸਹਾਇਤਾ / ਗ੍ਰਾਂਟ (SGPC Central Aid)', y23: 2000000, y24: 0, m9: 1168500, m3: 0, fy25: 1168500, demand26: 1250000 }
    ],
    expenseRows: [
      { namePa: 'ਤਨਖਾਹਾਂ (ਸਟਾਫ ਤਨਖਾਹ ਖਰਚ - Salary Disbursed)', y23: 2812217, y24: 4094515, m9: 3667024, m3: 1200000, fy25: 4867024, demand26: 5200000 },
      { namePa: 'ਤਨਖਾਹ (ਪਿਛਲੀ ਬਕਾਇਆ ਅਦਾਇਗੀ)', y23: 840531, y24: 73279, m9: 78748, m3: 20000, fy25: 98748, demand26: 80000 },
      { namePa: 'ਬੱਸ / ਡੀਜ਼ਲ / ਰਿਪੇਅਰ ਖਰਚੇ (Transport Ops & Diesel)', y23: 1398364, y24: 2331385, m9: 2209779, m3: 570000, fy25: 2779779, demand26: 2950000 },
      { namePa: 'ਸੰਸਥਾ ਦੇ ਰੋਲਿੰਗ ਖਰਚੇ (Printing, Electricity, Office)', y23: 1426334, y24: 272681, m9: 3041050, m3: 585000, fy25: 3626050, demand26: 3800000 },
      { namePa: 'ਕੁੱਲ ਖਰਚੇ (TOTAL OPERATING EXPENDITURE)', y23: 6477446, y24: 6771860, m9: 8996601, m3: 2375000, fy25: 11371601, demand26: 12030000 },
      { namePa: 'ਸਾਲਾਨਾ ਬੱਚਤ / ਵਾਧਾ (NET SURPLUS / SAVINGS)', y23: 808520, y24: 3733964, m9: 1059097, m3: 1301297, fy25: 2360394, demand26: 2440000 }
    ],
    unitCostPerStudent: {
      withSalary: '₹26,445/- ਪ੍ਰਤੀ ਵਿਦਿਆਰਥੀ ਸਾਲਾਨਾ (₹1,13,71,601 / 430)',
      withoutSalary: '₹15,126/- ਪ੍ਰਤੀ ਵਿਦਿਆਰਥੀ ਸਾਲਾਨਾ ((ਕੁੱਲ ਖਰਚੇ - ਤਨਖਾਹਾਂ) / 430)'
    }
  },

  // Annexure - Bus Verva: Transport Operations Detail (Page 9 & 10)
  busFleetSummary: {
    totalBuses: 10,
    studentsAvailingBus: 254,
    totalBusFeeReceived9Months: 156950,
    totalDieselExp9Months: 50398,
    privateHiredVehicles: 9,
    privateVehiclesExp: 1701500,
    privateVehiclesIncome: 1740571,
    privateVehiclesProfit: 39071,
    schoolBusLoss: 16047,
    netTransportProfitLoss: 55118,
    sampleBusRecord: {
      busNumberPlate: 'PB11 FB 2916',
      model: 'Tata Magic (2024)',
      roadTaxValidTill: '31-03-2026',
      insuranceValidTill: '23-01-2026',
      permitValidTill: '19-05-2027',
      driverName: 'ਵਿਨੋਦ ਕੁਮਾਰ (Vinod Kumar)',
      licenseValidTill: '29-09-2027',
      monthlyDieselLitres: 75,
      monthlyKm: 1500,
      mileageKmPerLtr: 14.5,
      monthlyDieselExp: 5600,
      monthlyDriverSalary: 12201,
      totalMonthlyBusExp: 17801,
      studentsCarried: 20,
      monthlyFeeCollected: 19300,
      netMonthlyProfit: 1499
    }
  },

  // Section 12: Bank Balances as of 31-12-2025 (Page 11)
  bankBalancesDec2025: [
    {
      srNo: 1,
      bankName: 'Axis Bank',
      accountNumber: '922010023499724',
      balanceAsOfCutoff: 4580850.22,
      purposeOrAccountType: 'ਮੈਨੇਜਮੈਂਟ ਫੰਡ / ਫੀਸ ਕੁਲੈਕਸ਼ਨ ਖਾਤਾ (Fee Collection)'
    },
    {
      srNo: 2,
      bankName: 'Axis Bank',
      accountNumber: '9240100036964310',
      balanceAsOfCutoff: 65357.02,
      purposeOrAccountType: 'ਇੰਟਰਨੈੱਟ ਬੈਂਕਿੰਗ / ਆਪਰੇਟਿੰਗ ਖਾਤਾ (Operations)'
    },
    {
      srNo: 3,
      bankName: 'HDFC Bank',
      accountNumber: '50100838321316',
      balanceAsOfCutoff: 1223398.00,
      purposeOrAccountType: 'ਮੈਨੇਜਮੈਂਟ ਰਿਜ਼ਰਵ ਫੰਡ (Management Reserve)'
    }
  ],
  totalBankBalance: 5869605.24,

  // Section 10: Proposed Capital & Infrastructure Estimates for 2026-27 (Page 6)
  infrastructureEstimates2026_27: [
    {
      srNo: 1,
      requirementItemPa: 'ਨਵੇਂ ਕਲਾਸ ਰੂਮਜ਼ ਦੀ ਉਸਾਰੀ (4 ਕਮਰੇ)',
      requirementItemEn: 'Construction of 4 New Classrooms',
      quantityOrCount: '4 Rooms',
      estimatedCost: '50.00 Lakh',
      estimatedCostNumeric: 5000000,
      fundSource: 'Educational Fund',
      remarks: 'ਵਿਦਿਆਰਥੀਆਂ ਦੀ ਗਿਣਤੀ ਵਧਣ ਕਾਰਨ ਤੁਰੰਤ ਲੋੜੀਂਦਾ'
    },
    {
      srNo: 2,
      requirementItemPa: 'ਸੈਮੀਨਾਰ ਹਾਲ / ਹੋਸਟਲ ਲੜਕੇ / ਲੜਕੀਆਂ',
      requirementItemEn: 'Seminar Hall & Hostel Infrastructure',
      quantityOrCount: '2 Units',
      estimatedCost: '1.00 Lakh',
      estimatedCostNumeric: 100000,
      fundSource: 'School Fund',
      remarks: 'ਮੁਰੰਮਤ ਅਤੇ ਅਪਗ੍ਰੇਡੇਸ਼ਨ'
    },
    {
      srNo: 3,
      requirementItemPa: 'ਆਰ.ਓ. ਸਿਸਟਮ ਅਤੇ ਸ਼ੁੱਧ ਪੀਣ ਵਾਲਾ ਪਾਣੀ',
      requirementItemEn: 'Commercial RO System for Clean Water',
      quantityOrCount: '1 Plant',
      estimatedCost: '1.00 Lakh',
      estimatedCostNumeric: 100000,
      fundSource: 'School Fund',
      remarks: 'ਵਿਦਿਆਰਥੀਆਂ ਦੀ ਸਿਹਤ ਸੁਰੱਖਿਆ ਲਈ'
    },
    {
      srNo: 4,
      requirementItemPa: 'ਅੱਗ ਬੁਝਾਊ ਯੰਤਰ / ਫਾਇਰ ਸੇਫਟੀ ਸਿਸਟਮ',
      requirementItemEn: 'Fire Safety Extinguishers & System',
      quantityOrCount: 'ਕੈਂਪਸ ਵਾਈਡ',
      estimatedCost: '5.00 Lakh',
      estimatedCostNumeric: 500000,
      fundSource: 'Education Fund',
      remarks: 'ਸਰਕਾਰੀ NOC ਅਤੇ ਸੁਰੱਖਿਆ ਮਾਪਦੰਡਾਂ ਅਨੁਸਾਰ'
    },
    {
      srNo: 5,
      requirementItemPa: 'ਨਾਨ-ਟੀਚਿੰਗ ਸਟਾਫ ਦਫ਼ਤਰ / ਆਫਿਸ ਬਲਾਕ',
      requirementItemEn: 'Non-Teaching Office Block Renovation',
      quantityOrCount: '1 Office',
      estimatedCost: '10.00 Lakh',
      estimatedCostNumeric: 1000000,
      fundSource: 'Education Fund',
      remarks: 'ਰਿਕਾਰਡ ਰੂਮ ਅਤੇ ਅਕਾਊਂਟਸ ਸੈਕਸ਼ਨ'
    },
    {
      srNo: 6,
      requirementItemPa: 'ਖੇਡ ਮੈਦਾਨ ਅਪਗ੍ਰੇਡੇਸ਼ਨ (Sports Playground)',
      requirementItemEn: 'Sports Ground Levelling & Equipment',
      quantityOrCount: '1 Ground',
      estimatedCost: '10.00 Lakh',
      estimatedCostNumeric: 1000000,
      fundSource: 'Education Fund',
      remarks: 'ਫੁੱਟਬਾਲ, ਵਾਲੀਬਾਲ ਅਤੇ ਐਥਲੈਟਿਕ ਟਰੈਕ'
    },
    {
      srNo: 7,
      requirementItemPa: 'ਸਾਈਕਲ / ਸਕੂਟਰ / ਕਾਰ ਸਟੈਂਡ ਸ਼ੈੱਡ',
      requirementItemEn: 'Vehicle Parking Shed for Students & Staff',
      quantityOrCount: '2 Sheds',
      estimatedCost: '50,000',
      estimatedCostNumeric: 50000,
      fundSource: 'School Fund',
      remarks: 'ਸਾਈਕਲ ਸਟੈਂਡ ਸ਼ੈੱਡ'
    },
    {
      srNo: 8,
      requirementItemPa: 'ਸਕੂਲ ਕੈਂਪਸ ਬਾਊਂਡਰੀ ਗੇਟ ਨੰਬਰ 2',
      requirementItemEn: 'Campus Exit Boundary Gate No. 2',
      quantityOrCount: '1 Gate',
      estimatedCost: '1.00 Lakh',
      estimatedCostNumeric: 100000,
      fundSource: 'School Fund',
      remarks: 'ਆਵਾਜਾਈ ਸੁਰੱਖਿਆ ਅਤੇ ਐਮਰਜੈਂਸੀ ਨਿਕਾਸੀ ਲਈ'
    }
  ]
};
