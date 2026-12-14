'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle, Home, RefreshCw, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function DashboardSlideError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error('[SlideErrorBoundary] Unhandled slide error:', error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <Card className="w-full max-w-lg border-rose-200 bg-white shadow-lg">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2 text-rose-700">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <CardTitle className="text-base font-bold">This slide encountered an error</CardTitle>
          </div>
          <CardDescription className="text-xs text-slate-600">
            Other workspace slides remain unaffected. Retry loading this slide or return to the dashboard.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <div className="font-medium text-slate-900">
              {error?.message || 'An unexpected error occurred while rendering this module.'}
            </div>
            {error?.digest && (
              <div className="mt-1 font-mono text-[11px] text-slate-500">Digest: {error.digest}</div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => reset()} className="gap-1.5">
              <RotateCcw className="h-3.5 w-3.5" />
              Retry Slide
            </Button>
            <Button size="sm" variant="outline" onClick={() => window.location.reload()} className="gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" />
              Reload App
            </Button>
            <Button size="sm" variant="ghost" asChild className="gap-1.5">
              <Link href="/dashboard">
                <Home className="h-3.5 w-3.5" />
                Dashboard
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
