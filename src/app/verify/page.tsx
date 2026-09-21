import { Metadata } from 'next';
import { Suspense } from 'react';
import VerifyClient from './verify-client';

export const metadata: Metadata = {
  title: 'Document Verification | SGPC Ledger',
  description: 'Verify the authenticity of a securely generated document.',
};

export default function VerifyPage() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 flex flex-col items-center justify-center p-4">
      <Suspense fallback={<div className="animate-pulse">Loading Verification Engine...</div>}>
        <VerifyClient />
      </Suspense>
    </div>
  );
}
