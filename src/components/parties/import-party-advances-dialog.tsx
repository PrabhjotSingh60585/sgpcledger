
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
import type { Party } from '@/lib/types';
import { Upload } from 'lucide-react';

interface ImportPartyAdvancesDialogProps {
    party: Party;
}

export function ImportPartyAdvancesDialog({ party }: ImportPartyAdvancesDialogProps) {
  const { addAdvance, currentUser } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  const [file, setFile] = React.useState<File | null>(null);
  const [isImporting, setIsImporting] = React.useState(false);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      setFile(event.target.files[0]);
    }
  };

  const handleImport = async () => {
    if (!file) {
      toast({
        variant: 'destructive',
        title: 'No file selected',
        description: 'Please select an Excel file to import.',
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
        if (!data) {
          throw new Error('File could not be read');
        }
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const importedAdvances: any[] = XLSX.utils.sheet_to_json(worksheet);

        if (!Array.isArray(importedAdvances)) {
          throw new Error('Invalid Excel format. Expected an array of advances.');
        }

        let importedCount = 0;
        const currentDate = new Date().toISOString();

        for (const advanceData of importedAdvances) {
          if (advanceData.amount && advanceData.budget) {
            addAdvance({
                partyId: party.id,
                date: currentDate,
                amount: advanceData.amount,
                budget: advanceData.budget,
                userId: currentUser.uid,
                description: advanceData.description || 'Imported from Excel',
                requestId: advanceData.requestId || '',
            });
            importedCount++;
          }
        }

        toast({
          title: 'Import Successful',
          description: `Successfully imported ${importedCount} advances for ${party.name}.`,
        });
        setOpen(false);
        setFile(null);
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Upload className="mr-2 h-4 w-4" />
          Import Advances
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Import Advances for {party.name}</DialogTitle>
          <DialogDescription>
            Upload an Excel file (.xlsx) with columns: &apos;budget&apos; and &apos;amount&apos;. All advances will be dated today and approved automatically.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid w-full max-w-sm items-center gap-1.5">
            <Label htmlFor={`excel-file-${party.id}`}>Excel File</Label>
            <Input id={`excel-file-${party.id}`} type="file" accept=".xlsx, .xls" onChange={handleFileChange} />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" onClick={handleImport} disabled={!file || isImporting}>
            {isImporting ? 'Importing...' : 'Import'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
