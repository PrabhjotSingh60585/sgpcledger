'use client';

import { useEffect, useState } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);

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
    console.error('Global root error:', error);

    if (isChunkLoadError && typeof window !== 'undefined') {
      const key = 'last_chunk_error_reload_global';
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

  return (
    <html lang="en">
      <body style={{ backgroundColor: '#020617', color: '#f8fafc', fontFamily: 'system-ui, -apple-system, sans-serif', margin: 0, padding: 0 }}>
        <div style={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
          <div style={{ width: '100%', maxWidth: '580px', backgroundColor: '#0f172a', border: isChunkLoadError ? '1px solid #b45309' : '1px solid #7f1d1d', borderRadius: '16px', padding: '32px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)' }}>
            <div style={{ display: 'inline-flex', padding: '12px', borderRadius: '12px', backgroundColor: isChunkLoadError ? 'rgba(245, 158, 11, 0.1)' : 'rgba(239, 68, 68, 0.1)', color: isChunkLoadError ? '#f59e0b' : '#ef4444', marginBottom: '16px', fontSize: '24px' }}>
              {isChunkLoadError ? '✨' : '⚠️'}
            </div>
            <h2 style={{ fontSize: '22px', fontWeight: 800, margin: '0 0 6px 0', color: '#f1f5f9' }}>
              {isChunkLoadError ? 'Application Update Available' : 'Application Error'}
            </h2>
            <p style={{ color: '#94a3b8', fontSize: '13px', lineHeight: 1.5, margin: '0 0 20px 0' }}>
              {isChunkLoadError
                ? 'A new version of SGPC Ledger was deployed. Please update and reload to continue.'
                : 'An unexpected error occurred during application execution.'}
            </p>

            <div style={{ backgroundColor: isChunkLoadError ? 'rgba(69, 26, 3, 0.4)' : 'rgba(69, 10, 10, 0.4)', border: isChunkLoadError ? '1px solid rgba(180, 83, 9, 0.5)' : '1px solid rgba(153, 27, 27, 0.5)', borderRadius: '10px', padding: '14px', textAlign: 'left', marginBottom: '16px' }}>
              <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: isChunkLoadError ? '#fbbf24' : '#f87171', marginBottom: '6px' }}>
                {isChunkLoadError ? 'Notice' : 'Error Message'} {error?.digest && <span style={{ float: 'right', color: '#94a3b8', fontSize: '10px', fontFamily: 'monospace' }}>Digest: {error.digest}</span>}
              </div>
              <div style={{ fontFamily: 'monospace', fontSize: '12px', color: isChunkLoadError ? '#fef3c7' : '#fecaca', wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>
                {error?.message || 'Unknown error occurred.'}
              </div>
            </div>

            {error?.stack && (
              <div style={{ textAlign: 'left', marginBottom: '20px' }}>
                <button
                  type="button"
                  onClick={() => setShowDetails(!showDetails)}
                  style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '12px', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
                >
                  {showDetails ? 'Hide Stack Trace' : 'Show Stack Trace'}
                </button>
                {showDetails && (
                  <pre style={{ marginTop: '8px', maxHeight: '200px', overflow: 'auto', backgroundColor: '#020617', border: '1px solid #1e293b', borderRadius: '8px', padding: '12px', fontSize: '11px', color: '#64748b', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                    {error.stack}
                  </pre>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                onClick={handleHardRefresh}
                style={{ padding: '10px 24px', backgroundColor: '#d97706', color: '#0f172a', fontWeight: 700, borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '14px' }}
              >
                {isChunkLoadError ? 'Update & Reload App' : 'Reload Application'}
              </button>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
