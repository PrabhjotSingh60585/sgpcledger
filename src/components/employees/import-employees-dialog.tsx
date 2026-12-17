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
import { Upload, FileDown, Loader2 } from 'lucide-react';
import { writeBatch, doc, collection } from 'firebase/firestore';
import { firestore } from '@/firebase/firebase';
import { isValid, parseISO, format } from 'date-fns';
import { extractBranchPrefix, getNextSignupCodeForBranch } from '@/lib/staff-signup-codes';

export function ImportEmployeesDialog() {
  const { currentUser, currentBranchId: branchRootId, branches, employees } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  const [file, setFile] = React.useState<File | null>(null);
  const [isImporting, setIsImporting] = React.useState(false);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      setFile(event.target.files[0]);
    }
  };

  const handleDownloadSample = () => {
    const headers = [
      'Sr. No.',
      'Title*',
      'Identity Name*',
      'Designation*',
      'Group ID',
      'Structure ID',
      'Appointment Date* (YYYY-MM-DD)',
      'Date of Birth (YYYY-MM-DD)',
      'End Date (YYYY-MM-DD)',
      'Calculation Source*',
      'Amount*',
      'Pay Scale Name',
      'Grade',
      'Contract Type*',
      'Status*',
      'Mobile Number',
      'Private Van Mobile (VSM)',
      'Account Number',
      'IFSC Code',
      'Biometric ID',
      'Shift Timing',
      'Van Fleet (Comma Separated)'
    ];

    const sampleData = [
      headers,
      [
        '1', 'Mr.', 'John Doe', 'P.R.T.', '', '', '2024-01-01', '1990-05-15', '', 'Basic Salary', '25000', 'PB-2 (9300-34800 + GP 4200)', 'Grade B', 'Regular', 'Active', '9876543210', '', '1234567890', 'SBIN0001234', '101', '9:00 AM - 4:00 PM', ''
      ],
      [
        '2', 'Mr.', 'Contractor Entry', 'CONTRACTOR', '', '', '2024-02-15', '', '2024-05-15', 'Monthly Rent', '150000', '', '', 'Contract', 'Active', '', '9876543212', '', '', '', '9:00 AM - 3:30 PM', 'PB11-1, PB11-2, PB11-3'
      ]
    ];

    const ws = XLSX.utils.aoa_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Employees");
    XLSX.writeFile(wb, "Employee_Import_Sample.xlsx");
    
    toast({
        title: "Sample Downloaded",
        description: "Please fill the data as per the mandatory '*' columns."
    });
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
    if (!currentUser?.uid || !firestore || !branchRootId) {
      toast({
        variant: 'destructive',
        title: 'Context Error',
        description: 'You must be logged in and within a branch context to import employees.',
      });
      return;
    }

    setIsImporting(true);
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = e.target?.result;
        if (!data) throw new Error('File could not be read');
        
        const workbook = XLSX.read(data, { type: 'array', cellDates: true });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData: any[] = XLSX.utils.sheet_to_json(worksheet);

        if (!Array.isArray(jsonData)) {
          throw new Error('Invalid Excel format. Expected an array of records.');
        }
        
        const batch = writeBatch(firestore);
        let importedCount = 0;
        const branchObj = branches?.find(b => b.id === branchRootId || b.branchId === branchRootId);
        const branchPrefix = extractBranchPrefix(branchRootId, branchObj);
        const usedCodes = new Set<string>();

        jsonData.forEach(row => {
          const mappedRow: any = {};
          Object.keys(row).forEach(key => {
            const cleanKey = key.trim().toLowerCase().replace('*', '').replace(/\s+/g, '');
            mappedRow[cleanKey] = row[key];
          });

          const name = mappedRow.identityname || mappedRow.employeename || mappedRow.name;
          const designation = mappedRow.designation;
          const amount = Number(mappedRow.amount || mappedRow.basicsalary || 0);
          const contractType = mappedRow.contracttype || 'Regular';
          const status = mappedRow.status || 'Active';
          const title = mappedRow.title || 'Mr.';
          const calcSource = mappedRow.calculationsource || 'Basic Salary';

          if (name && designation && amount > 0) {
            const docRef = doc(collection(firestore, 'employees'));
            
            const parseDate = (val: any) => {
                if (val instanceof Date) return val.toISOString();
                if (typeof val === 'string' && val.trim() !== '') return new Date(val).toISOString();
                return null;
            };

            const rowSignupCode = mappedRow.signupcode ? String(mappedRow.signupcode).trim().toUpperCase() : '';
            const finalSignupCode = rowSignupCode || getNextSignupCodeForBranch(branchPrefix, employees || [], usedCodes);
            usedCodes.add(finalSignupCode.toUpperCase());

            batch.set(docRef, {
              id: docRef.id,
              srNo: mappedRow.srno ? Number(mappedRow.srno) : undefined,
              title: title,
              name: String(name),
              groupId: mappedRow.groupid ? String(mappedRow.groupid) : undefined,
              designation: String(designation),
              salaryStructureId: mappedRow.structureid ? String(mappedRow.structureid) : undefined,
              appointmentDate: parseDate(mappedRow.appointmentdate) || new Date().toISOString(),
              dateOfBirth: parseDate(mappedRow.dateofbirth),
              endOfContractDate: parseDate(mappedRow.enddate) || parseDate(mappedRow.endofcontractdate),
              calculationSource: calcSource,
              amount: amount,
              payScaleName: mappedRow.payscalename || mappedRow.payscale || undefined,
              grade: mappedRow.grade || mappedRow.paygrade || undefined,
              contractType: contractType,
              status: status,
              createdBy: currentUser.uid,
              branchId: branchRootId,
              phoneNumber: mappedRow.mobilenumber ? String(mappedRow.mobilenumber) : '',
              privateVanMobile: mappedRow.privatevanmobile || mappedRow.vsm ? String(mappedRow.privatevanmobile || mappedRow.vsm) : '',
              accountNumber: mappedRow.accountnumber ? String(mappedRow.accountnumber) : '',
              ifscCode: mappedRow.ifsccode ? String(mappedRow.ifsccode) : '',
              biometricId: mappedRow.biometricid ? String(mappedRow.biometricid) : undefined,
              timing: mappedRow.shifttiming || mappedRow.timing || undefined,
              vanNumbers: mappedRow.vanfleetcommaseparated || mappedRow.vannumbers || undefined,
              employeeId: mappedRow.employeeid || finalSignupCode,
              signupCode: finalSignupCode,
              signupStatus: 'Not Registered',
            });
            importedCount++;
          }
        });

        if (importedCount > 0) {
            await batch.commit();
            toast({
              title: 'Import Successful',
              description: `Successfully imported ${importedCount} staff records.`,
            });
            setOpen(false);
            setFile(null);
        } else {
            toast({
                variant: 'destructive',
                title: 'Import Failed',
                description: 'No valid records found. Ensure "Identity Name", "Designation", and "Amount" are filled.',
            });
        }
      } catch (error: unknown) {
        console.error("Import error:", error);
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
        <Button variant="outline" className="rounded-xl font-bold h-12">
          <Upload className="mr-2 h-4 w-4" />
          Bulk Import
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg rounded-[2.5rem] border-none shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-2xl font-black">Bulk Staff Import</DialogTitle>
          <DialogDescription className="font-medium">
            Upload your staff directory from Excel. The &quot;Identity Name&quot; field handles both staff and van identifiers.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-6 py-4">
          <div className="p-4 rounded-2xl bg-primary/5 border border-primary/10 flex items-center justify-between group hover:bg-primary/10 transition-colors">
            <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-white flex items-center justify-center text-primary shadow-sm">
                    <FileDown className="h-5 w-5" />
                </div>
                <div>
                    <p className="text-sm font-bold">Standard Format</p>
                    <p className="text-[10px] uppercase font-black text-muted-foreground">Download excel template</p>
                </div>
            </div>
            <Button variant="link" onClick={handleDownloadSample} className="font-black text-primary p-0 h-auto">DOWNLOAD</Button>
          </div>

          <div className="grid w-full items-center gap-3">
            <Label htmlFor="excel-file" className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Choose Excel File (.xlsx)</Label>
            <Input id="excel-file" type="file" accept=".xlsx, .xls" onChange={handleFileChange} className="h-12 rounded-2xl bg-muted/50 border-none font-bold pt-3" />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" onClick={handleImport} className="rounded-xl font-black px-8 shadow-lg bg-primary text-white" disabled={!file || isImporting}>
            {isImporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
            {isImporting ? 'Processing...' : 'Upload & Sync'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

