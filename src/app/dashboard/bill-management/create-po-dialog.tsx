
'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { formatSecurityKey } from '@/lib/purchase-security-key';
import { PurchaseOrder } from '@/lib/types';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { sendPOIndentCreatedNotificationAction } from '@/app/actions';
import { Checkbox } from '@/components/ui/checkbox';
import { uploadPurchaseDocument } from '@/lib/purchase-document-storage';
import { PlusCircle, Trash2, Upload, Camera, X, Search, Check, Edit3, CheckCircle2, Copy, KeyRound, Loader2, ShieldAlert, ShieldCheck, Mail, FileText, ExternalLink } from 'lucide-react';
import { getVerifiedStudentCount, getBranchPurchaseLimit, validatePurchaseAmount } from '@/lib/purchase-limit-service';
import { VerifiedPermissionSelectorDialog, VerifiedPermissionLetter } from '@/components/bill-management/verified-permission-selector-dialog';
import { ComposeEmailDialog } from '@/components/communication/compose-email-dialog';
import { SGPC_BUDGET_HEADS } from '@/lib/sgpc-budget-heads';
import { AssetRepairChallan, linkRepairChallanToPurchaseOrder } from '@/lib/asset-repair-challan';

const poItemSchema = z.object({
  id: z.string(),
  name: z.string().min(1, 'Item name is required.'),
  quantity: z.coerce.number().min(1, 'Quantity must be at least 1.'),
  weight: z.string().optional(),
  length: z.string().optional(),
  estimatedAmount: z.coerce.number().min(0, 'Estimated amount cannot be negative.'),
});

const poDocumentSchema = z.object({
  id: z.string(),
  url: z.string(),
  fileName: z.string(),
  type: z.literal('Requisition Order'),
  stage: z.literal('po'),
  uploadedAt: z.string(),
  uploadedBy: z.string(),
  fileType: z.string().optional(),
});

const poFormSchema = z.object({
  budgetHeadId: z.string().min(1, 'Please select or enter a budget head.'),
  purpose: z.string().min(1, 'Purpose is required.'),
  items: z.array(poItemSchema).min(1, 'At least one item is required.'),
  documents: z.array(poDocumentSchema).min(1, 'Upload the completed purchase order form.'),
});

type POFormValues = z.infer<typeof poFormSchema>;
type RequisitionOcrResult = {
  orderNumber?: string;
  orderDate?: string;
  applicantName?: string;
  purpose?: string;
  budgetHead?: string;
  items: Array<{
    namePunjabi?: string;
    nameEnglish?: string;
    quantity?: number | null;
    unit?: string;
    specifications?: string;
    estimatedAmount?: number | null;
  }>;
  totalAmount?: number | null;
};

