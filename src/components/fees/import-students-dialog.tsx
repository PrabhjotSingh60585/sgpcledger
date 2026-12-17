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
import { format, isValid, parseISO } from 'date-fns';

export function ImportStudentsDialog({
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
} = {}) {
  const { classFees, addStudentsBatch } = useData();
  const [internalOpen, setInternalOpen] = React.useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (nextOpen: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };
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
      // 1. Identity & Academia
      'Admission No*',
      'Student Name*',
      'Class Name*',
      'Section*',
      'Gender*',
      'Mobile Number*',
      'Date of Birth* (YYYY-MM-DD)',
      'Admission Date* (YYYY-MM-DD)',
      'Academic Year*',
      'Admission Category*',
      'Student Type* (New/Old)',
      'Stream',
      'Roll No',
      'Address*',
      'City*',
      'State*',
      'Pincode*',
      // 2. Guardians & Transport Logistics
      'Father Name*',
      'Father Phone',
      'Father Email',
      'Father Occupation',
      'Mother Name',
      'Mother Phone',
      'Mother Occupation',
      'Transport Route',
      'Private Van Mobile',
      'Vehicle No',
      'Pick Up Point',
      // 3. UDISE+, Medical, Bank & National Identity
      'Aadhar Number',
      'UDISE National Code',
      'Social Category',
      'Minority Group',
      'Blood Group',
      'Medical History',
      'Bank Name',
      'Account Number',
      'IFSC Code'
    ];

    const sampleData = [
      headers,
      [
        'BAKS2025001', 'Amrit Singh', '10th', 'A', 'Male', '9876543210', '2010-05-15', '2025-04-01', '2025-2026', 'Regular', 'New', 'Non-Medical', '10', 'Main Street, Near Gurdwara', 'Nabha', 'Punjab', '147201',
        'Jaswant Singh', '9876543211', 'parent@example.com', 'Agriculturist', 'Gurpreet Kaur', '9876543212', 'Teacher', 'Nabha Main Route', '9812345678', 'PB-11-AB-1234', 'Main Chowk',
        '123412341234', 'PEN20250001', 'General', 'Sikh', 'B+', 'None', 'HDFC Bank', '50100234567890', 'HDFC0000350'
      ]
    ];

    const ws = XLSX.utils.aoa_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "StudentAdmission");
    XLSX.writeFile(wb, "Student_Admission_Sample.xlsx");
    
    toast({
        title: "Template Downloaded",
        description: "Please fill the data as per the mandatory '*' columns."
    });
  };

  const handleImport = async () => {
    if (!file) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select a file.' });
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

        if (!Array.isArray(jsonData)) throw new Error('Invalid format.');

        const studentsToImport: any[] = [];
        
        jsonData.forEach(row => {
          const mappedRow: any = {};
          Object.keys(row).forEach(key => {
            const cleanKey = key.trim().toLowerCase().replace('*', '').replace(/\s+/g, '');
            mappedRow[cleanKey] = row[key];
          });

          const className = String(mappedRow.classname || '').trim();
          const targetClass = classFees.find(cf => cf.name.toLowerCase() === className.toLowerCase());

          const parseDate = (val: any) => {
            if (val instanceof Date) return val.toISOString();
            if (typeof val === 'string' && val.trim() !== '') return new Date(val).toISOString();
            return null;
          };

          if (mappedRow.studentname && mappedRow.admissionno && targetClass) {
            studentsToImport.push({
              admissionNo: String(mappedRow.admissionno),
              name: String(mappedRow.studentname),
              classId: targetClass.id,
              section: String(mappedRow.section || 'A'),
              gender: (mappedRow.gender || 'Male') as any,
              phoneNumber: String(mappedRow.mobilenumber),
              dateOfBirth: parseDate(mappedRow.dateofbirth) || new Date().toISOString(),
              admissionDate: parseDate(mappedRow.admissiondate) || new Date().toISOString(),
              academicYear: String(mappedRow.academicyear || '2025-2026'),
              admissionCategory: String(mappedRow.admissioncategory || 'Regular'),
              studentType: (mappedRow.studenttype || 'New') as any,
              fatherName: String(mappedRow.fathername || ''),
              address: String(mappedRow.address || ''),
              city: String(mappedRow.city || 'Nabha'),
              state: String(mappedRow.state || 'Punjab'),
              pincode: String(mappedRow.pincode || ''),
              stream: mappedRow.stream ? String(mappedRow.stream) : 'General',
              rollNo: mappedRow.rollno ? String(mappedRow.rollno) : '',
              fatherPhone: mappedRow.fatherphone ? String(mappedRow.fatherphone) : '',
              fatherEmail: mappedRow.fatheremail ? String(mappedRow.fatheremail) : '',
              fatherOccupation: mappedRow.fatheroccupation ? String(mappedRow.fatheroccupation) : '',
              motherName: mappedRow.mothername ? String(mappedRow.mothername) : '',
              motherPhone: mappedRow.motherphone ? String(mappedRow.motherphone) : '',
              motherOccupation: mappedRow.motheroccupation ? String(mappedRow.motheroccupation) : '',
              transportRoute: mappedRow.transportroute ? String(mappedRow.transportroute) : '',
              privateVanMobile: mappedRow.privatevanmobile ? String(mappedRow.privatevanmobile) : '',
              vehicleNo: mappedRow.vehicleno ? String(mappedRow.vehicleno) : '',
              pickUpPoint: mappedRow.pickuppoint ? String(mappedRow.pickuppoint) : '',
              aadharNumber: mappedRow.aadharnumber ? String(mappedRow.aadharnumber) : '',
              udiseStudentNationalCode: mappedRow.udisenationalcode || mappedRow.udisestudentnationalcode || '',
              udiseSocialCategory: mappedRow.socialcategory || mappedRow.udisesocialcategory || '',
              udiseMinorityGroup: mappedRow.minoritygroup || mappedRow.udiseminoritygroup || '',
              bloodGroup: mappedRow.bloodgroup || '',
              medicalHistory: mappedRow.medicalhistory || '',
              bankName: mappedRow.bankname || '',
              accountNumber: mappedRow.accountnumber ? String(mappedRow.accountnumber) : '',
              ifscCode: mappedRow.ifsccode ? String(mappedRow.ifsccode) : '',
              status: 'Active',
            });
          }
        });

        if (studentsToImport.length > 0) {
          await addStudentsBatch(studentsToImport);
          toast({ title: 'Import Success', description: `Added ${studentsToImport.length} students to registry.` });
          setOpen(false);
        } else {
          toast({ variant: 'destructive', title: 'Import Failed', description: 'No valid records found matching Class Names.' });
        }
      } catch (error: unknown) {
        toast({ variant: 'destructive', title: 'Import Failed', description: (error instanceof Error ? error.message : String(error)) });
      } finally {
        setIsImporting(false);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
        <DialogTrigger asChild>
          <Button variant="outline" className="rounded-xl font-bold border-orange-200 text-orange-700 hover:bg-orange-50">
            <Upload className="mr-2 h-4 w-4" /> Bulk Admission
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-lg rounded-[2rem] border-none shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-2xl font-black">Student Registry Import</DialogTitle>
          <DialogDescription className="font-medium">Upload your student directory from Excel. Mandatory columns like Admission No and Class Name must match exactly.</DialogDescription>
        </DialogHeader>
        
        <div className="space-y-6 py-4">
          <div className="p-4 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-between group">
            <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-white flex items-center justify-center text-orange-600 shadow-sm">
                    <FileDown className="h-5 w-5" />
                </div>
                <div>
                    <p className="text-sm font-bold text-orange-900">Download Template</p>
                    <p className="text-[10px] uppercase font-black text-orange-700/60">Includes mandatory fields</p>
                </div>
            </div>
            <Button variant="link" onClick={handleDownloadSample} className="font-black text-orange-600 p-0 h-auto">XLSX</Button>
          </div>

          <div className="grid w-full items-center gap-3">
            <Label htmlFor="excel-file-stu" className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Choose Excel File</Label>
            <Input id="excel-file-stu" type="file" accept=".xlsx, .xls" onChange={handleFileChange} className="h-12 rounded-2xl bg-muted/50 border-none font-bold pt-3" />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" onClick={handleImport} className="rounded-xl font-black px-8 shadow-lg bg-orange-500 hover:bg-orange-600 text-white" disabled={!file || isImporting}>
            {isImporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
            {isImporting ? 'Processing...' : 'Upload Registry'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
