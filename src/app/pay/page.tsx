'use client';

import React, { Suspense, useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { 
  Building2, 
  Search, 
  ArrowLeft, 
  CreditCard, 
  GraduationCap, 
  ShieldCheck, 
  CheckCircle2, 
  QrCode, 
  Phone, 
  User, 
  Sparkles, 
  Loader2,
  FileText,
  Lock,
  AlertTriangle,
  HelpCircle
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
  
  const initialBranchId = searchParams?.get('branchId') || '';
  const initialSchoolName = searchParams?.get('school') || '';

  const [schools, setSchools] = useState<SgpcSchoolDirectoryItem[]>(SGPC_SCHOOLS_DIRECTORY);
  const [selectedBranchId, setSelectedBranchId] = useState(initialBranchId);

  useEffect(() => {
    fetchLiveSchoolsDirectory().then((list) => {
      if (Array.isArray(list) && list.length > 0) setSchools(list);
    });
  }, []);
  const [studentIdInput, setStudentIdInput] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const selectedSchool = useMemo(() => {
    if (selectedBranchId) {
      return schools.find(s => s.branchId === selectedBranchId) || null;
    }
    if (initialSchoolName) {
      return schools.find(s => s.name.toLowerCase().includes(initialSchoolName.toLowerCase())) || null;
    }
    return null;
  }, [selectedBranchId, initialSchoolName]);

  const hasPortal = isSchoolPortalActive(selectedSchool);

  const handleLookup = (e: React.FormEvent) => {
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
    // Route to the student payment ledger
    router.push(`/pay/${encodeURIComponent(cleanId)}`);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-amber-500 selection:text-slate-950">
      
      {/* Top Header */}
      <header className="border-b border-amber-500/20 bg-slate-900/90 backdrop-blur-md sticky top-0 z-50 px-4 py-3 sm:px-8">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <Link href="/#schools-directory" className="inline-flex items-center gap-2 text-sm text-amber-300 hover:text-amber-200 transition-colors">
            <ArrowLeft className="h-4 w-4" /> Back to Schools Directory
          </Link>
          <div className="flex items-center gap-2">
            <Badge className="bg-amber-500/15 border-amber-500/30 text-amber-300 text-[10px] uppercase font-bold tracking-wider">
              SGPC Branch Portal Gateway Desk
            </Badge>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-10 sm:py-16 space-y-8">
        
        {/* Hero Title */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 text-amber-400 bg-amber-500/10 border border-amber-500/20 px-3 py-1 rounded-full text-xs font-semibold">
            <QrCode className="h-3.5 w-3.5" /> Branch-Authenticated Digital Fee Settlement
          </div>
          <h1 className="text-3xl sm:text-5xl font-black uppercase text-white tracking-tight">
            Online <span className="text-amber-400">Fee Payment</span> Portal
          </h1>
          <p className="text-slate-300 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
            Each SGPC school operates its unique portal setup linked to its branch ID. Online fee features are active for schools with a registered branch ledger.
          </p>
        </div>

        {/* Selected School Banner */}
        {selectedSchool && (
          <div className={`border rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
            hasPortal 
              ? 'bg-gradient-to-r from-emerald-950/40 via-slate-900 to-emerald-950/20 border-emerald-500/30' 
              : 'bg-gradient-to-r from-amber-950/40 via-slate-900 to-amber-950/20 border-amber-500/30'
          }`}>
            <div className="flex items-start gap-4">
              <div className={`h-12 w-12 rounded-xl flex items-center justify-center shrink-0 border ${
                hasPortal 
                  ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300' 
                  : 'bg-amber-500/20 border-amber-500/30 text-amber-300'
              }`}>
                <Building2 className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Badge className={`text-[10px] font-bold uppercase ${
                    hasPortal 
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30' 
                      : 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                  }`}>
                    {hasPortal ? 'Active Branch Portal' : 'Portal Setup Pending'}
                  </Badge>
                  {selectedSchool.branchId && (
                    <span className="text-[10px] font-mono text-emerald-400">
                      ID: {selectedSchool.branchId}
                    </span>
                  )}
                </div>
                <h2 className="text-base sm:text-lg font-bold text-white">{selectedSchool.name}</h2>
                <p className="text-xs text-slate-300">{selectedSchool.address}</p>
                <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-400">
                  <span>Principal: {selectedSchool.principal}</span>
                  {selectedSchool.mobile && <span>• Tel: {selectedSchool.mobile}</span>}
                </div>
              </div>
            </div>

            <Link 
              href={`/school-enquiry?school=${encodeURIComponent(selectedSchool.name)}${selectedSchool.branchId ? `&branchId=${selectedSchool.branchId}` : ''}`}
              className="text-xs font-semibold text-sky-400 hover:text-sky-300 underline underline-offset-4 shrink-0"
            >
              Admission Enquiry Desk &rarr;
            </Link>
          </div>
        )}

        {/* Warning if school has no branch ID setup */}
        {selectedSchool && !hasPortal && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-950/40 p-5 space-y-3">
            <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
              <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
              <span>Fee Portal Feature Not Yet Active For This Branch</span>
            </div>
            <p className="text-xs text-amber-200/90 leading-relaxed">
              <strong>{selectedSchool.name}</strong> has not yet been assigned an active branch ID in the central SGPC ledger. Digital fee portal features will be activated once the branch onboarding is completed by the Directorate of Education.
            </p>
            <div className="pt-1">
              <Link href={`/school-enquiry?school=${encodeURIComponent(selectedSchool.name)}`}>
                <Button size="sm" className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs gap-1.5">
                  <GraduationCap className="h-4 w-4" /> Submit Admission Enquiry Instead
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* Lookup Card */}
        <Card className="border border-white/10 bg-slate-900/90 shadow-2xl backdrop-blur-sm text-slate-100">
          <CardHeader className="border-b border-white/10 pb-4">
            <CardTitle className="text-xl font-bold flex items-center gap-2 text-white">
              <Search className="h-5 w-5 text-amber-400" /> Enter Student Roll / Admission No
            </CardTitle>
            <CardDescription className="text-slate-400">
              Provide your ward&apos;s Admission Number or Student Roll Number to open their live fee ledger and pay securely.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleLookup} className="space-y-6">
              
              {/* Branch Selector Dropdown */}
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase text-slate-300 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-amber-400" /> Select Institution / School *
                </Label>
                <select
                  value={selectedBranchId}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-400 transition-colors"
                >
                  <option value="">-- Choose Institution --</option>
                  <optgroup label="Active Branch Portals (Live Fee Collection)">
                    {schools.filter(s => isSchoolPortalActive(s)).map((s) => (
                      <option key={s.id} value={s.branchId}>
                        ✓ {s.name} ({s.district}) - Live Portal
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Institutions with Branch Onboarding Pending">
                    {schools.filter(s => !isSchoolPortalActive(s)).map((s) => (
                      <option key={s.id} value={s.id}>
                        • {s.name} ({s.district}) - [Portal Pending]
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {/* Student Admission / Roll ID input */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold uppercase text-slate-300 flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-amber-400" /> Student Roll Number / Admission ID *
                  </Label>
                  <span className="text-[11px] text-slate-400">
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
                    className="bg-slate-950 border-slate-700 text-white placeholder:text-slate-500 h-12 text-base px-4 pr-12 focus-visible:ring-amber-500 disabled:opacity-50"
                  />
                  <div className="absolute right-3 top-3 text-slate-500">
                    <GraduationCap className="h-6 w-6" />
                  </div>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-300">
                  {error}
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                <Button 
                  type="submit" 
                  disabled={loading || (selectedSchool !== null && !hasPortal)}
                  className="w-full sm:w-auto flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black h-12 text-sm uppercase tracking-wider gap-2 shadow-lg shadow-amber-500/20 disabled:opacity-40"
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
                      className="w-full sm:w-auto border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white h-12 text-xs font-semibold"
                    >
                      Admission Enquiry
                    </Button>
                  </Link>
                )}
              </div>
            </form>

            {/* Quick Demo Lookup Helper */}
            <div className="mt-8 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-amber-400 shrink-0" />
                <span>Active branch portal demo:</span>
                <button
                  type="button"
                  onClick={() => {
                    setStudentIdInput('BAKS1772713745641');
                    setSelectedBranchId('baba_ajapal_singh');
                    setError('');
                  }}
                  className="text-amber-300 hover:underline font-mono bg-slate-800 px-2 py-0.5 rounded"
                >
                  BAKS1772713745641
                </button>
              </div>
              <div className="text-slate-500 text-[11px]">
                Instant bank verification &bull; Recognized digital voucher
              </div>
            </div>

          </CardContent>
        </Card>

        {/* Security & Features Trust Badges */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 text-center">
            <ShieldCheck className="h-6 w-6 text-amber-400 mx-auto mb-2" />
            <h3 className="text-xs font-bold text-white uppercase">SGPC Audited Gateway</h3>
            <p className="text-[11px] text-slate-400 mt-1">Direct settlement into certified institutional bank accounts</p>
          </div>
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 text-center">
            <QrCode className="h-6 w-6 text-sky-400 mx-auto mb-2" />
            <h3 className="text-xs font-bold text-white uppercase">Zero Transaction Surcharge</h3>
            <p className="text-[11px] text-slate-400 mt-1">Universal UPI QR code for Google Pay, PhonePe, and Paytm</p>
          </div>
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 text-center">
            <CheckCircle2 className="h-6 w-6 text-emerald-400 mx-auto mb-2" />
            <h3 className="text-xs font-bold text-white uppercase">Instant Official Receipt</h3>
            <p className="text-[11px] text-slate-400 mt-1">Cryptographically stamped PDF receipt with verification QR</p>
          </div>
        </div>

      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 py-6 text-center text-xs text-slate-500">
        Directorate of Education &bull; Shiromani Gurdwara Parbandhak Committee, Sri Amritsar
      </footer>
    </div>
  );
}

export default function FeePortalLookupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center text-amber-400">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      }
    >
      <FeePortalLookupContent />
    </Suspense>
  );
}
