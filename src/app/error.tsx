'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertTriangle, RefreshCw, Home, Copy, Check, Terminal, ChevronDown, ChevronUp, Bug, Sparkles } from 'lucide-react';
import Link from 'next/link';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isReloading, setIsReloading] = useState(false);

  const isChunkLoadError =
    error?.name === 'ChunkLoadError' ||
    (typeof error?.message === 'string' && (
      error.message.includes('Loading chunk') ||
      error.message.includes('ChunkLoadError') ||
      error.message.includes('failed to fetch dynamically imported module') ||
      error.message.includes('Importing a module script failed') ||
      error.message.includes("Cannot read properties of undefined (reading 'call')") ||
      error.message.includes("(reading 'call')")
    ));

  const safeReload = () => {
    if (typeof window === 'undefined') return;
    setIsReloading(true);
    try {
      const winCaches = (window as any).caches;
      if (winCaches && typeof winCaches.keys === 'function') {
        winCaches.keys().then((keys: string[]) => Promise.all(keys.map((k: string) => winCaches.delete(k)))).finally(() => {
          window.location.reload();
        });
        return;
      }
    } catch (e) {
      console.warn('Cache purge failed:', e);
    }
    window.location.reload();
  };

  useEffect(() => {
    console.error('Next.js Client Application Error caught by ErrorBoundary:', error);

    // If this is a chunk load error due to redeployment, auto-reload once to fetch fresh assets
    if (isChunkLoadError && typeof window !== 'undefined') {
      const key = 'last_chunk_error_reload';
      const last = sessionStorage.getItem(key);
      const now = Date.now();
      if (!last || now - parseInt(last, 10) > 15000) {
        sessionStorage.setItem(key, String(now));
        safeReload();
      }
    }
  }, [error, isChunkLoadError]);

  const handleHardRefresh = () => {
    safeReload();
  };

  const copyErrorDetails = () => {
    const errorText = `[Error Name]: ${error?.name || 'Error'}\n[Message]: ${error?.message || 'Unknown error'}\n[Digest]: ${error?.digest || 'N/A'}\n\n[Stack Trace]:\n${error?.stack || 'No stack trace available'}`;
    navigator.clipboard.writeText(errorText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-slate-950 p-4 text-slate-100">
      <Card className={`w-full max-w-xl shadow-2xl backdrop-blur-xl ${isChunkLoadError ? 'border-amber-500/40 bg-slate-900/95' : 'border-red-900/40 bg-slate-900/95'}`}>
        <CardHeader className="text-center pb-2">
          <div className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl shadow-inner ${isChunkLoadError ? 'bg-amber-500/10 border border-amber-500/20 text-amber-400' : 'bg-red-500/10 border border-red-500/20 text-red-500'}`}>
            {isChunkLoadError ? <Sparkles className="h-8 w-8" /> : <AlertTriangle className="h-8 w-8" />}
          </div>
          <span className={`text-xs font-black uppercase tracking-widest ${isChunkLoadError ? 'text-amber-400' : 'text-red-400'}`}>
            {isChunkLoadError ? 'Application Update Available' : 'Application Notice'}
          </span>
          <CardTitle className="text-2xl font-black tracking-tight text-white mt-1">
            {isChunkLoadError ? 'New System Version Published' : 'Something Went Wrong'}
          </CardTitle>
          <CardDescription className="text-slate-400 text-sm mt-2">
            {isChunkLoadError
              ? 'A newer version of SGPC Ledger was deployed. Your active browser session was referencing an older cached asset. Reload to get the latest updates.'
              : 'A client-side issue occurred while loading this view. The error details are provided below to assist in debugging.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 pt-2">
          {/* Error Message Box */}
          <div className={`rounded-xl p-3.5 text-left border ${isChunkLoadError ? 'bg-amber-950/30 border-amber-800/40' : 'bg-red-950/40 border-red-800/40'}`}>
            <div className={`flex items-center justify-between pb-2 border-b mb-2 ${isChunkLoadError ? 'border-amber-900/30' : 'border-red-900/30'}`}>
              <span className={`flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${isChunkLoadError ? 'text-amber-400' : 'text-red-400'}`}>
                {isChunkLoadError ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Bug className="h-3.5 w-3.5" />}
                {isChunkLoadError ? 'Version Mismatch Notice' : 'Error Message'}
              </span>
              {error?.digest && (
                <span className="text-[11px] font-mono text-slate-400 bg-slate-950/60 px-2 py-0.5 rounded border border-slate-800">
                  Digest: {error.digest}
                </span>
              )}
            </div>
            <p className={`text-xs font-mono leading-relaxed break-words whitespace-pre-wrap ${isChunkLoadError ? 'text-amber-200' : 'text-red-200'}`}>
              {error?.message || 'An unexpected error occurred without a specific message.'}
            </p>
          </div>

          {/* Collapsible Technical Details / Stack Trace */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/50 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowDetails(!showDetails)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800/30 transition-colors"
            >
              <span className="flex items-center gap-2">
                <Terminal className="h-3.5 w-3.5 text-amber-400" />
                <span>Technical Stack Trace</span>
              </span>
              {showDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showDetails && (
              <div className="p-3 border-t border-slate-800/80 bg-slate-950">
                <pre className="max-h-56 overflow-auto text-[11px] font-mono text-slate-400 leading-relaxed whitespace-pre-wrap break-all select-all">
                  {error?.stack || 'No detailed stack trace available for this error.'}
                </pre>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <Button
              onClick={handleHardRefresh}
              disabled={isReloading}
              className="flex-1 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold"
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${isReloading ? 'animate-spin' : ''}`} />
              {isReloading ? 'Reloading...' : 'Update & Reload App'}
            </Button>
            <Button
              variant="outline"
              onClick={() => reset()}
              className="border-slate-700 bg-slate-800/50 hover:bg-slate-800 text-slate-200 font-semibold"
            >
              Try Again
            </Button>
            <Button
              variant="outline"
              onClick={copyErrorDetails}
              className="border-slate-700 bg-slate-800/50 hover:bg-slate-800 text-slate-300 font-medium text-xs"
            >
              {copied ? (
                <>
                  <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-400" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                  Copy Error
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => window.location.assign('/dashboard')}
              className="border-slate-700 bg-slate-800/50 hover:bg-slate-800 text-slate-200"
            >
              <Home className="mr-2 h-4 w-4" />
              Dashboard
            </Button>
          </div>

          <div className="text-center pt-1">
            <Link
              href="/login"
              className="text-xs text-slate-500 hover:text-amber-400 transition-colors"
            >
              Go to Login Page
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
