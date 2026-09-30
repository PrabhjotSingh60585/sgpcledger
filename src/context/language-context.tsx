'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';

export type AppLanguage = 'en' | 'pa';

export interface LanguageContextType {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
  isPunjabi: boolean;
  t: (key: string, fallback?: string) => string;
  toGurmukhiDigits: (input: string | number) => string;
}

const DICTIONARY: Record<string, { en: string; pa: string }> = {
  // Brand & Invocations
  'app.title': { en: 'Shiromani Gurdwara Parbandhak Committee', pa: 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ' },
  'app.invocation': { en: 'Ik Onkar Satgur Prasad', pa: 'ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥' },
  'app.sub': { en: 'Central Financial Ledger & Governance Engine', pa: 'ਕੇਂਦਰੀ ਵਿੱਤੀ ਲੇਜ਼ਰ ਅਤੇ ਪ੍ਰਬੰਧਕੀ ਪ੍ਰਣਾਲੀ' },

  // Super Admin Governance Slides
  'nav.governance_plane': { en: 'Institutional Governance', pa: 'ਕੇਂਦਰੀ ਪ੍ਰਬੰਧਕੀ ਕੰਟਰੋਲ' },
  'nav.core_governance': { en: 'Core Governance', pa: 'ਮੁੱਖ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮ' },
  'nav.security_policies': { en: 'Security & Access Policies', pa: 'ਸੁਰੱਖਿਆ ਅਤੇ ਨਿਯਮਾਵਲੀ' },
  'nav.audit_infrastructure': { en: 'Audit & System Records', pa: 'ਆਡਿਟ ਅਤੇ ਸਿਸਟਮ ਰਿਕਾਰਡ' },

  'slide.smtp_control': { en: 'Central Email Gateway (SMTP)', pa: 'ਕੇਂਦਰੀ ਈਮੇਲ ਗੇਟਵੇ (SMTP)' },
  'slide.workflow_smtp': { en: 'Workflow Event Notifications', pa: 'ਕਾਰਜ-ਪ੍ਰਣਾਲੀ ਈਮੇਲ ਸੁਨੇਹੇ' },
  'slide.biometric_sql': { en: 'Biometric Machine & SQL Webhook', pa: 'ਬਾਇਓਮੈਟ੍ਰਿਕ SQL ਵੈੱਬਹੁੱਕ' },
  'slide.workflow_management': { en: 'Workflow & Approval Rules', pa: 'ਪ੍ਰਵਾਨਗੀ ਅਤੇ ਅਧਿਕਾਰ ਨਿਯਮ' },
  'slide.root_engine': { en: 'Approval Engine & Controls', pa: 'ਪ੍ਰਵਾਨਗੀ ਪ੍ਰਣਾਲੀ ਅਤੇ ਕੰਟਰੋਲ' },
  'slide.branches': { en: 'Gurdwaras & Section Offices', pa: 'ਸ਼ਾਖਾਵਾਂ ਅਤੇ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧ' },
  'slide.role_matrix': { en: 'Module & Slide Permissions', pa: 'ਮੌਡਿਊਲ ਅਤੇ ਸਲਾਈਡ ਅਧਿਕਾਰ' },
  'slide.auth': { en: 'Dual Security & 2FA Rules', pa: 'ਦੋਹਰੀ ਸੁਰੱਖਿਆ ਪ੍ਰਣਾਲੀ (2FA)' },
  'slide.ip_tracking': { en: 'Authorized Terminals & Security', pa: 'ਅਧਿਕਾਰਤ ਯੰਤਰ ਅਤੇ ਲੌਗਿਨ ਸੁਰੱਖਿਆ' },
  'slide.geo_fence': { en: 'Office Geo-Fence Boundaries', pa: 'ਦਫ਼ਤਰੀ ਭੂਗੋਲਿਕ ਸੀਮਾ (ਜੀਓ-ਫੈਂਸ)' },
  'slide.security': { en: 'Session & Security Rules', pa: 'ਸੈਸ਼ਨ ਅਤੇ ਸੁਰੱਖਿਆ ਪ੍ਰਬੰਧ' },
  'slide.activity_trail': { en: 'Audit Log & Activity Trail', pa: 'ਆਡਿਟ ਲੌਗ ਅਤੇ ਕਾਰਵਾਈ ਰਿਕਾਰਡ' },
  'slide.database': { en: 'Central Database Console', pa: 'ਕੇਂਦਰੀ ਡਾਟਾਬੇਸ ਪ੍ਰਬੰਧਨ' },
  'slide.broadcast': { en: 'Central Circulars & Notices', pa: 'ਕੇਂਦਰੀ ਸੂਚਨਾ ਅਤੇ ਹੁਕਮਨਾਮੇ' },
  'slide.report_builder': { en: 'Institutional Reports Registry', pa: 'ਸੰਸਥਾਗਤ ਰਿਪੋਰਟਾਂ' },
  'slide.fye_rollover': { en: 'Financial Year Closing', pa: 'ਵਿੱਤੀ ਸਾਲ ਕਲੋਜ਼ਿੰਗ' },
  'slide.disaster_recovery': { en: 'Data Backup & Recovery', pa: 'ਡਾਟਾ ਬੈਕਅੱਪ ਅਤੇ ਪੁਨਰ-ਪ੍ਰਾਪਤੀ' },
  'slide.features': { en: 'Active Institutional Modules', pa: 'ਚਾਲੂ ਸਿਸਟਮ ਮੌਡਿਊਲ' },

  // ERP Navigation Groups
  'nav.erp_suite': { en: 'Institutional ERP Suite', pa: 'ਸੰਸਥਾਗਤ ਪ੍ਰਬੰਧਨ ਸਿਸਟਮ (ERP)' },
  'nav.hr': { en: 'Human Resources & Staff', pa: 'ਮਨੁੱਖੀ ਵਸੀਲੇ ਅਤੇ ਸਟਾਫ਼' },
  'nav.procurement_inv': { en: 'Procurement & Inventory', pa: 'ਖ਼ਰੀਦ ਅਤੇ ਸਟੋਰ ਵਸਤੂ ਸੂਚੀ' },
  'nav.finance_accounts': { en: 'Finance & Accounts', pa: 'ਵਿੱਤ ਅਤੇ ਲੇਖਾ ਸ਼ਾਖਾ' },
  'nav.institutions': { en: 'Institutions & Welfare', pa: 'ਸੰਸਥਾਵਾਂ ਅਤੇ ਭਲਾਈ ਸੇਵਾਵਾਂ' },
  'nav.general_admin': { en: 'General Administration', pa: 'ਆਮ ਪ੍ਰਸ਼ਾਸਨ ਅਤੇ ਸੇਵਾਵਾਂ' },
  'nav.system_security': { en: 'System & Security', pa: 'ਸਿਸਟਮ ਅਤੇ ਸੁਰੱਖਿਆ' },

  // Operational ERP Slides
  'slide.accounts': { en: 'Accounts Management', pa: 'ਖਾਤਾ-ਬਹੀ ਅਤੇ ਲੇਖਾ ਪ੍ਰਬੰਧ' },
  'slide.chart_of_accounts': { en: 'Chart of Accounts', pa: 'ਖਾਤਿਆਂ ਦੀ ਸੂਚੀ' },
  'slide.day_book': { en: 'Daily Cash Book (ਰੋਜ਼ਨਾਮਚਾ)', pa: 'ਰੋਜ਼ਨਾਮਚਾ (ਕੈਸ਼ ਬੁੱਕ)' },
  'slide.journal_vouchers': { en: 'Journal Vouchers', pa: 'ਜਰਨਲ ਵਾਊਚਰ' },
  'slide.account_reports': { en: 'Financial Statements', pa: 'ਵਿੱਤੀ ਵੇਰਵੇ' },
  'slide.tally': { en: 'Tally Integration', pa: 'ਟੈਲੀ ਐਕਸਪੋਰਟ' },

  'slide.salary': { en: 'Staff Salary & Payroll', pa: 'ਤਨਖਾਹ ਪ੍ਰਬੰਧਨ (ਪੇਰੋਲ)' },
  'slide.leave': { en: 'Leave Management (CL/ML)', pa: 'ਛੁੱਟੀਆਂ ਦਾ ਰਿਕਾਰਡ' },
  'slide.staff_dossiers': { en: 'Staff Service Dossier', pa: 'ਕਰਮਚਾਰੀ ਸਰਵਿਸ ਰਿਕਾਰਡ' },
  'slide.procurement': { en: 'Purchases & Store Demands', pa: 'ਖ਼ਰੀਦ ਅਤੇ ਸਟੋਰ ਮੰਗ ਪੱਤਰ' },
  'slide.inventory': { en: 'Store Stock & Inventory', pa: 'ਸਟਾਕ ਅਤੇ ਵਸਤੂ ਸੂਚੀ' },

  'slide.advances': { en: 'Staff Advances & Loans', pa: 'ਅਗਾਊਂ ਰਕਮ (ਐਡਵਾਂਸ)' },
  'slide.expenses': { en: 'Expense Vouchers', pa: 'ਖ਼ਰਚਾ ਵਾਊਚਰ' },
  'slide.bank_statement': { en: 'Bank Accounts & Statements', pa: 'ਬੈਂਕ ਖਾਤੇ ਅਤੇ ਵੇਰਵੇ' },
  'slide.brs': { en: 'Bank Reconciliation (BRS)', pa: 'ਬੈਂਕ ਖਾਤਾ ਮਿਲਾਨ (BRS)' },
  'slide.cheques': { en: 'Cheque & Instrument Register', pa: 'ਚੈੱਕ ਰਜਿਸਟਰ' },
  'slide.grants': { en: 'Central Grants & Assistance', pa: 'ਕੇਂਦਰੀ ਸਹਾਇਤਾ ਅਤੇ ਗ੍ਰਾਂਟਾਂ' },
  'slide.budgets': { en: 'Budget Estimates & Allocation', pa: 'ਬਜਟ ਅਤੇ ਮੱਦਾਂ' },
  'slide.fees': { en: 'Student & Institution Fees', pa: 'ਵਿਦਿਆਰਥੀ ਅਤੇ ਸੰਸਥਾ ਫੀਸਾਂ' },
  'slide.donations': { en: 'Golak Offerings & Donations', pa: 'ਗੋਲਕ ਅਤੇ ਦਾਨ ਭੇਟਾ' },
  'slide.fleet': { en: 'Transport & Fleet Operations', pa: 'ਗੱਡੀਆਂ ਅਤੇ ਬੱਸ ਪ੍ਰਬੰਧਨ' },
  'slide.sarai': { en: 'Sarai & Accommodations', pa: 'ਸਰਾਏਂ ਅਤੇ ਰਿਹਾਇਸ਼ ਪ੍ਰਬੰਧਨ' },
  'slide.dispatch': { en: 'Dispatch & Receipt Register', pa: 'ਡਿਸਪੈਚ ਅਤੇ ਆਮਦ ਰਜਿਸਟਰ' },
  'slide.parties': { en: 'Party & Vendor Directory', pa: 'ਪਾਰਟੀਆਂ ਅਤੇ ਸਪਲਾਇਰ' },
  'slide.reports': { en: 'Audit & Compliance Reports', pa: 'ਆਡਿਟ ਅਤੇ ਜਾਂਚ ਰਿਪੋਰਟਾਂ' },
  'slide.user_management': { en: 'User Permissions & Access', pa: 'ਕਰਮਚਾਰੀ ਖਾਤੇ ਅਤੇ ਅਧਿਕਾਰ' },
  'slide.settings': { en: 'System Settings', pa: 'ਸਿਸਟਮ ਸੰਰਚਨਾ' },
  'slide.help': { en: 'SGPC Service Manual & Help', pa: 'ਨਿਯਮਾਵਲੀ ਅਤੇ ਸਹਾਇਤਾ' },

  // Institutional Roles
  'role.superadmin': { en: 'Super Administrator', pa: 'ਮੁੱਖ ਪ੍ਰਬੰਧਕ' },
  'role.admin': { en: 'Central Administrator', pa: 'ਕੇਂਦਰੀ ਪ੍ਰਸ਼ਾਸਕ' },
  'role.branch': { en: 'Institution / Branch Head', pa: 'ਸੰਸਥਾ / ਸ਼ਾਖਾ ਮੁਖੀ' },
  'role.user': { en: 'Staff Member', pa: 'ਸਟਾਫ਼ ਕਰਮਚਾਰੀ' },

  // Common UI Actions
  'action.save': { en: 'Save Configuration', pa: 'ਸੰਰਚਨਾ ਸੁਰੱਖਿਅਤ ਕਰੋ' },
  'action.cancel': { en: 'Cancel', pa: 'ਰੱਦ ਕਰੋ' },
  'action.search': { en: 'Search...', pa: 'ਖੋਜ ਕਰੋ...' },
  'action.filter': { en: 'Filter', pa: 'ਫਿਲਟਰ' },
  'action.print': { en: 'Print Official Report', pa: 'ਰਿਪੋਰਟ ਪ੍ਰਿੰਟ ਕਰੋ' },
  'action.download_excel': { en: 'Download Excel (.xlsx)', pa: 'ਐਕਸਲ ਡਾਊਨਲੋਡ ਕਰੋ' },
  'action.download_pdf': { en: 'Download PDF', pa: 'ਪੀ.ਡੀ.ਐਫ਼ ਡਾਊਨਲੋਡ ਕਰੋ' },
  'action.clear_cache': { en: 'Clear Cache & Boost', pa: 'ਕੈਸ਼ ਸਾਫ਼ ਕਰੋ' },
  'action.logout': { en: 'Terminate Session', pa: 'ਸੈਸ਼ਨ ਸਮਾਪਤ ਕਰੋ' },
  'action.fullscreen': { en: 'Slide Full Screen', pa: 'ਪੂਰੀ ਸਕ੍ਰੀਨ' },
  'action.exit_fullscreen': { en: 'Exit Full Screen', pa: 'ਪੂਰੀ ਸਕ੍ਰੀਨ ਤੋਂ ਬਾਹਰ' },

  // Budget Reporter Specific Terms
  'budget.report_title': { en: 'Official SGPC Budget Report', pa: 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ ਬਜਟ ਰਿਪੋਰਟ' },
  'budget.report_sub': { en: 'Directorate of Education & Accounts Standard Form', pa: 'ਵਿੱਤ ਅਤੇ ਲੇਖਾ ਵਿਭਾਗ ਮਿਆਰੀ ਫਾਰਮ' },
  'budget.sno': { en: 'S.No', pa: 'ਲੜੀ ਨੰ:' },
  'budget.head_name': { en: 'Account Head (ਨਾਮ ਖਾਤਾ)', pa: 'ਨਾਮ ਖਾਤਾ (Account Head)' },
  'budget.income': { en: 'INCOME (ਆਮਦਨ)', pa: 'ਆਮਦਨ (INCOME)' },
  'budget.pl_support': { en: 'P/L (Financial Support from SGPC Funds)', pa: 'ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ (P/L)' },
  'budget.expense': { en: 'EXPENDITURE (ਖ਼ਰਚਾ)', pa: 'ਖ਼ਰਚਾ (EXPENDITURE)' },
  'budget.total_income': { en: 'TOTAL INCOME', pa: 'ਆਮਦਨ ਜੋੜ (TOTAL INCOME)' },
  'budget.total_expense': { en: 'TOTAL EXPENDITURE', pa: 'ਖ਼ਰਚਾ ਜੋੜ (TOTAL EXPENDITURE)' },
  'budget.surplus': { en: 'SURPLUS (ਬੱਚਤ)', pa: 'ਕੁੱਲ ਬੱਚਤ (SURPLUS)' },
  'budget.deficit': { en: 'DEFICIT (ਘਾਟਾ)', pa: 'ਕੁੱਲ ਘਾਟਾ (DEFICIT)' },
  'budget.approved_budget': { en: 'Approved Budget', pa: 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ' },
  'budget.demand_next_year': { en: 'Demand for Next Year', pa: 'ਅਗਲੇ ਸਾਲ ਦੀ ਮੰਗ' },
  'budget.fy_total': { en: 'Fiscal Year Total', pa: 'ਸਾਲਾਨਾ ਕੁੱਲ ਜੋੜ' },
  'budget.q1_q2_q3': { en: '9-Month Total (Q1+Q2+Q3)', pa: 'ਕੁੱਲ 9 ਮਹੀਨੇ (Q1+Q2+Q3)' },
  'budget.prepared_by': { en: 'Prepared By (Accountant)', pa: 'ਤਿਆਰ ਕਰਤਾ (ਲੇਖਾਕਾਰ)' },
  'budget.verified_by': { en: 'Audited & Verified By', pa: 'ਪੜਤਾਲ ਕਰਤਾ (ਆਡੀਟਰ)' },
  'budget.approved_by': { en: 'Approved By (Secretary / President)', pa: 'ਪ੍ਰਵਾਨਗੀ (ਸਕੱਤਰ / ਪ੍ਰਧਾਨ ਸਾਹਿਬ)' },
  'budget.seal': { en: 'Official Institutional Seal', pa: 'ਦਫ਼ਤਰੀ ਮੋਹਰ' },
};

const GURMUKHI_DIGITS = ['੦', '੧', '੨', '੩', '੪', '੫', '੬', '੭', '੮', '੯'];

const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  setLanguage: () => {},
  toggleLanguage: () => {},
  isPunjabi: false,
  t: (key: string, fallback?: string) => fallback || key,
  toGurmukhiDigits: (input: string | number) => String(input),
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>('en');

  // Load preferred language on mount from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('sgpc_language') as AppLanguage | null;
      if (saved === 'en' || saved === 'pa') {
        setLanguageState(saved);
        document.documentElement.lang = saved;
      }
    } catch (_) {}
  }, []);

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('sgpc_language', lang);
      document.documentElement.lang = lang;
    } catch (_) {}
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguageState((prev) => {
      const next: AppLanguage = prev === 'en' ? 'pa' : 'en';
      try {
        localStorage.setItem('sgpc_language', next);
        document.documentElement.lang = next;
      } catch (_) {}
      return next;
    });
  }, []);

  const t = useCallback(
    (key: string, fallback?: string): string => {
      const item = DICTIONARY[key];
      if (!item) return fallback || key;
      return item[language] || fallback || item.en || key;
    },
    [language]
  );

  const toGurmukhiDigits = useCallback((input: string | number): string => {
    const str = String(input);
    return str.replace(/[0-9]/g, (digit) => GURMUKHI_DIGITS[Number(digit)] || digit);
  }, []);

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      toggleLanguage,
      isPunjabi: language === 'pa',
      t,
      toGurmukhiDigits,
    }),
    [language, setLanguage, toggleLanguage, t, toGurmukhiDigits]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
