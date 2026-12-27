'use client';

import React, { Suspense, useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import '@/app/login/portal-gallery.css';
import { useRouter, useSearchParams } from 'next/navigation';
import jsQR from 'jsqr';
import { 
  Building2, 
  Search, 
  ArrowLeft, 
  CreditCard, 
  GraduationCap, 
  ShieldCheck, 
  CheckCircle2, 
  QrCode, 
  Camera,
  CameraOff,
  User, 
  Loader2,
  AlertTriangle,
  HelpCircle,
  KeyRound,
  Sparkles,
  School,
  Check,
  X
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { SGPC_SCHOOLS_DIRECTORY, isSchoolPortalActive, fetchLiveSchoolsDirectory, SgpcSchoolDirectoryItem } from '@/lib/sgpc-schools-directory';

export const dynamic = 'force-dynamic';

function FeePortalLookupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  
  // Public homepage and directory links use ?branch= / ?schoolName=, so accept
  // both spellings instead of silently dropping the selected institution.
  const initialBranchId = searchParams?.get('branchId') || searchParams?.get('branch') || '';
  const initialSchoolName = searchParams?.get('school') || searchParams?.get('schoolName') || '';

  const [schools, setSchools] = useState<SgpcSchoolDirectoryItem[]>(SGPC_SCHOOLS_DIRECTORY);
  const [selectedBranchId, setSelectedBranchId] = useState(initialBranchId);

  useEffect(() => {
    fetchLiveSchoolsDirectory().then((list) => {
      if (Array.isArray(list) && list.length > 0) setSchools(list);
    });
  }, []);

  // Search mode: 'access_code' (official 8-char student code) vs 'roll_admission' (school + roll/admission)
  const [searchMode, setSearchMode] = useState<'access_code' | 'roll_admission'>('access_code');
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [studentIdInput, setStudentIdInput] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [foundStudentPreview, setFoundStudentPreview] = useState<{
    id: string;
    name: string;
    className: string;
    fatherName: string;
    admissionNo: string;
    branchId: string;
  } | null>(null);

  // Live Camera QR / Access Code Scanner State
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const [cameraScannerError, setCameraScannerError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const startCameraScanner = async () => {
    setCameraScannerError(null);
    setIsCameraScannerOpen(true);
    try {
      const constraints: MediaStreamConstraints = {
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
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
      console.error('Camera scanner access error:', err);
      setCameraScannerError(
        (err as { name?: string })?.name === 'NotAllowedError'
          ? 'Camera permission was denied. Please allow camera permissions to scan fee QR codes.'
          : 'Unable to access device camera. Please type the 8-character access code manually.'
      );
    }
  };

  const stopCameraScanner = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsCameraScannerOpen(false);
  };

  const requestScanFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState !== video.HAVE_ENOUGH_DATA) {
      animationFrameRef.current = requestAnimationFrame(requestScanFrame);
      return;
    }

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'attemptBoth' });
      if (code && code.data) {
        let detected = code.data.trim();
        // If it's a full URL like https://sgpcledger.org/pay/ABCDEF12
        if (detected.includes('/pay/')) {
          detected = detected.split('/pay/').pop()?.split('?')[0] || detected;
        }
        // Extract 8-char alphanumeric code if embedded
        const match = detected.match(/[A-HJ-NP-Z2-9]{8}/i) || detected.match(/[A-Z0-9]{8}/i);
        const codeToUse = match ? match[0].toUpperCase() : detected.toUpperCase();

        if (codeToUse.length === 8) {
          setAccessCodeInput(codeToUse);
          stopCameraScanner();
          // Trigger immediate lookup
          setTimeout(() => {
            handleDirectCodeLookup(codeToUse);
          }, 100);
          return;
        }
      }
    }
    animationFrameRef.current = requestAnimationFrame(requestScanFrame);
  };

  useEffect(() => {
    return () => {
      stopCameraScanner();
    };
  }, []);

  const handleDirectCodeLookup = async (code: string) => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/student-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'lookup-code', code: cleanCode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Student access code was not found. Please verify the code or search by Admission Number.');
      }
      const stId = data.studentId || data.student?.id;
      if (stId) {
        router.push(`/pay/${encodeURIComponent(stId)}`);
      } else {
        router.push(`/pay/${encodeURIComponent(cleanCode)}`);
      }
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : String(err)) || 'Unable to find student with this access code.');
      setLoading(false);
    }
  };

  const selectedSchool = useMemo(() => {
    if (selectedBranchId) {
      return schools.find(s => s.branchId === selectedBranchId || s.id === selectedBranchId) || null;
    }
    if (initialSchoolName) {
      return schools.find(s => s.name.toLowerCase().includes(initialSchoolName.toLowerCase())) || null;
    }
    return null;
  }, [selectedBranchId, initialSchoolName, schools]);

  const hasPortal = isSchoolPortalActive(selectedSchool);

  // Handle lookup by Student Access Code (8-character unique code)
  const handleAccessCodeLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = accessCodeInput.trim().toUpperCase();
    if (!cleanCode) {
      setError('Please enter the 8-character Student Access Code.');
      return;
    }
    if (cleanCode.length !== 8) {
      setError('Student access codes are exactly 8 alphanumeric characters (e.g. 8M4K2P9Q).');
      return;
    }

    setError('');
    setLoading(true);
    setFoundStudentPreview(null);

    try {
      const res = await fetch('/api/auth/student-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'lookup-code', code: cleanCode }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Student access code was not found. Please verify the code or search by Admission Number.');
      }

      const stId = data.studentId || data.student?.id;
      if (stId) {
        // Show student confirmation and route to payment
        router.push(`/pay/${encodeURIComponent(stId)}`);
      } else {
        // Fallback: route with cleanCode which the backend resolves
        router.push(`/pay/${encodeURIComponent(cleanCode)}`);
      }
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : String(err)) || 'Unable to find student with this access code.');
      setLoading(false);
    }
  };

  // Handle standard Roll No / Admission ID lookup
  const handleRollLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedSchool && !hasPortal) {
      setError('Fee portal features are not available for this school because it does not have an active registered branch ID.');
      return;
    }
    const cleanId = studentIdInput.trim();
    if (!cleanId) {
      setError('Please enter your Student Roll Number, Admission No, or Student ID.');
      return;
    }
    setError('');
    setLoading(true);
    // Route to the student payment ledger (API accepts roll number, admission number, or document ID)
    router.push(`/pay/${encodeURIComponent(cleanId)}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#00171f] text-slate-900 dark:text-slate-100 flex flex-col justify-between selection:bg-amber-500 selection:text-slate-950 transition-colors">
      
      {/* Top Header */}
      <header className="border-b border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#00141c]/95 backdrop-blur-md sticky top-0 z-50 px-4 py-3 sm:px-8 text-slate-900 dark:text-slate-100 shadow-sm">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-amber-800 dark:text-amber-400 hover:text-amber-900 dark:hover:text-amber-300 font-bold transition-colors">
            <ArrowLeft className="h-4 w-4" /> Back to Schools Directory
          </Link>
          <div className="flex items-center gap-2">
            <Badge className="bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-300 text-[10px] uppercase font-black tracking-wider">
              SGPC Branch Portal Gateway Desk
            </Badge>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-10 sm:py-16 space-y-8">
        
        {/* Hero Title */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 text-amber-900 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/60 px-3.5 py-1 rounded-full text-xs font-black shadow-sm">
            <QrCode className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" /> Branch-Authenticated Digital Fee Settlement
          </div>
          <h1 className="text-3xl sm:text-5xl font-black uppercase text-slate-950 dark:text-white tracking-tight">
            Online <span className="text-amber-700 dark:text-amber-400">Fee Payment</span> Portal
          </h1>
          <p className="text-slate-700 dark:text-slate-300 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed font-bold">
            Search for student fee records across the 53 SGPC constituent schools and colleges using either your ward&apos;s unique <strong>8-character Student Access Code</strong> or their <strong>Roll Number / Admission ID</strong>.
          </p>
        </div>

        {/* Selected School Banner */}
        {selectedSchool && (
          <div className={`border rounded-3xl p-5 sm:p-6 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
            hasPortal 
              ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-500/30 text-emerald-950 dark:text-emerald-100' 
              : 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-500/30 text-amber-950 dark:text-amber-100'
          }`}>
            <div className="flex items-start gap-4">
              <div className={`h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                hasPortal 
                  ? 'bg-emerald-100 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300' 
                  : 'bg-amber-100 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/30 text-amber-800 dark:text-amber-300'
              }`}>
                <Building2 className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Badge className={`text-[10px] font-bold uppercase ${
                    hasPortal 
                      ? 'bg-emerald-200 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-300 border-emerald-400/40' 
                      : 'bg-amber-200 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border-amber-400/40'
                  }`}>
                    {hasPortal ? 'Active Branch Portal' : 'Portal Setup Pending'}
                  </Badge>
                  {selectedSchool.branchId && (
                    <span className="text-[10px] font-mono font-bold text-emerald-800 dark:text-emerald-400">
                      Branch ID: {selectedSchool.branchId}
                    </span>
                  )}
                </div>
                <h2 className="text-base sm:text-lg font-black text-slate-950 dark:text-white">{selectedSchool.name}</h2>
                <p className="text-xs text-slate-700 dark:text-slate-300 font-bold">{selectedSchool.address}</p>
                <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-600 dark:text-slate-400 font-bold">
                  <span>Principal: {selectedSchool.principal}</span>
                  {selectedSchool.mobile && <span>• Tel: {selectedSchool.mobile}</span>}
                </div>
              </div>
            </div>

            <Link 
              href={`/school-enquiry?school=${encodeURIComponent(selectedSchool.name)}${selectedSchool.branchId ? `&branchId=${selectedSchool.branchId}` : ''}`}
              className="text-xs font-bold text-sky-700 dark:text-sky-400 hover:underline shrink-0"
            >
              Admission Enquiry Desk &rarr;
            </Link>
          </div>
        )}

        {/* Warning if school has no branch ID setup */}
        {selectedSchool && !hasPortal && (
          <div className="rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 p-5 space-y-3">
            <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300 font-black text-sm">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Fee Portal Feature Not Yet Active For This Branch</span>
            </div>
            <p className="text-xs text-amber-900 dark:text-amber-200/90 leading-relaxed font-bold">
              <strong>{selectedSchool.name}</strong> has not yet been assigned an active branch ID in the central SGPC Ledger. Digital fee portal features will be activated once the branch onboarding is completed by the Directorate of Education.
            </p>
            <div className="pt-1">
              <Link href={`/school-enquiry?school=${encodeURIComponent(selectedSchool.name)}`}>
                <Button size="sm" className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs gap-1.5 rounded-xl">
                  <GraduationCap className="h-4 w-4" /> Submit Admission Enquiry Instead
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* Lookup Card with Search Mode Tabs */}
        <Card className="border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900 shadow-2xl text-slate-900 dark:text-slate-100 rounded-3xl overflow-hidden">
          
          {/* Mode Switcher Tabs */}
          <div className="border-b border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-slate-950/60 p-2 sm:p-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSearchMode('access_code');
                setError('');
              }}
              className={`flex-1 py-2.5 px-3 rounded-2xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-all ${
                searchMode === 'access_code'
                  ? 'bg-amber-500 text-slate-950 shadow-md scale-[1.01]'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <KeyRound className="h-4 w-4" />
              <span>Search by Student Access Code</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchMode('roll_admission');
                setError('');
              }}
              className={`flex-1 py-2.5 px-3 rounded-2xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-all ${
                searchMode === 'roll_admission'
                  ? 'bg-amber-500 text-slate-950 shadow-md scale-[1.01]'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <User className="h-4 w-4" />
              <span>Search by Roll No / Admission ID</span>
            </button>
          </div>

          <CardHeader className="border-b border-slate-100 dark:border-white/5 pb-4 pt-6 px-6 sm:px-8">
            <CardTitle className="text-xl font-black flex items-center gap-2 text-slate-950 dark:text-white">
              {searchMode === 'access_code' ? (
                <>
                  <KeyRound className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                  Enter 8-Character Student Access Code
                </>
              ) : (
                <>
                  <Search className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                  Select School &amp; Roll Number
                </>
              )}
            </CardTitle>
            <CardDescription className="text-slate-600 dark:text-slate-300 font-bold text-xs">
              {searchMode === 'access_code'
                ? 'Direct global search across all SGPC schools. Your 8-character access code is printed on fee cards, admit cards, or sent via school SMS.'
                : 'Select your ward\'s institution from the directory and enter their Admission Number or Roll Number to open their fee ledger.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="p-6 sm:p-8">

            {/* MODE 1: ACCESS CODE SEARCH FORM */}
            {searchMode === 'access_code' && (
              <form onSubmit={handleAccessCodeLookup} className="space-y-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <KeyRound className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" /> 
                      Student Access Code (ਵਿਦਿਆਰਥੀ ਐਕਸੈਸ ਕੋਡ) *
                    </Label>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={isCameraScannerOpen ? stopCameraScanner : startCameraScanner}
                        className="h-7 px-2.5 text-xs font-black rounded-lg border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100/50 dark:hover:bg-amber-950/40 flex items-center gap-1.5"
                      >
                        {isCameraScannerOpen ? (
                          <>
                            <CameraOff className="h-3.5 w-3.5 text-rose-500" />
                            <span>Close Camera</span>
                          </>
                        ) : (
                          <>
                            <Camera className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Scan Access Code QR / Barcode</span>
                          </>
                        )}
                      </Button>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono font-bold hidden sm:inline">
                        8 CHARS
                      </span>
                    </div>
                  </div>

                  {/* Camera Scanner Viewfinder */}
                  {isCameraScannerOpen && (
                    <div className="relative rounded-2xl border-2 border-amber-500/60 bg-slate-950 p-3 overflow-hidden shadow-inner flex flex-col items-center">
                      <div className="w-full flex items-center justify-between pb-2 text-xs font-bold text-amber-300">
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                          Live Camera Scanner Active
                        </span>
                        <button
                          type="button"
                          onClick={stopCameraScanner}
                          className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="relative w-full max-w-sm aspect-video rounded-xl overflow-hidden bg-black flex items-center justify-center border border-amber-500/20">
                        <video
                          ref={videoRef}
                          className="w-full h-full object-cover"
                          autoPlay
                          playsInline
                          muted
                        />
                        <canvas ref={canvasRef} className="hidden" />

                        {/* Scanner Target Guide Overlay */}
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <div className="w-44 h-44 rounded-xl border-2 border-dashed border-amber-400 bg-amber-500/10 shadow-[0_0_0_9999px_rgba(0,0,0,0.5)] flex flex-col items-center justify-between p-2">
                            <span className="text-[10px] font-black uppercase text-amber-300 tracking-wider bg-black/60 px-1.5 py-0.5 rounded">
                              Align QR Code
                            </span>
                            <div className="w-full h-0.5 bg-amber-400 animate-pulse" />
                            <span className="text-[9px] font-mono font-bold text-amber-200 bg-black/60 px-1 py-0.5 rounded">
                              Auto-detects Code
                            </span>
                          </div>
                        </div>
                      </div>

                      {cameraScannerError ? (
                        <div className="w-full mt-2 p-2 bg-rose-950/80 border border-rose-600 rounded-xl text-rose-200 text-xs font-bold text-center">
                          {cameraScannerError}
                        </div>
                      ) : (
                        <p className="mt-2 text-[11px] text-amber-200/80 text-center font-medium">
                          Point your camera at the QR code on the Student ID / Fee Card to auto-fill.
                        </p>
                      )}
                    </div>
                  )}

                  <div className="relative">
                    <Input
                      autoFocus
                      required
                      maxLength={8}
                      value={accessCodeInput}
                      onChange={(e) => setAccessCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      placeholder="e.g. 8M4K2P9Q"
                      className="bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 h-14 text-xl sm:text-2xl font-mono font-black tracking-[0.25em] text-center px-4 focus-visible:ring-amber-500 rounded-2xl uppercase"
                    />
                    <div className="absolute right-4 top-4 text-amber-600 dark:text-amber-400">
                      <Sparkles className="h-6 w-6" />
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 font-bold">
                    No need to select a school. The access code automatically routes directly to your ward&apos;s verified branch fee ledger.
                  </p>
                </div>

                {error && (
                  <div className="rounded-2xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-xs text-rose-800 dark:text-rose-200 font-bold">
                    {error}
                  </div>
                )}

                <div className="pt-2">
                  <Button 
                    type="submit" 
                    disabled={loading || !accessCodeInput.trim()}
                    className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black h-12 text-sm uppercase tracking-wider gap-2 rounded-2xl shadow-lg shadow-amber-500/20 disabled:opacity-40"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Verifying Access Code...
                      </>
                    ) : (
                      <>
                        <CreditCard className="h-4 w-4" /> Open Fee Ledger &amp; Pay Fees
                      </>
                    )}
                  </Button>
                </div>
              </form>
            )}

            {/* MODE 2: ROLL NUMBER & SCHOOL SELECTOR FORM */}
            {searchMode === 'roll_admission' && (
              <form onSubmit={handleRollLookup} className="space-y-6">
                
                {/* Branch Selector Dropdown */}
                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" /> Select Institution / School *
                  </Label>
                  <select
                    value={selectedBranchId}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-900 dark:text-slate-100 font-bold focus:outline-none focus:ring-2 focus:ring-amber-500 transition-colors"
                  >
                    <option value="">-- Choose Institution from Directory ({schools.length} Total) --</option>
                    <optgroup label="Active Branch Portals (Live Fee Collection)">
                      {schools.filter(s => isSchoolPortalActive(s)).map((s) => (
                        <option key={s.id} value={s.branchId}>
                          ✓ {s.name} ({s.district}) — Live Fee Portal
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Institutions with Branch Onboarding Pending">
                      {schools.filter(s => !isSchoolPortalActive(s)).map((s) => (
                        <option key={s.id} value={s.id}>
                          • {s.name} ({s.district}) — [Onboarding Pending]
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                {/* Student Admission / Roll ID input */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" /> Student Roll Number / Admission ID *
                    </Label>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                      e.g. BAKS1772713745641 or Roll No
                    </span>
                  </div>
                  <div className="relative">
                    <Input
                      required
                      disabled={selectedSchool !== null && !hasPortal}
                      value={studentIdInput}
                      onChange={(e) => setStudentIdInput(e.target.value)}
                      placeholder={selectedSchool && !hasPortal ? "Portal inactive for this branch" : "Enter Student ID, Roll No, or Admission No"}
                      className="bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 h-12 text-base px-4 pr-12 focus-visible:ring-amber-500 rounded-2xl disabled:opacity-50 font-bold"
                    />
                    <div className="absolute right-3 top-3 text-slate-400">
                      <GraduationCap className="h-6 w-6" />
                    </div>
                  </div>
                </div>

                {error && (
                  <div className="rounded-2xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-xs text-rose-800 dark:text-rose-200 font-bold">
                    {error}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                  <Button 
                    type="submit" 
                    disabled={loading || (selectedSchool !== null && !hasPortal)}
                    className="w-full sm:w-auto flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black h-12 text-sm uppercase tracking-wider gap-2 rounded-2xl shadow-lg shadow-amber-500/20 disabled:opacity-40"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Verifying Records...
                      </>
                    ) : (
                      <>
                        <CreditCard className="h-4 w-4" /> Open Fee Ledger &amp; Pay Fees
                      </>
                    )}
                  </Button>

                  {selectedSchool && (
                    <Link
                      href={`/school-enquiry?school=${encodeURIComponent(selectedSchool.name)}${selectedSchool.branchId ? `&branchId=${selectedSchool.branchId}` : ''}`}
                      className="w-full sm:w-auto"
                    >
                      <Button 
                        type="button" 
                        variant="outline" 
                        className="w-full sm:w-auto border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 h-12 text-xs font-bold rounded-2xl"
                      >
                        Admission Enquiry
                      </Button>
                    </Link>
                  )}
                </div>
              </form>
            )}

            {/* Quick Demo Lookup Helper */}
            <div className="mt-8 pt-6 border-t border-slate-200 dark:border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400 font-bold">
              <div className="flex items-center gap-2 flex-wrap">
                <HelpCircle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Active branch portal demo:</span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchMode('roll_admission');
                    setStudentIdInput('BAKS1772713745641');
                    setSelectedBranchId('baba_ajapal_singh');
                    setError('');
                  }}
                  className="text-amber-800 dark:text-amber-300 hover:underline font-mono bg-amber-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-amber-300 dark:border-white/10 cursor-pointer"
                >
                  Roll: BAKS1772713745641
                </button>
              </div>
              <div className="text-slate-600 dark:text-slate-400 text-[11px] font-bold">
                Instant bank verification &bull; Cryptographic digital receipt
              </div>
            </div>

          </CardContent>
        </Card>

        {/* Security & Features Trust Badges (Theme-Aware, High-Contrast) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 rounded-3xl p-5 text-center shadow-lg">
            <ShieldCheck className="h-7 w-7 text-amber-600 dark:text-amber-400 mx-auto mb-2" />
            <h3 className="text-xs font-black text-slate-950 dark:text-white uppercase tracking-wider">SGPC Audited Gateway</h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 font-bold mt-1">Direct settlement into certified institutional bank accounts</p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 rounded-3xl p-5 text-center shadow-lg">
            <QrCode className="h-7 w-7 text-sky-600 dark:text-sky-400 mx-auto mb-2" />
            <h3 className="text-xs font-black text-slate-950 dark:text-white uppercase tracking-wider">Zero Transaction Surcharge</h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 font-bold mt-1">Universal UPI QR code for Google Pay, BHIM, and Paytm</p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 rounded-3xl p-5 text-center shadow-lg">
            <CheckCircle2 className="h-7 w-7 text-emerald-600 dark:text-emerald-400 mx-auto mb-2" />
            <h3 className="text-xs font-black text-slate-950 dark:text-white uppercase tracking-wider">Instant Official Receipt</h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 font-bold mt-1">Cryptographically stamped PDF receipt with verification QR</p>
          </div>
        </div>

      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-white/10 py-6 text-center text-xs text-slate-600 dark:text-slate-400 font-bold">
        Directorate of Education &bull; , Sri Amritsar
      </footer>
    </div>
  );
}

export default function FeePortalLookupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gradient-to-br from-[#061321] via-[#0b2842] to-[#061321] flex items-center justify-center text-[#f5d98b]">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      }
    >
      <div className="sgpc-auth-orbital-stage" aria-hidden="true">
        <div className="sgpc-login-3d-ring" />
      </div>
      <div className="relative z-10">
        <FeePortalLookupContent />
      </div>
    </Suspense>
  );
}
