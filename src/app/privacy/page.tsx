import * as React from 'react';
import Link from 'next/link';
import '@/app/login/portal-gallery.css';
import { ShieldCheck, Lock, Mail, Building2, ArrowLeft } from 'lucide-react';

export const metadata = {
  title: 'Privacy Policy - SGPC Ledger ERP',
  description: 'Official privacy policy for SGPC Ledger institutional ERP and Google OAuth integration.',
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-amber-50/40 dark:from-[#061321] dark:via-[#0b2842] dark:to-[#061321] py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      <div className="sgpc-auth-orbital-stage" aria-hidden="true">
        <div className="sgpc-login-3d-ring" />
      </div>
      <div className="sgpc-auth-glass-card relative z-10 max-w-4xl mx-auto bg-white/95 dark:bg-[#0b2842]/80 rounded-3xl shadow-sm border border-[#d4a843]/25 p-8 sm:p-12 space-y-8">
        
        {/* Header */}
        <div className="border-b border-slate-200 dark:border-slate-800 pb-6 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-amber-500/10 rounded-2xl text-amber-600 dark:text-amber-400">
              <ShieldCheck className="h-8 w-8" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100">
                Privacy Policy
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                 Ledger ERP System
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

        {/* Notice of Effective Date */}
        <div className="text-xs text-slate-500 font-semibold">
          Effective Date: January 1, 2026 | Last Updated: November 2026
        </div>

        {/* Content Body */}
        <div className="space-y-6 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          
          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              1. Institutional Overview &amp; Purpose
            </h2>
            <p>
              The SGPC Ledger Enterprise Resource Planning (ERP) application is an institutional accounting, correspondence, and management platform developed specifically for internal administrative, academic, and financial operations across  institutions, schools, colleges, and regional offices.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              2. Google API &amp; OAuth 2.0 Data Usage
            </h2>
            <p>
              When an authorized institutional administrator or department head connects their institutional Google account, SGPC Ledger requests limited access strictly to perform institutional administrative functions:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-xs">
              <li>
                <strong>Gmail API (Send &amp; Readonly):</strong> To dispatch official institutional letters, circulars, fee reminders, and administrative memos, and to read incoming correspondence (DAK) directly inside the ERP without routing through third-party servers.
              </li>
              <li>
                <strong>Google Drive API (drive.file):</strong> To store export documents, ledger receipts, financial audits, and official correspondence attachments directly in the institution’s own Google Drive folder (<code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">SGPC Ledger</code>).
              </li>
              <li>
                <strong>Google Calendar API:</strong> To synchronize institutional religious observances, regional holidays, and academic calendars into employee rosters.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              3. Strict Non-Sharing &amp; Limited Use Disclosure
            </h2>
            <p>
              SGPC Ledger adheres to the <strong>Google API Services User Data Policy</strong>, including the Limited Use requirements:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-xs">
              <li>We do <strong>not</strong> sell, rent, or trade your Google user data to any external parties or advertisers.</li>
              <li>We do <strong>not</strong> use Google user data for serving advertisements.</li>
              <li>We do <strong>not</strong> use or transfer Google user data for developing, improving, or training generalized artificial intelligence (AI) and machine learning (ML) models.</li>
              <li>Human review of user data does not occur unless you explicitly request technical support or where required by law.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              4. Data Protection &amp; Security Standards
            </h2>
            <p>
              All Google OAuth refresh tokens and credentials stored in our database are encrypted at rest using AES-256 server-side encryption with HMAC authentication. Transmissions over the network are encrypted using modern Transport Layer Security (TLS/HTTPS).
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              5. Token Revocation &amp; Account Disconnection
            </h2>
            <p>
              Authorized personnel can disconnect their Google account at any time via the <em>Google Drive Hub</em> or <em>Gmail Integration</em> screen within the ERP dashboard. Upon disconnection, stored access tokens are immediately purged and revoked with Google servers.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              6. Contact Information
            </h2>
            <p>
              For questions regarding this privacy policy or institutional data governance:
            </p>
            <div className="p-4 bg-slate-100 dark:bg-slate-800/60 rounded-2xl text-xs space-y-1">
              <div><strong>Institution:</strong> </div>
              <div><strong>Official Domain:</strong> <a href="https://sgpcledger.org" className="text-primary hover:underline font-semibold">https://sgpcledger.org</a></div>
              <div><strong>Headquarters:</strong> Teja Singh Samundri Hall, Sri Amritsar, Punjab, India</div>
              <div><strong>Technical Contact:</strong> prabhjotsinghmusic@gmail.com</div>
            </div>
          </section>

        </div>
      </div>
    </div>
  );
}
