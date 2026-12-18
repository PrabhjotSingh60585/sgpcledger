'use client';

import * as React from 'react';
import Image from 'next/image';
import { doc, setDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Camera,
  CheckCircle2,
  FileImage,
  BookOpenCheck,
  ShieldCheck,
  Upload,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  formatSequentialReceiptNo,
  validateReceiptBookCalibration,
  writeLocalReceiptBookCalibration,
  type CashReceiptBookCalibration,
  type HardcopyReceiptSeed,
} from '@/lib/receipt-sequence';
import type { StudentReceipt } from '@/lib/types';

function compressImageFile(file: File, maxDim = 1280, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.onload = (ev) => {
      const src = String(ev.target?.result || '');
      if (!file.type.startsWith('image/')) {
        resolve(src);
        return;
      }
      const img = new window.Image();
      img.onerror = () => resolve(src);
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

const emptySeed = (): HardcopyReceiptSeed => ({ receiptNo: '', photoDataUrl: '', fileName: '' });

export function ReceiptBookCalibrationDialog({
  open,
  onOpenChange,
  branchId,
  existingCalibration,
  branchReceipts = [],
  onCalibrated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branchId: string;
  existingCalibration: CashReceiptBookCalibration | null;
  branchReceipts?: StudentReceipt[];
  onCalibrated?: (calibration: CashReceiptBookCalibration) => void;
}) {
  const db = useFirestore();
  const { currentUser, currentUserProfile, currentUserRole } = useData();
  const { toast } = useToast();

  const [prevSlots, setPrevSlots] = React.useState<[HardcopyReceiptSeed, HardcopyReceiptSeed, HardcopyReceiptSeed]>(() =>
    existingCalibration?.previousReceipts
      ? [
          { ...existingCalibration.previousReceipts[0] },
          { ...existingCalibration.previousReceipts[1] },
          { ...existingCalibration.previousReceipts[2] },
        ]
      : [emptySeed(), emptySeed(), emptySeed()]
  );
  const [emptySlot, setEmptySlot] = React.useState<HardcopyReceiptSeed>(() =>
    existingCalibration?.emptyFirstReceipt ? { ...existingCalibration.emptyFirstReceipt } : emptySeed()
  );
  const [isSaving, setIsSaving] = React.useState(false);

  // Camera capture modal target ('prev-0' | 'prev-1' | 'prev-2' | 'empty')
  const [cameraTarget, setCameraTarget] = React.useState<string | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    if (existingCalibration) {
      setPrevSlots([
        { ...existingCalibration.previousReceipts[0] },
        { ...existingCalibration.previousReceipts[1] },
        { ...existingCalibration.previousReceipts[2] },
      ]);
      setEmptySlot({ ...existingCalibration.emptyFirstReceipt });
    } else {
      setPrevSlots([emptySeed(), emptySeed(), emptySeed()]);
      setEmptySlot(emptySeed());
    }
  }, [open, existingCalibration]);

  const stopCamera = React.useCallback(() => {
    if (videoRef.current?.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
    setCameraTarget(null);
  }, []);

  React.useEffect(() => {
    if (!open) stopCamera();
  }, [open, stopCamera]);

  const startCameraFor = async (target: string) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      setCameraTarget(target);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 100);
    } catch {
      toast({ variant: 'destructive', title: 'Camera Unavailable', description: 'Please upload a photo file instead.' });
    }
  };

  const captureForTarget = () => {
    if (!videoRef.current || !cameraTarget) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 1280;
    canvas.height = videoRef.current.videoHeight || 720;
    canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    const capturedAt = new Date().toISOString();

    if (cameraTarget === 'empty') {
      setEmptySlot((prev) => ({ ...prev, photoDataUrl: dataUrl, fileName: 'empty-receipt-camera.jpg', capturedAt }));
    } else if (cameraTarget.startsWith('prev-')) {
      const idx = Number(cameraTarget.replace('prev-', ''));
      setPrevSlots((prev) => {
        const copy: [HardcopyReceiptSeed, HardcopyReceiptSeed, HardcopyReceiptSeed] = [...prev] as any;
        copy[idx] = { ...copy[idx], photoDataUrl: dataUrl, fileName: `prev-receipt-${idx + 1}.jpg`, capturedAt };
        return copy;
      });
    }
    stopCamera();
  };

  const handleUploadFile = async (target: string, file?: File | null) => {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      const capturedAt = new Date().toISOString();
      if (target === 'empty') {
        setEmptySlot((prev) => ({ ...prev, photoDataUrl: compressed, fileName: file.name, capturedAt }));
      } else if (target.startsWith('prev-')) {
        const idx = Number(target.replace('prev-', ''));
        setPrevSlots((prev) => {
          const copy: [HardcopyReceiptSeed, HardcopyReceiptSeed, HardcopyReceiptSeed] = [...prev] as any;
          copy[idx] = { ...copy[idx], photoDataUrl: compressed, fileName: file.name, capturedAt };
          return copy;
        });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Upload Error', description: (err instanceof Error ? err.message : String(err)) || 'Could not process image.' });
    }
  };

  const validation = React.useMemo(
    () =>
      validateReceiptBookCalibration({
        previousReceipts: prevSlots,
        emptyFirstReceipt: emptySlot,
        existingBranchReceipts: branchReceipts,
        branchId,
      }),
    [prevSlots, emptySlot, branchReceipts, branchId]
  );

  const previewNextNumbers = React.useMemo(() => {
    if (!validation.valid || !validation.parsedEmpty || validation.parsedEmpty.numeric === null) return [];
    const { prefix, numeric, padLength } = validation.parsedEmpty;
    return [0, 1, 2].map((offset) => formatSequentialReceiptNo(prefix, numeric + offset, padLength));
  }, [validation]);

  const handleSaveCalibration = async () => {
    if (!validation.valid) {
      toast({ variant: 'destructive', title: 'Incomplete Calibration', description: validation.error });
      return;
    }

    const effectiveBranch = String(branchId || currentUserProfile?.branchId || 'central').trim();
    const calibrationId = `RB-${effectiveBranch}-${Date.now()}`;
    const record: CashReceiptBookCalibration = {
      id: calibrationId,
      branchId: effectiveBranch,
      seriesPrefix: validation.parsedEmpty?.prefix || '',
      previousReceipts: [
        { ...prevSlots[0], receiptNo: prevSlots[0].receiptNo.trim() },
        { ...prevSlots[1], receiptNo: prevSlots[1].receiptNo.trim() },
        { ...prevSlots[2], receiptNo: prevSlots[2].receiptNo.trim() },
      ],
      emptyFirstReceipt: {
        ...emptySlot,
        receiptNo: emptySlot.receiptNo.trim(),
      },
      calibratedAt: new Date().toISOString(),
      calibratedBy: currentUser?.uid || 'unknown',
      calibratedByName: currentUserProfile?.displayName || currentUserProfile?.name || currentUserRole || 'Cashier',
      status: 'active',
    };

    setIsSaving(true);
    try {
      // Save active calibration for branch in localStorage immediately (offline + instant sync)
      writeLocalReceiptBookCalibration(effectiveBranch, record);

      // Persist in Firestore system_settings & audit archive collection
      if (db) {
        await setDoc(doc(db, 'system_settings', `receipt_book_${effectiveBranch}`), record, { merge: true });
        await setDoc(doc(db, 'receipt_book_calibrations', calibrationId), record);
      }

      toast({
        title: 'Receipt Book Calibrated',
        description: `First cash receipt set to #${record.emptyFirstReceipt.receiptNo}. Subsequent receipts will auto-generate sequentially.`,
      });
      onCalibrated?.(record);
      onOpenChange(false);
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Calibration Save Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not save receipt book setup.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-black text-slate-900">
            <BookOpenCheck className="h-5 w-5 text-amber-600" />
            Hardcopy Cash Receipt Book Initialization
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600">
            Before starting cash fee collection, upload clear photos of your <strong>last 3 used hardcopy receipts</strong>{' '}
            and your <strong>first empty (blank) hardcopy receipt</strong>. The empty receipt number becomes your first auto-assigned cash receipt number.
          </DialogDescription>
        </DialogHeader>

        {cameraTarget && (
          <div className="rounded-2xl border border-slate-200 bg-slate-950 p-4 text-white space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Capturing Hardcopy Photo ({cameraTarget === 'empty' ? 'Empty First Receipt' : `Previous #${Number(cameraTarget.replace('prev-', '')) + 1}`})
              </span>
              <Button type="button" size="icon" variant="ghost" onClick={stopCamera} className="text-white hover:bg-white/10">
                <X className="h-4 w-4" />
              </Button>
            </div>
            <video ref={videoRef} className="w-full max-h-64 rounded-xl bg-black object-contain" autoPlay muted playsInline />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={stopCamera} className="text-slate-900 bg-white">
                Cancel
              </Button>
              <Button type="button" onClick={captureForTarget} className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black">
                Capture Photo
              </Button>
            </div>
          </div>
        )}

        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {prevSlots.map((slot, idx) => (
              <div key={idx} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="text-[10px] font-black uppercase bg-white">
                    Previous Receipt #{idx + 1}
                  </Badge>
                  {slot.photoDataUrl && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                </div>
                <div>
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Receipt No. *</Label>
                  <Input
                    value={slot.receiptNo}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPrevSlots((prev) => {
                        const copy: [HardcopyReceiptSeed, HardcopyReceiptSeed, HardcopyReceiptSeed] = [...prev] as any;
                        copy[idx] = { ...copy[idx], receiptNo: val };
                        return copy;
                      });
                    }}
                    placeholder={`e.g. ${10101 + idx}`}
                    className="h-9 mt-1 font-mono font-bold text-xs bg-white"
                  />
                </div>
                {slot.photoDataUrl ? (
                  <div className="relative h-28 w-full rounded-xl overflow-hidden border bg-white">
                    <Image src={slot.photoDataUrl} alt={`Previous receipt ${idx + 1}`} fill className="object-cover" />
                    <Button
                      type="button"
                      size="icon"
                      variant="destructive"
                      className="absolute top-1 right-1 h-6 w-6"
                      onClick={() =>
                        setPrevSlots((prev) => {
                          const copy: [HardcopyReceiptSeed, HardcopyReceiptSeed, HardcopyReceiptSeed] = [...prev] as any;
                          copy[idx] = { ...copy[idx], photoDataUrl: '', fileName: '' };
                          return copy;
                        })
                      }
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ) : (
                  <div className="h-28 rounded-xl border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-[11px] text-slate-400 gap-1">
                    <FileImage className="h-5 w-5" />
                    <span>Upload hardcopy photo</span>
                  </div>
                )}
                <div className="flex gap-1.5">
                  <label className="flex-1 cursor-pointer inline-flex items-center justify-center h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold gap-1">
                    <Upload className="h-3 w-3 text-sky-600" /> Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUploadFile(`prev-${idx}`, e.target.files?.[0])}
                    />
                  </label>
                  <Button type="button" variant="outline" size="sm" className="h-8 px-2.5 text-[11px] font-bold gap-1" onClick={() => startCameraFor(`prev-${idx}`)}>
                    <Camera className="h-3 w-3 text-sky-600" /> Cam
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {/* Empty First Receipt Card */}
          <div className="rounded-2xl border-2 border-amber-400 bg-amber-50/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Badge className="bg-amber-500 text-slate-950 font-black text-[10px] uppercase">
                  First Empty (Blank) Hardcopy Receipt — Sequence Starter *
                </Badge>
                <p className="text-xs text-slate-600 mt-1">
                  This blank leaf number becomes your <strong>very first receipt for Cash collection</strong>. Every receipt after it auto-generates cleanly.
                </p>
              </div>
              {emptySlot.photoDataUrl && (
                <Badge className="bg-emerald-600 text-white text-[10px] font-bold gap-1">
                  <ShieldCheck className="h-3 w-3" /> Photo Attached
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <div className="space-y-2.5">
                <div>
                  <Label className="text-[11px] font-black uppercase text-slate-700">Empty Receipt Number *</Label>
                  <Input
                    value={emptySlot.receiptNo}
                    onChange={(e) => setEmptySlot((prev) => ({ ...prev, receiptNo: e.target.value }))}
                    placeholder="e.g. 10104 or REC-10104"
                    className="h-10 mt-1 font-mono text-base font-black bg-white border-amber-300"
                  />
                </div>
                <div className="flex gap-2">
                  <label className="flex-1 cursor-pointer inline-flex items-center justify-center h-9 rounded-xl border border-amber-300 bg-white hover:bg-amber-50 text-xs font-bold gap-1.5">
                    <Upload className="h-3.5 w-3.5 text-amber-700" /> Upload Empty Receipt Photo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUploadFile('empty', e.target.files?.[0])}
                    />
                  </label>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 px-3 rounded-xl border-amber-300 bg-white text-xs font-bold gap-1.5"
                    onClick={() => startCameraFor('empty')}
                  >
                    <Camera className="h-3.5 w-3.5 text-amber-700" /> Capture
                  </Button>
                </div>
              </div>

              <div>
                {emptySlot.photoDataUrl ? (
                  <div className="relative h-36 w-full rounded-xl overflow-hidden border-2 border-amber-300 bg-white">
                    <Image src={emptySlot.photoDataUrl} alt="First empty receipt" fill className="object-contain" />
                    <Button
                      type="button"
                      size="icon"
                      variant="destructive"
                      className="absolute top-1.5 right-1.5 h-6 w-6"
                      onClick={() => setEmptySlot((prev) => ({ ...prev, photoDataUrl: '', fileName: '' }))}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ) : (
                  <div className="h-36 rounded-xl border-2 border-dashed border-amber-300 bg-white flex flex-col items-center justify-center text-xs text-amber-800/70 gap-1">
                    <FileImage className="h-6 w-6" />
                    <span>Upload clear photo of blank receipt leaf</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Live Validation / Sequence Preview */}
          {!validation.valid ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{validation.error}</span>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 space-y-1">
              <p className="font-black flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Ready — Auto-Generated Cash Sequence Preview:
              </p>
              <p className="font-mono font-bold text-sm">
                1st Collection: <span className="text-emerald-700">#{previewNextNumbers[0]}</span> → 2nd:{' '}
                <span>#{previewNextNumbers[1]}</span> → 3rd: <span>#{previewNextNumbers[2]}</span> …
              </p>
              {validation.warning && <p className="text-[11px] text-amber-800 font-semibold">{validation.warning}</p>}
            </div>
          )}
        </div>

        <DialogFooter className="pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!validation.valid || isSaving}
            onClick={handleSaveCalibration}
            className="bg-slate-900 hover:bg-slate-800 text-white font-black gap-1.5"
          >
            <ShieldCheck className="h-4 w-4 text-amber-400" />
            {isSaving ? 'Saving Book Calibration...' : 'Verify & Activate Receipt Sequence'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
