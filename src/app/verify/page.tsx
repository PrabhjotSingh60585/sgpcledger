import { Metadata } from 'next';
import { Suspense } from 'react';
import VerifyClient from './verify-client';
import '@/app/login/portal-gallery.css';

export const metadata: Metadata = {
  title: 'Document Verification | SGPC Ledger',
  description: 'Verify the authenticity of a securely generated document.',
};

export default function VerifyPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-amber-50/30 dark:from-[#061321] dark:via-[#0b2842] dark:to-[#061321] flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <div className="sgpc-auth-orbital-stage" aria-hidden="true">
        <div className="sgpc-login-3d-ring" />
        <div className="sgpc-login-3d-ring is-secondary" />
      </div>
      <div className="relative z-10 w-full flex flex-col items-center justify-center">
        <Suspense fallback={<div className="animate-pulse">Loading Verification Engine...</div>}>
          <VerifyClient />
        </Suspense>
      </div>
    </div>
  );
}
