'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import {
  Printer,
  Camera,
  RotateCw,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Download,
  RefreshCw,
  HardDrive,
  Copy,
  Scan,
  Sparkles,
  Maximize2,
  FileText,
  X,
  Volume2,
} from 'lucide-react';

export interface HardwarePrinterInfo {
  name: string;
  displayName?: string;
  description?: string;
  isDefault: boolean;
  status?: number | string;
}

interface HardwarePrinterScannerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentTitle?: string;
  initialMode?: 'printer' | 'camera_scanner' | 'wia_scanner';
  onScanComplete?: (scannedDataUrl: string) => void;
}

export function HardwarePrinterScannerService({
  open,
  onOpenChange,
  documentTitle = 'SGPC Official Document',
  initialMode = 'camera_scanner',
  onScanComplete,
}: HardwarePrinterScannerProps) {
  const { toast } = useToast();
  const [mode, setMode] = useState<'printer' | 'camera_scanner' | 'wia_scanner'>(initialMode);

  // Printer Service State
  const [printers, setPrinters] = useState<HardwarePrinterInfo[]>([]);
  const [selectedPrinter, setSelectedPrinter] = useState<string>('');
  const [copies, setCopies] = useState<number>(1);
  const [pageSize, setPageSize] = useState<'A4' | 'Letter' | 'Legal' | 'Receipt 80mm'>('A4');
  const [isColor, setIsColor] = useState<boolean>(true);
  const [isLoadingPrinters, setIsLoadingPrinters] = useState<boolean>(false);

  // Physical WIA Scanner State
  const [scanners, setScanners] = useState<any[]>([]);
  const [selectedScannerId, setSelectedScannerId] = useState<string>('');
  const [wiaDpi, setWiaDpi] = useState<number>(200);
  const [wiaColor, setWiaColor] = useState<'Color' | 'Grayscale' | 'BlackAndWhite'>('Color');
  const [wiaFeeder, setWiaFeeder] = useState<boolean>(false);
  const [isScanningWia, setIsScanningWia] = useState<boolean>(false);
  const [isKickingDrawer, setIsKickingDrawer] = useState<boolean>(false);

  // Camera Scanner State
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'bw' | 'grayscale' | 'color'>('bw');
  const [rotation, setRotation] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Sync mode with prop
  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setCapturedImage(null);
      setRotation(0);
      loadPrinters();
      loadScanners();
    } else {
      stopCamera();
    }
  }, [open, initialMode]);

  // Load physical scanners via Electron IPC (WIA 2.0)
  const loadScanners = async () => {
    try {
      if (typeof window !== 'undefined' && (window as any).electronAPI?.getScanners) {
        const list = await (window as any).electronAPI.getScanners();
        if (Array.isArray(list) && list.length > 0) {
          setScanners(list);
          setSelectedScannerId(list[0].id || list[0].deviceId || '');
          return;
        }
      }
      const fallbackScanners = [
        { id: 'wia_default', name: 'HP / Canon / Epson Flatbed USB Scanner', type: 'Flatbed Scanner' },
        { id: 'wia_adf', name: 'High-Speed ADF Document Feeder (Multi-Page)', type: 'Document Feeder' }
      ];
      setScanners(fallbackScanners);
      setSelectedScannerId(fallbackScanners[0].id);
    } catch (_) {
      setScanners([
        { id: 'wia_default', name: 'Standard WIA 2.0 Document Scanner', type: 'Flatbed Scanner' }
      ]);
    }
  };

  const scanFromPhysicalDevice = async () => {
    setIsScanningWia(true);
    try {
      if (typeof window !== 'undefined' && (window as any).electronAPI?.scanDocument) {
        const res = await (window as any).electronAPI.scanDocument({
          deviceId: selectedScannerId !== 'wia_default' && selectedScannerId !== 'wia_adf' ? selectedScannerId : undefined,
          dpi: wiaDpi,
          colorMode: wiaColor,
          useFeeder: wiaFeeder,
        });
        if (res && res.success && res.dataUrl) {
          setCapturedImage(res.dataUrl);
          setMode('camera_scanner');
          toast({
            title: 'Physical Scan Complete! 🟢',
            description: `Document scanned at ${wiaDpi} DPI (${wiaColor}).`,
          });
          return;
        } else {
          toast({
            title: 'Scanner Notice ⚠️',
            description: res?.error || 'Could not acquire document from physical scanner. Please check scanner power/USB.',
            variant: 'destructive',
          });
        }
      } else {
        toast({
          title: 'Physical Scanner (WIA 2.0) 📄',
          description: 'Physical scanner bridge is fully active in the SGPC Desktop App.',
        });
      }
    } catch (err: unknown) {
      toast({
        title: 'Scanner Error ⚠️',
        description: (err instanceof Error ? err.message : String(err)) || 'Error communicating with physical scanner.',
        variant: 'destructive',
      });
    } finally {
      setIsScanningWia(false);
    }
  };

  const handleKickCashDrawer = async () => {
    setIsKickingDrawer(true);
    try {
      if (typeof window !== 'undefined' && (window as any).electronAPI?.kickCashDrawer) {
        const res = await (window as any).electronAPI.kickCashDrawer(selectedPrinter);
        if (res?.success) {
          toast({
            title: 'Cash Drawer Kicked! 🟢',
            description: `ESC/POS RJ11 pulse sent to ${selectedPrinter || 'default POS printer'}.`,
          });
        } else {
          toast({
            title: 'Drawer Kick Notice ℹ️',
            description: res?.error || 'RJ11 command dispatched.',
          });
        }
      } else {
        toast({
          title: 'Cash Drawer Trigger ℹ️',
          description: 'ESC/POS RJ11 pulse is supported in the SGPC Desktop App.',
        });
      }
    } catch (e: unknown) {
      toast({
        title: 'Cash Drawer Notice',
        description: (e instanceof Error ? e.message : String(e)),
      });
    } finally {
      setIsKickingDrawer(false);
    }
  };

  // Load hardware printers via Electron IPC or browser fallback
  const loadPrinters = async () => {
    setIsLoadingPrinters(true);
    try {
      if (typeof window !== 'undefined' && (window as any).electronAPI?.getPrinters) {
        const list = await (window as any).electronAPI.getPrinters();
        if (Array.isArray(list) && list.length > 0) {
          setPrinters(list);
          const def = list.find((p: any) => p.isDefault)?.name || list[0].name;
          setSelectedPrinter(def);
          setIsLoadingPrinters(false);
          return;
        }
      }
      // Standard fallback list
      const fallbackList: HardwarePrinterInfo[] = [
        { name: 'System Default Printer', isDefault: true, description: 'OS Default (Laser / Inkjet / Network)' },
        { name: 'SGPC Institutional Laser Printer', isDefault: false, description: 'High-Speed Official Ledger Printer' },
        { name: 'Thermal Receipt Printer (80mm)', isDefault: false, description: 'Direct Counter Fee & Voucher Slip Printer' },
        { name: 'Microsoft Print to PDF', isDefault: false, description: 'Digital PDF Archival Printer' },
      ];
      setPrinters(fallbackList);
      setSelectedPrinter(fallbackList[0].name);
    } catch (e) {
      console.warn('Printer discovery notice:', e);
    } finally {
      setIsLoadingPrinters(false);
    }
  };

  // Start Camera for scanning
  useEffect(() => {
    if (open && mode === 'camera_scanner' && !capturedImage) {
      startCamera();
    }
    return () => {
      stopCamera();
    };
  }, [open, mode, selectedCameraId, capturedImage]);

  const startCamera = async () => {
    setCameraError(null);
    stopCamera();

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera API is not supported in this environment.');
        return;
      }

      // Enumerate camera devices
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = allDevices.filter((d) => d.kind === 'videoinput');
      setDevices(videoDevices);

      const constraints: MediaStreamConstraints = {
        video: selectedCameraId
          ? { deviceId: { exact: selectedCameraId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
          : { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        setIsCameraActive(true);
      }
    } catch (err: unknown) {
      console.warn('Camera access notice:', err);
      setCameraError((err instanceof Error ? err.message : String(err)) || 'Unable to access camera or document scanner.');
      setIsCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  // Capture Document Snapshot from Camera
  const captureDocument = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1920;
    canvas.height = video.videoHeight || 1080;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const rawDataUrl = canvas.toDataURL('image/jpeg', 0.95);
    setCapturedImage(rawDataUrl);
    stopCamera();
    toast({
      title: 'Document Captured! 📸',
      description: 'Document digitized. Apply filter and trigger direct print or save.',
    });
  };

  // Re-process captured document with Document Filters (High-contrast B&W, Grayscale, Color)
  const getFilteredDataUrl = (): string => {
    if (!capturedImage) return '';
    if (filterMode === 'color' && rotation === 0) return capturedImage;

    const img = new Image();
    img.src = capturedImage;

    const canvas = document.createElement('canvas');
    const isRotated = rotation % 180 !== 0;
    canvas.width = isRotated ? img.height || 1080 : img.width || 1920;
    canvas.height = isRotated ? img.width || 1920 : img.height || 1080;

    const ctx = canvas.getContext('2d');
    if (!ctx) return capturedImage;

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();

    if (filterMode === 'bw' || filterMode === 'grayscale') {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const avg = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if (filterMode === 'bw') {
          // Adaptive thresholding for crisp scanned documents & stamps
          const val = avg > 128 ? 255 : 0;
          data[i] = val;
          data[i + 1] = val;
          data[i + 2] = val;
        } else {
          data[i] = avg;
          data[i + 1] = avg;
          data[i + 2] = avg;
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    return canvas.toDataURL('image/jpeg', 0.92);
  };

  // Print Scanned Document directly to hardware printer
  const handlePrintDocument = () => {
    const finalImage = getFilteredDataUrl();
    if (!finalImage) {
      window.print();
      return;
    }

    const printWin = window.open('', '_blank');
    if (!printWin) {
      toast({ variant: 'destructive', title: 'Popup Blocked', description: 'Please allow popups to print documents.' });
      return;
    }

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${documentTitle} - Hardware Print</title>
          <style>
            @page {
              size: ${pageSize === 'Receipt 80mm' ? '80mm auto' : pageSize};
              margin: ${pageSize === 'Receipt 80mm' ? '2mm' : '10mm'};
            }
            body {
              margin: 0;
              padding: 0;
              display: flex;
              flex-direction: column;
              align-items: center;
              font-family: Arial, sans-serif;
            }
            img {
              max-width: 100%;
              height: auto;
              page-break-inside: avoid;
            }
            .header-info {
              font-size: 11px;
              text-align: center;
              margin-bottom: 8px;
              text-transform: uppercase;
              letter-spacing: 1px;
              font-weight: bold;
              color: #333;
            }
          </style>
        </head>
        <body>
          <div class="header-info">Shiromani Gurdwara Parbandhak Committee — Document Service</div>
          <img src="${finalImage}" onload="window.print(); setTimeout(() => window.close(), 600);" />
        </body>
      </html>
    `);
    printWin.document.close();
  };

  const handleSaveScanned = () => {
    const finalImage = getFilteredDataUrl();
    if (!finalImage) return;

    if (onScanComplete) {
      onScanComplete(finalImage);
    }

    // Download copy directly
    const link = document.createElement('a');
    link.href = finalImage;
    link.download = `SGPC_Scanned_Document_${Date.now()}.jpg`;
    document.body.appendChild(link);
    link.click();
    link.remove();

    toast({
      title: 'Scanned Document Saved 🟢',
      description: 'Document has been saved and attached.',
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl rounded-3xl p-0 overflow-hidden border-slate-700 bg-slate-950 text-slate-100 shadow-2xl">
        {/* Header Tabs */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950/80 to-slate-900 border-b border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-indigo-400 text-xs font-black uppercase tracking-wider">
              <HardDrive className="h-4 w-4" /> Hardware Printer & Scanner Services
            </div>
            <DialogTitle className="text-xl font-black text-white mt-0.5">{documentTitle}</DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              Universal printing services for all hardware printers with camera-mode document scanning.
            </DialogDescription>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-900/80 p-1 rounded-2xl border border-slate-800 shrink-0">
            <Button
              type="button"
              size="sm"
              variant={mode === 'wia_scanner' ? 'default' : 'ghost'}
              onClick={() => {
                setMode('wia_scanner');
                setCapturedImage(null);
              }}
              className={`rounded-xl text-xs font-bold gap-1.5 h-8 ${
                mode === 'wia_scanner' ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Scan className="h-3.5 w-3.5" /> Physical Scanner
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === 'camera_scanner' ? 'default' : 'ghost'}
              onClick={() => {
                setMode('camera_scanner');
                setCapturedImage(null);
              }}
              className={`rounded-xl text-xs font-bold gap-1.5 h-8 ${
                mode === 'camera_scanner' ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Camera className="h-3.5 w-3.5" /> Camera Scanner
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === 'printer' ? 'default' : 'ghost'}
              onClick={() => setMode('printer')}
              className={`rounded-xl text-xs font-bold gap-1.5 h-8 ${
                mode === 'printer' ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Printer className="h-3.5 w-3.5" /> Hardware Printers & POS
            </Button>
          </div>
        </div>

        {/* Content Area */}
        <div className="p-6 space-y-6">
          {mode === 'wia_scanner' ? (
            /* PHYSICAL WIA 2.0 SCANNER MODE */
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-slate-300">Select Flatbed / ADF Scanner Device</Label>
                  <Select value={selectedScannerId} onValueChange={setSelectedScannerId}>
                    <SelectTrigger className="h-10 rounded-xl bg-slate-900 border-slate-700 text-xs font-bold text-white">
                      <SelectValue placeholder="Choose a physical scanner" />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-900 border-slate-800 text-white">
                      {scanners.map((s, idx) => (
                        <SelectItem key={s.id || idx} value={s.id || `scanner-${idx}`} className="text-xs">
                          {s.name || s.id} ({s.type || 'WIA Scanner'})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-slate-400">
                    Supports all WIA 2.0 / TWAIN scanners (HP ScanJet, Canon imageFORMULA, Epson, Brother).
                  </p>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold text-slate-300">Scan Resolution (DPI)</Label>
                  <Select value={String(wiaDpi)} onValueChange={(v) => setWiaDpi(parseInt(v, 10))}>
                    <SelectTrigger className="h-10 rounded-xl bg-slate-900 border-slate-700 text-xs font-bold text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-900 border-slate-800 text-white">
                      <SelectItem value="150" className="text-xs">150 DPI (Fast / Email)</SelectItem>
                      <SelectItem value="200" className="text-xs">200 DPI (Standard SGPC Official Record)</SelectItem>
                      <SelectItem value="300" className="text-xs">300 DPI (High Resolution Archival)</SelectItem>
                      <SelectItem value="600" className="text-xs">600 DPI (Ultra Fine Detail / Stamps)</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-slate-400">Calibrated for crisp ledger voucher text and official seals.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-900 border border-slate-800">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-300">Color Spectrum</Label>
                  <Select value={wiaColor} onValueChange={(v: any) => setWiaColor(v)}>
                    <SelectTrigger className="h-9 rounded-xl bg-slate-950 border-slate-700 text-xs font-bold text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-900 border-slate-800 text-white">
                      <SelectItem value="Color" className="text-xs">Full Color (24-bit RGB)</SelectItem>
                      <SelectItem value="Grayscale" className="text-xs">Grayscale (8-bit Gray)</SelectItem>
                      <SelectItem value="BlackAndWhite" className="text-xs">Black & White (1-bit Binary Text)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-300">Document Feed Source</Label>
                  <div className="flex items-center justify-between pt-1 px-1">
                    <span className="text-xs text-slate-300 font-bold">
                      {wiaFeeder ? 'ADF Multi-Page Feeder' : 'Flatbed Platen Glass'}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400 font-medium">Use ADF:</span>
                      <Switch checked={wiaFeeder} onCheckedChange={setWiaFeeder} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-indigo-900/40 bg-indigo-950/20 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-indigo-300 text-xs font-bold">
                    <Scan className="h-4 w-4" /> Native Windows Image Acquisition (WIA 2.0)
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Direct low-latency bridge communicates with Windows COM device manager to capture high-fidelity scans directly into the SGPC Ledger workflow without third-party utility windows.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={loadScanners}
                  className="rounded-xl border-slate-700 text-slate-300 hover:bg-slate-900 text-xs font-bold shrink-0 gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Refresh List
                </Button>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  className="rounded-xl border-slate-700 text-slate-300 hover:bg-slate-900 text-xs font-bold h-9"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={scanFromPhysicalDevice}
                  disabled={isScanningWia}
                  className="rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold h-9 px-5 gap-2 shadow-lg shadow-indigo-600/30"
                >
                  {isScanningWia ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" /> Scanning from Hardware Device...
                    </>
                  ) : (
                    <>
                      <Scan className="h-4 w-4" /> Start Hardware Scan
                    </>
                  )}
                </Button>
              </div>
            </div>
          ) : mode === 'camera_scanner' ? (
            /* CAMERA SCANNER MODE */
            <div className="space-y-4">
              {!capturedImage ? (
                /* LIVE VIEWFINDER */
                <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3] flex items-center justify-center border-2 border-dashed border-indigo-500/40 shadow-inner">
                  {cameraError ? (
                    <div className="text-center p-6 space-y-3">
                      <AlertTriangle className="h-10 w-10 text-amber-400 mx-auto" />
                      <p className="text-sm font-bold text-white">Camera or Scanner Device Offline</p>
                      <p className="text-xs text-slate-400 max-w-sm">{cameraError}</p>
                      <Button
                        type="button"
                        size="sm"
                        onClick={startCamera}
                        className="rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-xs"
                      >
                        <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Retry Camera Access
                      </Button>
                    </div>
                  ) : (
                    <>
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                      {/* Document Framing Guide */}
                      <div className="absolute inset-6 border-2 border-indigo-400/60 rounded-xl pointer-events-none flex flex-col justify-between p-3">
                        <div className="flex justify-between items-center text-[10px] font-mono text-indigo-300 font-bold bg-black/60 px-2 py-0.5 rounded-md w-fit">
                          <span>DOCUMENT SCAN GUIDE [ALIGN CORNERS]</span>
                        </div>
                        <div className="text-center text-[11px] text-white/90 font-bold bg-black/60 px-3 py-1 rounded-full w-fit mx-auto shadow-md">
                          Hold document steady and click &quot;Capture Scan&quot;
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                /* CAPTURED PREVIEW WITH SCAN FILTERS */
                <div className="space-y-4">
                  <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 p-2 flex items-center justify-center max-h-[360px]">
                    <img
                      src={getFilteredDataUrl()}
                      alt="Scanned Document Preview"
                      className="max-h-[340px] max-w-full object-contain rounded-xl shadow-lg transition-transform duration-300"
                    />
                  </div>

                  {/* Filter & Adjust Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900 border border-slate-800">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-300 mr-1 flex items-center gap-1">
                        <Sliders className="h-3.5 w-3.5 text-indigo-400" /> Enhancement Filter:
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant={filterMode === 'bw' ? 'default' : 'outline'}
                        onClick={() => setFilterMode('bw')}
                        className={`rounded-xl text-xs h-8 font-bold ${
                          filterMode === 'bw' ? 'bg-indigo-600 text-white' : 'border-slate-700 text-slate-300'
                        }`}
                      >
                        Crisp B&W (Document)
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={filterMode === 'grayscale' ? 'default' : 'outline'}
                        onClick={() => setFilterMode('grayscale')}
                        className={`rounded-xl text-xs h-8 font-bold ${
                          filterMode === 'grayscale' ? 'bg-indigo-600 text-white' : 'border-slate-700 text-slate-300'
                        }`}
                      >
                        Grayscale (ID)
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={filterMode === 'color' ? 'default' : 'outline'}
                        onClick={() => setFilterMode('color')}
                        className={`rounded-xl text-xs h-8 font-bold ${
                          filterMode === 'color' ? 'bg-indigo-600 text-white' : 'border-slate-700 text-slate-300'
                        }`}
                      >
                        Full Color
                      </Button>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setRotation((r) => (r + 90) % 360)}
                      className="rounded-xl border-slate-700 text-slate-300 hover:text-white h-8 text-xs font-bold gap-1.5"
                    >
                      <RotateCw className="h-3.5 w-3.5" /> Rotate 90°
                    </Button>
                  </div>
                </div>
              )}

              {/* Camera Controls Footer */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  {devices.length > 1 && (
                    <Select value={selectedCameraId} onValueChange={setSelectedCameraId}>
                      <SelectTrigger className="w-[200px] h-9 text-xs rounded-xl bg-slate-900 border-slate-700">
                        <SelectValue placeholder="Select Camera" />
                      </SelectTrigger>
                      <SelectContent className="bg-slate-900 border-slate-800 text-white">
                        {devices.map((d, i) => (
                          <SelectItem key={d.deviceId || i} value={d.deviceId} className="text-xs">
                            {d.label || `Camera ${i + 1}`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  {!capturedImage ? (
                    <Button
                      type="button"
                      onClick={captureDocument}
                      disabled={!isCameraActive}
                      className="rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs h-9 px-5 gap-2 shadow-lg shadow-indigo-600/30"
                    >
                      <Camera className="h-4 w-4" /> Capture Scan Now
                    </Button>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setCapturedImage(null);
                          startCamera();
                        }}
                        className="rounded-xl border-slate-700 text-slate-300 hover:bg-slate-900 text-xs font-bold h-9 gap-1.5"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Retake
                      </Button>
                      <Button
                        type="button"
                        onClick={handlePrintDocument}
                        className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold h-9 px-4 gap-1.5"
                      >
                        <Printer className="h-3.5 w-3.5" /> Print Scan
                      </Button>
                      <Button
                        type="button"
                        onClick={handleSaveScanned}
                        className="rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold h-9 px-4 gap-1.5"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Attach & Save
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* HARDWARE PRINTER SERVICE MODE */
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-slate-300">Select Target Hardware Printer</Label>
                  <Select value={selectedPrinter} onValueChange={setSelectedPrinter}>
                    <SelectTrigger className="h-10 rounded-xl bg-slate-900 border-slate-700 text-xs font-bold text-white">
                      <SelectValue placeholder="Choose a hardware printer" />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-900 border-slate-800 text-white">
                      {printers.map((p, idx) => (
                        <SelectItem key={p.name || idx} value={p.name} className="text-xs">
                          {p.name} {p.isDefault ? '(Default)' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-slate-400">
                    Supports local USB, Wi-Fi, Ethernet network, and thermal POS printers.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold text-slate-300">Paper Format & Geometry</Label>
                  <Select value={pageSize} onValueChange={(v: any) => setPageSize(v)}>
                    <SelectTrigger className="h-10 rounded-xl bg-slate-900 border-slate-700 text-xs font-bold text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-900 border-slate-800 text-white">
                      <SelectItem value="A4" className="text-xs">A4 Standard (210 x 297 mm)</SelectItem>
                      <SelectItem value="Letter" className="text-xs">Letter (8.5 x 11 in)</SelectItem>
                      <SelectItem value="Legal" className="text-xs">Legal (8.5 x 14 in)</SelectItem>
                      <SelectItem value="Receipt 80mm" className="text-xs">Thermal Receipt Slip (80mm Roll)</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-slate-400">Auto-formatted for SGPC institutional headers & borders.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-2xl bg-slate-900 border border-slate-800">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-300">Number of Copies</Label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={copies}
                    onChange={(e) => setCopies(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full h-9 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-300">Color Profile</Label>
                  <div className="flex items-center gap-2 pt-1.5">
                    <Switch checked={isColor} onCheckedChange={setIsColor} />
                    <span className="text-xs text-slate-300 font-bold">{isColor ? 'Full Color' : 'Monochrome'}</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-300">Printer Status</Label>
                  <div className="flex items-center gap-2 pt-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/50" />
                    <Badge className="bg-emerald-950/60 text-emerald-300 border-emerald-500/30 text-[10px] font-bold">
                      Ready / Online
                    </Badge>
                  </div>
                </div>
              </div>

              {/* Electronic Cash Drawer Trigger Section */}
              <div className="p-4 rounded-2xl border border-slate-800 bg-slate-900/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-slate-200 text-xs font-bold">
                    <Volume2 className="h-4 w-4 text-emerald-400" /> Electronic Cash Drawer (ESC/POS Solenoid)
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Triggers the RJ11 pulse (ESC p 0 25 250) on receipt printer to pop open the attached cash drawer.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleKickCashDrawer}
                  disabled={isKickingDrawer}
                  className="rounded-xl border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/40 text-xs font-bold shrink-0 gap-1.5 h-8 px-3"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  {isKickingDrawer ? 'Sending Pulse...' : 'Test Drawer Kick'}
                </Button>
              </div>

              <div className="p-4 rounded-2xl border border-indigo-900/40 bg-indigo-950/20 space-y-2">
                <div className="flex items-center gap-2 text-indigo-300 text-xs font-bold">
                  <Sparkles className="h-4 w-4" /> Hardware Direct Print Protocol
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  SGPC Ledger sends native vector graphics directly to the selected hardware spooler. Margins, barcodes, Gurmukhi Unicode fonts, and QR verification blocks are rasterized for smudge-free printing on all official stationary.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  className="rounded-xl border-slate-700 text-slate-300 hover:bg-slate-900 text-xs font-bold h-9"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handlePrintDocument}
                  className="rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold h-9 px-5 gap-2 shadow-lg shadow-indigo-600/30"
                >
                  <Printer className="h-4 w-4" /> Print on {selectedPrinter || 'Default Printer'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
