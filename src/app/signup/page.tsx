'use client';

import Link from 'next/link';
import '@/app/login/portal-gallery.css';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Logo } from '@/components/icons/logo';
import { ShieldAlert, ArrowLeft, Building2, KeyRound } from 'lucide-react';

export default function SignupPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#061321] via-[#0b2842] to-[#061321] p-4 relative overflow-hidden">
      <div className="sgpc-auth-orbital-stage" aria-hidden="true">
        <div className="sgpc-login-3d-ring" />
        <div className="sgpc-login-3d-ring is-secondary" />
      </div>
      <Card className="sgpc-auth-glass-card relative z-10 mx-auto w-full max-w-md border border-[#d4a843]/30 shadow-2xl rounded-[2.5rem] bg-card/95 overflow-hidden">
        <CardHeader className="text-center space-y-3 pt-8 pb-4">
          <div className="mx-auto w-full flex justify-center">
            <Logo className="w-auto shadow-md" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[10px] font-black uppercase tracking-wider mx-auto">
            <ShieldAlert className="h-3.5 w-3.5" />
            Institutional Access Policy
          </div>
          <CardTitle className="text-2xl font-black tracking-tight">Branch & Staff Registration</CardTitle>
          <CardDescription className="text-xs text-muted-foreground font-medium leading-relaxed px-4">
            In accordance with SGPC administrative security policy, <b>Branch IDs and Staff accounts are exclusively provisioned by Central Administration</b>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6 pt-2 pb-8 px-6 sm:px-8">
          <div className="p-5 rounded-2xl bg-muted/40 border space-y-3 text-xs">
            <p className="font-black text-foreground uppercase text-[10px] tracking-wider">How to obtain access:</p>
            
            <div className="flex items-start gap-3">
              <div className="h-7 w-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                <Building2 className="h-4 w-4" />
              </div>
              <div className="space-y-0.5 text-[11px]">
                <p className="font-bold text-foreground">Branch Administrators</p>
                <p className="text-muted-foreground leading-snug">
                  Contact SGPC Central Administration to register your Gurdwara or institutional branch desk and receive an official Branch ID.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 pt-2 border-t">
              <div className="h-7 w-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                <KeyRound className="h-4 w-4" />
              </div>
              <div className="space-y-0.5 text-[11px]">
                <p className="font-bold text-foreground">Staff & Treasury Officers</p>
                <p className="text-muted-foreground leading-snug">
                  Check your Gmail inbox for your official invitation with your temporary access key and portal link.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <Link href="/login/staff?signup=true" className="w-full block">
              <Button className="w-full h-12 rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg gap-2 bg-emerald-600 hover:bg-emerald-700 text-white">
                <KeyRound className="h-4 w-4" />
                Have a Staff Signup Code? Verify & Register
              </Button>
            </Link>

            <Link href="/login" className="w-full block">
              <Button variant="outline" className="w-full h-12 rounded-2xl font-black text-xs uppercase tracking-wider shadow-sm gap-2">
                <ArrowLeft className="h-4 w-4" />
                Return to Login Portal
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
