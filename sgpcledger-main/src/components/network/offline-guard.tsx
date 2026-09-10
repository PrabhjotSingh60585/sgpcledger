'use client';

import React, { ReactNode } from 'react';
import { useNetworkStatus } from '@/context/network-status-context';
import { AlertCircle, WifiOff, ShoppingCart, RefreshCw, Lock } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

interface OfflineGuardProps {
  children: ReactNode;
  fallbackTitle?: string;
  fallbackMessage?: string;
  allowReadOnlyDrafts?: boolean;
}

/**
 * Guard component for features requiring active internet connection (e.g. Order Flow / Purchase Order dispatch)
 */
export function OfflineGuard({
  children,
  fallbackTitle = 'Internet Connection Required for Order Flow',
  fallbackMessage = 'Placing external purchase orders, dispatching requisitions to suppliers, and payment verification require active cloud connectivity. You can still create and review local drafts.',
  allowReadOnlyDrafts = true,
}: OfflineGuardProps) {
  const { isOnline, checkConnection } = useNetworkStatus();

  if (!isOnline) {
    return (
      <div className="space-y-4">
        <Alert variant="destructive" className="bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 rounded-2xl bg-amber-500/20 text-amber-600 flex items-center justify-center shrink-0">
              <WifiOff className="h-5 w-5" />
            </div>
            <div className="space-y-1 flex-1">
              <AlertTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2 text-amber-700 dark:text-amber-400">
                <Lock className="h-4 w-4" /> {fallbackTitle}
              </AlertTitle>
              <AlertDescription className="text-xs font-medium text-amber-800/80 dark:text-amber-300/80 leading-relaxed">
                {fallbackMessage}
              </AlertDescription>
              <div className="pt-2 flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs font-bold rounded-xl border-amber-500/30 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20"
                  onClick={() => checkConnection()}
                >
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Check Internet Connection
                </Button>
              </div>
            </div>
          </div>
        </Alert>

        {allowReadOnlyDrafts ? (
          <div className="relative">
            {children}
          </div>
        ) : null}
      </div>
    );
  }

  return <>{children}</>;
}

/**
 * Inline alert banner for purchase orders and external flows
 */
export function OrderFlowNetworkWarning() {
  const { isOnline } = useNetworkStatus();

  if (isOnline) return null;

  return (
    <div className="bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs font-semibold mb-4 animate-in fade-in">
      <div className="flex items-center gap-2.5">
        <ShoppingCart className="h-4 w-4 text-amber-600 shrink-0" />
        <span>
          <b>Order Flow Notice:</b> External supplier order submissions are paused offline. Changes are saved as local drafts.
        </span>
      </div>
      <span className="text-[10px] font-black uppercase tracking-widest bg-amber-500/20 px-2.5 py-1 rounded-full text-amber-700 shrink-0">
        Draft Mode
      </span>
    </div>
  );
}
