'use client';

import * as React from 'react';
import { InventoryClient } from './inventory-client';
import { AssetPortal } from '@/components/dashboard/admin-itg-control-centres';

export default function InventoryPage() {
  return <AssetPortal domain="inventory"><InventoryClient /></AssetPortal>;
}
