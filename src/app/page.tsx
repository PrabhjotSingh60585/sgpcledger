'use client';

import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Logo } from '@/components/icons/logo';

export default function Home() {
  const { user, loading } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (!loading) {
      if (user) {
        router.push('/dashboard');
      } else {
        router.push('/login');
      }
    }
  }, [user, loading, router]);

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#020813]">
      <div className="flex flex-col items-center gap-5">
        <Logo size="lg" />
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
          <p className="text-xs font-semibold tracking-widest uppercase text-slate-300">
            Loading SGPC Ledger...
          </p>
        </div>
      </div>
    </div>
  );
}
