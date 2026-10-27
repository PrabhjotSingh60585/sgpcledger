'use client';

import { useState, useEffect } from 'react';
import { signInWithCustomToken } from 'firebase/auth';
import { useAuth, useUser, firestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { GraduationCap, Lock, ShieldCheck, ArrowLeft, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/icons/logo';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';

type StudentSummary = { name: string; className: string; fatherName: string; admissionNo: string };

export default function StudentLoginPage() {
  const [step, setStep] = useState<1 | 2>(1);
  const [accessCode, setAccessCode] = useState('');
  const [student, setStudent] = useState<StudentSummary | null>(null);
  const [passcodeSet, setPasscodeSet] = useState(false);
  const [parentPasscode, setParentPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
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
          if (snap.exists() && snap.data()?.role === 'student') router.push('/dashboard/student');
          else if (snap.exists()) {
            await import('firebase/auth').then(({ signOut }) => signOut(auth!));
            toast({ variant: 'destructive', title: 'Wrong Portal', description: 'This account is not a Student account.' });
          }
        } catch (_) {}
      }
    };
    check();
    return () => { active = false; };
  }, [user, loading, router, auth, toast]);

  const post = async (body: Record<string, unknown>) => {
    const response = await fetch('/api/auth/student-access', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) throw new Error(result.error || 'Could not verify student access.');
    return result;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || isSubmitting) return;
    setIsSubmitting(true);
    try {
      if (step === 1) {
        const code = accessCode.trim().toUpperCase();
        if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) throw new Error('Enter the 8-character student access code.');
        const result = await post({ action: 'lookup-code', code });
        setStudent(result.student);
        setPasscodeSet(Boolean(result.passcodeSet));
        setChallengeId(result.challengeId);
        setAccessCode(code);
        setStep(2);
        toast({ title: 'Student Found', description: 'Student details were fetched from the school record.' });
        return;
      }

      if (!passcodeSet) {
        if (!/^\d{6}$/.test(parentPasscode)) throw new Error('Create a 6-digit dashboard passcode.');
        if (parentPasscode !== confirmPasscode) throw new Error('The passcodes do not match.');
        await post({ action: 'setup-passcode', code: accessCode, passcode: parentPasscode, confirmPasscode });
        const result = await post({ action: 'lookup-code', code: accessCode });
        setChallengeId(result.challengeId);
        setPasscodeSet(true);
      }

      const result = await post({ action: 'verify-passcode', challengeId, passcode: parentPasscode });
      await signInWithCustomToken(auth, result.customToken);
      toast({ title: 'Welcome', description: 'Your Student / Parent Dashboard is ready.' });
      router.push('/dashboard/student');
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Verification Failed', description: err.message || 'Check your details and try again.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const goBack = () => {
    setStep(1); setStudent(null); setParentPasscode(''); setConfirmPasscode(''); setChallengeId('');
  };

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-slate-950"><div className="flex flex-col items-center gap-4"><Logo /><p className="text-blue-400 text-sm animate-pulse">Verifying session...</p></div></div>;

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4" style={{ background: 'linear-gradient(135deg,#050b14 0%,#0a1930 45%,#062b4f 100%)' }}>
      <div className="w-full max-w-[560px]">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link href="/login"><Logo size="sm" /></Link>
          <Link href="/login" className="rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-white/80">← Back to Login · All Portals</Link>
        </div>
        <div className="overflow-hidden rounded-[28px] border border-blue-500/20 bg-white/[0.04] shadow-2xl backdrop-blur-xl">
          <div className="h-1 bg-gradient-to-r from-blue-700 via-sky-400 to-blue-500" />
          <div className="p-8">
            <div className="mb-7 flex flex-col items-center gap-3 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-blue-400/40 bg-blue-500/10"><GraduationCap className="h-8 w-8 text-blue-400" /></div>
              <div><div className="mb-2 inline-flex items-center gap-1 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-blue-300"><GraduationCap className="h-3 w-3" /> Student Portal</div>
                <h1 className="text-3xl font-black tracking-tight text-white">Student / Parent Login</h1>
                <p className="mt-2 text-xs text-white/45">Short access code · Automatic student lookup · Secure passcode</p>
              </div>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-[2px] text-blue-300/80">
                <span>{step === 1 ? 'Step 1 · Student Access Code' : 'Step 2 · Dashboard Security'}</span>
                {step === 2 && <button type="button" onClick={goBack} className="inline-flex items-center gap-1 text-blue-300"><ArrowLeft className="h-3 w-3" /> Change code</button>}
              </div>
              {step === 1 && <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-300">Student Access Code</Label>
                <div className="relative"><BookOpen className="absolute left-4 top-4 h-4 w-4 text-white/30" /><Input autoFocus autoComplete="off" maxLength={8} placeholder="8-character code" value={accessCode} onChange={e => setAccessCode(e.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, ''))} className="h-12 rounded-xl pl-11 font-mono uppercase tracking-widest text-white" required /></div>
                <p className="text-xs text-white/45">Your name, class and parent details will appear automatically after code verification.</p>
              </div>}
              {step === 2 && student && <div className="space-y-4">
                <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4">
                  <div className="mb-2 flex items-center gap-2 text-sm font-bold text-emerald-200"><ShieldCheck className="h-4 w-4" /> Student record found</div>
                  <p className="text-sm font-black text-white">{student.name}</p>
                  <p className="mt-1 text-xs text-white/65">Class: {student.className || '—'}</p>
                  <p className="text-xs text-white/65">Father / Guardian: {student.fatherName || '—'}</p>
                  <p className="text-xs text-white/65">Admission No.: {student.admissionNo || '—'}</p>
                </div>
                <div className="space-y-2"><Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-300">{passcodeSet ? '6-Digit Dashboard Passcode' : 'Create 6-Digit Dashboard Passcode'}</Label>
                  <div className="relative"><Lock className="absolute left-4 top-4 h-4 w-4 text-white/30" /><Input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} type="password" placeholder="••••••" value={parentPasscode} onChange={e => setParentPasscode(e.target.value.replace(/\D/g, '').slice(0,6))} className="h-12 rounded-xl pl-11 bg-white text-center font-mono tracking-[0.5em] text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500" required /></div>
                </div>
                {!passcodeSet && <div className="space-y-2"><Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-300">Confirm Passcode</Label><Input inputMode="numeric" autoComplete="new-password" maxLength={6} type="password" placeholder="Re-enter 6-digit passcode" value={confirmPasscode} onChange={e => setConfirmPasscode(e.target.value.replace(/\D/g, '').slice(0,6))} className="h-12 rounded-xl bg-white text-center font-mono tracking-[0.5em] text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500" required /></div>}
                <p className="text-xs text-white/45">{passcodeSet ? 'Enter your private passcode to open the dashboard.' : 'Create a passcode now. You will use it to protect the dashboard on future visits. No separate parent code is needed.'}</p>
              </div>}
              <Button type="submit" disabled={isSubmitting || (step === 1 && accessCode.length !== 8) || (step === 2 && (parentPasscode.length !== 6 || (!passcodeSet && confirmPasscode.length !== 6)))} className="h-12 w-full rounded-xl bg-blue-600 font-black uppercase tracking-wider text-white hover:bg-blue-500">
                {isSubmitting ? 'Verifying…' : step === 1 ? 'Find Student' : passcodeSet ? 'Unlock Dashboard' : 'Set Passcode & Continue'}
              </Button>
            </form>
            <p className="mt-6 border-t border-white/5 pt-5 text-center text-xs text-white/40">Keep your access code and passcode private. Contact your school branch if you lose access.</p>
          </div>
        </div>
        <p className="mt-6 text-center text-[9px] font-bold uppercase tracking-[3px] text-white/20">SGPC Ledger · Student Portal</p>
      </div>
    </div>
  );
}
