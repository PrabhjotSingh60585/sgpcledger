'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { PunjabiDomTranslator } from '@/lib/i18n/punjabi-dom-translator';
import {
  SUPPORTED_LANGUAGES,
  PRIMARY_LANGUAGE_CODES,
  getLanguageMeta,
  isSupportedLanguage,
  toLocalizedDigitsForLanguage,
  translateText,
  type AppLanguage,
  type LanguageMeta,
} from '@/lib/i18n/languages';

export type { AppLanguage, LanguageMeta };

export interface LanguageContextType {
  language: AppLanguage;
  languageMeta: LanguageMeta;
  availableLanguages: readonly LanguageMeta[];
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
  isPunjabi: boolean;
  isHindi: boolean;
  isRtl: boolean;
  t: (key: string, fallback?: string) => string;
  toGurmukhiDigits: (input: string | number) => string;
  toLocalizedDigits: (input: string | number) => string;
}

const DICTIONARY: Record<string, { en: string; pa: string; hi?: string }> = {
  // Brand & Invocations
  'app.title': { en: '', pa: '' },
  'app.invocation': { en: 'Ik Onkar Satgur Prasad', pa: 'ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥' },
  'app.sub': { en: 'Central Financial Ledger & Governance Engine', pa: 'ਕੇਂਦਰੀ ਵਿੱਤੀ ਲੇਜ਼ਰ ਅਤੇ ਪ੍ਰਬੰਧਕੀ ਪ੍ਰਣਾਲੀ' },

  // Super Admin Governance Slides
  'nav.governance_plane': { en: 'Institutional Governance', pa: 'ਕੇਂਦਰੀ ਪ੍ਰਬੰਧਕੀ ਕੰਟਰੋਲ' },
  'nav.core_governance': { en: 'Core Governance', pa: 'ਮੁੱਖ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮ' },
  'nav.security_policies': { en: 'Security & Access Policies', pa: 'ਸੁਰੱਖਿਆ ਅਤੇ ਨਿਯਮਾਵਲੀ' },
  'nav.audit_infrastructure': { en: 'Audit & System Records', pa: 'ਆਡਿਟ ਅਤੇ ਸਿਸਟਮ ਰਿਕਾਰਡ' },

  'slide.smtp_control': { en: 'Email Gateway', pa: 'ਈਮੇਲ ਗੇਟਵੇ' },
  'slide.workflow_smtp': { en: 'Workflow Alerts', pa: 'ਕਾਰਜ ਸੂਚਨਾਵਾਂ' },
  'slide.biometric_sql': { en: 'Biometric SQL', pa: 'ਬਾਇਓਮੈਟ੍ਰਿਕ' },
  'slide.workflow_management': { en: 'Approvals', pa: 'ਪ੍ਰਵਾਨਗੀਆਂ' },
  'slide.root_engine': { en: 'Root Engine', pa: 'ਰੂਟ ਇੰਜਣ' },
  'slide.branches': { en: 'Branches', pa: 'ਸ਼ਾਖਾਵਾਂ' },
  'slide.role_matrix': { en: 'Permissions', pa: 'ਅਧਿਕਾਰ' },
  'slide.auth': { en: 'Dual 2FA', pa: 'ਦੋਹਰੀ 2FA' },
  'slide.ip_tracking': { en: 'Terminals', pa: 'ਅਧਿਕਾਰਤ ਯੰਤਰ' },
  'slide.geo_fence': { en: 'Geo-Fence', pa: 'ਜੀਓ-ਫੈਂਸ' },
  'slide.security': { en: 'Sessions', pa: 'ਸੈਸ਼ਨ' },
  'slide.activity_trail': { en: 'Audit Trail', pa: 'ਆਡਿਟ ਲੌਗ' },
  'slide.database': { en: 'Database', pa: 'ਡਾਟਾਬੇਸ' },
  'slide.broadcast': { en: 'Circulars', pa: 'ਹੁਕਮਨਾਮੇ' },
  'slide.report_builder': { en: 'Reports', pa: 'ਰਿਪੋਰਟਾਂ' },
  'slide.fye_rollover': { en: 'FYE Closing', pa: 'ਵਿੱਤੀ ਕਲੋਜ਼ਿੰਗ' },
  'slide.disaster_recovery': { en: 'Recovery', pa: 'ਡਾਟਾ ਬੈਕਅੱਪ' },
  'slide.features': { en: 'Modules', pa: 'ਮੌਡਿਊਲ' },

  // ERP Navigation Groups
  'nav.erp_suite': { en: 'ERP Suite', pa: 'ਸੰਸਥਾਗਤ ਪ੍ਰਬੰਧਨ' },
  'nav.hr': { en: 'Human Resources', pa: 'ਮਨੁੱਖੀ ਵਸੀਲੇ' },
  'nav.procurement_inv': { en: 'Procurement & Store', pa: 'ਖ਼ਰੀਦ ਅਤੇ ਸਟੋਰ' },
  'nav.finance_accounts': { en: 'Finance & Accounts', pa: 'ਵਿੱਤ ਅਤੇ ਲੇਖਾ' },
  'nav.institutions': { en: 'Institutions & Welfare', pa: 'ਸੰਸਥਾਵਾਂ ਅਤੇ ਭਲਾਈ' },
  'nav.general_admin': { en: 'Administration', pa: 'ਆਮ ਪ੍ਰਸ਼ਾਸਨ' },
  'nav.system_security': { en: 'System & Security', pa: 'ਸਿਸਟਮ ਅਤੇ ਸੁਰੱਖਿਆ' },

  // Operational ERP Slides
  'slide.accounts': { en: 'Accounts', pa: 'ਖਾਤਾ-ਬਹੀ' },
  'slide.chart_of_accounts': { en: 'Chart of Accounts', pa: 'ਖਾਤਿਆਂ ਦੀ ਸੂਚੀ' },
  'slide.day_book': { en: 'Day Book', pa: 'ਰੋਜ਼ਨਾਮਚਾ' },
  'slide.journal_vouchers': { en: 'Journal Vouchers', pa: 'ਜਰਨਲ ਵਾਊਚਰ' },
  'slide.account_reports': { en: 'Reports', pa: 'ਵਿੱਤੀ ਰਿਪੋਰਟਾਂ' },
  'slide.tally': { en: 'Tally Gateway', pa: 'ਟੈਲੀ ਗੇਟਵੇ' },

  'slide.salary': { en: 'Salary Desk', pa: 'ਤਨਖਾਹ ਡੈਸਕ' },
  'slide.leave': { en: 'Leave Management', pa: 'ਛੁੱਟੀ ਪ੍ਰਬੰਧਨ' },
  'slide.staff_dossiers': { en: 'Staff Management', pa: 'ਸਟਾਫ਼ ਪ੍ਰਬੰਧਨ' },
  'slide.procurement': { en: 'Purchase Management', pa: 'ਖ਼ਰੀਦ ਪ੍ਰਬੰਧਨ' },
  'slide.inventory': { en: 'Inventory Management', pa: 'ਇਨਵੈਂਟਰੀ ਪ੍ਰਬੰਧਨ' },

  'slide.advances': { en: 'Advance Management', pa: 'ਐਡਵਾਂਸ ਪ੍ਰਬੰਧਨ' },
  'slide.expenses': { en: 'Expenses', pa: 'ਖ਼ਰਚੇ' },
  'slide.bank_statement': { en: 'Bank Accounts', pa: 'ਬੈਂਕ ਖਾਤੇ' },
  'slide.brs': { en: 'BRS', pa: 'ਬੈਂਕ ਮਿਲਾਨ' },
  'slide.cheques': { en: 'Cheques', pa: 'ਚੈੱਕ ਰਜਿਸਟਰ' },
  'slide.grants': { en: 'Grants', pa: 'ਗ੍ਰਾਂਟਾਂ' },
  'slide.budgets': { en: 'Institution Budget', pa: 'ਸੰਸਥਾ ਦਾ ਬਜਟ' },
  'slide.fees': { en: 'Fee Management', pa: 'ਫੀਸ ਪ੍ਰਬੰਧਨ' },
  'slide.donations': { en: 'Offerings', pa: 'ਭੇਟਾ ਅਤੇ ਦਾਨ' },
  'slide.fleet': { en: 'Transport Management', pa: 'ਟ੍ਰਾਂਸਪੋਰਟ ਪ੍ਰਬੰਧਨ' },
  'slide.sarai': { en: 'Sarai', pa: 'ਸਰਾਏਂ' },
  'slide.dispatch': { en: 'DAK', pa: 'ਡਾਕ' },
  'slide.parties': { en: 'Vendors', pa: 'ਪਾਰਟੀਆਂ' },
  'slide.reports': { en: 'Reports', pa: 'ਆਡਿਟ ਰਿਪੋਰਟਾਂ' },
  'slide.user_management': { en: 'Users & Access', pa: 'ਯੂਜ਼ਰ ਪ੍ਰਬੰਧ' },
  'slide.settings': { en: 'Settings', pa: 'ਸੈਟਿੰਗਾਂ' },
  'slide.help': { en: 'Help Desk & User Manual', pa: 'ਸਹਾਇਤਾ ਡੈਸਕ ਅਤੇ ਨਿਯਮਾਵਲੀ' },
  'slide.feedback': { en: 'Feedback & Grievance', pa: 'ਫੀਡਬੈਕ ਅਤੇ ਸ਼ਿਕਾਇਤ' },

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
  'budget.report_title': { en: 'Official SGPC Budget Report', pa: ' ਬਜਟ ਰਿਪੋਰਟ' },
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
  languageMeta: SUPPORTED_LANGUAGES[0],
  availableLanguages: SUPPORTED_LANGUAGES,
  setLanguage: () => {},
  toggleLanguage: () => {},
  isPunjabi: false,
  isHindi: false,
  isRtl: false,
  t: (key: string, fallback?: string) => fallback || key,
  toGurmukhiDigits: (input: string | number) => String(input),
  toLocalizedDigits: (input: string | number) => String(input),
});

