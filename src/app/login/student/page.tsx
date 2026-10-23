'use client';

import { useState, useEffect } from 'react';
import { signInWithCustomToken } from 'firebase/auth';
import { useAuth, useUser, firestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { GraduationCap, Lock, ShieldCheck, ArrowLeft, BookOpen, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/icons/logo';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';

export default function StudentLoginPage() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [accessCode, setAccessCode] = useState('');
  const [studentName, setStudentName] = useState('');
  const [className, setClassName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [parentPasscode, setParentPasscode] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const router = useRouter();
  const { user, loading } = useUser();
  const { toast } = useToast();
  const auth = useAuth();

  useEffect(() => {
    let active = true;
    const check = async () => {
      if (!loading && user) {
        try {
          const snap = await getDoc(doc(firestore, 'users', user.uid));
          if (!active) return;
          if (snap.exists()) {
            const role = snap.data()?.role;
            if (role === 'student') {
              router.push('/dashboard/student');
            } else {
              await import('firebase/auth').then(({ signOut }) => signOut(auth!));
              toast({ variant: 'destructive', title: 'Wrong Portal', description: 'This account is not a Student account.' });
            }
          }
        } catch (_) {}
      }
    };
    check();
    return () => { active = false; };
  }, [user, loading, router, auth, toast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || isSubmitting) return;
    if (step === 1) {
      if (accessCode.trim().length < 8) {
        toast({ variant: 'destructive', title: 'Access code required', description: 'Enter the complete access code printed on the school-issued credential sheet.' });
        return;
      }
      setStep(2);
      return;
    }

    setIsSubmitting(true);
    try {
      if (step === 2) {
        const response = await fetch('/api/auth/student-access', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'verify-details',
            code: accessCode.trim().toUpperCase(),
            studentName,
            className,
            fatherName,
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.success || !result.challengeId) {
          throw new Error(result.error || 'Student details could not be verified.');
        }
        setChallengeId(result.challengeId);
        setStep(3);
        toast({ title: 'Student Details Verified', description: 'Now enter the separate parent passcode from the school-issued PDF.' });
        return;
      }

      const response = await fetch('/api/auth/student-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify-passcode', challengeId, passcode: parentPasscode }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success || !result.customToken) {
        throw new Error(result.error || 'Parent passcode could not be verified.');
      }
      await signInWithCustomToken(auth, result.customToken);
      toast({ title: 'Verification Successful', description: 'Welcome to the Student / Parent Dashboard.' });
      router.push('/dashboard/student');
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Verification Failed',
        description: err.message || 'Check your details and try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const goBack = () => {
    if (step === 3) {
      setChallengeId('');
      setParentPasscode('');
      setStep(2);
      return;
    }
    if (step === 2) setStep(1);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center" style={{ background: '#090a0f' }}>
        <div className="flex flex-col items-center gap-4"><Logo /><p className="text-blue-400 text-sm font-medium animate-pulse">Verifying session...</p></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 relative overflow-hidden"
      style={{ background: 'linear-gradient(135deg, #050b14 0%, #0a1930 30%, #062b4f 60%, #050b14 100%)' }}>

      {/* Animated grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#3b82f6_1px,transparent_1px),linear-gradient(to_bottom,#3b82f6_1px,transparent_1px)] bg-[size:60px_60px] opacity-[0.03] pointer-events-none" />

      {/* Glowing orbs */}
      <div className="absolute top-[-5%] left-[15%] w-[700px] h-[700px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(59,130,246,0.15) 0%, transparent 70%)' }} />
      <div className="absolute bottom-[-10%] right-[8%] w-[500px] h-[500px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(96,165,250,0.1) 0%, transparent 70%)' }} />

      <div className="relative z-10 w-full max-w-[440px]">
        {/* Top Header */}
        <div className="flex items-center justify-between gap-3 mb-6">
          <Link href="/login" aria-label="SGPC Ledger login portals" className="transition-transform hover:scale-[1.02]">
            <Logo size="sm" className="shadow-lg" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-white/80 shadow-sm transition-all duration-200 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            aria-label="Back to login and all portals"
          >
            <span aria-hidden="true">←</span>
            Back to Login · All Portals
          </Link>
        </div>

        {/* Card */}
        <div className="relative rounded-[28px] overflow-hidden shadow-2xl"
          style={{ background: 'rgba(255,255,255,0.03)', backdropFilter: 'blur(24px)', border: '1px solid rgba(59,130,246,0.2)', boxShadow: '0 0 60px rgba(59,130,246,0.08), 0 32px 64px rgba(0,0,0,0.5)' }}>

          {/* Top accent bar */}
          <div className="h-1 w-full bg-gradient-to-r from-blue-700 via-sky-400 to-blue-500" />

          <div className="p-8 pt-7">
            {/* Header */}
            <div className="flex flex-col items-center gap-4 mb-7">
              <div className="relative">
                <div className="absolute inset-0 rounded-2xl blur-xl opacity-60"
                  style={{ background: 'radial-gradient(circle, rgba(59,130,246,0.6) 0%, transparent 70%)' }} />
                <div className="relative w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg"
                  style={{ background: 'linear-gradient(135deg, rgba(59,130,246,0.2) 0%, rgba(96,165,250,0.1) 100%)', border: '1px solid rgba(59,130,246,0.4)' }}>
                  <GraduationCap className="h-8 w-8 text-blue-400" />
                </div>
              </div>

              <div className="text-center space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-blue-500/30 bg-blue-500/10 text-blue-400 text-[10px] font-black uppercase tracking-[2px]">
                  <GraduationCap className="h-3 w-3" />
                  <span>Student Portal</span>
                </div>
                <h1 className="text-3xl font-black text-white tracking-tight">Student / Parent Login</h1>
                <p className="text-white/40 text-xs font-semibold leading-relaxed">
                  Verify student details · Parent passcode · Secure dashboard
                </p>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-[2px] text-blue-300/80">
                <span>{step === 1 ? 'Step 1 of 3 · Access Code' : step === 2 ? 'Step 2 of 3 · Student Verification' : 'Step 3 of 3 · Parent Passcode'}</span>
                {step > 1 && <button type="button" onClick={goBack} className="text-blue-300 hover:text-white inline-flex items-center gap-1"><ArrowLeft className="h-3 w-3" /> Back</button>}
              </div>

              {step === 1 && (
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-400/70">Student Access Code</Label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none"><BookOpen className="h-4 w-4 text-white/30" /></div>
                    <Input autoFocus type="text" autoComplete="off" placeholder="e.g. STU-BRANCH-XXXXXXXX" value={accessCode} onChange={e => setAccessCode(e.target.value.toUpperCase())} required disabled={isSubmitting} className="h-12 pl-11 rounded-xl text-white placeholder:text-white/20 font-mono uppercase" style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)' }} />
                  </div>
                  <p className="text-xs text-white/45">Enter the access code issued by your school. Your details will be verified before the parent passcode step.</p>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-400/70">Student Full Name</Label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none"><Users className="h-4 w-4 text-white/30" /></div>
                      <Input autoFocus value={studentName} onChange={e => setStudentName(e.target.value)} placeholder="Enter name as registered with school" required disabled={isSubmitting} className="h-12 pl-11 rounded-xl text-white placeholder:text-white/20" style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)' }} />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-400/70">Class</Label>
                    <Input value={className} onChange={e => setClassName(e.target.value)} placeholder="Enter current class (e.g. Class 5)" required disabled={isSubmitting} className="h-12 rounded-xl text-white placeholder:text-white/20" style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)' }} />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-400/70">Father's Name</Label>
                    <Input value={fatherName} onChange={e => setFatherName(e.target.value)} placeholder="Enter father's name as registered" required disabled={isSubmitting} className="h-12 rounded-xl text-white placeholder:text-white/20" style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)' }} />
                  </div>
                  <p className="text-xs text-white/45">All three details must match the school record before you can enter the parent passcode.</p>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-3 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3">
                    <ShieldCheck className="h-5 w-5 text-emerald-300" />
                    <p className="text-xs text-emerald-100">Student details verified. Enter the separate 8-character parent passcode from the PDF.</p>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-400/70">Parent Passcode</Label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none"><Lock className="h-4 w-4 text-white/30" /></div>
                      <Input autoFocus type="text" inputMode="text" autoComplete="one-time-code" maxLength={8} placeholder="8-character passcode" value={parentPasscode} onChange={e => setParentPasscode(e.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, ''))} required disabled={isSubmitting} className="h-12 pl-11 rounded-xl text-white placeholder:text-white/20 font-mono tracking-[0.3em] uppercase text-center" style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)' }} />
                    </div>
                  </div>
                  <p className="text-xs text-white/45">For your protection, the parent passcode is checked securely and is limited to five attempts per verification.</p>
                </div>
              )}

              <div className="pt-2">
                <Button type="submit" disabled={isSubmitting || (step === 1 && accessCode.trim().length < 8) || (step === 3 && parentPasscode.length !== 8)} className="w-full h-12 rounded-xl text-white font-black text-sm uppercase tracking-wider transition-all active:scale-[0.98]" style={{ background: 'linear-gradient(135deg, #1d4ed8 0%, #3b82f6 50%, #2563eb 100%)', boxShadow: '0 8px 32px rgba(59,130,246,0.25)' }}>
                  {isSubmitting ? (
                    <span className="flex items-center gap-2"><span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Verifying...</span>
                  ) : (
                    <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" />{step === 1 ? 'Continue' : step === 2 ? 'Verify Student Details' : 'Verify Passcode & Continue'}</span>
                  )}
                </Button>
              </div>
            </form>
            <p className="mt-6 border-t border-white/5 pt-5 text-center text-xs font-semibold text-white/40">Keep the access code and parent passcode private. If credentials are lost, contact your school branch to reissue them.</p>
          </div>
        </div>

        <p className="text-center text-[9px] text-white/20 font-bold uppercase tracking-[3px] mt-6">
          SGPC Ledger · Student Portal
        </p>
      </div>
    </div>
  );
}
