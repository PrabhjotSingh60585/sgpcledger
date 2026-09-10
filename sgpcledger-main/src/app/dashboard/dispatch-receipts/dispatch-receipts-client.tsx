'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DispatchClient } from '../dispatch/dispatch-client';
import { ReceiptClient } from '../receipt/receipt-client';

export function DispatchReceiptsClient() {
  const { currentUserProfile } = useData();
  
  const can = (perm: string) => !currentUserProfile?.assignedDuties || currentUserProfile?.assignedDuties[perm] !== false;
  const canManageDispatch = can('canManageDispatch');
  const canManageReceipt = can('canManageReceipt');

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Dispatch & Receipts</h1>
          <p className="text-muted-foreground">Manage all official incoming and outgoing correspondence.</p>
        </div>
      </div>

      <Tabs defaultValue={canManageDispatch ? "dispatch" : "receipt"} className="w-full">
        <TabsList className="grid w-full grid-cols-2 max-w-md">
          {canManageDispatch && <TabsTrigger value="dispatch">Outgoing (Dispatch)</TabsTrigger>}
          {canManageReceipt && <TabsTrigger value="receipt">Incoming (Receipt)</TabsTrigger>}
        </TabsList>

        {canManageDispatch && (
          <TabsContent value="dispatch" className="pt-4">
            <DispatchClient />
          </TabsContent>
        )}

        {canManageReceipt && (
          <TabsContent value="receipt" className="pt-4">
            <ReceiptClient />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
