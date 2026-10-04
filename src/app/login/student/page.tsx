'use client';

import { useState, useEffect } from 'react';
import { RecaptchaVerifier, signInWithPhoneNumber, ConfirmationResult } from 'firebase/auth';
import { useAuth, useUser, firestore } from '@/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { GraduationCap, Phone, ShieldCheck, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/icons/logo';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';

export default function StudentLoginPage() {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showOtpInput, setShowOtpInput] = useState(false);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);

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
          } else {
            // New student login, create user doc
            await setDoc(doc(firestore, 'users', user.uid), {
                role: 'student',
                phoneNumber: user.phoneNumber,
                createdAt: new Date().toISOString()
            });
            router.push('/dashboard/student');
          }
        } catch (_) {}
      }
    };
    check();
    return () => { active = false; };
  }, [user, loading, router, auth, toast]);

  const setupRecaptcha = () => {
    if (!auth) return;
    if (!(window as any).recaptchaVerifier) {
      (window as any).recaptchaVerifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
        size: 'invisible',
        callback: () => {},
      });
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || !phoneNumber) return;
    
    let formattedPhone = phoneNumber.trim();
    if (!formattedPhone.startsWith('+')) {
      if (formattedPhone.length === 10) formattedPhone = '+91' + formattedPhone;
      else formattedPhone = '+' + formattedPhone;
    }

    setIsSubmitting(true);
    setupRecaptcha();
    const appVerifier = (window as any).recaptchaVerifier;

    try {
      const confirmation = await signInWithPhoneNumber(auth, formattedPhone, appVerifier);
      setConfirmationResult(confirmation);
      setShowOtpInput(true);
      toast({ title: 'OTP Sent', description: 'Please check your phone for the verification code.' });
    } catch (err: any) {
      console.error(err);
      toast({ variant: 'destructive', title: 'Failed to Send OTP', description: err.message || 'Please check your phone number and try again.' });
      if (window.grecaptcha && appVerifier) {
          try {
              appVerifier.clear();
              (window as any).recaptchaVerifier = null;
          } catch(e) {}
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmationResult || !otp) return;

    setIsSubmitting(true);
    try {
      const result = await confirmationResult.confirm(otp);
      
      const userRef = doc(firestore, 'users', result.user.uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
          await setDoc(userRef, {
              role: 'student',
              phoneNumber: result.user.phoneNumber,
              createdAt: new Date().toISOString()
          });
      } else {
          const role = snap.data()?.role;
          if (role !== 'student') {
             await auth?.signOut();
             toast({ variant: 'destructive', title: 'Wrong Portal', description: 'This phone number is associated with a staff account.' });
             setIsSubmitting(false);
             return;
          }
      }

      toast({ title: 'Login Successful', description: 'Welcome to the Student Portal.' });
      router.push('/dashboard/student');
    } catch (err: any) {
      console.error(err);
      toast({ variant: 'destructive', title: 'Verification Failed', description: 'Invalid OTP code. Please try again.' });
    } finally {
      setIsSubmitting(false);
    }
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

      {/* Glowing orbs for STUDENT portal (Blue theme) */}
      <div className="absolute top-[-5%] left-[15%] w-[700px] h-[700px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(59,130,246,0.15) 0%, transparent 70%)' }} />
      <div className="absolute bottom-[-10%] right-[8%] w-[500px] h-[500px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(96,165,250,0.1) 0%, transparent 70%)' }} />

      <div className="relative z-10 w-full max-w-[440px]">
        {/* Top Header */}
        <div className="flex items-center justify-between mb-6">
          <Link href="/" className="transition-transform hover:scale-[1.02]">
            <Logo size="sm" className="shadow-lg" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-blue-400 text-xs font-bold uppercase tracking-wider transition-all group"
          >
            <ArrowLeft className="h-3.5 w-3.5 group-hover:-translate-x-0.5 transition-transform" />
            <span>Portals</span>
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
                <h1 className="text-3xl font-black text-white tracking-tight">Student Login</h1>
                <p className="text-white/40 text-xs font-semibold leading-relaxed">
                  Fee Payments · Timetable · Diary · Quizzes
                </p>
              </div>
            </div>

            {/* Form */}
            {!showOtpInput ? (
                <form onSubmit={handleSendOtp} className="space-y-4">
                <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-400/70">Mobile Number (Registered)</Label>
                    <Input
                    type="tel"
                    placeholder="Enter 10-digit mobile number"
                    value={phoneNumber}
                    onChange={e => setPhoneNumber(e.target.value)}
                    required
                    disabled={isSubmitting}
                    className="h-12 rounded-xl text-white placeholder:text-white/20 font-medium tracking-widest"
                    style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)' }}
                    />
                </div>
                <div className="pt-2">
                    <Button
                    type="submit"
                    disabled={isSubmitting || !phoneNumber}
                    className="w-full h-12 rounded-xl text-white font-black text-sm uppercase tracking-wider transition-all active:scale-[0.98]"
                    style={{ background: 'linear-gradient(135deg, #1d4ed8 0%, #3b82f6 50%, #2563eb 100%)', boxShadow: '0 8px 32px rgba(59,130,246,0.25)' }}
                    >
                    {isSubmitting ? (
                        <span className="flex items-center gap-2">
                        <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Sending OTP...
                        </span>
                    ) : (
                        <span className="flex items-center gap-2">
                        <Phone className="h-4 w-4" /> Send OTP
                        </span>
                    )}
                    </Button>
                </div>
                </form>
            ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-400/70">Enter OTP</Label>
                    <Input
                    type="text"
                    placeholder="6-digit code"
                    value={otp}
                    onChange={e => setOtp(e.target.value)}
                    required
                    disabled={isSubmitting}
                    maxLength={6}
                    className="h-12 rounded-xl text-white text-center placeholder:text-white/20 font-black tracking-[0.5em] text-lg"
                    style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)' }}
                    />
                </div>
                <div className="pt-2 flex gap-2">
                    <Button
                    type="button"
                    variant="ghost"
                    onClick={() => { setShowOtpInput(false); setOtp(''); }}
                    disabled={isSubmitting}
                    className="h-12 w-12 shrink-0 rounded-xl bg-white/5 border border-white/10 text-white/50 hover:text-white"
                    >
                    <ArrowLeft className="h-4 w-4" />
                    </Button>
                    <Button
                    type="submit"
                    disabled={isSubmitting || otp.length < 6}
                    className="flex-1 h-12 rounded-xl text-white font-black text-sm uppercase tracking-wider transition-all active:scale-[0.98]"
                    style={{ background: 'linear-gradient(135deg, #1d4ed8 0%, #3b82f6 50%, #2563eb 100%)', boxShadow: '0 8px 32px rgba(59,130,246,0.25)' }}
                    >
                    {isSubmitting ? (
                        <span className="flex items-center gap-2">
                        <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Verifying...
                        </span>
                    ) : (
                        <span className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4" /> Verify & Login
                        </span>
                    )}
                    </Button>
                </div>
                </form>
            )}

            <div id="recaptcha-container" className="mt-4 flex justify-center"></div>
          </div>
        </div>

        <p className="text-center text-[9px] text-white/20 font-bold uppercase tracking-[3px] mt-6">
          SGPC LedgerLink ERP · Student Dashboard
        </p>
      </div>
    </div>
  );
}