export function CreatePurchaseOrderDialog({ 
  trigger, 
  preselectedBudgetHeadId,
  preselectedBudgetName,
  repairChallan,
}: { 
  trigger?: React.ReactNode;
  preselectedBudgetHeadId?: string;
  preselectedBudgetName?: string;
  /** Outward repair challan raised in Fixed Assets; pre-fills this order and links it back. */
  repairChallan?: AssetRepairChallan | null;
}) {
  const { addPurchaseOrder, currentUser, currentBranchId, parties, fiscalBudgets, students = [] } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [popoverOpen, setPopoverOpen] = React.useState(false);
  const [isManualBudget, setIsManualBudget] = React.useState(false);

  // Student-Strength Capped Purchase Limit State
  const [permissionSelectorOpen, setPermissionSelectorOpen] = React.useState(false);
  const [draftRequestModalOpen, setDraftRequestModalOpen] = React.useState(false);
  const [linkedPermissionLetter, setLinkedPermissionLetter] = React.useState<VerifiedPermissionLetter | null>(null);

  // Calculate verified students and tier limit
  const verifiedStudentsCount = React.useMemo(() => {
    return getVerifiedStudentCount(students, currentBranchId || undefined);
  }, [students, currentBranchId]);

  const purchaseLimitStatus = React.useMemo(() => {
    return getBranchPurchaseLimit(verifiedStudentsCount);
  }, [verifiedStudentsCount]);

  
  // A repair challan raised in Fixed Assets opens this dialog pre-filled with the
  // asset (and the store item issued with it) so the repair order is one step.
  React.useEffect(() => {
    if (!repairChallan) return;
    setOpen(true);
    const repairItems = [
      {
        id: uuidv4(),
        name: `${repairChallan.repairType} — ${repairChallan.assetName} (${repairChallan.assetTag})`,
        quantity: 1,
        weight: '',
        length: '',
        estimatedAmount: Number(repairChallan.estimatedCost) || 0,
      },
    ];
    if (repairChallan.storeItemName) {
      repairItems.push({
        id: uuidv4(),
        name: repairChallan.storeItemName,
        quantity: Number(repairChallan.quantity) || 1,
        weight: '',
        length: '',
        estimatedAmount: 0,
      });
    }
    form.setValue('purpose', `Repair of fixed asset ${repairChallan.assetTag} — outward challan ${repairChallan.outwardChallanNumber}${repairChallan.vendorName ? ` (${repairChallan.vendorName})` : ''}`);
    form.setValue('items', repairItems);
  }, [repairChallan?.id]);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [isReadingDocument, setIsReadingDocument] = React.useState(false);
  const [detectedSignatures, setDetectedSignatures] = React.useState<{ applicantSigned?: boolean; principalSigned?: boolean; notes?: string } | null>(null);
  const [requisitionOcrResult, setRequisitionOcrResult] = React.useState<RequisitionOcrResult | null>(null);
  const [requisitionOcrConfirmed, setRequisitionOcrConfirmed] = React.useState(false);
  const [createdKeyInfo, setCreatedKeyInfo] = React.useState<{ key: string; poId: string } | null>(null);

  const budgetHeadsAndGrants = React.useMemo(() => {
    const list: Array<{ id: string; name: string; category?: string }> = [];
    const seenNames = new Set<string>();

    if (parties) {
      parties
        .filter(p => {
          const type = String(p.type || '').trim().toLowerCase();
          const isVendor = type === 'vendor' || type === 'supplier';
          const isBudgetSource = type === 'budget head' || type === 'grant' || p.nature === 'Expense';
          return isBudgetSource && !isVendor && p.isActive !== false;
        })
        .forEach(p => {
          const key = p.name.toLowerCase().trim();
          if (!seenNames.has(key)) {
            seenNames.add(key);
            list.push({ id: p.id, name: p.name, category: p.type || 'Party' });
          }
        });
    }

    if (fiscalBudgets) {
      fiscalBudgets.forEach(b => {
        const bName = b.budgetHeadName || (b as any).budgetHead || (b as any).name;
        if (bName) {
          const key = bName.toLowerCase().trim();
          if (!seenNames.has(key)) {
            seenNames.add(key);
            list.push({ id: bName, name: bName, category: 'Fiscal Budget' });
          }
        }
      });
    }

    // Always include institutional standard SGPC Budget Heads as reliable default options
    SGPC_BUDGET_HEADS.forEach(head => {
      const key = head.name.toLowerCase().trim();
      if (!seenNames.has(key)) {
        seenNames.add(key);
        list.push({ id: head.name, name: head.name, category: `SGPC Ledger (${head.code})` });
      }
    });

    return list;
  }, [parties, fiscalBudgets]);

  const filteredBudgets = React.useMemo(() => {
    if (!search || !search.trim()) return budgetHeadsAndGrants;
    const q = search.toLowerCase().trim();
    return budgetHeadsAndGrants.filter(b => 
        b.name.toLowerCase().includes(q)
    );
  }, [budgetHeadsAndGrants, search]);

  const form = useForm<POFormValues>({
    resolver: zodResolver(poFormSchema),
    defaultValues: {
      budgetHeadId: preselectedBudgetHeadId || '',
      purpose: '',
      items: [{ id: uuidv4(), name: '', quantity: 1, weight: '', length: '', estimatedAmount: 0 }],
      documents: [],
    },
  });

  const selectedBudgetName = React.useMemo(() => {
    const val = form.watch('budgetHeadId');
    if (!val) return '';
    const found = budgetHeadsAndGrants.find(h => h.id === val);
    if (found) return found.name;
    if (preselectedBudgetName && (val === preselectedBudgetHeadId || val === preselectedBudgetName)) return preselectedBudgetName;
    return val;
  }, [form.watch('budgetHeadId'), budgetHeadsAndGrants, preselectedBudgetName, preselectedBudgetHeadId]);

  // Keep form in sync when dialog opens with a preselected budget
  React.useEffect(() => {
    if (open) {
      if (preselectedBudgetHeadId) {
        form.setValue('budgetHeadId', preselectedBudgetHeadId);
      }
    } else {
      setIsManualBudget(false);
    }
  }, [open, preselectedBudgetHeadId, form]);

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'items',
  });
  
  const { fields: docFields, remove: removeDoc } = useFieldArray({
    control: form.control,
    name: 'documents',
  });

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const processRequisitionDocument = async (dataUrl: string, fileName: string, fileType: string) => {
    if (!currentUser) throw new Error('Sign in again before uploading the purchase order form.');
    setRequisitionOcrResult(null);
    setRequisitionOcrConfirmed(false);
    const type = fileType || 'image/jpeg';
    if (!['image/jpeg', 'image/png', 'application/pdf'].includes(type)) throw new Error('Upload the purchase order form as a PDF, JPEG, or PNG.');
    
    setIsReadingDocument(true);
    try {
      const storageUrl = await uploadPurchaseDocument(dataUrl, type, currentBranchId || currentUser.uid, currentUser.uid);
      form.setValue('documents', [{ id: 'doc_' + Date.now(), url: storageUrl, fileName, type: 'Requisition Order', stage: 'po', uploadedAt: new Date().toISOString(), uploadedBy: currentUser.uid, fileType: type }], { shouldValidate: true, shouldDirty: true });

      // Run Intelligent Gurmukhi / Punjabi Requisition OCR & Signature Detector
      const ocrFormData = new FormData();
      ocrFormData.append('base64', dataUrl);
      const res = await fetch('/api/requisition-ocr', {
        method: 'POST',
        headers:{Authorization:'Bearer '+await currentUser.getIdToken()},
        body: ocrFormData,
      });

      if (res.ok) {
        const json = await res.json();
        const extracted = json?.data;
        if (extracted) {
          setRequisitionOcrResult(extracted as RequisitionOcrResult);
          setRequisitionOcrConfirmed(false);
          // 1. Auto-fill Requisition Purpose
          if (extracted.purpose || extracted.purposePunjabi) {
            const currentPurpose = form.getValues('purpose');
            if (!currentPurpose || currentPurpose.trim().length === 0) {
              const fullPurpose = extracted.purposePunjabi 
                ? `${extracted.purpose} (${extracted.purposePunjabi})`
                : extracted.purpose;
              form.setValue('purpose', fullPurpose, { shouldValidate: true });
            }
          }

          // 2. Auto-fill & match Budget Head
          if (extracted.budgetHeadName) {
            const normalise = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
            const normExtracted = normalise(extracted.budgetHeadName);
            const matchedHead = budgetHeadsAndGrants.find(bh => {
              const normBh = normalise(bh.name);
              return normBh.includes(normExtracted) || normExtracted.includes(normBh);
            });
            if (matchedHead) {
              form.setValue('budgetHeadId', matchedHead.id, { shouldValidate: true });
            } else if (!form.getValues('budgetHeadId')) {
              setIsManualBudget(true);
              form.setValue('budgetHeadId', extracted.budgetHeadName, { shouldValidate: true });
            }
          }

          // 3. Auto-populate item lines
          if (Array.isArray(extracted.items) && extracted.items.length > 0) {
            const newItems = extracted.items.map((it: any) => ({
              id: uuidv4(),
              name: it.name || 'Material Item',
              quantity: Number(it.quantity) || 1,
              weight: it.weight || '',
              length: it.length || '',
              estimatedAmount: Number(it.estimatedAmount) || 0,
            }));
            form.setValue('items', newItems, { shouldValidate: true });
          }

          // 4. Save detected signatures state
          if (extracted.signatures) {
            setDetectedSignatures(extracted.signatures);
          }

          toast({
            title: '✨ Document & Signatures Read',
            description: `Auto-filled purpose, line items, and verified written sanction signatures from Punjabi requisition document.`,
          });
        }
      }
    } catch (err: unknown) {
      console.warn('Requisition OCR error:', err);
      toast({ title: 'Order Form Attached', description: 'Enter the purpose, budget head, items, quantities, and estimates in the form.' });
    } finally {
      setIsReadingDocument(false);
    }
  };

  const handleSave = async (status: 'Draft' | 'Submitted') => {
    const data = form.getValues();
    if (requisitionOcrResult && !requisitionOcrConfirmed) {
      toast({
        variant: 'destructive',
        title: 'Review the extracted requisition details',
        description: 'Compare the OCR-filled fields with the uploaded request and confirm them before saving.',
      });
      return;
    }
    const totalEst = (data.items || []).reduce((sum, item) => sum + (Number(item.estimatedAmount) || 0), 0);
    const amountValidation = validatePurchaseAmount(totalEst, verifiedStudentsCount);

    // Strict Anti-Fraud Guard: If exceeds student limit, verified permission letter is mandatory
    if (!amountValidation.allowedDirectly && !linkedPermissionLetter) {
      toast({
        variant: 'destructive',
        title: 'Head Office Permission Required',
        description: `This purchase order total (₹${totalEst.toLocaleString('en-IN')}) exceeds your branch slab limit (₹${purchaseLimitStatus.maxDirectLimit.toLocaleString('en-IN')}) by ₹${amountValidation.excessAmount.toLocaleString('en-IN')}. Please fetch a verified permission letter from Head Office.`,
      });
      setPermissionSelectorOpen(true);
      return;
    }

    if (!data.documents?.length && !linkedPermissionLetter) {
      toast({ variant: 'destructive', title: 'Order Form Required', description: 'Upload the completed purchase order form or link a verified permission letter before saving.' });
      return;
    }

    const isValid = await form.trigger();
    if (!isValid) {
      toast({ variant: 'destructive', title: 'Invalid Form', description: 'Please check all fields and try again.' });
      return;
    }
    
    try {
      const allDocs = [...(data.documents || [])];
      if (linkedPermissionLetter) {
        allDocs.push({
          id: `perm_${linkedPermissionLetter.id}`,
          url: linkedPermissionLetter.url || '',
          fileName: linkedPermissionLetter.fileName || `Permission-${linkedPermissionLetter.referenceNo}`,
          type: 'Requisition Order',
          stage: 'po',
          uploadedAt: new Date().toISOString(),
          uploadedBy: currentUser?.uid || '',
          fileType: 'application/pdf',
        });
      }

      const res = await addPurchaseOrder({
        purpose: data.purpose,
        items: data.items,
        documents: allDocs,
        ...(repairChallan
          ? {
              repairChallanId: repairChallan.id,
              outwardChallanNumber: repairChallan.outwardChallanNumber,
              outwardChallanDate: repairChallan.outwardDate,
              fixedAssetId: repairChallan.assetId,
              fixedAssetTag: repairChallan.assetTag,
            }
          : {}),
        studentCappedDetails: {
          verifiedStudentCount: verifiedStudentsCount,
          categoryTier: purchaseLimitStatus.tier,
          tierMaxLimit: purchaseLimitStatus.maxDirectLimit,
          requiresHeadOfficeSanction: !amountValidation.allowedDirectly,
          excessAmount: amountValidation.excessAmount,
          permissionLetterSource: linkedPermissionLetter?.source || 'none',
          permissionLetterRefNo: linkedPermissionLetter?.referenceNo,
          permissionLetterSubject: linkedPermissionLetter?.subject,
          permissionLetterDate: linkedPermissionLetter?.date,
          permissionLetterUrl: linkedPermissionLetter?.url,
        },
      }, status === 'Submitted' ? 'With Branch Manager' : 'Draft', data.budgetHeadId);
      if (repairChallan && res?.id) {
        linkRepairChallanToPurchaseOrder(repairChallan.id, res.id);
      }
      const generatedKey = res?.physicalVerificationKey;
      if (status !== 'Draft') {
        const totalEst = (data.items || []).reduce((sum, item) => sum + (Number(item.estimatedAmount) || 0), 0);
        sendPOIndentCreatedNotificationAction({
          poNumber: `PO-${Date.now().toString().slice(-6)}`,
          vendorName: data.purpose || 'Institutional Vendor',
          estimatedTotal: totalEst,
          itemsCount: (data.items || []).length,
          createdBy: (currentUser as any)?.displayName || currentUser?.email || 'Store Incharge',
        }).catch(err => console.warn('[PO Indent Created Notice]:', err));
      }
      toast({ 
        title: status === 'Draft' ? 'Draft Saved' : 'Requisition Order Submitted!', 
        description: generatedKey 
          ? `Physical Verification Security Key: ${generatedKey}. Please record this 8-digit key on physical bills.`
          : `Purchase Order ${status === 'Draft' ? 'saved as draft' : 'submitted for approval'}.`
      });
      if (generatedKey) {
        setCreatedKeyInfo({ key: generatedKey, poId: res?.id || '' });
      } else {
        setOpen(false);
      }
      form.reset({
        budgetHeadId: '',
        purpose: '',
        items: [{ id: uuidv4(), name: '', quantity: 1, weight: '', length: '', estimatedAmount: 0 }],
        documents: [],
      });
      setIsManualBudget(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      toast({ variant: 'destructive', title: 'File Too Large', description: 'Order form must be 6 MB or smaller.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target?.result;
      if (typeof dataUrl !== 'string') {
        toast({ variant: 'destructive', title: 'Upload Failed', description: 'Could not read the selected order form.' });
        return;
      }
      await processRequisitionDocument(dataUrl, file.name, file.type);
    };
    reader.onerror = () => toast({ variant: 'destructive', title: 'Upload Failed', description: 'Could not read the selected order form.' });
    reader.readAsDataURL(file);
  };

  const handleCameraOpen = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      setShowCamera(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch (error) {
      toast({ variant: 'destructive', title: 'Camera Error', description: 'Could not access camera.' });
    }
  };

  const handleCapture = () => {
    if (videoRef.current && currentUser) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      
      stopCamera();
      void processRequisitionDocument(dataUrl, `camera-capture-${Date.now()}.jpg`, 'image/jpeg');
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
        setOpen(isOpen);
        if(!isOpen) stopCamera();
    }}>
      <DialogTrigger asChild>
        {trigger || <Button><PlusCircle className="mr-2 h-4 w-4" /> New Purchase Order</Button>}
      </DialogTrigger>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl p-0 text-slate-900">
        {createdKeyInfo ? (
          <div className="p-8 text-center space-y-6 bg-white rounded-[2rem]">
            <div className="h-16 w-16 mx-auto rounded-3xl bg-amber-500/10 text-amber-700 flex items-center justify-center border border-amber-300 shadow-inner">
              <KeyRound className="h-8 w-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-2xl font-black text-slate-900 uppercase tracking-tight">Requisition Initialized!</h3>
              <p className="text-xs text-slate-500 font-medium">Order submitted to Branch for approval and 3-member committee assignment.</p>
            </div>
            <div className="p-6 bg-amber-50 rounded-2xl border-2 border-dashed border-amber-300 space-y-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-800">MANDATORY 8-DIGIT SECURITY KEY</span>
              <p className="font-mono text-4xl font-black tracking-widest text-amber-950">{formatSecurityKey(createdKeyInfo.key)}</p>
              <p className="text-xs text-amber-800 font-medium max-w-md mx-auto pt-2">
                CRITICAL INSTITUTIONAL RULE: You MUST write or stamp this exact 8-digit key on all physical bills, receipts, and store vouchers. Uploads without this matching key will be rejected.
              </p>
            </div>
            <div className="flex justify-center gap-3 pt-2">
              <Button
                variant="outline"
                className="rounded-xl font-bold gap-1.5"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    navigator.clipboard.writeText(createdKeyInfo.key);
                    toast({ title: 'Key Copied!', description: `Key ${createdKeyInfo.key} copied to clipboard.` });
                  }
                }}
              >
                <Copy className="h-4 w-4" /> Copy Key
              </Button>
              <Button
                className="bg-primary hover:bg-primary/90 text-white font-bold rounded-xl px-8 shadow-md"
                onClick={() => {
                  setCreatedKeyInfo(null);
                  setOpen(false);
                }}
              >
                Done
              </Button>
            </div>
          </div>
        ) : (
          <>
            <DialogHeader className="p-8 bg-primary/5 rounded-t-2xl text-slate-900">
          <div className="flex items-center justify-between gap-4">
            <div>
              <DialogTitle className="text-2xl font-black">Requisition Order Creator</DialogTitle>
              <DialogDescription className="font-medium text-slate-600">Prepare written requests and verify them for institutional submission.</DialogDescription>
            </div>
            {/* Student Strength Delegation Badge */}
            <div className="text-right">
              <Badge className="bg-slate-900 text-white font-black text-xs px-3 py-1">
                {purchaseLimitStatus.tier} · Max ₹{purchaseLimitStatus.maxDirectLimit.toLocaleString('en-IN')}
              </Badge>
              <p className="text-[10px] text-slate-500 font-semibold mt-1">
                {verifiedStudentsCount} Enrolled Students (Verified)
              </p>
            </div>
          </div>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={(e) => e.preventDefault()} className="p-8 space-y-6 pt-4 text-slate-900">
            {/* Institutional Resolution Compliance Notice */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-amber-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                  SGPC Ledger Resolution Purchasing Delegation
                </span>
                <span className="text-[10px] font-bold text-amber-800">
                  {purchaseLimitStatus.tierPunjabi}
                </span>
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                {purchaseLimitStatus.description} Single bills exceeding ₹1,000/- must be checked by the SGPC Ledger Internal Auditor (Education). Single composite bill applies.
              </p>
            </div>
            <div className="space-y-2">
                <div className="flex items-center justify-between">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Fund Allocation / Budget Head*</Label>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                            const next = !isManualBudget;
                            setIsManualBudget(next);
                            if (next && search.trim() && !form.getValues('budgetHeadId')) {
                                form.setValue('budgetHeadId', search.trim());
                            }
                        }}
                        className="h-6 text-[10px] font-bold text-primary hover:bg-primary/10 px-2 rounded-lg"
                    >
                        <Edit3 className="h-3 w-3 mr-1" />
                        {isManualBudget ? 'Select from Registered Funds' : 'Type Custom Budget Head'}
                    </Button>
                </div>

                <FormField
                    control={form.control}
                    name="budgetHeadId"
                    render={({ field }) => (
                        <FormItem className="flex flex-col">
                            {isManualBudget ? (
                                <FormControl>
                                    <div className="relative flex items-center">
                                        <Input
                                            placeholder="Type custom budget head (e.g. PRIVATE SECURITY EXP, Lab Repairs)..."
                                            value={field.value}
                                            onChange={(e) => field.onChange(e.target.value)}
                                            className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner pr-10"
                                            autoFocus
                                        />
                                        {field.value && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => field.onChange('')}
                                                className="absolute right-2 h-7 w-7 text-muted-foreground hover:text-foreground"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </Button>
                                        )}
                                    </div>
                                </FormControl>
                            ) : (
                                <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                role="combobox"
                                                className={cn(
                                                    "w-full justify-between h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-left",
                                                    !field.value && "text-muted-foreground"
                                                )}
                                            >
                                                <span className="truncate">{selectedBudgetName || "Find allocation or enter custom head..."}</span>
                                                <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </FormControl>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-2xl shadow-2xl border-none" align="start">
                                        <Command shouldFilter={false}>
                                            <CommandInput 
                                                placeholder="Search budget heads or type custom..." 
                                                value={search}
                                                onValueChange={setSearch} 
                                            />
                                            <CommandList className="max-h-60 overflow-y-auto">
                                                {search.trim().length > 0 && (
                                                    <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                const val = search.trim();
                                                                field.onChange(val);
                                                                setIsManualBudget(true);
                                                                setPopoverOpen(false);
                                                            }}
                                                            className="w-full flex items-center gap-2 p-2.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-xs font-black text-left transition-colors cursor-pointer"
                                                        >
                                                            <PlusCircle className="h-4 w-4 shrink-0" />
                                                            <span className="truncate">Use &ldquo;{search.trim()}&rdquo; as Custom Budget Head</span>
                                                        </button>
                                                    </div>
                                                )}
                                                {filteredBudgets.length === 0 && search.trim().length === 0 && (
                                                    <CommandEmpty>
                                                        <div className="p-4 text-center">
                                                            <p className="text-xs text-muted-foreground font-semibold">No registered funds identified.</p>
                                                        </div>
                                                    </CommandEmpty>
                                                )}
                                                {filteredBudgets.length > 0 && (
                                                    <CommandGroup heading="Registered Funds &amp; Heads">
                                                        {filteredBudgets.map((b) => (
                                                            <CommandItem
                                                                key={b.id}
                                                                value={b.name}
                                                                onSelect={() => {
                                                                    field.onChange(b.id);
                                                                    setIsManualBudget(false);
                                                                    setSearch('');
                                                                    setPopoverOpen(false);
                                                                }}
                                                                className="font-bold cursor-pointer flex items-center justify-between"
                                                            >
                                                                <div className="flex items-center">
                                                                    <Check className={cn("mr-2 h-4 w-4", (b.id === field.value || b.name === field.value) ? "opacity-100" : "opacity-0")} />
                                                                    <span>{b.name}</span>
                                                                </div>
                                                                {b.category && <span className="text-[9px] text-muted-foreground font-bold uppercase tracking-wider">{b.category}</span>}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                )}
                                                <div className="p-2 border-t border-slate-100 dark:border-slate-800">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setIsManualBudget(true);
                                                            if (search.trim()) field.onChange(search.trim());
                                                            setPopoverOpen(false);
                                                        }}
                                                        className="w-full flex items-center gap-2 p-2 rounded-xl text-primary hover:bg-primary/5 text-xs font-bold text-left transition-colors cursor-pointer"
                                                    >
                                                        <Edit3 className="h-3.5 w-3.5" />
                                                        <span>+ Type Custom Budget Manually</span>
                                                    </button>
                                                </div>
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                            )}
                            <FormMessage />
                        </FormItem>
                    )}
                />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-300 ml-1">
                  Requisition Purpose / Description*
                </Label>
                <span className="text-[10px] text-slate-400 font-medium">Specify procurement justification</span>
              </div>

              <FormField
                control={form.control}
                name="purpose"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Textarea 
                        placeholder="e.g., Replacement of classroom furniture for Senior Wing; or Langar grocery supply: wheat flour, ghee, sugar..." 
                        {...field} 
                        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs focus:border-primary focus:ring-1 focus:ring-primary p-4 font-medium text-xs leading-relaxed" 
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between ml-1">
                <Label className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-300">
                  Items &amp; Specifications ({fields.length} {fields.length === 1 ? 'item' : 'items'})
                </Label>
                <span className="text-[10px] text-slate-400 font-medium">Quantities, measurements &amp; estimated cost</span>
              </div>

              <div className="space-y-3">
                {fields.map((field, index) => (
                  <div key={field.id} className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-3 transition-all hover:border-slate-300">
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                      <div className="flex items-center gap-2 flex-1">
                        <span className="flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-black text-slate-600 dark:text-slate-300">
                          {index + 1}
                        </span>
                        <FormField control={form.control} name={`items.${index}.name`} render={({ field }) => (
                          <FormItem className="flex-1 space-y-0">
                            <FormControl>
                              <Input 
                                placeholder="Item Name (e.g. Iron Rods, Student Desks, Stationery)..." 
                                {...field} 
                                className="h-8 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-bold text-xs" 
                              />
                            </FormControl>
                          </FormItem>
                        )} />
                      </div>
                      <Button 
                        type="button" 
                        variant="ghost" 
                        size="icon" 
                        className="h-7 w-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30" 
                        onClick={() => remove(index)} 
                        disabled={fields.length <= 1}
                        title="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <FormField control={form.control} name={`items.${index}.quantity`} render={({ field }) => (
                        <FormItem className="space-y-1">
                          <FormLabel className="text-[9px] font-black uppercase text-slate-500">Qty / Units</FormLabel>
                          <FormControl>
                            <Input type="number" {...field} className="h-8 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-bold text-center text-xs" />
                          </FormControl>
                        </FormItem>
                      )} />
                      <FormField control={form.control} name={`items.${index}.weight`} render={({ field }) => (
                        <FormItem className="space-y-1">
                          <FormLabel className="text-[9px] font-black uppercase text-slate-500">Weight (opt)</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. 50kg" {...field} className="h-8 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-medium text-xs" />
                          </FormControl>
                        </FormItem>
                      )} />
                      <FormField control={form.control} name={`items.${index}.length`} render={({ field }) => (
                        <FormItem className="space-y-1">
                          <FormLabel className="text-[9px] font-black uppercase text-slate-500">Length/Dim (opt)</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. 10m" {...field} className="h-8 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-medium text-xs" />
                          </FormControl>
                        </FormItem>
                      )} />
                      <FormField control={form.control} name={`items.${index}.estimatedAmount`} render={({ field }) => (
                        <FormItem className="space-y-1">
                          <FormLabel className="text-[9px] font-black uppercase text-slate-500">Est. Amount (₹)</FormLabel>
                          <FormControl>
                            <Input type="number" {...field} className="h-8 rounded-lg bg-primary/5 border border-primary/20 font-mono font-bold text-right text-xs text-primary" />
                          </FormControl>
                        </FormItem>
                      )} />
                    </div>
                  </div>
                ))}
              </div>

              <Button 
                type="button" 
                variant="outline" 
                size="sm" 
                className="w-full h-9 rounded-xl border-dashed border-slate-300 font-bold text-xs text-slate-600 hover:text-primary hover:border-primary hover:bg-primary/5 transition-all gap-1.5" 
                onClick={() => append({ id: uuidv4(), name: '', quantity: 1, weight: '', length: '', estimatedAmount: 0 })}
              >
                <PlusCircle className="h-3.5 w-3.5" /> Add Another Item
              </Button>
            </div>

            {/* Student Strength & Head Office Sanction Verification Section */}
            {(() => {
              const currentItems = form.watch('items') || [];
              const totalEst = currentItems.reduce((sum, it) => sum + (Number(it.estimatedAmount) || 0), 0);
              const validation = validatePurchaseAmount(totalEst, verifiedStudentsCount);
              const isExceeded = !validation.allowedDirectly;

              return (
                <div className={cn(
                  "space-y-4 border rounded-3xl p-5 sm:p-6 transition-all shadow-xs",
                  isExceeded 
                    ? "border-rose-200 bg-rose-50/60 dark:bg-rose-950/20" 
                    : "border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/20"
                )}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/60 dark:border-slate-800 pb-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {isExceeded ? (
                          <div className="p-1.5 bg-rose-100 rounded-lg text-rose-700">
                            <ShieldAlert className="w-4 h-4" />
                          </div>
                        ) : (
                          <div className="p-1.5 bg-emerald-100 rounded-lg text-emerald-700">
                            <ShieldCheck className="w-4 h-4" />
                          </div>
                        )}
                        <h4 className="text-sm font-black text-slate-900 dark:text-slate-100">
                          {isExceeded ? 'Head Office Sanction Letter Required' : 'Purchase Within Permitted Slab'}
                        </h4>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                        Total Estimated: <strong className="text-slate-900 dark:text-slate-100 font-mono">₹{totalEst.toLocaleString('en-IN')}</strong> · Branch Ceiling ({purchaseLimitStatus.tier}): <strong className="font-mono">₹{purchaseLimitStatus.maxDirectLimit.toLocaleString('en-IN')}</strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isExceeded && !linkedPermissionLetter ? (
                        <>
                          <Button
                            type="button"
                            onClick={() => setPermissionSelectorOpen(true)}
                            className="bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs h-9 px-4 rounded-xl gap-2 shadow-xs"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Fetch Verified Sanction
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDraftRequestModalOpen(true)}
                            className="text-xs font-bold h-9 px-3.5 rounded-xl border-rose-300 text-rose-700 hover:bg-rose-100 shadow-xs"
                          >
                            <Mail className="w-3.5 h-3.5 mr-1" />
                            Draft Request Letter
                          </Button>
                        </>
                      ) : linkedPermissionLetter ? (
                        <div className="flex items-center gap-2">
                          <Badge className="bg-emerald-600 text-white text-xs font-bold gap-1 py-1 px-3 shadow-xs">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Sanction Linked: {linkedPermissionLetter.referenceNo}
                          </Badge>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setLinkedPermissionLetter(null)}
                            className="h-7 text-[10px] text-destructive hover:bg-destructive/10"
                          >
                            Unlink
                          </Button>
                        </div>
                      ) : (
                        <Badge className="bg-emerald-600 text-white text-xs font-black px-3.5 py-1.5 shadow-xs rounded-xl">
                          Direct Principal Sanction Allowed
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* Linked Letter Details preview */}
                  {linkedPermissionLetter && (
                    <div className="p-3.5 bg-white dark:bg-slate-900 rounded-2xl border border-emerald-300 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {linkedPermissionLetter.subject}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {linkedPermissionLetter.date}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Sanction Source: <strong>{linkedPermissionLetter.source.replace('_', ' ').toUpperCase()}</strong> · Issued by: {linkedPermissionLetter.sender} ({linkedPermissionLetter.department})
                      </p>
                    </div>
                  )}

                  {isExceeded && !linkedPermissionLetter && (
                    <div className="text-[11px] text-rose-700 bg-rose-100/60 p-3 rounded-xl space-y-1">
                      <p className="font-bold">
                        Institutional Rule: You cannot upload arbitrary or unverified documents for orders exceeding ₹{purchaseLimitStatus.maxDirectLimit.toLocaleString('en-IN')}.
                      </p>
                      <p>
                        You must link a verified sanction letter fetched from the institutional DAK register, archived correspondence, or send a draft permission request letter to the Secretary / Directorate.
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="space-y-3 border rounded-3xl p-6 bg-muted/20">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <Label className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-300 ml-1">
                      Supporting Purchase Order Form &amp; Written Request (ਪੰਜਾਬੀ ਮੰਗ ਪੱਤਰ)
                    </Label>
                    <p className="text-xs text-slate-600 mt-1">
                      Attach or scan the signed Punjabi requisition letter. OCR will automatically extract the request, items, amounts, and audit signatures.
                    </p>
                  </div>
                  {isReadingDocument && (
                    <Badge variant="outline" className="gap-1.5 text-xs text-primary font-bold border-primary animate-pulse">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Reading Punjabi Request &amp; Signatures...
                    </Badge>
                  )}
                </div>

                {detectedSignatures && (
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 rounded-2xl flex items-center justify-between flex-wrap gap-2 text-xs">
                    <span className="font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Verified Document Signatures:
                    </span>
                    <div className="flex items-center gap-2">
                      <Badge className={cn("text-[10px] font-bold", detectedSignatures.applicantSigned ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700")}>
                        Applicant Signature: {detectedSignatures.applicantSigned ? 'Detected ✓' : 'Not Found'}
                      </Badge>
                      <Badge className={cn("text-[10px] font-bold", detectedSignatures.principalSigned ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700")}>
                        Principal Sanction Signature: {detectedSignatures.principalSigned ? 'Detected ✓' : 'Not Found'}
                      </Badge>
                    </div>
                  </div>
                )}

                {requisitionOcrResult && (
                  <label className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                    <Checkbox
                      checked={requisitionOcrConfirmed}
                      onCheckedChange={value => setRequisitionOcrConfirmed(Boolean(value))}
                      aria-label="Confirm requisition OCR review"
                    />
                    <span>I compared the extracted purpose, budget head, item quantities, and amounts with the uploaded requisition.</span>
                  </label>
                )}

                <div className="flex gap-2 mb-4">
                    <Button 
                      type="button" 
                      variant="outline" 
                      size="sm" 
                      className="rounded-xl font-bold bg-white" 
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isReadingDocument}
                    >
                      <Upload className="mr-2 h-4 w-4" /> Upload Order / Request
                    </Button>
                    <Button 
                      type="button" 
                      variant="outline" 
                      size="sm" 
                      className="rounded-xl font-bold bg-white" 
                      onClick={handleCameraOpen}
                      disabled={isReadingDocument}
                    >
                      <Camera className="mr-2 h-4 w-4" /> Open Lens
                    </Button>
                </div>
                <Input type="file" ref={fileInputRef} className="hidden" accept="image/*,.pdf" onChange={handleFileChange} />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {docFields.map((doc, index) => (
                        <div key={doc.id} className="relative group aspect-square rounded-2xl overflow-hidden border-2 border-primary/5 shadow-sm bg-white">
                            {doc.url.startsWith('data:image/') ? (
                              <Image src={doc.url} alt={doc.fileName} fill className="object-cover" />
                            ) : (
                              <div className="h-full flex flex-col items-center justify-center gap-2 p-3 text-center text-slate-600">
                                <span className="text-2xl font-black">PDF</span>
                                <span className="text-[10px] break-all">{doc.fileName}</span>
                              </div>
                            )}
                            <Button
                              type="button"
                              variant="destructive"
                              size="icon"
                              className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                              onClick={() => {
                                removeDoc(index);
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                        </div>
                    ))}
                </div>
            </div>

            {showCamera && (
                <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-background p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl">
                        <div className="flex justify-between items-center text-slate-900">
                            <h3 className="text-xl font-black">Lens Capture</h3>
                            <Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full"><X className="h-5 w-5" /></Button>
                        </div>
                        <video ref={videoRef} className="w-full aspect-video rounded-2xl bg-black" autoPlay muted playsInline />
                        <div className="flex gap-3 pt-2">
                            <Button className="flex-1 h-12 rounded-2xl font-bold text-white bg-primary" onClick={handleCapture}>Snap Document</Button>
                            <Button className="flex-1 h-12 rounded-2xl font-bold" variant="outline" onClick={stopCamera}>Cancel</Button>
                        </div>
                    </div>
                </div>
            )}

            <DialogFooter className="gap-3 pt-4 border-t">
              <Button type="button" variant="ghost" className="rounded-2xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Discard</Button>
              <Button type="button" variant="outline" className="rounded-2xl font-black px-10 h-12 border-primary/20 text-primary hover:bg-primary/5 shadow-sm" onClick={form.handleSubmit(() => handleSave('Draft'))}>Save Draft</Button>
              <Button type="button" className="rounded-2xl font-black px-12 h-12 shadow-xl bg-primary text-white active:scale-95 transition-all" onClick={form.handleSubmit(() => handleSave('Submitted'))}>
                Submit for Audit
              </Button>
            </DialogFooter>
          </form>
        </Form>
          </>
        )}
      </DialogContent>

      {/* Verified Permission Letter Selector Dialog */}
      <VerifiedPermissionSelectorDialog
        open={permissionSelectorOpen}
        onOpenChange={setPermissionSelectorOpen}
        onSelectLetter={(letter) => {
          setLinkedPermissionLetter(letter);
          toast({
            title: 'Permission Letter Linked',
            description: `Sanction ${letter.referenceNo} linked from ${letter.source.replace('_', ' ')}.`,
          });
        }}
        onDraftNewLetterRequest={() => {
          setDraftRequestModalOpen(true);
        }}
      />

      {/* Compose Official Permission Request Letter Dialog */}
      <ComposeEmailDialog
        open={draftRequestModalOpen}
        onOpenChange={setDraftRequestModalOpen}
        defaultTo="educationsgpc@yahoo.com, secratoryedutionsgpc@gmail.com"
        defaultSubject={`Requisition for Prior Financial Sanction / Approval for Institutional Purchases - ${purchaseLimitStatus.tier}`}
        defaultBody={`Respected Secretary / Director (Education),

Subject: Requisition for Prior Financial Sanction / Approval for Institutional Purchases

With due respect, it is submitted that our branch currently has ${verifiedStudentsCount} enrolled verified students, classifying our institution under ${purchaseLimitStatus.tier} (${purchaseLimitStatus.tierPunjabi}) with an authorized direct purchase ceiling of ₹${purchaseLimitStatus.maxDirectLimit.toLocaleString('en-IN')}/-.

For the current operational requirement, the following items require procurement:
Purpose: ${form.getValues('purpose') || 'Essential Institutional Material / Services'}

Please grant official administrative sanction/permission so that this purchase order can be formally executed.

Thanking you,
Principal / Office In-Charge
SGPC Ledger Institutional Branch`}
        onSent={() => {
          toast({
            title: 'Permission Request Dispatched',
            description: 'Letter sent to educationsgpc@yahoo.com & secratoryedutionsgpc@gmail.com via verified Gmail. Once received in DAK, you can link it directly.',
          });
        }}
      />
    </Dialog>
  );
}
