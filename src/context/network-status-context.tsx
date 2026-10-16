'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { useToast } from '@/hooks/use-toast';

interface NetworkStatusContextType {
  isOnline: boolean;
  wasOffline: boolean;
  lastOnlineAt: Date | null;
  lastOfflineAt: Date | null;
  checkConnection: () => Promise<boolean>;
}

const NetworkStatusContext = createContext<NetworkStatusContextType | undefined>(undefined);

export function NetworkStatusProvider({ children }: { children: ReactNode }) {
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && typeof navigator !== 'undefined') {
      return navigator.onLine;
    }
    return true;
  });

  const [wasOffline, setWasOffline] = useState<boolean>(false);
  const [lastOnlineAt, setLastOnlineAt] = useState<Date | null>(() => new Date());
  const [lastOfflineAt, setLastOfflineAt] = useState<Date | null>(null);
  const { toast } = useToast();

  const handleOnline = useCallback(() => {
    setIsOnline(true);
    setLastOnlineAt(new Date());
    setWasOffline(prev => {
      if (prev) {
        toast({
          title: "🌐 Connection Restored",
          description: "You are back online. Institutional ledger changes are now synchronizing with cloud servers.",
          className: "bg-emerald-950/90 text-emerald-100 border-emerald-500/30",
        });
      }
      return true;
    });
  }, [toast]);

  const handleOffline = useCallback(() => {
    setIsOnline(false);
    setWasOffline(true);
    setLastOfflineAt(new Date());
    toast({
      title: "⚡ Working in Offline Mode",
      description: "Internet disconnected. Local IndexedDB storage active. All records, salaries, and vouchers are saved securely on this device.",
      className: "bg-amber-950/90 text-amber-100 border-amber-500/30",
    });
  }, [toast]);

  const checkConnection = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined') return true;
    if (!navigator.onLine) {
      setIsOnline(false);
      return false;
    }
    try {
      // Lightweight heartbeat ping to favicon/manifest with cache-busting
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`/manifest.json?_ping=${Date.now()}`, {
        method: 'HEAD',
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const online = res.ok || res.status === 304;
      setIsOnline(online);
      return online;
    } catch {
      setIsOnline(false);
      return false;
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial check
    setIsOnline(navigator.onLine);

    // Periodic heartbeat check every 30 seconds
    const interval = setInterval(checkConnection, 30000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, [handleOnline, handleOffline, checkConnection]);

  return (
    <NetworkStatusContext.Provider
      value={{
        isOnline,
        wasOffline,
        lastOnlineAt,
        lastOfflineAt,
        checkConnection,
      }}
    >
      {children}
    </NetworkStatusContext.Provider>
  );
}

export function useNetworkStatus(): NetworkStatusContextType {
  const context = useContext(NetworkStatusContext);
  if (!context) {
    return {
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      wasOffline: false,
      lastOnlineAt: null,
      lastOfflineAt: null,
      checkConnection: async () => true,
    };
  }
  return context;
}
