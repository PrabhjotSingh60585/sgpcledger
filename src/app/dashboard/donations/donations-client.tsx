'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';

export function DonationsClient() {
  const { donations, golakCounts } = useData();

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-brand-900 dark:text-brand-100">Donations & Golak</h2>
          <p className="text-muted-foreground mt-1 text-sm sm:text-base">
            Manage daily offerings, Golak cash counting, and incoming donations.
          </p>
        </div>
      </div>

      <Tabs defaultValue="golak" className="space-y-4">
        <TabsList className="bg-brand-50/50 dark:bg-brand-900/20 p-1">
          <TabsTrigger value="golak" className="data-[state=active]:bg-white dark:data-[state=active]:bg-brand-900">Golak Counting</TabsTrigger>
          <TabsTrigger value="donations" className="data-[state=active]:bg-white dark:data-[state=active]:bg-brand-900">Direct Donations</TabsTrigger>
        </TabsList>

        <TabsContent value="golak" className="space-y-4">
          <Card className="border-brand-100/50 dark:border-brand-800/50 shadow-md">
            <CardHeader className="bg-gradient-to-r from-brand-50/50 to-transparent dark:from-brand-900/20">
              <CardTitle>Recent Golak Counts</CardTitle>
              <CardDescription>Daily cash offerings collected from Golaks.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-brand-50/30 dark:bg-brand-900/10">
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Golak Name</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Total Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {golakCounts?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">No records found.</TableCell>
                    </TableRow>
                  ) : (
                    golakCounts?.map((count) => (
                      <TableRow key={count.id}>
                        <TableCell>{format(new Date(count.date), 'dd MMM yyyy')}</TableCell>
                        <TableCell>{count.golakName}</TableCell>
                        <TableCell>{count.status}</TableCell>
                        <TableCell className="text-right font-medium">₹{count.totalAmount.toLocaleString()}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="donations" className="space-y-4">
          <Card className="border-brand-100/50 dark:border-brand-800/50 shadow-md">
            <CardHeader className="bg-gradient-to-r from-brand-50/50 to-transparent dark:from-brand-900/20">
              <CardTitle>Direct Donations</CardTitle>
              <CardDescription>Online, Cheque, and direct cash donations with 80G receipts.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-brand-50/30 dark:bg-brand-900/10">
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Donor</TableHead>
                    <TableHead>Fund</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {donations?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">No donations found.</TableCell>
                    </TableRow>
                  ) : (
                    donations?.map((don) => (
                      <TableRow key={don.id}>
                        <TableCell>{format(new Date(don.date), 'dd MMM yyyy')}</TableCell>
                        <TableCell>{don.donorName}</TableCell>
                        <TableCell>{don.fundType}</TableCell>
                        <TableCell>{don.paymentMode}</TableCell>
                        <TableCell className="text-right font-medium">₹{don.amount.toLocaleString()}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
