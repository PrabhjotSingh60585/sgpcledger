'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FileQuestion, Home, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function NotFound() {
  const router = useRouter();

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-slate-950 p-4 text-slate-100">
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-30" />
      <Card className="relative z-10 w-full max-w-md border-slate-800 bg-slate-900/90 shadow-2xl backdrop-blur-xl">
        <CardHeader className="text-center pb-2">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 shadow-inner">
            <FileQuestion className="h-8 w-8" />
          </div>
          <span className="text-xs font-black uppercase tracking-widest text-amber-400">Error 404</span>
          <CardTitle className="text-2xl font-black tracking-tight text-white mt-1">
            Page Not Found
          </CardTitle>
          <CardDescription className="text-slate-400 text-sm mt-2">
            The ledger page, record, or dispatch archive you are trying to access does not exist or has been relocated.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex flex-1 items-center justify-center whitespace-nowrap rounded-md border border-slate-700 bg-slate-800/50 px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Go Back
            </button>
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="inline-flex flex-1 items-center justify-center whitespace-nowrap rounded-md bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition-colors hover:from-amber-600 hover:to-amber-700"
            >
              <Home className="mr-2 h-4 w-4" />
              Dashboard
            </button>
          </div>
          <div className="text-center">
            <Link
              href="/login"
              className="text-xs text-slate-500 hover:text-amber-400 transition-colors"
            >
              Return to Authentication Portal
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
