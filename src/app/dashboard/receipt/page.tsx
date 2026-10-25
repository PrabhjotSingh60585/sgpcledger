'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Send, ArrowRight, ShieldCheck } from 'lucide-react';

export default function ReceiptPage() {
  const router = useRouter();

  React.useEffect(() => {
    // Automatically redirect to the unified Outward Dispatch & Communication Desk
    router.replace('/dashboard/dispatch');
  }, [router]);

  return (
    <div className="flex items-center justify-center min-h-[60vh] p-4">
      <Card className="max-w-md w-full rounded-3xl p-6 text-center space-y-4 shadow-xl border">
        <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary mx-auto flex items-center justify-center">
          <Send className="h-6 w-6" />
        </div>
        <div>
          <CardTitle className="text-xl font-black">Outward Dispatch Hub</CardTitle>
          <CardDescription className="text-xs text-muted-foreground mt-1">
            Inward DAK has been superseded by the enhanced Outward Dispatch workflow with document uploads and Head Office duty tracking.
          </CardDescription>
        </div>
        <Button onClick={() => router.push('/dashboard/dispatch')} className="rounded-2xl font-bold w-full gap-2">
          Proceed to Communication &amp; Outward Dispatch <ArrowRight className="h-4 w-4" />
        </Button>
      </Card>
    </div>
  );
}
