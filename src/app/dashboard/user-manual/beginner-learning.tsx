'use client';

import * as React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

export type BeginnerLesson = {
  id: string;
  title: string;
  route: string;
  summary: string;
  steps: { title: string; desc: string }[];
};

const NEW_FEATURES: BeginnerLesson[] = [
  {
    id: 'tally-mapping-safety', title: 'Tally import and accounting mapping', route: '/dashboard/accounts',
    summary: 'Import Tally records, check ledger mappings, reconcile amounts, and verify that duplicates are not posted. Never overwrite historical accounting entries to fix a mismatch.',
    steps: [
      { title: 'Open Accounting Integration', desc: 'Find Tally Import in Accounting Integration and select the correct branch and financial year.' },
      { title: 'Review mapping', desc: 'Compare imported Tally ledger heads with the ERP chart of accounts before confirming mappings.' },
      { title: 'Reconcile first', desc: 'Inspect unmatched transactions, duplicate voucher references, and differences before using the data in reports.' },
    ],
  },
  {
    id: 'budget-one-time-permission', title: 'Approved budget replacement and one-time permission', route: '/dashboard/budgets',
    summary: 'Approved budgets are audit records. Request permission with a reason; an administrator verifies their own authenticator code and issues a separate code for one budget only.',
    steps: [
      { title: 'Request replacement', desc: 'Open the Sanction Register, select the approved budget and submit a detailed reason. The budget remains locked.' },
      { title: 'Administrator review', desc: 'The administrator reviews the request and approves or rejects it using their Google Authenticator code. Never ask for or share the administrator authenticator code.' },
      { title: 'Redeem permission', desc: 'The original requester enters the budget document ID and the issued permission code. It expires after six hours and is consumed once.' },
      { title: 'Upload corrected budget', desc: 'The original budget is retained as VOIDED. Import the corrected budget separately and verify accounting mappings before use.' },
    ],
  },
  {
    id: 'biometric-local-bridge', title: 'Biometric attendance: online and offline', route: '/dashboard/salary',
    summary: 'A cloud website cannot directly read the MySQL database on a school computer. The school must use a properly configured local bridge or an approved online API.',
    steps: [
      { title: 'Choose setup mode', desc: 'Use the online SQL/local bridge or server API when configured. Use offline file import when there is no live connection.' },
      { title: 'Match employees', desc: 'Check device employee IDs against staff profiles and verify punch date, time and shift.' },
      { title: 'Validate before payroll', desc: 'Review missing and duplicate punches, leaves, and payroll calculations before finalizing salaries.' },
    ],
  },
  {
    id: 'banking-and-reconciliation', title: 'Bank statements, BRS and transaction verification', route: '/dashboard/banking/reconciliation',
    summary: 'Reconcile imported bank transactions with institutional records. Investigate mismatches rather than marking unmatched entries as verified.',
    steps: [
      { title: 'Import statement', desc: 'Select the correct bank account and statement period.' },
      { title: 'Match transactions', desc: 'Check date, amount, transaction reference, and ledger posting for each match.' },
      { title: 'Review differences', desc: 'Investigate unpresented cheques, bank charges, and unmatched deposits before signing off.' },
    ],
  },
  {
    id: 'purchase-bill-inventory', title: 'Purchase order, bill and store receipt', route: '/dashboard/accounts',
    summary: 'Keep the purchase order, supporting bill, goods received record, approvals, and accounting transaction traceable.',
    steps: [
      { title: 'Create purchase request', desc: 'Check the applicable spending limit and required permissions before placing an order.' },
      { title: 'Attach supporting evidence', desc: 'Verify the vendor bill and store receipt against the actual delivered goods.' },
      { title: 'Check posting', desc: 'Review the linked ledger entry and payment status; avoid duplicate expense entries.' },
    ],
  },
];

export function BeginnerLearning({ chapters, isPunjabi }: { chapters: BeginnerLesson[]; isPunjabi: boolean }) {
  const lessons = [...NEW_FEATURES, ...chapters];
  const [index, setIndex] = React.useState(0);
  const [step, setStep] = React.useState(0);
  const [completed, setCompleted] = React.useState<string[]>([]);
  const [loaded, setLoaded] = React.useState(false);
  React.useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('sgpc-manual-learning-completed-v1') || '[]');
      if (Array.isArray(stored)) setCompleted(stored.filter((id): id is string => typeof id === 'string'));
    } catch { /* damaged local progress: start fresh */ }
    setLoaded(true);
  }, []);
  const safeIndex = Math.min(index, Math.max(0, lessons.length - 1));
  const lesson = lessons[safeIndex];
  if (!lesson) return null;
  const steps = lesson.steps.length ? lesson.steps : [{ title: 'Explore this module', desc: lesson.summary }];
  const currentStep = steps[Math.min(step, steps.length - 1)] || steps[0];
  const done = completed.includes(lesson.id);
  const finish = () => {
    const next = Array.from(new Set([...completed, lesson.id]));
    setCompleted(next);
    try { localStorage.setItem('sgpc-manual-learning-completed-v1', JSON.stringify(next)); } catch { /* browser storage may be disabled */ }
    if (safeIndex < lessons.length - 1) { setIndex(safeIndex + 1); setStep(0); }
  };
  return (
    <Card className="border-indigo-200 dark:border-indigo-900">
      <CardHeader>
        <CardTitle>{isPunjabi ? 'ਨਵੇਂ ਯੂਜ਼ਰ ਲਈ ਕਦਮ-ਦਰ-ਕਦਮ ਸਿਖਲਾਈ' : 'New User Learning Centre'}</CardTitle>
        <p className="text-sm text-muted-foreground">Practice safely by reading each step before opening the real module. This guide never modifies financial data.</p>
        <Progress value={loaded ? completed.filter(id => lessons.some(l => l.id === id)).length / lessons.length * 100 : 0} />
        <p className="text-xs text-muted-foreground">{completed.filter(id => lessons.some(l => l.id === id)).length} / {lessons.length} lessons completed on this device</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {lessons.map((item, i) => (
            <Button key={item.id} size="sm" variant={index === i ? 'default' : 'outline'} onClick={() => { setIndex(i); setStep(0); }}>
              {completed.includes(item.id) ? '✓ ' : ''}{i + 1}. {item.title}
            </Button>
          ))}
        </div>
        <div className="rounded-xl border p-4 space-y-3">
          <p className="font-bold">{lesson.title} {done ? '✓' : ''}</p>
          <p className="text-sm text-muted-foreground">{lesson.summary}</p>
          <p className="text-xs font-semibold">Step {Math.min(step + 1, steps.length)} of {steps.length}</p>
          <h3 className="font-semibold">{currentStep.title}</h3>
          <p className="text-sm">{currentStep.desc}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={step === 0} onClick={() => setStep(step - 1)}>Previous step</Button>
            {step < steps.length - 1 ? <Button onClick={() => setStep(step + 1)}>Next step</Button> : <Button onClick={finish}>{done ? 'Next lesson' : 'Mark lesson complete'}</Button>}
            <Button asChild variant="outline"><Link href={lesson.route}>Open module</Link></Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Learning progress is saved only in this browser. Completion is self-reported, not an official training certification. Feature availability depends on your portal permissions and deployment.</p>
      </CardContent>
    </Card>
  );
}
