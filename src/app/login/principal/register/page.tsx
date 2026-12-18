'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { ShieldCheck, ArrowLeft, Loader2 } from 'lucide-react';

export default function PrincipalRegistrationPage() {
  const auth = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [accessCode, setAccessCode] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const handleRegister = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      toast({ variant: 'destructive', title: 'Passwords do not match' });
      return;
    }
    if (password.length < 10) {
      toast({ variant: 'destructive', title: 'Use at least 10 characters for your password.' });
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch('/api/auth/principal-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessCode, email, password }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Principal registration failed.');
      if (!auth) throw new Error('Authentication service is unavailable. Please sign in manually.');
      await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      toast({ title: 'Principal account activated', description: 'Your verified Principal Portal account is ready.' });
      router.replace('/dashboard/principal');
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Registration failed', description: (error instanceof Error ? error.message : String(error)) || 'Please verify your access code and registered email.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-10 flex items-center justify-center">
      <section className="w-full max-w-lg rounded-3xl border border-amber-500/20 bg-slate-900 p-6 sm:p-8 shadow-2xl text-white">
        <Link href="/login/principal" className="inline-flex items-center gap-2 text-xs font-bold text-amber-300 hover:text-amber-200 mb-7">
          <ArrowLeft className="h-4 w-4" /> Back to Principal Login
        </Link>
        <div className="flex items-center gap-3 mb-3">
          <div className="rounded-2xl bg-amber-500/15 p-3 text-amber-300"><ShieldCheck className="h-6 w-6" /></div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">Verified Identity Registration</p>
            <h1 className="text-2xl font-black">Principal Portal Signup</h1>
          </div>
        </div>
        <p className="text-sm leading-relaxed text-slate-300 mb-7">Registration is available only to the Principal whose official email and employee ID were verified by the Branch against the Staff Master. The one-time access code expires after 48 hours.</p>
        <form onSubmit={handleRegister} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="principal-access-code" className="text-amber-200">Branch-issued Access Code</Label>
            <Input id="principal-access-code" value={accessCode} onChange={(e) => setAccessCode(e.target.value.toUpperCase())} autoComplete="one-time-code" required className="h-12 rounded-xl bg-slate-800 border-slate-700 font-mono tracking-widest" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="principal-register-email" className="text-amber-200">Registered Principal Email</Label>
            <Input id="principal-register-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required className="h-12 rounded-xl bg-slate-800 border-slate-700" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="principal-register-password" className="text-amber-200">Create Password</Label>
            <Input id="principal-register-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={10} required className="h-12 rounded-xl bg-slate-800 border-slate-700" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="principal-register-confirm" className="text-amber-200">Confirm Password</Label>
            <Input id="principal-register-confirm" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" minLength={10} required className="h-12 rounded-xl bg-slate-800 border-slate-700" />
          </div>
          <Button type="submit" disabled={submitting || !accessCode || !email || !password || !confirmPassword} className="w-full h-12 rounded-xl font-black text-slate-950 bg-amber-500 hover:bg-amber-400">
            {submitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Verifying identity…</> : 'Verify & Create Principal Account'}
          </Button>
        </form>
        <p className="text-[10px] leading-relaxed text-slate-500 mt-6">Never share your access code. It is single-use and linked to one branch, one staff record and one email address.</p>
      </section>
    </main>
  );
}
