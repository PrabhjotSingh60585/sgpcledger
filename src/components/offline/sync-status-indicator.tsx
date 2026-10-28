'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { getStorageAdapter } from '@/lib/offline/storage/adapter';
import { SyncOutbox } from '@/lib/offline/sync/outbox';
import { SyncEngine } from '@/lib/offline/sync/engine';
import { SyncOperation } from '@/lib/offline/types';
import { SyncDashboardDialog } from './sync-dashboard-dialog';

interface SyncStatusIndicatorProps {
  branchId?: string;
  className?: string;
}

export function SyncStatusIndicator({ branchId, className = '' }: SyncStatusIndicatorProps) {
  const [isOnline, setIsOnline] = React.useState(true);
  const [isSyncing, setIsSyncing] = React.useState(false);
  const [pendingOps, setPendingOps] = React.useState<SyncOperation[]>([]);
  const [conflictOps, setConflictOps] = React.useState<SyncOperation[]>([]);
  const [dialogOpen, setDialogOpen] = React.useState(false);

  const outboxRef = React.useRef<SyncOutbox | null>(null);
  const engineRef = React.useRef<SyncEngine | null>(null);

  React.useEffect(() => {
    const adapter = getStorageAdapter();
    const outbox = new SyncOutbox(adapter);
    const engine = new SyncEngine(adapter);
    outboxRef.current = outbox;
    engineRef.current = engine;

    if (branchId) {
      engine.setActiveBranch(branchId);
    }

    const refreshQueue = async () => {
      try {
        const ops = await outbox.getAllOperations(branchId);
        const pending = ops.filter(op => op.status === 'pending' || op.status === 'in_flight');
        const conflicts = ops.filter(op => op.status === 'conflict');
        setPendingOps(pending);
        setConflictOps(conflicts);
      } catch (e) {
        console.warn('Queue refresh notice:', e);
      }
    };

    if (typeof window !== 'undefined') {
      setIsOnline(window.navigator.onLine);

      const handleOnline = () => {
        setIsOnline(true);
        refreshQueue();
      };
      const handleOffline = () => {
        setIsOnline(false);
        refreshQueue();
      };

      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      refreshQueue();
      const interval = setInterval(refreshQueue, 5000);

      const unsubscribe = engine.subscribe(event => {
        if (event.type === 'sync_started') setIsSyncing(true);
        if (event.type === 'sync_completed' || event.type === 'sync_error') {
          setIsSyncing(false);
          refreshQueue();
        }
      });

      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        clearInterval(interval);
        unsubscribe();
      };
    }
  }, [branchId]);

  const handleTriggerSync = async () => {
    if (!engineRef.current) return;
    setIsSyncing(true);
    try {
      await engineRef.current.triggerSync();
    } finally {
      setIsSyncing(false);
    }
  };

  const handleResolveConflict = async (opId: string, resolution: 'keep_local' | 'accept_server') => {
    if (!outboxRef.current) return;
    if (resolution === 'keep_local') {
      // Re-queue operation
      const op = (await outboxRef.current.getAllOperations()).find(o => o.id === opId);
      if (op) {
        op.status = 'pending';
        op.clientRev += 1;
        await getStorageAdapter().set('sgpc_outbox', op.id, op);
      }
    } else {
      // Accept server: mark as synced/resolved
      await outboxRef.current.markSynced(opId);
    }
    // Refresh queue
    const ops = await outboxRef.current.getAllOperations(branchId);
    setPendingOps(ops.filter(o => o.status === 'pending' || o.status === 'in_flight'));
    setConflictOps(ops.filter(o => o.status === 'conflict'));
  };

  return (
    <>
      <button
        onClick={() => setDialogOpen(true)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors shadow-xs hover:bg-slate-100 dark:hover:bg-slate-800 ${className} ${
          conflictOps.length > 0
            ? 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/30 dark:border-rose-900 dark:text-rose-400'
            : !isOnline
            ? 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/30 dark:border-amber-900 dark:text-amber-400'
            : pendingOps.length > 0
            ? 'bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-950/30 dark:border-blue-900 dark:text-blue-400'
            : 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/30 dark:border-emerald-900 dark:text-emerald-400'
        }`}
        title="Click to view offline storage and sync status"
      >
        {isSyncing ? (
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600" />
        ) : conflictOps.length > 0 ? (
          <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
        ) : !isOnline ? (
          <WifiOff className="w-3.5 h-3.5 text-amber-600" />
        ) : (
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
        )}

        <span>
          {conflictOps.length > 0
            ? `${conflictOps.length} Conflict${conflictOps.length > 1 ? 's' : ''}`
            : !isOnline
            ? pendingOps.length > 0
              ? `Offline (${pendingOps.length})`
              : 'Offline'
            : isSyncing
            ? 'Syncing...'
            : pendingOps.length > 0
            ? `${pendingOps.length} Pending`
            : 'Synced'}
        </span>
      </button>

      <SyncDashboardDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        isOnline={isOnline}
        isSyncing={isSyncing}
        pendingOps={pendingOps}
        conflictOps={conflictOps}
        onTriggerSync={handleTriggerSync}
        onResolveConflict={handleResolveConflict}
      />
    </>
  );
}

