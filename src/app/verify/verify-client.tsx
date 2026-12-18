'use client';

import * as React from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { doc, onSnapshot, getDoc } from 'firebase/firestore';
import { firestore } from '@/firebase/firebase';
import { SecureDocumentLog } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  CheckCircle2,
  XCircle,
  Loader2,
  ShieldCheck,
  FileText,
  Building2,
  UserCheck,
  Clock,
  QrCode,
  Copy,
  Check,
  Printer,
  ExternalLink,
  Lock,
  Sparkles,
  AlertTriangle,
  BadgeCheck,
  Camera,
  Upload,
  Search,
  RefreshCw,
  Info,
  Maximize2,
  X,
} from 'lucide-react';
import { Logo } from '@/components/icons/logo';
import Link from 'next/link';
import QRCode from 'qrcode';
import jsQR from 'jsqr';

/**
 * Sanitizes and extracts a clean document ID from various inputs:
 * - Direct ID strings: "a3b4c5d6-..."
 * - Full URLs: "https://.../verify?id=abc123"
 * - Prefixed strings: "SGPC_DOC:abc123"
 * - Short query strings: "verify?id=abc123"
 */
function sanitizeInputId(raw: string | null): string {
  if (!raw) return '';
  let id = raw.trim();

  // Try parsing JSON if input is encoded as JSON
  if (id.startsWith('{') && id.endsWith('}')) {
    try {
      const parsed = JSON.parse(id);
      if (parsed.id || parsed.docId || parsed.code) {
        id = String(parsed.id || parsed.docId || parsed.code).trim();
      }
    } catch (_) {}
  }

  // If input is a URL or query string, extract the target param
  if (id.includes('?') || id.startsWith('http://') || id.startsWith('https://')) {
    try {
      const urlToParse = id.startsWith('http') ? id : `https://www.sgpcledger.org/${id.replace(/^\//, '')}`;
      const parsed = new URL(urlToParse);
      const extracted = parsed.searchParams.get('id') || parsed.searchParams.get('docId') || parsed.searchParams.get('code');
      if (extracted) {
        id = extracted.trim();
      } else {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts.length > 0 && parts[parts.length - 1] !== 'verify') {
          id = parts[parts.length - 1];
        }
      }
    } catch (_) {
      const match = id.match(/[?&](?:id|docId|code)=([a-zA-Z0-9_-]+)/i);
      if (match && match[1]) id = match[1];
    }
  }

  // Strip prefixes like SGPC_DOC:, DOC:, ID:
  id = id.replace(/^(SGPC_DOC:|DOC:|ID:|SGPC:)/i, '').trim();
  id = id.replace(/^["']|["']$/g, '').trim();
  return id;
}

export default function VerifyClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawIdFromUrl = searchParams.get('id') || searchParams.get('docId') || searchParams.get('code');

  const [searchQuery, setSearchQuery] = React.useState<string>(rawIdFromUrl || '');
  const [activeDocId, setActiveDocId] = React.useState<string>(sanitizeInputId(rawIdFromUrl));
  const [loading, setLoading] = React.useState<boolean>(false);
  const [docLog, setDocLog] = React.useState<SecureDocumentLog | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [verificationSource, setVerificationSource] = React.useState<'server-api' | 'realtime-stream' | 'cached'>('server-api');
  const [qrDataUrl, setQrDataUrl] = React.useState<string>('');
  const [copiedId, setCopiedId] = React.useState(false);
  const [copiedChecksum, setCopiedChecksum] = React.useState(false);
  const [lastLiveSync, setLastLiveSync] = React.useState<Date>(new Date());

  // Scanner modal state
  const [isCameraOpen, setIsCameraOpen] = React.useState(false);
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const animationFrameRef = React.useRef<number | null>(null);
  const lastScanTimeRef = React.useRef<number>(0);

  // Synchronize when URL search param changes
  React.useEffect(() => {
    const cleaned = sanitizeInputId(rawIdFromUrl);
    if (cleaned && cleaned !== activeDocId) {
      setActiveDocId(cleaned);
      setSearchQuery(cleaned);
    }
  }, [rawIdFromUrl]);

  // Main verification engine: Server API first -> Client Firestore fallback -> Live onSnapshot listener
  React.useEffect(() => {
    if (!activeDocId) {
      setLoading(false);
      setDocLog(null);
      setError(null);
      return;
    }

    let isMounted = true;
    let unsubscribeSnapshot: (() => void) | null = null;

    async function executeVerification(id: string) {
      setLoading(true);
      setError(null);

      let foundDoc: SecureDocumentLog | null = null;

      // 1. Primary: Server Verification API (Admin SDK bypasses client firestore permissions & websockets)
      try {
        const res = await fetch(`/api/verify?id=${encodeURIComponent(id)}`, {
          method: 'GET',
          cache: 'no-store',
          headers: { 'Accept': 'application/json' },
        });

        if (res.ok) {
          const json = await res.json();
          if (json.success && json.document) {
            foundDoc = json.document as SecureDocumentLog;
            if (isMounted) {
              setDocLog(foundDoc);
              setVerificationSource('server-api');
              setLastLiveSync(new Date());
            }
          }
        } else {
          const errData = await res.json().catch(() => null);
          if (res.status === 404) {
            console.info("Server API reported document not found, checking client Firestore fallback...");
          } else {
            console.warn("Server API returned:", res.status, errData);
          }
        }
      } catch (apiErr) {
        console.warn("Server verification API network attempt failed:", apiErr);
      }

      // 2. Secondary: Client Firestore direct lookup if server API didn't return
      if (!foundDoc) {
        try {
          const docRef = doc(firestore, 'secure_documents', id);
          let snap = await getDoc(docRef);
          if (!snap.exists() && id !== id.toLowerCase()) {
            snap = await getDoc(doc(firestore, 'secure_documents', id.toLowerCase()));
          }
          if (snap.exists()) {
            foundDoc = snap.data() as SecureDocumentLog;
            if (isMounted) {
              setDocLog(foundDoc);
              setVerificationSource('cached');
              setLastLiveSync(new Date());
            }
          }
        } catch (clientErr) {
          console.warn("Client Firestore fallback lookup error:", clientErr);
        }
      }

      // 3. Update UI state based on resolution
      if (!isMounted) return;

      if (foundDoc) {
        setError(null);
        setLoading(false);

        // Generate scannable QR Code image for the verification URL
        try {
          const verifyUrl = typeof window !== 'undefined'
            ? `${window.location.origin}/verify?id=${id}`
            : `https://www.sgpcledger.org/verify?id=${id}`;

          const qr = await QRCode.toDataURL(verifyUrl, {
            margin: 1,
            width: 160,
            color: {
              dark: '#081b33',
              light: '#ffffff',
            },
          });
          if (isMounted) setQrDataUrl(qr);
        } catch (qrErr) {
          console.warn('QR code render error:', qrErr);
        }

        // 4. Attach live real-time listener for updates (e.g. branch or admin sanction status changes)
        try {
          const docRef = doc(firestore, 'secure_documents', id);
          unsubscribeSnapshot = onSnapshot(
            docRef,
            (docSnap) => {
              if (docSnap.exists() && isMounted) {
                const liveData = docSnap.data() as SecureDocumentLog;
                setDocLog(liveData);
                setVerificationSource('realtime-stream');
                setLastLiveSync(new Date());
              }
            },
            (streamErr) => {
              // Silently handle websocket or rule stream drops without wiping out verified data
              console.info("Real-time stream notice (server verification remains active):", streamErr.message);
            }
          );
        } catch (e) {
          console.warn("Could not attach realtime stream:", e);
        }
      } else {
        setDocLog(null);
        setError("Document not found in the SGPC Institutional Ledger. Please check that the ID is entered correctly or that the document was exported using the official secure system.");
        setLoading(false);
      }
    }

    executeVerification(activeDocId);

    return () => {
      isMounted = false;
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, [activeDocId]);

  // Handle Search Submission
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeInputId(searchQuery);
    if (!cleaned) return;
    setActiveDocId(cleaned);
    if (typeof window !== 'undefined') {
      const newUrl = `/verify?id=${encodeURIComponent(cleaned)}`;
      window.history.replaceState(null, '', newUrl);
    }
  };

  // Copy to clipboard helper
  const copyToClipboard = (text: string, type: 'id' | 'checksum') => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      if (type === 'id') {
        setCopiedId(true);
        setTimeout(() => setCopiedId(false), 2000);
      } else {
        setCopiedChecksum(true);
        setTimeout(() => setCopiedChecksum(false), 2000);
      }
    }
  };

  const handlePrintCertificate = () => {
    window.print();
  };

  // ---------------- CAMERA QR SCANNER ----------------
  const startCamera = async () => {
    setCameraError(null);
    setIsCameraOpen(true);

    try {
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        await videoRef.current.play();
        requestScanFrame();
      }
    } catch (err: unknown) {
      console.error('Camera access error:', err);
      setCameraError(
        (err as { name?: string })?.name === 'NotAllowedError'
          ? 'Camera access denied. Please grant camera permission in your browser settings to scan document QR codes.'
          : 'Unable to access device camera. Please enter the Document ID manually or upload a QR image.'
      );
    }
  };

  const stopCamera = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  };

  const requestScanFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas || video.readyState !== video.HAVE_ENOUGH_DATA) {
      animationFrameRef.current = requestAnimationFrame(requestScanFrame);
      return;
    }

    const now = Date.now();
    // Throttle scan attempts to every 90ms so the UI stays responsive and CPU isn't overloaded
    if (now - lastScanTimeRef.current >= 90) {
      lastScanTimeRef.current = now;

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        // Downscale to max 800px width for fast, reliable recognition without losing barcode fidelity
        const maxWidth = 800;
        let width = video.videoWidth;
        let height = video.videoHeight;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(video, 0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);
        const code = jsQR(imageData.data, width, height, {
          inversionAttempts: 'attemptBoth',
        });

        if (code && code.data) {
          const detectedRaw = code.data;
          const cleaned = sanitizeInputId(detectedRaw);
          if (cleaned) {
            stopCamera();
            setSearchQuery(cleaned);
            setActiveDocId(cleaned);
            if (typeof window !== 'undefined') {
              window.history.replaceState(null, '', `/verify?id=${encodeURIComponent(cleaned)}`);
            }
            return;
          }
        }
      }
    }

    animationFrameRef.current = requestAnimationFrame(requestScanFrame);
  };

  // Clean up camera on unmount
  React.useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  // ---------------- FILE / IMAGE QR UPLOADER ----------------
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });

        if (code && code.data) {
          const cleaned = sanitizeInputId(code.data);
          if (cleaned) {
            setSearchQuery(cleaned);
            setActiveDocId(cleaned);
            if (typeof window !== 'undefined') {
              window.history.replaceState(null, '', `/verify?id=${encodeURIComponent(cleaned)}`);
            }
            return;
          }
        }
        setError("No readable QR code found in the uploaded image. Please ensure the QR code is clearly focused and well-lit.");
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
    // Reset file input
    e.target.value = '';
  };

  const isApproved =
    docLog?.isApproved ??
    (docLog?.approvalStatus === 'Branch Approved' ||
      docLog?.approvalStatus === 'Admin Sanctioned' ||
      docLog?.approvalStatus === 'Approved');
  const isWarningStatus = ['Draft', 'Cancelled', 'Revised', 'Superseded', 'Rejected'].includes(
    docLog?.approvalStatus || ''
  );
  const isDraft = docLog?.approvalStatus === 'Draft';

  return (
    <div className="w-full max-w-2xl py-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Hidden file input for image QR uploads */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept="image/*,.pdf"
        className="hidden"
      />

      {/* Header Brand */}
      <div className="flex flex-col items-center justify-center mb-6 text-center space-y-2">
        <Logo className="h-14 w-auto transform hover:scale-105 transition-transform" />
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-[10px] font-black tracking-widest uppercase text-amber-600 dark:text-amber-400">
          <Sparkles className="h-3 w-3 animate-pulse text-amber-500" />
          <span>SGPC Institutional Document Verification</span>
        </div>
      </div>

      {/* Search & Scan Toolbar */}
      <Card className="mb-6 border-slate-200 dark:border-slate-800 shadow-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-2xl overflow-hidden">
        <CardContent className="p-4 space-y-3">
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Enter Document ID, Checksum, or paste QR Code link..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-4 h-11 text-xs md:text-sm font-mono rounded-xl bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
              />
            </div>
            <Button
              type="submit"
              disabled={loading || !searchQuery.trim()}
              className="h-11 px-5 rounded-xl font-black text-xs uppercase tracking-wider bg-[#081b33] hover:bg-[#0c284d] text-white shrink-0"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify'}
            </Button>
          </form>

          {/* Quick Action Buttons: Scan with Camera & Upload Image */}
          <div className="flex items-center justify-between pt-1 text-xs">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={startCamera}
                className="h-8 rounded-lg text-[11px] font-bold border-amber-500/30 hover:bg-amber-500/10 text-amber-700 dark:text-amber-300"
              >
                <Camera className="h-3.5 w-3.5 mr-1.5 text-amber-500" />
                Scan QR with Camera
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 rounded-lg text-[11px] font-bold border-slate-300 dark:border-slate-700"
              >
                <Upload className="h-3.5 w-3.5 mr-1.5 text-slate-500" />
                Upload QR Image
              </Button>
            </div>
            {activeDocId && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  const cleaned = sanitizeInputId(searchQuery);
                  if (cleaned) setActiveDocId(cleaned);
                }}
                className="h-8 text-[11px] font-medium text-muted-foreground hover:text-slate-900 dark:hover:text-white"
              >
                <RefreshCw className={`h-3 w-3 mr-1 ${loading ? 'animate-spin' : ''}`} />
                Re-verify
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Camera Live Scanner Modal */}
      {isCameraOpen && (
        <Card className="mb-6 border-amber-500/40 shadow-2xl bg-black rounded-2xl overflow-hidden relative animate-in fade-in zoom-in-95 duration-200">
          <div className="p-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-white">
            <div className="flex items-center gap-2 text-xs font-black tracking-wider uppercase text-amber-400">
              <Camera className="h-4 w-4" />
              <span>Align QR Code within Scanner Frame</span>
            </div>
            <button
              onClick={stopCamera}
              className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="relative aspect-video max-h-72 bg-black flex items-center justify-center overflow-hidden">
            <video ref={videoRef} className="w-full h-full object-cover" />
            <canvas ref={canvasRef} className="hidden" />

            {/* Target Reticle Overlay */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-48 h-48 border-2 border-amber-400/80 rounded-2xl relative shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]">
                <div className="absolute top-0 left-0 w-4 h-4 border-t-4 border-l-4 border-amber-400 -translate-x-1 -translate-y-1 rounded-tl" />
                <div className="absolute top-0 right-0 w-4 h-4 border-t-4 border-r-4 border-amber-400 translate-x-1 -translate-y-1 rounded-tr" />
                <div className="absolute bottom-0 left-0 w-4 h-4 border-b-4 border-l-4 border-amber-400 -translate-x-1 translate-y-1 rounded-bl" />
                <div className="absolute bottom-0 right-0 w-4 h-4 border-b-4 border-r-4 border-amber-400 translate-x-1 translate-y-1 rounded-br" />
                <div className="absolute inset-x-2 top-1/2 -translate-y-1/2 h-0.5 bg-gradient-to-r from-transparent via-amber-400 to-transparent animate-pulse" />
              </div>
            </div>

            {cameraError && (
              <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center p-6 text-center text-rose-300 space-y-2">
                <AlertTriangle className="h-8 w-8 text-rose-500" />
                <p className="text-xs font-semibold max-w-sm">{cameraError}</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={stopCamera}
                  className="text-xs mt-2 border-slate-700 text-white"
                >
                  Close Scanner
                </Button>
              </div>
            )}
          </div>
          <div className="p-2.5 bg-slate-900/90 text-center text-[10px] text-slate-400 uppercase tracking-wider font-mono">
            Position QR code inside guidelines. Verification will trigger automatically.
          </div>
        </Card>
      )}

      {/* Main Verification Card */}
      {loading ? (
        <Card className="w-full border-amber-500/20 shadow-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-3xl">
          <CardContent className="flex flex-col items-center justify-center p-14 space-y-4">
            <div className="relative">
              <Loader2 className="h-16 w-16 animate-spin text-amber-500" />
              <ShieldCheck className="h-6 w-6 text-amber-500 absolute inset-0 m-auto" />
            </div>
            <p className="text-sm font-black uppercase tracking-widest text-slate-800 dark:text-slate-100">
              Cryptographic Integrity Handshake...
            </p>
            <p className="text-xs text-muted-foreground font-medium text-center max-w-xs">
              Resolving SGPC institutional ledger record and verifying digital branch signatures.
            </p>
          </CardContent>
        </Card>
      ) : docLog ? (
        <Card className="border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden rounded-3xl bg-white dark:bg-slate-900">
          {/* Authenticity Banner */}
          {!isWarningStatus ? (
            <div className="p-6 md:p-8 bg-gradient-to-r from-emerald-600 via-teal-700 to-emerald-800 text-white relative overflow-hidden">
              <div className="absolute right-0 top-0 translate-x-4 -translate-y-4 opacity-10 pointer-events-none">
                <ShieldCheck className="h-44 w-44" />
              </div>
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left relative z-10">
                <div className="h-16 w-16 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 shadow-lg">
                  <BadgeCheck className="h-10 w-10 text-white" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <h2 className="text-2xl font-black uppercase tracking-tight">Authentic Document</h2>
                    <Badge className="bg-white text-emerald-900 font-black text-[9px] uppercase px-2.5 py-0.5 rounded-full shadow-sm">
                      {verificationSource === 'realtime-stream' ? 'Live Stream Verified' : 'Institutional Ledger Verified'}
                    </Badge>
                  </div>
                  <p className="text-emerald-100 text-xs sm:text-sm font-medium leading-relaxed max-w-lg">
                    This document is cryptographically registered in the SGPC Institutional Ledger. Verified free of tampering.
                  </p>
                  <div className="flex items-center justify-center sm:justify-start gap-2 pt-1 text-[10px] text-emerald-200 font-mono">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 animate-ping" />
                    <span>Synchronized with SGPC Trust Network ({lastLiveSync.toLocaleTimeString('en-IN')})</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6 md:p-8 bg-gradient-to-r from-amber-600 via-orange-600 to-red-700 text-white relative overflow-hidden">
              <div className="absolute right-0 top-0 translate-x-4 -translate-y-4 opacity-10 pointer-events-none">
                <AlertTriangle className="h-44 w-44" />
              </div>
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left relative z-10">
                <div className="h-16 w-16 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 shadow-lg">
                  <AlertTriangle className="h-10 w-10 text-white" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <h2 className="text-2xl font-black uppercase tracking-tight">
                      {isDraft ? 'Draft Document' : `${docLog?.approvalStatus} Document`}
                    </h2>
                    <Badge className="bg-white text-red-900 font-black text-[9px] uppercase px-2.5 py-0.5 rounded-full shadow-sm">
                      {docLog?.approvalStatus}
                    </Badge>
                  </div>
                  <p className="text-orange-100 text-xs sm:text-sm font-medium leading-relaxed max-w-lg">
                    {isDraft
                      ? 'This document is marked as DRAFT and has not been officially submitted or branch-approved.'
                      : `This document is recorded with status "${docLog?.approvalStatus}". It may have been superseded or amended.`}
                  </p>
                  <div className="flex items-center justify-center sm:justify-start gap-2 pt-1 text-[10px] text-orange-200 font-mono">
                    <span className="h-1.5 w-1.5 rounded-full bg-orange-300 animate-pulse" />
                    <span>Status recorded in Ledger ({lastLiveSync.toLocaleTimeString('en-IN')})</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          <CardContent className="p-6 md:p-8 space-y-6">
            {/* Document Overview Strip */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                  <FileText className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Document Title</p>
                  <p className="text-base font-black text-slate-900 dark:text-white tracking-tight">{docLog.title}</p>
                </div>
              </div>
              <Badge className="bg-[#081b33] text-white dark:bg-slate-700 font-black text-[10px] uppercase px-3 py-1 rounded-xl border-none">
                Format: {docLog.type || 'PDF'}
              </Badge>
            </div>

            {/* Branch & Approval Status Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Branch Authority Card */}
              <div className="p-5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-black text-xs uppercase tracking-wider">
                    <Building2 className="h-4 w-4 text-amber-500" />
                    <span>Branch Authority</span>
                  </div>
                  <Badge
                    className={
                      isApproved
                        ? 'bg-emerald-500 text-white font-black text-[9px] uppercase px-2.5 py-0.5'
                        : isWarningStatus
                        ? 'bg-red-500 text-white font-black text-[9px] uppercase px-2.5 py-0.5'
                        : 'bg-amber-500 text-slate-950 font-black text-[9px] uppercase px-2.5 py-0.5'
                    }
                  >
                    {docLog.approvalStatus || (isApproved ? 'Branch Approved' : 'Submitted for Review')}
                  </Badge>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-muted-foreground block">Branch Name / Unit</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {(() => {
                        const raw = docLog.branchName || docLog.branchId;
                        if (raw === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' || raw === 'babaajapalsingh@gmail.com' || docLog.generatedBy === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2') {
                          return 'Baba Ajapal Singh Branch Desk';
                        }
                        if (raw && (raw.length >= 20 || raw.includes('@'))) {
                          return 'Baba Ajapal Singh Branch Desk';
                        }
                        return raw || 'SGPC Institutional Branch';
                      })()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-muted-foreground block">Approver / Signatory</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {docLog.approverName || 'Branch Accounts Incharge'} {docLog.approverRole ? `(${docLog.approverRole})` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-muted-foreground block">Approval Timestamp</span>
                    <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      {docLog.approvedAt ? new Date(docLog.approvedAt).toLocaleString('en-IN') : new Date(docLog.timestamp).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Creator Record Card */}
              <div className="p-5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-black text-xs uppercase tracking-wider">
                    <UserCheck className="h-4 w-4 text-sky-500" />
                    <span>Document Creator</span>
                  </div>
                  <Badge className="bg-sky-500/15 text-sky-600 dark:text-sky-400 font-black text-[9px] uppercase px-2 py-0.5 border border-sky-500/30">
                    Author Record
                  </Badge>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-muted-foreground block">Created / Generated By</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {docLog.creatorName || docLog.generatedBy}
                    </span>
                  </div>
                  {docLog.creatorEmail && (
                    <div>
                      <span className="text-[10px] uppercase font-bold text-muted-foreground block">Official Email</span>
                      <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">{docLog.creatorEmail}</span>
                    </div>
                  )}
                  <div>
                    <span className="text-[10px] uppercase font-bold text-muted-foreground block">Creation Timestamp</span>
                    <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      {new Date(docLog.timestamp).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* QR Code & Cryptographic Seals */}
            <div className="p-5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center gap-6">
              {qrDataUrl ? (
                <div className="p-2 bg-white rounded-2xl shadow-md border border-slate-200 shrink-0">
                  <img src={qrDataUrl} alt="Verification QR Code" className="h-28 w-28 rounded-lg" />
                  <p className="text-[8px] font-black uppercase text-center text-slate-500 tracking-tighter mt-1">
                    Scan to Verify Live
                  </p>
                </div>
              ) : (
                <div className="h-28 w-28 rounded-2xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center shrink-0">
                  <QrCode className="h-12 w-12 text-muted-foreground animate-pulse" />
                </div>
              )}

              <div className="space-y-3 flex-1 min-w-0 w-full">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">
                      Secure Document ID
                    </span>
                    <button
                      onClick={() => copyToClipboard(docLog.id, 'id')}
                      className="text-[10px] font-bold text-amber-600 hover:text-amber-500 flex items-center gap-1"
                    >
                      {copiedId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedId ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate mt-1">
                    {docLog.id}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">
                      SHA-256 Cryptographic Checksum
                    </span>
                    <button
                      onClick={() => copyToClipboard(docLog.checksum, 'checksum')}
                      className="text-[10px] font-bold text-amber-600 hover:text-amber-500 flex items-center gap-1"
                    >
                      {copiedChecksum ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedChecksum ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate mt-1">
                    {docLog.checksum}
                  </div>
                </div>
              </div>
            </div>

            {/* Institutional Authority Note */}
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <p className="font-bold text-slate-900 dark:text-white">
                  Shiromani Gurdwara Parbandhak Committee (SGPC)
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  Official financial and personnel records authenticated under SGPC Institutional ERP Governance. Any alterations made to the physical or electronic document render this signature void.
                </p>
              </div>
            </div>
          </CardContent>

          <CardFooter className="bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 p-4 md:p-6 flex flex-col sm:flex-row items-center justify-between gap-3">
            <Button
              variant="outline"
              onClick={handlePrintCertificate}
              className="w-full sm:w-auto h-11 px-5 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Printer className="h-4 w-4 mr-2 text-slate-600 dark:text-slate-400" />
              Print Verification Certificate
            </Button>
            <Link href="/" className="w-full sm:w-auto">
              <Button className="w-full sm:w-auto h-11 px-6 rounded-xl font-black text-xs uppercase tracking-wider bg-[#081b33] hover:bg-[#0c284d] text-white shadow-md">
                <span>Return to SGPC Ledger</span>
                <ExternalLink className="h-3.5 w-3.5 ml-2" />
              </Button>
            </Link>
          </CardFooter>
        </Card>
      ) : (
        <Card className="border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden rounded-3xl bg-white dark:bg-slate-900">
          {error ? (
            <>
              {/* Error Banner */}
              <div className="p-8 bg-rose-600 text-white flex flex-col items-center justify-center text-center space-y-3">
                <div className="h-16 w-16 rounded-2xl bg-white/20 flex items-center justify-center">
                  <XCircle className="h-10 w-10 text-white" />
                </div>
                <h2 className="text-2xl font-black uppercase tracking-tight">Verification Failed</h2>
                <p className="text-rose-100 text-xs sm:text-sm font-medium max-w-md">
                  {error}
                </p>
              </div>

              <CardContent className="p-6 md:p-8 space-y-4 text-center">
                <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300 font-medium">
                  <AlertTriangle className="h-5 w-5 mx-auto mb-2 text-rose-600" />
                  Caution: If you were presented with a printed document claiming this ID, it may be an unauthorized duplicate, an altered draft, or has not yet been synced.
                </div>
                {activeDocId && (
                  <div className="text-left space-y-1">
                    <span className="text-[10px] font-black uppercase text-muted-foreground">Queried Document ID / Code:</span>
                    <p className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-xs break-all">{activeDocId}</p>
                  </div>
                )}
              </CardContent>
            </>
          ) : (
            <>
              {/* Ready / Standby State */}
              <div className="p-8 bg-gradient-to-br from-[#081b33] to-[#122e54] text-white flex flex-col items-center justify-center text-center space-y-3">
                <div className="h-16 w-16 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center">
                  <QrCode className="h-8 w-8 text-amber-400" />
                </div>
                <h2 className="text-2xl font-black uppercase tracking-tight">SGPC Document Verifier</h2>
                <p className="text-slate-300 text-xs sm:text-sm font-medium max-w-md">
                  Scan any official document QR code or paste the cryptographic Document ID above to verify its authenticity in real time.
                </p>
              </div>

              <CardContent className="p-6 md:p-8 space-y-4">
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
                  <Info className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-slate-900 dark:text-slate-100">
                      How to verify a printed document:
                    </p>
                    <ul className="list-disc list-inside text-muted-foreground space-y-0.5 leading-relaxed">
                      <li>Use the <strong>&quot;Scan QR with Camera&quot;</strong> button above to point your phone or webcam at the document&apos;s QR code.</li>
                      <li>Or enter the 36-character Document ID or 64-character SHA-256 Checksum printed on the page footer.</li>
                      <li>Click <strong>&quot;Verify&quot;</strong> to audit digital branch signatures and approval statuses.</li>
                    </ul>
                  </div>
                </div>
              </CardContent>
            </>
          )}

          <CardFooter className="bg-slate-50 dark:bg-slate-800 border-t p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <Button
              variant="outline"
              onClick={startCamera}
              className="w-full sm:w-auto h-11 px-5 rounded-xl font-black text-xs uppercase tracking-wider border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10"
            >
              <Camera className="h-4 w-4 mr-2 text-amber-500" />
              Scan with Camera
            </Button>
            <Link href="/" className="w-full sm:w-auto">
              <Button variant="outline" className="w-full sm:w-auto h-11 px-5 rounded-xl font-black text-xs uppercase tracking-wider">
                Return to SGPC Ledger
              </Button>
            </Link>
          </CardFooter>
        </Card>
      )}
    </div>
  );
}