function applyDocumentLanguageAttrs(lang: AppLanguage) {
  if (typeof document === 'undefined') return;
  const meta = getLanguageMeta(lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = meta.dir;
  for (const item of SUPPORTED_LANGUAGES) {
    document.documentElement.classList.toggle(`lang-${item.code}`, item.code === lang);
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>('en');
  const translatorRef = useRef<PunjabiDomTranslator | null>(null);

  // Load preferred language on mount from localStorage
  useEffect(() => {
    try {
      const saved =
        localStorage.getItem('eduledger_language') || localStorage.getItem('sgpc_language');
      if (isSupportedLanguage(saved)) {
        setLanguageState(saved);
        applyDocumentLanguageAttrs(saved);
      }
    } catch (_) {}
  }, []);

  // Activate or restore global DOM translation whenever language changes
  useEffect(() => {
    if (!translatorRef.current) {
      translatorRef.current = new PunjabiDomTranslator();
    }
    applyDocumentLanguageAttrs(language);
    if (language !== 'en') {
      translatorRef.current.enable(language);
    } else {
      translatorRef.current.disable();
    }
    return () => {
      translatorRef.current?.disable();
    };
  }, [language]);

  const setLanguage = useCallback((lang: AppLanguage) => {
    const next: AppLanguage = isSupportedLanguage(lang) ? lang : 'en';
    setLanguageState(next);
    try {
      localStorage.setItem('eduledger_language', next);
      localStorage.setItem('sgpc_language', next);
      applyDocumentLanguageAttrs(next);
    } catch (_) {}
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguageState((prev) => {
      const idx = PRIMARY_LANGUAGE_CODES.indexOf(prev);
      const next: AppLanguage =
        idx === -1 ? 'en' : PRIMARY_LANGUAGE_CODES[(idx + 1) % PRIMARY_LANGUAGE_CODES.length];
      try {
        localStorage.setItem('eduledger_language', next);
        localStorage.setItem('sgpc_language', next);
        applyDocumentLanguageAttrs(next);
      } catch (_) {}
      return next;
    });
  }, []);

  const t = useCallback(
    (key: string, fallback?: string): string => {
      const item = DICTIONARY[key];
      if (item) {
        if (language === 'en') return item.en || fallback || key;
        if (language === 'pa') return item.pa || fallback || item.en || key;
        if (language === 'hi' && item.hi) return item.hi;
        return translateText(fallback || item.en || key, language);
      }
      const base = fallback || key;
      return language === 'en' ? base : translateText(base, language);
    },
    [language]
  );

  const toGurmukhiDigits = useCallback((input: string | number): string => {
    const str = String(input);
    return str.replace(/[0-9]/g, (digit) => GURMUKHI_DIGITS[Number(digit)] || digit);
  }, []);

  const toLocalizedDigits = useCallback(
    (input: string | number): string => toLocalizedDigitsForLanguage(input, language),
    [language]
  );

  const languageMeta = useMemo(() => getLanguageMeta(language), [language]);

  const value = useMemo(
    () => ({
      language,
      languageMeta,
      availableLanguages: SUPPORTED_LANGUAGES,
      setLanguage,
      toggleLanguage,
      isPunjabi: language === 'pa',
      isHindi: language === 'hi',
      isRtl: languageMeta.dir === 'rtl',
      t,
      toGurmukhiDigits,
      toLocalizedDigits,
    }),
    [language, languageMeta, setLanguage, toggleLanguage, t, toGurmukhiDigits, toLocalizedDigits]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
