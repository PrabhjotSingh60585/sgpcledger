
'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Filter, X } from 'lucide-react';
import StockLedgerTab from '@/app/dashboard/stock/stock-ledger-tab';
import StoreLedgerTab from '@/app/dashboard/store/store-ledger-tab';

export function AdminStockManagementClient() {
    const { setSelectedUserIdForAdmin, selectedUserIdForAdmin, safeNonAdminUsers } = useData();

    return (
        <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
                        Store and Stock
                    </h1>
                    <p className="text-muted-foreground">
                        View stock and store ledgers for all users.
                    </p>
                </div>
                <div className="mt-4 flex items-center gap-2 sm:mt-0">
                    <div className="flex items-center gap-2">
                        <Filter className="h-4 w-4 text-muted-foreground" />
                        <Select
                            value={selectedUserIdForAdmin || 'all-users'}
                            onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}
                        >
                            <SelectTrigger id="user-filter" className="w-[220px]">
                                <SelectValue placeholder="All Users" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all-users">All Users</SelectItem>
                                {safeNonAdminUsers.map(user => (
                                    <SelectItem key={user.uid} value={user.uid}>
                                        {user.displayName || user.email}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {selectedUserIdForAdmin && (
                            <Button variant="ghost" size="icon" onClick={() => setSelectedUserIdForAdmin(null)}>
                                <X className="h-4 w-4" />
                                <span className="sr-only">Clear filter</span>
                            </Button>
                        )}
                    </div>
                </div>
            </div>

            <Tabs defaultValue="stock-ledger" className="w-full">
                <TabsList>
                    <TabsTrigger value="stock-ledger">Stock Ledger</TabsTrigger>
                    <TabsTrigger value="store-ledger">Store Ledger</TabsTrigger>
                </TabsList>
                <TabsContent value="stock-ledger">
                    <StockLedgerTab />
                </TabsContent>
                <TabsContent value="store-ledger">
                    <StoreLedgerTab />
                </TabsContent>
            </Tabs>
        </div>
    );
}
