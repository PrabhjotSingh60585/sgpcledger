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
import { Upload } from 'lucide-react';
import { writeBatch, doc, collection } from 'firebase/firestore';
import { firestore } from '@/firebase/firebase';


export function ImportPartiesDialog() {
  const { addParty, currentUser } = useData();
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
        description: 'Please select a JSON file to import.',
      });
      return;
    }
     if (!currentUser?.uid) {
      toast({
        variant: 'destructive',
        title: 'Not authenticated',
        description: 'You must be logged in to import parties.',
      });
      return;
    }

    setIsImporting(true);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result;
        if (typeof text !== 'string' || text.trim() === '') {
          throw new Error('File is empty or could not be read as text.');
        }
        const importedParties = JSON.parse(text);

        if (!Array.isArray(importedParties)) {
            throw new Error("Invalid JSON format. Expected an array of parties.");
        }

        let importedCount = 0;
        for (const partyData of importedParties) {
          // Basic validation
          if (partyData.name && partyData.type && ['Staff', 'Vendor', 'Department'].includes(partyData.type)) {
            addParty(partyData, currentUser.uid);
            importedCount++;
          }
        }

        toast({
          title: 'Import Successful',
          description: `Successfully imported ${importedCount} parties.`,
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
    reader.readAsText(file);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          Import
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Import Parties</DialogTitle>
          <DialogDescription>
            Upload a JSON file with an array of parties to import them.
            Each party object should have a &apos;name&apos; (string) and &apos;type&apos; (&apos;Staff&apos;, &apos;Vendor&apos;, or &apos;Department&apos;).
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid w-full max-w-sm items-center gap-1.5">
            <Label htmlFor="json-file">JSON File</Label>
            <Input id="json-file" type="file" accept=".json" onChange={handleFileChange} />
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
