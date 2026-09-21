'use client';

import * as React from 'react';
import { partyColumns } from '@/components/parties/columns';
import { PartiesTable } from '@/components/parties/parties-table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AddPartyDialog } from '@/components/parties/add-party-dialog';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { PlusCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function PartiesPage() {
    const { parties, deleteParty, currentUser, currentUserRole } = useData();
    const { toast } = useToast();
    const isAdmin = currentUserRole === 'admin';

    // The `parties` from useData is now correctly filtered for the user's scope.
    // We just need to filter out the types that shouldn't be displayed on this page.
    const userParties = React.useMemo(() => {
        if (!parties) return [];
        return parties.filter(p => p.type !== 'Budget Head' && p.type !== 'Grant');
    }, [parties]);

    const handleDeleteParty = async (partyId: string, userId: string) => {
        try {
            await deleteParty(partyId, userId);
            toast({
                title: 'Beneficiary Deleted',
                description: 'The beneficiary has been successfully deleted.',
            });
        } catch (error) {
             toast({
                variant: 'destructive',
                title: 'Error',
                description: 'Could not delete the beneficiary.',
            });
        }
    };
  
    const memoizedPartyColumns = React.useMemo(() => partyColumns(handleDeleteParty), [handleDeleteParty]);

    return (
        <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
                        Advance Beneficiaries
                    </h1>
                    <p className="text-muted-foreground">
                        Manage staff, vendors, and departments you give advances to.
                    </p>
                </div>
                 <div className="mt-4 flex items-center gap-2 sm:mt-0">
                    <AddPartyDialog 
                        trigger={<Button><PlusCircle className="mr-2 h-4 w-4" />Add Beneficiary</Button>}
                    />
                </div>
            </div>
            
            <Card>
                <CardHeader>
                    <CardTitle>Your Beneficiaries</CardTitle>
                    <CardDescription>
                        A list of all staff, vendors, and departments you work with.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <PartiesTable columns={memoizedPartyColumns} data={userParties || []} isLoading={!parties} />
                </CardContent>
            </Card>
        </div>
    );
}
