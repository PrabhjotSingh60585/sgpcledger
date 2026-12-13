import * as React from 'react';
import { Metadata } from 'next';
import { VoiceClient } from './voice-client';

export const metadata: Metadata = {
  title: 'Voice Commands | SGPC Ledger',
  description: 'Open a screen by voice in Punjabi, Hindi or English. Read only.',
};

export default function VoicePage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm font-bold text-slate-500">Loading voice commands...</div>}>
      <VoiceClient />
    </React.Suspense>
  );
}
