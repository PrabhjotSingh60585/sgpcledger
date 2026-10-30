import { BRSClient } from '@/app/dashboard/brs/brs-client';
import { FileSpreadsheet, Landmark } from 'lucide-react';

export default function BankStatementImportPage() {
  return (
    <main className="mx-auto w-full max-w-7xl space-y-5 p-4 md:p-8 pb-16">
      <div className="rounded-3xl border border-slate-200 bg-white p-5 md:p-7 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Landmark className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900">Import Bank Statement</h1>
            <p className="mt-1 text-sm text-muted-foreground">Upload an official CSV/XLSX bank statement and import its transactions into an existing bank account for BRS reconciliation. Create and classify accounts separately in Bank Account Management.</p>
          </div>
        </div>
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
          <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0" />
          <p>Account details are extracted only when present in the uploaded file. Select an existing bank account before importing. A statement upload is reconciliation evidence only; it does not create bank accounts or independently verify student fee payments.</p>
        </div>
      </div>
      <BRSClient />
    </main>
  );
}
