'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  Check,
  ShieldCheck,
} from 'lucide-react';
import { SyncOperation } from '@/lib/offline/types';

interface SyncDashboardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isOnline: boolean;
  isSyncing: boolean;
  pendingOps: SyncOperation[];
  conflictOps: SyncOperation[];
  onTriggerSync: () => Promise<void>;
  onResolveConflict?: (opId: string, resolution: 'keep_local' | 'accept_server') => Promise<void>;
}

export function SyncDashboardDialog({
  open,
  onOpenChange,
  isOnline,
  isSyncing,
  pendingOps,
  conflictOps,
  onTriggerSync,
  onResolveConflict,
}: SyncDashboardDialogProps) {
  const [resolvingId, setResolvingId] = React.useState<string | null>(null);

  const handleResolve = async (opId: string, res: 'keep_local' | 'accept_server') => {
    if (!onResolveConflict) return;
    setResolvingId(opId);
    try {
      await onResolveConflict(opId, res);
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div
                className={`p-2 rounded-full ${
                  isOnline ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                }`}
              >
                {isOnline ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
              </div>
              <div>
                <DialogTitle className="text-xl font-bold">Offline & Sync Dashboard</DialogTitle>
                <DialogDescription>
                  {isOnline
                    ? 'Branch is online and securely connected to SGPC Ledger Cloud.'
                    : 'Working in offline mode. Changes are saved locally on this device.'}
                </DialogDescription>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={onTriggerSync}
              disabled={isSyncing || !isOnline}
              className="gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Syncing...' : 'Sync Now'}
            </Button>
          </div>
        </DialogHeader>

        {/* Status Highlights */}
        <div className="grid grid-cols-3 gap-3 my-2">
          <div className="border rounded-lg p-3 bg-slate-50 dark:bg-slate-900/50">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-blue-500" />
              Pending Outbox
            </div>
            <div className="text-2xl font-bold mt-1">{pendingOps.length}</div>
            <div className="text-[11px] text-muted-foreground">Awaiting transmission</div>
          </div>
          <div className="border rounded-lg p-3 bg-slate-50 dark:bg-slate-900/50">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
              Conflicts
            </div>
            <div className="text-2xl font-bold mt-1 text-rose-600">{conflictOps.length}</div>
            <div className="text-[11px] text-muted-foreground">Require operator review</div>
          </div>
          <div className="border rounded-lg p-3 bg-slate-50 dark:bg-slate-900/50">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Protection
            </div>
            <div className="text-sm font-semibold mt-1 text-emerald-600">AES-GCM-256</div>
            <div className="text-[11px] text-muted-foreground">Local storage encrypted</div>
          </div>
        </div>

        {/* Conflict Alert Section */}
        {conflictOps.length > 0 && (
          <div className="border-l-4 border-rose-500 bg-rose-50 dark:bg-rose-950/20 p-3 rounded-r-lg mb-2">
            <h4 className="text-sm font-semibold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" /> Version Divergence Conflicts Detected
            </h4>
            <p className="text-xs text-rose-700 dark:text-rose-400 mt-1">
              The central server contains newer changes that diverge from local offline edits. Local
              changes were NOT silently overwritten.
            </p>
            <div className="mt-2 space-y-2">
              {conflictOps.map((op) => (
                <div
                  key={op.id}
                  className="bg-white dark:bg-slate-900 border p-2.5 rounded text-xs flex items-center justify-between"
                >
                  <div>
                    <div className="font-semibold capitalize">
                      {op.module} • {op.entityType} ({op.entityId})
                    </div>
                    <div className="text-muted-foreground text-[11px] mt-0.5">
                      {op.lastError || 'Server version diverges from client edit.'}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      disabled={resolvingId === op.id}
                      onClick={() => handleResolve(op.id, 'keep_local')}
                    >
                      Keep Local
                    </Button>
                    <Button
                      size="sm"
                      variant="default"
                      className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white"
                      disabled={resolvingId === op.id}
                      onClick={() => handleResolve(op.id, 'accept_server')}
                    >
                      Accept Server
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pending Operations List */}
        <div className="flex-1 overflow-y-auto pr-1">
          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" /> Pending Queue Operations ({pendingOps.length})
          </div>
          {pendingOps.length === 0 ? (
            <div className="border border-dashed rounded-lg p-6 text-center text-muted-foreground text-xs flex flex-col items-center justify-center gap-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500" />
              All local operations are synchronized with SGPC Ledger central systems.
            </div>
          ) : (
            <div className="space-y-2">
              {pendingOps.map((op) => (
                <div
                  key={op.id}
                  className="border rounded-lg p-3 bg-white dark:bg-slate-900 text-xs flex items-center justify-between shadow-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="capitalize text-[10px] font-semibold">
                        {op.module}
                      </Badge>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {op.action} {op.entityType}
                      </span>
                      <span className="text-muted-foreground text-[11px]">({op.entityId})</span>
                    </div>
                    <div className="text-muted-foreground text-[11px] mt-1 flex items-center gap-2">
                      <span>Saved: {new Date(op.clientTimestamp).toLocaleTimeString()}</span>
                      <span>•</span>
                      <span>Key: {op.idempotencyKey.slice(0, 10)}...</span>
                      {op.retryCount > 0 && (
                        <>
                          <span>•</span>
                          <span className="text-amber-600 font-medium">Retries: {op.retryCount}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div>
                    <Badge
                      className={
                        op.status === 'in_flight'
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-amber-100 text-amber-700'
                      }
                    >
                      {op.status === 'in_flight' ? 'Transmitting' : 'Pending'}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

