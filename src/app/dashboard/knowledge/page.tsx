import * as React from 'react';
import { Metadata } from 'next';
import { KnowledgeClient } from './knowledge-client';

export const metadata: Metadata = {
  title: 'Knowledge Centre | SGPC Ledger',
  description: 'Versioned policy library with audience control and cited retrieval.',
};

export default function KnowledgePage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm font-bold text-slate-500">Loading knowledge centre...</div>}>
      <KnowledgeClient />
    </React.Suspense>
  );
}
