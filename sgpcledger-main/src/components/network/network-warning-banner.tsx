'use client';

import React, { useState } from 'react';
import { useNetworkStatus } from '@/context/network-status-context';
import { WifiOff, Wifi, RefreshCw, AlertTriangle, ShieldCheck, Database, HardDrive, CheckCircle2, ChevronRight, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function NetworkWarningBanner() {
  const { isOnline, wasOffline, checkConnection } = useNetworkStatus();
  const [isChecking, setIsChecking] = useState(false);
  const [dismissedOnlineNotice, setDismissedOnlineNotice] = useState(false);

  const handleManualCheck = async () => {
    setIsChecking(true);
    await checkConnection();
    setTimeout(() => setIsChecking(false), 600);
  };

  // Case 1: Currently Offline
  if (!isOnline) {
    return (
      <div className="w-full bg-gradient-to-r from-amber-600 via-amber-700 to-orange-700 text-white shadow-md border-b border-amber-500/30 px-4 py-2 text-xs font-semibold animate-in slide-in-from-top duration-300 z-50">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-6 w-6 rounded-full bg-white/20 flex items-center justify-center shrink-0 animate-pulse">
              <WifiOff className="h-3.5 w-3.5 text-white" />
            </div>
            <div>
              <span className="font-black uppercase tracking-wider text-[11px] bg-black/20 px-2 py-0.5 rounded mr-2">
                Offline Mode Active
              </span>
              <span className="font-medium text-white/90">
                Working with local IndexedDB cache. You can view, add, and edit staff, salary bills, advances, and expenses without internet.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-white/30 text-white bg-white/10 text-[10px] font-bold uppercase gap-1 py-1">
              <HardDrive className="h-3 w-3" /> Local Storage
            </Badge>
            <Button
              size="sm"
              variant="secondary"
              className="h-7 px-3 text-[10px] font-black uppercase rounded-lg bg-white text-amber-900 hover:bg-white/90 shadow-sm gap-1.5"
              onClick={handleManualCheck}
              disabled={isChecking}
            >
              <RefreshCw className={cn("h-3 w-3", isChecking && "animate-spin")} />
              {isChecking ? "Checking..." : "Retry Connection"}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Case 2: Reconnected after being offline (temporary banner)
  if (wasOffline && !dismissedOnlineNotice) {
    return (
      <div className="w-full bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-700 text-white shadow-md border-b border-emerald-500/30 px-4 py-1.5 text-xs font-semibold animate-in slide-in-from-top duration-300 z-50">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="h-5 w-5 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-3 w-3 text-white" />
            </div>
            <span className="font-bold">
              Online: Cloud synchronization is active. All local offline changes are automatically synchronizing with institutional servers.
            </span>
          </div>

          <button
            onClick={() => setDismissedOnlineNotice(true)}
            className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 transition-colors"
            title="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return null;
}

/**
 * Compact status pill for embedding directly in the Header
 */
export function NetworkStatusIndicator() {
  const { isOnline, checkConnection } = useNetworkStatus();
  const [isChecking, setIsChecking] = useState(false);

  const handleClick = async () => {
    setIsChecking(true);
    await checkConnection();
    setTimeout(() => setIsChecking(false), 500);
  };

  if (!isOnline) {
    return (
      <button
        onClick={handleClick}
        className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 transition-all text-[11px] font-black uppercase tracking-tight shadow-sm"
        title="Offline Mode active - click to test internet connection"
      >
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
        </span>
        <WifiOff className={cn("h-3.5 w-3.5", isChecking && "animate-spin")} />
        <span>Offline</span>
      </button>
    );
  }

  return (
    <div
      className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-black uppercase tracking-tight"
      title="Connected to cloud server with real-time sync"
    >
      <span className="relative flex h-1.5 w-1.5">
        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
      </span>
      <span>Live Sync</span>
    </div>
  );
}
