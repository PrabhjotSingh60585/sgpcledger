'use client';

import { useState, useEffect } from 'react';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { useAuth, useUser, firestore } from '@/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { GraduationCap, Mail, Lock, ShieldCheck, ArrowLeft, UserPlus, Building2, BookOpen, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/icons/logo';
import { useToast } from '@/hooks/use-toast';
import { Checkbox } from '@/components/ui/checkbox';
import { loadRememberedCredentials, handleRememberMeAndDeviceTrust } from '@/lib/remember-device-auth';
import Link from 'next/link';

export default function StudentLoginPage() {
  const [isLogin, setIsLogin] = useState(true);
  
  // Form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [trustDevice, setTrustDevice] = useState(true);
  
  // Sign up extra fields
  const [studentName, setStudentName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [classId, setClassId] = useState('');
  const [section, setSection] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);

  const router = useRouter();
  const { user, loading } = useUser();
  const { toast } = useToast();
  const auth = useAuth();

  useEffect(() => {
    const remembered = loadRememberedCredentials('student');
    if (remembered.email) {
      setEmail(remembered.email);
      if (remembered.password) {
        setPassword(remembered.password);
      }
      setTrustDevice(remembered.trustDevice);
    }
  }, []);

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
    if (!auth) return;
    setIsSubmitting(true);

    try {
      if (isLogin) {
        // LOGIN
        const cred = await signInWithEmailAndPassword(auth, email, password);
        const userRef = doc(firestore, 'users', cred.user.uid);
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          // If no doc exists, create it
          await setDoc(userRef, { role: 'student', email, createdAt: new Date().toISOString() });
        } else {
          const role = snap.data()?.role;
          if (role !== 'student') {
            await auth.signOut();
            toast({ variant: 'destructive', title: 'Wrong Portal', description: 'This email is associated with a staff account.' });
            setIsSubmitting(false);
            return;
          }
        }
        handleRememberMeAndDeviceTrust({
          portalKey: 'student',
          email: email.trim().toLowerCase(),
          password,
          rememberMe,
          trustDevice,
        });
        toast({ title: 'Login Successful', description: 'Welcome to the Student Portal.' });
        router.push('/dashboard/student');
      } else {
        // SIGN UP
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await setDoc(doc(firestore, 'users', cred.user.uid), {
          role: 'student',
          email: email,
          studentName: studentName,
          branchCode: branchCode,
          classId: classId,
          section: section,
          createdAt: new Date().toISOString()
        });
        handleRememberMeAndDeviceTrust({
          portalKey: 'student',
          email: email.trim().toLowerCase(),
          password,
          rememberMe,
          trustDevice,
        });
        toast({ title: 'Account Created', description: 'Your student account has been created successfully.' });
        router.push('/dashboard/student');
      }
    } catch (err: any) {
      console.error(err);
      toast({ 
        variant: 'destructive', 
        title: isLogin ? 'Login Failed' : 'Sign Up Failed', 
        description: err.message || 'Please check your details and try again.' 
      });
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

      {/* Glowing orbs */}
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
                <h1 className="text-3xl font-black text-white tracking-tight">{isLogin ? 'Student Login' : 'Student Sign Up'}</h1>
                <p className="text-white/40 text-xs font-semibold leading-relaxed">
                  Fee Payments · Timetable · Diary · Quizzes
                </p>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              
              {!isLogin && (
                <div className="space-y-4 mb-4">
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-400/70">Student Full Name</Label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <Users className="h-4 w-4 text-white/30" />
                      </div>
                      <Input
                        type="text"
                        placeholder="e.g. Navjot Singh"
                        value={studentName}
                        onChange={e => setStudentName(e.target.value)}
                        required
                        disabled={isSubmitting}
                        className="h-12 pl-11 rounded-xl text-white placeholder:text-white/20 font-medium"
                        style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)' }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-400/70">Branch Code</Label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <Building2 className="h-4 w-4 text-white/30" />
                        </div>
                        <Input
                          type="text"
                          placeholder="Code"
                          value={branchCode}
                          onChange={e => setBranchCode(e.target.value)}
                          required
                          disabled={isSubmitting}
                          className="h-12 pl-10 rounded-xl text-white placeholder:text-white/20 font-medium uppercase"
                          style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)' }}
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-400/70">Class</Label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <BookOpen className="h-4 w-4 text-white/30" />
                        </div>
                        <Input
                          type="text"
                          placeholder="10th"
                          value={classId}
                          onChange={e => setClassId(e.target.value)}
                          required
                          disabled={isSubmitting}
                          className="h-12 pl-10 rounded-xl text-white placeholder:text-white/20 font-medium"
                          style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)' }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-400/70">Section</Label>
                    <Input
                      type="text"
                      placeholder="e.g. A"
                      value={section}
                      onChange={e => setSection(e.target.value)}
                      required
                      disabled={isSubmitting}
                      className="h-12 rounded-xl text-white placeholder:text-white/20 font-medium uppercase"
                      style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)' }}
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-400/70">Email Address</Label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <Mail className="h-4 w-4 text-white/30" />
                  </div>
                  <Input
                    name="username"
                    type="email"
                    autoComplete="username"
                    placeholder="student@example.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                    disabled={isSubmitting}
                    className="h-12 pl-11 rounded-xl text-white placeholder:text-white/20 font-medium"
                    style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)' }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-[2px] text-blue-400/70">Password</Label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <Lock className="h-4 w-4 text-white/30" />
                  </div>
                  <Input
                    name="password"
                    type="password"
                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                    placeholder="••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    disabled={isSubmitting}
                    className="h-12 pl-11 rounded-xl text-white placeholder:text-white/20 font-medium tracking-widest"
                    style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)' }}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-1">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="student-remember-me"
                    checked={rememberMe}
                    onCheckedChange={(checked) => setRememberMe(!!checked)}
                    className="border-blue-500/40 data-[state=checked]:bg-blue-600 data-[state=checked]:text-white"
                  />
                  <label
                    htmlFor="student-remember-me"
                    className="text-xs font-semibold text-white/80 cursor-pointer select-none"
                  >
                    Remember Email & Password on this device
                  </label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="student-trust-device"
                    checked={trustDevice}
                    onCheckedChange={(checked) => setTrustDevice(!!checked)}
                    className="border-blue-500/40 data-[state=checked]:bg-blue-600 data-[state=checked]:text-white"
                  />
                  <label
                    htmlFor="student-trust-device"
                    className="text-xs font-semibold text-blue-300/90 cursor-pointer select-none flex items-center gap-1.5"
                  >
                    <span>🛡️ Trust this device</span>
                    <span className="text-[10px] text-white/40 font-normal">(90-day fast access)</span>
                  </label>
                </div>
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  disabled={isSubmitting || !email || !password}
                  className="w-full h-12 rounded-xl text-white font-black text-sm uppercase tracking-wider transition-all active:scale-[0.98]"
                  style={{ background: 'linear-gradient(135deg, #1d4ed8 0%, #3b82f6 50%, #2563eb 100%)', boxShadow: '0 8px 32px rgba(59,130,246,0.25)' }}
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-2">
                      <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      {isLogin ? 'Logging in...' : 'Signing up...'}
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      {isLogin ? <ShieldCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                      {isLogin ? 'Secure Login' : 'Create Account'}
                    </span>
                  )}
                </Button>
              </div>
            </form>

            <div className="mt-6 flex justify-center border-t border-white/5 pt-5">
              <button 
                type="button" 
                onClick={() => setIsLogin(!isLogin)}
                disabled={isSubmitting}
                className="text-xs font-bold text-blue-400 hover:text-blue-300 transition-colors"
              >
                {isLogin ? "Don't have an account? Sign up" : "Already have an account? Log in"}
              </button>
            </div>
          </div>
        </div>

        <p className="text-center text-[9px] text-white/20 font-bold uppercase tracking-[3px] mt-6">
          SGPC LedgerLink ERP · Student Dashboard
        </p>
      </div>
    </div>
  );
}
