'use client';

import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { AlertTriangle, Info, Bell, X, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface GlobalBroadcast {
  id?: string;
  active: boolean;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  expiresAt?: string;
  issuedAt?: string;
  issuedBy?: string;
}

export function GlobalBroadcastBanner() {
  const db = useFirestore();
  const [broadcast, setBroadcast] = useState<GlobalBroadcast | null>(null);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    if (!db) return;

    let unsub: (() => void) | undefined;
    
    try {
      unsub = onSnapshot(
        doc(db, 'system_settings', 'global_broadcast'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as GlobalBroadcast;
            if (data.active) {
              // Check expiry if set
              if (data.expiresAt) {
                const expTime = new Date(data.expiresAt).getTime();
                if (Date.now() > expTime) {
                  setBroadcast(null);
                  return;
                }
              }
              const dismissedKey = `dismissed_broadcast_global_broadcast_${data.issuedAt || 'v1'}`;
              if (sessionStorage.getItem(dismissedKey)) {
                setIsDismissed(true);
              } else {
                setIsDismissed(false);
              }
              setBroadcast(data);
            } else {
              setBroadcast(null);
            }
          } else {
            setBroadcast(null);
          }
        },
        (err) => {
          console.warn('[GlobalBroadcastBanner] Error subscribing:', err);
        }
      );
    } catch (e) {
      console.warn('[GlobalBroadcastBanner] Setup error:', e);
    }

    return () => {
      if (unsub) {
        try {
          unsub();
        } catch (e) {
          console.warn('[GlobalBroadcastBanner] Unsubscribe error:', e);
        }
      }
    };
  }, [db]);

  if (!broadcast || !broadcast.active || isDismissed) return null;

  const handleDismiss = () => {
    setIsDismissed(true);
    const dismissedKey = `dismissed_broadcast_global_broadcast_${broadcast.issuedAt || 'v1'}`;
    sessionStorage.setItem(dismissedKey, 'true');
  };

  const getSeverityStyles = () => {
    switch (broadcast.severity) {
      case 'critical':
        return {
          wrapper: 'bg-red-950/90 border-red-500/50 text-red-200 shadow-lg shadow-red-950/40',
          badge: 'bg-red-600 text-white',
          icon: <ShieldAlert className="h-5 w-5 text-red-400 shrink-0 animate-bounce" />,
          title: 'text-red-100',
        };
      case 'warning':
        return {
          wrapper: 'bg-amber-950/90 border-amber-500/50 text-amber-200 shadow-lg shadow-amber-950/40',
          badge: 'bg-amber-600 text-white',
          icon: <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />,
          title: 'text-amber-100',
        };
      case 'info':
      default:
        return {
          wrapper: 'bg-indigo-950/90 border-indigo-500/50 text-indigo-200 shadow-lg shadow-indigo-950/40',
          badge: 'bg-indigo-600 text-white',
          icon: <Bell className="h-5 w-5 text-indigo-400 shrink-0" />,
          title: 'text-indigo-100',
        };
    }
  };

  const styles = getSeverityStyles();

  return (
    <div className={`w-full border-b backdrop-blur-md px-4 py-3 transition-all duration-300 ${styles.wrapper}`}>
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {styles.icon}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className={`text-[10px] uppercase font-black px-2 py-0.5 rounded-full tracking-wider ${styles.badge}`}>
              {broadcast.severity === 'critical' ? 'ROOT ALERT' : broadcast.severity.toUpperCase()}
            </span>
            <span className={`text-xs md:text-sm font-black tracking-wide truncate ${styles.title}`}>
              {broadcast.title}
            </span>
            <span className="text-xs md:text-sm opacity-90 truncate max-w-xl">
              — {broadcast.message}
            </span>
          </div>
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={handleDismiss}
          className="h-7 w-7 p-0 rounded-full hover:bg-white/10 text-white/70 hover:text-white shrink-0"
          title="Dismiss notification for this session"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
