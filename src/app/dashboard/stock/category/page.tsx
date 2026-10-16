'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChevronLeft } from 'lucide-react';
import { CategoryItemsClient } from './category-items-client';
import { AddStockItemDialog } from '../add-stock-item-dialog';

export default function StockCategoryPage() {
    return (
        <React.Suspense fallback={
            <div className="flex h-[60svh] w-full items-center justify-center">
                <p className="text-muted-foreground font-black uppercase text-xs tracking-widest animate-pulse">Loading stock category...</p>
            </div>
        }>
            <StockCategoryContent />
        </React.Suspense>
    );
}

function StockCategoryContent() {
    const searchParams = useSearchParams();
    const categoryId = searchParams.get('categoryId') as string;
    const { stockCategories } = useData();

    const category = React.useMemo(() => {
        return stockCategories.find(c => c.id === categoryId);
    }, [stockCategories, categoryId]);

    if (!categoryId) {
        return (
            <div className="flex h-[60svh] w-full items-center justify-center">
                <div className="text-center space-y-4">
                    <p className="text-muted-foreground font-black uppercase text-xs tracking-widest">No Category Selected</p>
                    <Button asChild variant="outline" className="rounded-xl">
                        <Link href="/dashboard/stock">Return to Stock</Link>
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-8 text-slate-900">
            <div className="flex items-center gap-4">
                <Button variant="outline" size="icon" asChild>
                    <Link href="/dashboard/stock">
                        <ChevronLeft className="h-4 w-4" />
                    </Link>
                </Button>
                <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
                    {category ? `Stock: ${category.name}` : 'Stock Category'}
                </h1>
            </div>

            <Card>
                <CardHeader>
                    <div className="flex justify-between items-center">
                        <div>
                            <CardTitle>Items in this Category</CardTitle>
                            <CardDescription>View and manage stock items for {category?.name || 'this category'}.</CardDescription>
                        </div>
                        <AddStockItemDialog preselectedCategoryId={categoryId} />
                    </div>
                </CardHeader>
                <CardContent>
                    <CategoryItemsClient categoryId={categoryId} />
                </CardContent>
            </Card>
        </div>
    );
}
