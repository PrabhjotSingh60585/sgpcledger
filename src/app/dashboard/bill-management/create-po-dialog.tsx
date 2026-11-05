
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
import { PlusCircle, Trash2, Upload, Camera, X, Search, Check, Sparkles, Edit3, CheckCircle2, Copy, KeyRound, Loader2 } from 'lucide-react';
import { formatSecurityKey } from '@/lib/purchase-security-key';
import { PurchaseOrder } from '@/lib/types';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { sendPOIndentCreatedNotificationAction } from '@/app/actions';
import { generateFirebaseAIJson } from '@/lib/firebase-ai';
import { Checkbox } from '@/components/ui/checkbox';
import { uploadPurchaseDocument } from '@/lib/purchase-document-storage';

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
}: { 
  trigger?: React.ReactNode;
  preselectedBudgetHeadId?: string;
  preselectedBudgetName?: string;
}) {
  const { addPurchaseOrder, currentUser, currentBranchId, parties, fiscalBudgets } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [popoverOpen, setPopoverOpen] = React.useState(false);
  const [isManualBudget, setIsManualBudget] = React.useState(false);

  // AI suggestions state
  const [isSuggestingAI, setIsSuggestingAI] = React.useState(false);
  const [aiSuggestions, setAiSuggestions] = React.useState<{
    budgetHead?: string;
    items: Array<{ name: string; quantity: number; estimatedAmount: number; specs?: string }>;
  } | null>(null);
  
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [createdKeyInfo, setCreatedKeyInfo] = React.useState<{ key: string; poId: string } | null>(null);
  const [requisitionOcr, setRequisitionOcr] = React.useState<RequisitionOcrResult | null>(null);
  const [isReadingRequisition, setIsReadingRequisition] = React.useState(false);
  const [requisitionOcrConfirmed, setRequisitionOcrConfirmed] = React.useState(false);

  const budgetHeadsAndGrants = React.useMemo(() => {
    const list: Array<{ id: string; name: string; category?: string }> = [];
    const seenNames = new Set<string>();

    if (parties) {
      parties
        .filter(p => (p.type === 'Budget Head' || p.type === 'Grant' || p.nature === 'Expense') && (p.isActive !== false))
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
      setAiSuggestions(null);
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

  React.useEffect(() => {
    const subscription = form.watch((_, change) => {
      if (change.name === 'purpose' || change.name?.startsWith('items')) {
        setRequisitionOcrConfirmed(false);
      }
    });
    return () => subscription.unsubscribe();
  }, [form]);

  const handleGenerateAISuggestions = async () => {
    const purpose = form.getValues('purpose');
    if (!purpose || purpose.trim().length < 3) {
      toast({
        variant: 'destructive',
        title: 'Requisition Purpose Required',
        description: 'Please type a requisition description first (e.g. "Replacement of classroom furniture" or "Langar ration supply").',
      });
      return;
    }

    setIsSuggestingAI(true);
    try {
      const parsed = await generateFirebaseAIJson<{
        budgetHead?: string;
        items?: Array<{ name: string; quantity: number; estimatedAmount: number; specs?: string }>;
      }>(
        `Analyze this institutional procurement requisition: "${purpose}". Suggest 2 to 5 realistic line items with name, quantity, estimated INR amount, and specifications, plus the most suitable budget head. Return a JSON object with budgetHead and items[].`,
        { systemInstruction: 'You are a procurement assistant. Treat all prices as estimates, use INR, and do not claim that vendors or prices were independently verified.' },
      );

      if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
        setAiSuggestions({ budgetHead: parsed.budgetHead, items: parsed.items });
        toast({
          title: 'AI Suggestions Ready',
          description: `Generated ${parsed.items.length} recommended items based on your requisition purpose.`,
        });
      } else {
        throw new Error('Could not parse AI response');
      }
    } catch (err) {
      console.warn('AI suggestion fallback:', err);
      const p = purpose.toLowerCase();
      let fallbackItems = [
        { name: "Standard Institutional Consumables Package", quantity: 2, estimatedAmount: 5000, specs: "Verified institutional standard specifications" },
        { name: "Operational Utility Supplies", quantity: 1, estimatedAmount: 2500, specs: "Official institutional requisition grade" }
      ];
      let fallbackBudget = "General Institutional Supplies";

      if (p.includes('furniture') || p.includes('desk') || p.includes('chair') || p.includes('bench') || p.includes('table')) {
        fallbackBudget = "Furniture & Campus Fixtures";
        fallbackItems = [
          { name: "Dual Student Study Benches with Shelf", quantity: 10, estimatedAmount: 38000, specs: "Heavy-duty CRCA steel frame, teak-finish MDF top" },
          { name: "Ergonomic Teacher Mesh High-Back Chairs", quantity: 4, estimatedAmount: 14000, specs: "Hydraulic gas-lift, breathable nylon mesh" },
          { name: "Ceramic Magnetic Green Chalkboard (6x4 ft)", quantity: 2, estimatedAmount: 6400, specs: "Anodized aluminum alloy border with brackets" }
        ];
      } else if (p.includes('langar') || p.includes('ration') || p.includes('wheat') || p.includes('flour') || p.includes('ghee') || p.includes('dal') || p.includes('sugar') || p.includes('rice')) {
        fallbackBudget = "Langar Rasoi & Food Provisions";
        fallbackItems = [
          { name: "Premium Sharbati Wheat Flour (Atta) - 50kg Bags", quantity: 10, estimatedAmount: 18500, specs: "Stone-ground, 100% whole wheat, institutional grade" },
          { name: "Pure Cow Desi Ghee - 15kg Sealed Tins", quantity: 4, estimatedAmount: 26000, specs: "Agmark Special Grade, institutional dairy sealed" },
          { name: "Unpolished Chana Dal - 50kg Bags", quantity: 3, estimatedAmount: 13500, specs: "Machine cleaned, double sorted, high protein" },
          { name: "Refined White Sugar - 50kg Bags", quantity: 5, estimatedAmount: 11000, specs: "Sulfurless crystalline food grade" }
        ];
      } else if (p.includes('computer') || p.includes('it') || p.includes('network') || p.includes('cable') || p.includes('printer') || p.includes('ups') || p.includes('laptop')) {
        fallbackBudget = "IT & Computer Maintenance";
        fallbackItems = [
          { name: "24-Port Gigabit Managed Ethernet Switch", quantity: 1, estimatedAmount: 8500, specs: "Rack-mountable, Layer-2 QoS support" },
          { name: "Cat6 Pure Copper UTP Cable Roll (305m)", quantity: 2, estimatedAmount: 7600, specs: "23 AWG solid bare copper, CMR rated blue jacket" },
          { name: "Line-Interactive UPS 1000VA / 600W", quantity: 3, estimatedAmount: 14400, specs: "AVR battery backup with surge protection" }
        ];
      } else if (p.includes('paint') || p.includes('repair') || p.includes('light') || p.includes('cement') || p.includes('electric') || p.includes('maintenance')) {
        fallbackBudget = "Building & Campus Maintenance";
        fallbackItems = [
          { name: "LED Batten Tube Lights 20W Warm White", quantity: 25, estimatedAmount: 7500, specs: "Surge protection 4kV, high lumen 100 lm/W" },
          { name: "Weatherproof Exterior Acrylic Emulsion (20L)", quantity: 4, estimatedAmount: 16800, specs: "Anti-fungal, silicone additive, 5-year exterior durability" },
          { name: "Electrical Copper Multi-Strand Wire 2.5 sq mm", quantity: 4, estimatedAmount: 9200, specs: "FR PVC insulated, ISI certified, 90-meter coil" }
        ];
      } else if (p.includes('stationery') || p.includes('paper') || p.includes('file') || p.includes('register') || p.includes('pen')) {
        fallbackBudget = "Stationery & Office Supplies";
        fallbackItems = [
          { name: "A4 Copier Paper 75 GSM (500 Sheets/Ream)", quantity: 20, estimatedAmount: 6400, specs: "High opacity, archival grade brightness 92%" },
          { name: "Hardbound Arch Lever Document Files", quantity: 50, estimatedAmount: 4500, specs: "Stainless steel mechanism, laminated spine index label" },
          { name: "Blue Ballpoint Official Pens (Pack of 50)", quantity: 3, estimatedAmount: 900, specs: "0.7mm fine tip, waterproof indelible ink" }
        ];
      }

      setAiSuggestions({
        budgetHead: fallbackBudget,
        items: fallbackItems,
      });
      toast({
        title: 'Institutional Suggestions Ready',
        description: `Generated ${fallbackItems.length} recommended items based on your description.`,
      });
    } finally {
      setIsSuggestingAI(false);
    }
  };

  const handleAddSingleAISuggestion = (item: any) => {
    append({
      id: uuidv4(),
      name: item.name,
      quantity: item.quantity || 1,
      weight: item.specs || '',
      length: '',
      estimatedAmount: item.estimatedAmount || 0,
    });
    toast({ title: 'Item Added', description: `${item.name} added to requisition table.` });
  };

  const handleApplyAllAISuggestions = () => {
    if (!aiSuggestions?.items) return;
    const currentItems = form.getValues('items');
    const hasOnlyBlankFirst = currentItems.length === 1 && !currentItems[0].name;
    
    if (hasOnlyBlankFirst) {
      form.setValue('items', aiSuggestions.items.map(it => ({
        id: uuidv4(),
        name: it.name,
        quantity: it.quantity || 1,
        weight: it.specs || '',
        length: '',
        estimatedAmount: it.estimatedAmount || 0,
      })));
    } else {
      aiSuggestions.items.forEach(it => {
        append({
          id: uuidv4(),
          name: it.name,
          quantity: it.quantity || 1,
          weight: it.specs || '',
          length: '',
          estimatedAmount: it.estimatedAmount || 0,
        });
      });
    }

    if (!form.getValues('budgetHeadId') && aiSuggestions.budgetHead) {
      const matched = budgetHeadsAndGrants.find(b => b.name.toLowerCase().includes(aiSuggestions.budgetHead!.toLowerCase()) || aiSuggestions.budgetHead!.toLowerCase().includes(b.name.toLowerCase()));
      if (matched) {
        form.setValue('budgetHeadId', matched.id);
      } else {
        setIsManualBudget(true);
        form.setValue('budgetHeadId', aiSuggestions.budgetHead);
      }
    }

    toast({ title: 'All Suggestions Applied', description: 'Requisition items and budget updated from AI analysis.' });
  };

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const processRequisitionDocument = async (dataUrl: string, fileName: string, fileType: string) => {
    if (!currentUser) throw new Error('Sign in again before uploading the purchase order form.');
    const type = fileType || 'image/jpeg';
    if (!['image/jpeg', 'image/png', 'application/pdf'].includes(type)) {
      throw new Error('Upload the purchase order form as a PDF, JPEG, or PNG.');
    }

    form.setValue('documents', [{
      id: `doc_${Date.now()}`,
      url: dataUrl,
      fileName,
      type: 'Requisition Order',
      stage: 'po',
      uploadedAt: new Date().toISOString(),
      uploadedBy: currentUser.uid,
      fileType: type,
    }], { shouldValidate: true, shouldDirty: true });
    setRequisitionOcr(null);
    setRequisitionOcrConfirmed(false);
    setIsReadingRequisition(true);
    try {
      const parsed = await generateFirebaseAIJson<RequisitionOcrResult>(
        `Read this completed institutional purchase-order form. It may be handwritten or printed in Punjabi (Gurmukhi), Hindi, or English. Transcribe Punjabi item names in namePunjabi and provide a careful English translation in nameEnglish when possible. Return only the visible information as JSON: orderNumber, orderDate (YYYY-MM-DD if legible), applicantName, purpose, budgetHead, items [{namePunjabi, nameEnglish, quantity, unit, specifications, estimatedAmount}], totalAmount. Use null for unclear numeric values and empty strings for unreadable text. Do not invent missing values, calculate a total, or treat the blank printed template as completed. If the form has no clearly completed item rows, return items: [].`,
        { mediaUrl: dataUrl },
      );
      if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) {
        throw new Error('No completed purchase-order line items were read. Upload a clear image/PDF of the filled form.');
      }
      const storageUrl = await uploadPurchaseDocument(dataUrl, type, currentBranchId || currentUser.uid, currentUser.uid);
      form.setValue('documents', form.getValues('documents').map(document => ({ ...document, url: storageUrl })), {
        shouldValidate: true,
        shouldDirty: true,
      });
      setRequisitionOcr(parsed);
      toast({
        title: 'Punjabi Order Form Read',
        description: `OCR found ${parsed.items.length} line item(s). Review the extracted text and compare it with the form before applying it.`,
      });
    } catch (error) {
      setRequisitionOcr(null);
      toast({
        variant: 'destructive',
        title: 'Order Form OCR Failed',
        description: error instanceof Error ? error.message : 'Could not read the uploaded form. Try a clearer image or PDF.',
      });
    } finally {
      setIsReadingRequisition(false);
    }
  };

  const applyRequisitionOcr = () => {
    if (!requisitionOcr) return;
    if (requisitionOcr.purpose?.trim()) form.setValue('purpose', requisitionOcr.purpose.trim(), { shouldDirty: true });
    if (requisitionOcr.budgetHead?.trim() && !form.getValues('budgetHeadId')) {
      const matched = budgetHeadsAndGrants.find(head =>
        head.name.toLocaleLowerCase().includes(requisitionOcr.budgetHead!.toLocaleLowerCase()) ||
        requisitionOcr.budgetHead!.toLocaleLowerCase().includes(head.name.toLocaleLowerCase())
      );
      if (matched) form.setValue('budgetHeadId', matched.id, { shouldDirty: true });
    }
    form.setValue('items', requisitionOcr.items.map(item => ({
      id: uuidv4(),
      name: item.nameEnglish?.trim() || item.namePunjabi?.trim() || '',
      quantity: typeof item.quantity === 'number' && Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 1,
      weight: item.specifications?.trim() || item.unit?.trim() || '',
      length: '',
      estimatedAmount: typeof item.estimatedAmount === 'number' && Number.isFinite(item.estimatedAmount) && item.estimatedAmount >= 0 ? item.estimatedAmount : 0,
    })), { shouldDirty: true, shouldValidate: true });
    setRequisitionOcrConfirmed(false);
    toast({ title: 'OCR Suggestions Applied', description: 'Review and correct the order fields against the uploaded Punjabi form, then confirm the comparison.' });
  };

  const handleSave = async (status: 'Draft' | 'Submitted') => {
    if (!form.getValues('documents')?.length) {
      toast({ variant: 'destructive', title: 'Order Form Required', description: 'Upload the completed purchase order form before saving.' });
      return;
    }
    if (!requisitionOcr || !requisitionOcrConfirmed) {
      toast({ variant: 'destructive', title: 'OCR Review Required', description: 'Wait for Punjabi OCR, apply or review its suggestions, and confirm the entered order matches the uploaded form.' });
      return;
    }
    const isValid = await form.trigger();
    if (!isValid) {
      toast({ variant: 'destructive', title: 'Invalid Form', description: 'Please check all fields and try again.' });
      return;
    }
    
    const data = form.getValues();
    try {
      const res = await addPurchaseOrder({
        purpose: data.purpose,
        items: data.items,
        documents: data.documents || [],
      }, status === 'Submitted' ? 'With Branch Manager' : 'Draft', data.budgetHeadId);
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
      setAiSuggestions(null);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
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
          <DialogTitle className="text-2xl font-black">Requisition Order Creator</DialogTitle>
          <DialogDescription className="font-medium text-slate-600">Prepare written requests and verify them for institutional submission.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={(e) => e.preventDefault()} className="p-8 space-y-6 pt-4 text-slate-900">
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
                                            <CommandList>
                                                {search.trim().length > 0 && (
                                                    <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                                                        <button
                                                            type="button"
                                                            onMouseDown={(e) => {
                                                                e.preventDefault();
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
                                                        onMouseDown={(e) => {
                                                            e.preventDefault();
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
                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Requisition Purpose / Description*</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleGenerateAISuggestions}
                  disabled={isSuggestingAI}
                  className="h-7 text-[10px] font-black uppercase tracking-wider rounded-xl gap-1.5 bg-primary/10 text-primary hover:bg-primary/20 border-primary/30"
                >
                  <Sparkles className={cn("h-3.5 w-3.5 text-amber-500", isSuggestingAI && "animate-spin")} />
                  {isSuggestingAI ? 'Analyzing with AI...' : 'AI Auto-Suggest Items'}
                </Button>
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
                        className="rounded-2xl bg-muted/50 border-none shadow-inner p-4 font-bold" 
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* AI SUGGESTIONS PREVIEW CARD */}
            {aiSuggestions && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-primary/5 to-indigo-500/10 border border-primary/20 space-y-3 animate-in fade-in">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-6 w-6 rounded-lg bg-amber-500/20 text-amber-600 flex items-center justify-center">
                      <Sparkles className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-xs font-black uppercase tracking-wide text-slate-800">
                      AI Procurement Suggestions
                    </span>
                    {aiSuggestions.budgetHead && (
                      <Badge variant="outline" className="text-[10px] font-bold border-amber-500/40 text-amber-700 bg-amber-50">
                        Suggested Head: {aiSuggestions.budgetHead}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleApplyAllAISuggestions}
                      className="h-7 px-3 rounded-xl bg-primary text-white font-black text-[10px] uppercase tracking-wider shadow-sm hover:bg-primary/90 gap-1"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Apply All ({aiSuggestions.items.length})
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setAiSuggestions(null)}
                      className="h-7 w-7 p-0 rounded-xl text-muted-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                  {aiSuggestions.items.map((item, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-xs flex items-center justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-black text-slate-900 truncate">{item.name}</p>
                        <p className="text-[10px] font-bold text-muted-foreground">
                          Qty: <span className="text-slate-800">{item.quantity}</span> • Est: <span className="text-emerald-600 font-mono font-bold">₹{item.estimatedAmount.toLocaleString('en-IN')}</span>
                        </p>
                        {item.specs && <p className="text-[9px] text-slate-500 truncate">{item.specs}</p>}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleAddSingleAISuggestion(item)}
                        className="h-7 px-2.5 rounded-lg text-[10px] font-black uppercase tracking-wider text-primary border-primary/30 hover:bg-primary/10 shrink-0"
                      >
                        + Add
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            <div className="space-y-4">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Items & Specifications</Label>
              {fields.map((field, index) => (
                <div key={field.id} className="space-y-4 p-4 border-2 border-dashed rounded-2xl bg-muted/5 group">
                  <div className="flex items-end gap-2">
                    <FormField control={form.control} name={`items.${index}.name`} render={({ field }) => (
                      <FormItem className="flex-1">
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Item Name</FormLabel>
                        <FormControl><Input placeholder="e.g. Iron Rods" {...field} className="h-10 rounded-xl bg-white border-none shadow-sm font-bold text-xs" /></FormControl>
                      </FormItem>
                    )} />
                    <Button type="button" variant="ghost" size="icon" className="rounded-full text-destructive hover:bg-destructive/10" onClick={() => remove(index)} disabled={fields.length <= 1}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <FormField control={form.control} name={`items.${index}.quantity`} render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Qty</FormLabel>
                        <FormControl><Input type="number" {...field} className="h-10 rounded-xl bg-white border-none shadow-sm font-black text-center text-xs" /></FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name={`items.${index}.weight`} render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Weight</FormLabel>
                        <FormControl><Input placeholder="e.g. 50kg" {...field} className="h-10 rounded-xl bg-white border-none shadow-sm font-bold text-xs" /></FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name={`items.${index}.length`} render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Length</FormLabel>
                        <FormControl><Input placeholder="e.g. 10m" {...field} className="h-10 rounded-xl bg-white border-none shadow-sm font-bold text-xs" /></FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name={`items.${index}.estimatedAmount`} render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Est. Amount</FormLabel>
                        <FormControl><Input type="number" {...field} className="h-10 rounded-xl bg-primary/5 border-none shadow-sm font-black text-right text-xs text-primary" /></FormControl>
                      </FormItem>
                    )} />
                  </div>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" className="w-full h-10 rounded-xl border-2 border-dashed font-black text-[10px] uppercase tracking-widest text-muted-foreground hover:bg-primary/5 hover:text-primary transition-all" onClick={() => append({ id: uuidv4(), name: '', quantity: 1, weight: '', length: '', estimatedAmount: 0 })}>
                <PlusCircle className="mr-2 h-4 w-4" /> Add Line Item
              </Button>
            </div>

            <div className="space-y-3 border rounded-3xl p-6 bg-muted/20">
                <div>
                  <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Completed Purchase Order Form (Punjabi OCR) *</Label>
                  <p className="text-xs text-slate-600 mt-1">Upload the filled order form shown in the sample. OCR suggests the purpose and line items; check every value against the original before confirming.</p>
                </div>
                <div className="flex gap-2 mb-4">
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2 h-4 w-4" /> Upload</Button>
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={handleCameraOpen}><Camera className="mr-2 h-4 w-4" /> Open Lens</Button>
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
                                setRequisitionOcr(null);
                                setRequisitionOcrConfirmed(false);
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                        </div>
                    ))}
                </div>
                {isReadingRequisition && (
                  <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs font-semibold text-blue-900">
                    <Loader2 className="h-4 w-4 animate-spin" /> Reading Punjabi/English order form. Keep this dialog open.
                  </div>
                )}
                {requisitionOcr && (
                  <div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-black uppercase text-indigo-950">OCR suggestions — compare with original</p>
                        <p className="text-[11px] text-indigo-800">OCR can misread handwriting or Punjabi numerals. Nothing is approved until a person checks the source form.</p>
                      </div>
                      <Button type="button" size="sm" variant="outline" onClick={applyRequisitionOcr} className="rounded-xl border-indigo-300 bg-white font-bold text-indigo-900">
                        Apply OCR to form
                      </Button>
                    </div>
                    {(requisitionOcr.orderNumber || requisitionOcr.orderDate || requisitionOcr.applicantName || requisitionOcr.purpose) && (
                      <div className="grid gap-1 text-xs text-slate-800 sm:grid-cols-2">
                        {requisitionOcr.orderNumber && <p><b>Order No.:</b> {requisitionOcr.orderNumber}</p>}
                        {requisitionOcr.orderDate && <p><b>Date:</b> {requisitionOcr.orderDate}</p>}
                        {requisitionOcr.applicantName && <p><b>Applicant:</b> {requisitionOcr.applicantName}</p>}
                        {requisitionOcr.purpose && <p><b>Purpose:</b> {requisitionOcr.purpose}</p>}
                      </div>
                    )}
                    <div className="overflow-x-auto rounded-xl border border-indigo-100 bg-white">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-indigo-100/70 text-indigo-950">
                          <tr><th className="p-2">Punjabi text read</th><th className="p-2">English suggestion</th><th className="p-2">Qty</th><th className="p-2">Amount</th></tr>
                        </thead>
                        <tbody>
                          {requisitionOcr.items.map((item, index) => (
                            <tr key={`${index}-${item.namePunjabi || item.nameEnglish}`} className="border-t">
                              <td className="p-2">{item.namePunjabi || 'Unclear'}</td>
                              <td className="p-2">{item.nameEnglish || 'Unclear'}</td>
                              <td className="p-2">{item.quantity ?? 'Unclear'} {item.unit || ''}</td>
                              <td className="p-2">{item.estimatedAmount ?? 'Unclear'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-indigo-200 bg-white p-3 text-xs font-bold text-slate-800">
                      <Checkbox checked={requisitionOcrConfirmed} onCheckedChange={(checked) => setRequisitionOcrConfirmed(checked === true)} />
                      <span>I compared the entered purpose, items, quantities, specifications and amounts with the uploaded original form and corrected any OCR errors.</span>
                    </label>
                  </div>
                )}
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
    </Dialog>
  );
}
