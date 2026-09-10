'use client';

import * as React from 'react';
import { clearGlobalQueryCache, getGlobalQueryCacheStats } from '@/firebase/firestore/use-collection';
import { clearGlobalDocCache } from '@/firebase/firestore/use-doc';

export interface PerformanceMetrics {
  isOnline: boolean;
  effectiveType?: string;
  rtt?: number;
  memoryUsage?: {
    usedJSHeapSize?: number;
    totalJSHeapSize?: number;
    jsHeapSizeLimit?: number;
  };
  cachedQueriesCount: number;
}

/**
 * Hook to track network connectivity & latency for offline rocket performance
 */
export function useNetworkStatus(): { isOnline: boolean; isOfflineMode: boolean; rtt?: number } {
  const [isOnline, setIsOnline] = React.useState<boolean>(() => {
    if (typeof navigator !== 'undefined' && 'onLine' in navigator) {
      return navigator.onLine;
    }
    return true;
  });

  const [rtt, setRtt] = React.useState<number | undefined>(undefined);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Read connection metrics if available in browser
    const connection = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    if (connection) {
      setRtt(connection.rtt);
      const updateConnection = () => {
        setRtt(connection.rtt);
      };
      connection.addEventListener('change', updateConnection);
      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        connection.removeEventListener('change', updateConnection);
      };
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return { isOnline, isOfflineMode: !isOnline, rtt };
}

/**
 * Purge and optimize application memory buffers
 */
export function boostAppPerformance(): { freedQueries: number; success: boolean } {
  const stats = getGlobalQueryCacheStats();
  const count = stats.cachedQueriesCount;

  clearGlobalQueryCache();
  clearGlobalDocCache();

  // Trigger browser garbage collection hint if available
  if (typeof window !== 'undefined' && (window as any).gc) {
    try {
      (window as any).gc();
    } catch {}
  }

  return { freedQueries: count, success: true };
}

/**
 * Prefetch high-frequency dashboard routes for zero-delay navigation
 */
export function prefetchCoreRoutes(router: any) {
  if (!router || typeof router.prefetch !== 'function') return;

  const coreRoutes = [
    '/dashboard',
    '/dashboard/salary',
    '/dashboard/advances',
    '/dashboard/staff-documents',
    '/dashboard/leaves',
    '/dashboard/reports',
    '/dashboard/user-management',
    '/dashboard/inventory',
    '/dashboard/settings',
  ];

  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    (window as any).requestIdleCallback(() => {
      coreRoutes.forEach((route) => {
        try {
          router.prefetch(route);
        } catch {}
      });
    });
  } else {
    setTimeout(() => {
      coreRoutes.forEach((route) => {
        try {
          router.prefetch(route);
        } catch {}
      });
    }, 1500);
  }
}
