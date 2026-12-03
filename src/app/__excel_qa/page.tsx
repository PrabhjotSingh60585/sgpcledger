'use client';

import dynamic from 'next/dynamic';
import { utils } from 'xlsx';
import { dispatchDocumentCommand } from '@/lib/desktop-document-workspace';

const Editor = dynamic(() => import('@/components/system/excel-document-workspace').then((module) => module.ExcelDocumentWorkspace), { ssr: false });
const workbook = utils.book_new();
utils.book_append_sheet(workbook, utils.aoa_to_sheet([
  ['Basic', 'Allowances', 'Days', 'LWP', 'Deductions', 'Net'],
  [28000, 2000, 30, 2, 1500, { t: 'n', f: 'ROUND(A2+B2-((A2+B2)/C2)*D2-E2,2)', v: 26500 }],
  [1000, 100, 22, 0, 13, { t: 'n', f: 'ROUND(A3+B3-((A3+B3)/C3)*D3-E3,2)', v: 1087 }],
]), 'Salary');
utils.book_append_sheet(workbook, utils.aoa_to_sheet([
  ['Month', 'Net'],
  ['December', { t: 'n', f: 'Salary!$F$2', v: 26500 }],
]), 'Summary');
const payload = { title: 'Synthetic QA workbook', workbook };

export default function ExcelFixturePage() {
  const isBlocked =
    process.env.NODE_ENV === 'production' ||
    (typeof window !== 'undefined' && !['localhost', '127.0.0.1', '::1'].includes(window.location.hostname));

  if (isBlocked) {
    return (
      <main className="flex h-dvh items-center justify-center bg-slate-950 text-slate-300">
        404 — Development QA fixture unavailable in production.
      </main>
    );
  }

  return (
    <main className="flex h-dvh flex-col bg-slate-950 text-white">
      <div className="flex items-center gap-4 px-4 py-3">
        <p>Synthetic workbook fixture</p>
        <button type="button" onClick={() => dispatchDocumentCommand('recalculate')}>Recalculate fixture</button>
      </div>
      <Editor payload={payload} onSaveLocal={async () => {}} />
    </main>
  );
}
