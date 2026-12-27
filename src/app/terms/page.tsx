import * as React from 'react';
import Link from 'next/link';
import '@/app/login/portal-gallery.css';
import { FileText, ArrowLeft, CheckCircle2 } from 'lucide-react';

export const metadata = {
  title: 'Terms of Service - SGPC Ledger ERP',
  description: 'Official terms of service for SGPC Ledger institutional ERP.',
};

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-sky-50/40 dark:from-[#061321] dark:via-[#0b2842] dark:to-[#061321] py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      <div className="sgpc-auth-orbital-stage" aria-hidden="true">
        <div className="sgpc-login-3d-ring" />
      </div>
      <div className="sgpc-auth-glass-card relative z-10 max-w-4xl mx-auto bg-white/95 dark:bg-[#0b2842]/80 rounded-3xl shadow-sm border border-[#d4a843]/25 p-8 sm:p-12 space-y-8">
        
        {/* Header */}
        <div className="border-b border-slate-200 dark:border-slate-800 pb-6 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-sky-500/10 rounded-2xl text-sky-600 dark:text-sky-400">
              <FileText className="h-8 w-8" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100">
                Terms of Service
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                SGPC Ledger Enterprise Resource Planning (ERP) System
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
          </Link>
        </div>

        {/* Content Body */}
        <div className="space-y-6 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          
          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              1. Acceptance of Terms
            </h2>
            <p>
              By accessing or using the SGPC Ledger ERP application, you agree to comply with and be bound by these Terms of Service. This application is designated exclusively for institutional administration, finance, correspondence, and staff duties within SGPC institutions.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              2. Authorized User Responsibilities
            </h2>
            <p>
              Users are granted access based on their assigned role (Super Admin, Branch Manager, Accountant, HR Officer, or Staff Member). You are responsible for maintaining the confidentiality of your credentials and for all actions carried out under your account.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              3. Connected Services (Google Workspace, Gmail &amp; Google Drive)
            </h2>
            <p>
              Integration with Google services is provided to facilitate official communication and cloud storage in accordance with institutional policy. By connecting an account, you confirm authorization to dispatch official correspondence and store organizational records.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              4. Data Ownership &amp; Audit Logs
            </h2>
            <p>
              All financial journals, daybook vouchers, correspondence registers, employee records, and audit trails remain the sole institutional property of .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              5. Governing Administration
            </h2>
            <p>
              These terms are administered under the institutional guidelines of the , Sri Amritsar.
            </p>
          </section>

        </div>
      </div>
    </div>
  );
}
