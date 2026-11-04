'use client';

import React, { Suspense, useState, useMemo } from 'react';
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
  HelpCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { SGPC_SCHOOLS_DIRECTORY } from '@/lib/sgpc-schools-directory';

export const dynamic = 'force-dynamic';

function FeePortalLookupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  
  const initialBranchId = searchParams?.get('branchId') || '';
  const initialSchoolName = searchParams?.get('school') || '';

  const [selectedBranchId, setSelectedBranchId] = useState(initialBranchId);
  const [studentIdInput, setStudentIdInput] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const selectedSchool = useMemo(() => {
    if (selectedBranchId) {
      return SGPC_SCHOOLS_DIRECTORY.find(s => s.branchId === selectedBranchId) || null;
    }
    if (initialSchoolName) {
      return SGPC_SCHOOLS_DIRECTORY.find(s => s.name.toLowerCase().includes(initialSchoolName.toLowerCase())) || null;
    }
    return null;
  }, [selectedBranchId, initialSchoolName]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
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
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-amber-300 hover:text-amber-200 transition-colors">
            <ArrowLeft className="h-4 w-4" /> Back to SGPC Portal
          </Link>
          <div className="flex items-center gap-2">
            <Badge className="bg-amber-500/15 border-amber-500/30 text-amber-300 text-[10px] uppercase font-bold tracking-wider">
              SGPC Fee Recovery &amp; Payment Desk
            </Badge>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-10 sm:py-16 space-y-8">
        
        {/* Hero Title */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 text-amber-400 bg-amber-500/10 border border-amber-500/20 px-3 py-1 rounded-full text-xs font-semibold">
            <QrCode className="h-3.5 w-3.5" /> Zero-Fee Instant Digital Fee Settlement
          </div>
          <h1 className="text-3xl sm:text-5xl font-black uppercase text-white tracking-tight">
            Online <span className="text-amber-400">Fee Payment</span> Portal
          </h1>
          <p className="text-slate-300 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
            Directly pay tuition, transport, and term fees for all SGPC institutions via official UPI QR or instant digital gateway with automated receipt generation.
          </p>
        </div>

        {/* Selected School Banner if passed */}
        {selectedSchool && (
          <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-amber-950/30 border border-amber-500/30 rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-300">
                <Building2 className="h-6 w-6" />
              </div>
              <div>
                <Badge className="bg-amber-500/20 text-amber-300 border-amber-400/30 text-[10px] font-bold uppercase mb-1">
                  Selected Institution
                </Badge>
                <h2 className="text-base sm:text-lg font-bold text-white">{selectedSchool.name}</h2>
                <p className="text-xs text-slate-300">{selectedSchool.address}</p>
                <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-amber-200/80">
                  <span>Principal: {selectedSchool.principal}</span>
                  {selectedSchool.mobile && <span>• Tel: {selectedSchool.mobile}</span>}
                </div>
              </div>
            </div>
            <Link 
              href={`/school-enquiry?school=${encodeURIComponent(selectedSchool.name)}&branchId=${selectedSchool.branchId}`}
              className="text-xs font-semibold text-sky-400 hover:text-sky-300 underline underline-offset-4 shrink-0"
            >
              Need New Admission Enquiry? &rarr;
            </Link>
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
                  <option value="">-- Choose from 53 SGPC Institutions --</option>
                  {SGPC_SCHOOLS_DIRECTORY.map((s) => (
                    <option key={s.id} value={s.branchId}>
                      {s.name} ({s.district})
                    </option>
                  ))}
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
                    value={studentIdInput}
                    onChange={(e) => setStudentIdInput(e.target.value)}
                    placeholder="Enter Student ID, Roll No, or Admission No"
                    className="bg-slate-950 border-slate-700 text-white placeholder:text-slate-500 h-12 text-base px-4 pr-12 focus-visible:ring-amber-500"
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
                  disabled={loading}
                  className="w-full sm:w-auto flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black h-12 text-sm uppercase tracking-wider gap-2 shadow-lg shadow-amber-500/20"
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
                    href={`/school-enquiry?school=${encodeURIComponent(selectedSchool.name)}&branchId=${selectedSchool.branchId}`}
                    className="w-full sm:w-auto"
                  >
                    <Button 
                      type="button" 
                      variant="outline" 
                      className="w-full sm:w-auto border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white h-12 text-xs font-semibold"
                    >
                      New Admission Enquiry
                    </Button>
                  </Link>
                )}
              </div>
            </form>

            {/* Quick Demo Lookup Helper */}
            <div className="mt-8 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-amber-400 shrink-0" />
                <span>Example test admission voucher:</span>
                <button
                  type="button"
                  onClick={() => {
                    setStudentIdInput('BAKS1772713745641');
                    setSelectedBranchId('baba_ajapal_singh');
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

