'use client';

import { useEffect } from 'react';

export function ServiceWorkerRegister() {
  useEffect(() => {
    // 1. Global unhandled ChunkLoadError interceptor
    const handleChunkError = (eventOrError: any) => {
      const error = eventOrError?.error || eventOrError?.reason || eventOrError;
      const message = error?.message || eventOrError?.message || '';
      const name = error?.name || '';

      const isChunkError =
        name === 'ChunkLoadError' ||
        typeof message === 'string' && (
          message.includes('Loading chunk') ||
          message.includes('ChunkLoadError') ||
          message.includes('failed to fetch dynamically imported module') ||
          message.includes('Importing a module script failed') ||
          message.includes("Cannot read properties of undefined (reading 'call')") ||
          message.includes("(reading 'call')")
        );

      if (isChunkError) {
        console.warn('ChunkLoadError caught globally. Auto-recovering latest version from server...', message);
        const key = 'last_chunk_recovery_time';
        const last = sessionStorage.getItem(key);
        const now = Date.now();
        // Prevent infinite reload loops (at most once every 15 seconds)
        if (!last || now - parseInt(last, 10) > 15000) {
          sessionStorage.setItem(key, String(now));
          try {
            const winCaches = (window as any).caches;
            if (winCaches && typeof winCaches.keys === 'function') {
              winCaches.keys().then((names: string[]) => Promise.all(names.map((n: string) => winCaches.delete(n)))).finally(() => {
                window.location.reload();
              });
              return;
            }
          } catch {
            // ignore
          }
          window.location.reload();
        }
      }
    };

    window.addEventListener('error', handleChunkError);
    window.addEventListener('unhandledrejection', handleChunkError);

    // 2. Service Worker registration in production
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          // Listen for updates
          reg.onupdatefound = () => {
            const installingWorker = reg.installing;
            if (installingWorker) {
              installingWorker.onstatechange = () => {
                if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  console.log('New SGPC Ledger version downloaded in background.');
                }
              };
            }
          };
        })
        .catch((err) => {
          console.warn('Service Worker registration failed:', err);
        });
    }

    return () => {
      window.removeEventListener('error', handleChunkError);
      window.removeEventListener('unhandledrejection', handleChunkError);
    };
  }, []);

  return null;
}
