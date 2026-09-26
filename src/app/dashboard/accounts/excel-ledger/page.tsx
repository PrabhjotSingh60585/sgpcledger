'use client';

import * as React from 'react';
import { InAppExcelLedger } from '@/components/accounts/in-app-excel-ledger';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ChevronLeft } from 'lucide-react';

export default function ExcelLedgerPage() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/dashboard/accounts">
          <Button variant="ghost" size="sm" className="h-8 gap-1 rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground">
            <ChevronLeft className="h-4 w-4" />
            <span>Back to Accounts Hub</span>
          </Button>
        </Link>
      </div>

      <InAppExcelLedger />
    </div>
  );
}
