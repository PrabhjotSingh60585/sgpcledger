

'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AddPurchasePermissionDialog } from './add-purchase-permission-dialog';
import { getPermissionsColumns } from './permissions-columns';
import { PartiesTable } from '@/components/parties/parties-table';

export default function PurchasePermissionsTab({ hideAddButton = false }: { hideAddButton?: boolean }) {
  const { purchasePermissions, deletePurchasePermission, isLoading } = useData();

  const columns = React.useMemo(() => getPermissionsColumns({
    onDelete: deletePurchasePermission
  }), [deletePurchasePermission]);

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
          <div>
            <CardTitle>Purchase Permissions</CardTitle>
            <CardDescription>
              Manage purchase permissions for your grants. These are authorizations for specific purchases.
            </CardDescription>
          </div>
          {!hideAddButton && <AddPurchasePermissionDialog />}
        </div>
      </CardHeader>
      <CardContent>
        <PartiesTable columns={columns} data={purchasePermissions || []} isLoading={isLoading} noResultsMessage="No purchase permissions found." />
      </CardContent>
    </Card>
  );
}
