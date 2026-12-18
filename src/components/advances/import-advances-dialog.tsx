
'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import * as XLSX from 'xlsx';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { CalendarIcon, Upload } from 'lucide-react';
import { format } from 'date-fns';
import type { UserProfile } from '@/lib/types';

interface ImportAdvancesDialogProps {
  onImport: () => void;
  allUsers?: UserProfile[]; // For admin-facing import
}

export function ImportAdvancesDialog({ onImport, allUsers }: ImportAdvancesDialogProps) {
  const { addAdvance, currentUser, currentUserRole } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  const [file, setFile] = React.useState<File | null>(null);
  const [isImporting, setIsImporting] = React.useState(false);
  const [date, setDate] = React.useState<Date | undefined>(new Date());
  
  const isAdminImport = currentUserRole === 'admin' && !!allUsers;

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      setFile(event.target.files[0]);
    }
  };

  const handleImport = async () => {
    if (!file || !date) {
      toast({
        variant: 'destructive',
        title: 'Missing Information',
        description: 'Please select a date and an Excel file.',
      });
      return;
    }
    if (!currentUser) {
        toast({ variant: 'destructive', title: 'Error', description: 'You must be logged in.' });
        return;
    }

    setIsImporting(true);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        if (!data) throw new Error('File could not be read');
        
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const importedData: any[] = XLSX.utils.sheet_to_json(worksheet);

        if (!Array.isArray(importedData)) {
          throw new Error('Invalid Excel format. Expected an array of records.');
        }
        
        let importedCount = 0;

        if (isAdminImport) {
            // Admin is importing for multiple users (e.g., opening balances, budgets)
            importedData.forEach(row => {
                const { userId, amount, budget } = row;
                const targetUser = allUsers?.find(u => u.uid === userId || u.email === userId);
                if (targetUser && amount && budget) {
                    addAdvance({
                        partyId: 'admin',
                        date: date.toISOString(),
                        amount: parseFloat(amount),
                        budget: budget,
                        userId: targetUser.uid,
                        description: row.description || 'Imported Advance',
                        requestId: row.requestId || '',
                    });
                    importedCount++;
                }
            });
        } else {
            // User importing budgets for themselves
            importedData.forEach(row => {
                const { amount, budget } = row;
                if (amount && budget) {
                    addAdvance({
                        partyId: 'admin', // self-budget
                        date: date.toISOString(),
                        amount: parseFloat(amount),
                        budget: budget,
                        userId: currentUser.uid,
                        description: row.description || 'Imported Advance',
                        requestId: row.requestId || '',
                    });
                    importedCount++;
                }
            });
        }
        
        onImport();

        toast({
          title: 'Import Successful',
          description: `Successfully imported ${importedCount} records.`,
        });
        setOpen(false);
        setFile(null);
        setDate(new Date());
      } catch (error: unknown) {
        toast({
          variant: 'destructive',
          title: 'Import Failed',
          description: (error instanceof Error ? error.message : String(error)) || 'An error occurred while parsing the file.',
        });
      } finally {
        setIsImporting(false);
      }
    };
    reader.readAsArrayBuffer(file);
  };
  
  const dialogTitle = isAdminImport ? "Import User Budgets/Balances" : "Import My Budgets";
  const dialogDescription = isAdminImport 
    ? "Upload an Excel file with columns: 'userId', 'amount', 'budget'. This will create approved advances for each user."
    : "Upload an Excel file with columns: 'amount' and 'budget'. This will create approved advances (budgets) for you.";


  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Upload className="mr-2 h-4 w-4" />
          Import Budgets
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription>{dialogDescription}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="grid w-full items-center gap-1.5">
              <Label>Date for Advances</Label>
              <Popover>
                <PopoverTrigger asChild>
                    <Button
                      variant={'outline'}
                      className={cn(
                        'w-full justify-start text-left font-normal',
                        !date && 'text-muted-foreground'
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {date ? format(date, 'PPP') : <span>Pick a date</span>}
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={date}
                    onSelect={setDate}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          <div className="grid w-full max-w-sm items-center gap-1.5">
            <Label htmlFor="excel-file">Excel File (.xlsx)</Label>
            <Input id="excel-file" type="file" accept=".xlsx, .xls" onChange={handleFileChange} />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" onClick={handleImport} disabled={!file || !date || isImporting}>
            {isImporting ? 'Importing...' : 'Import'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

    