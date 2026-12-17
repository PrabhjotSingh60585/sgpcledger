'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import {
  Trash2,
  Sparkles,
  RefreshCw,
  Database,
  Zap,
  HardDrive,
  CheckCircle2,
  Layers,
  Activity,
  ShieldCheck,
  Cpu,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { clearGlobalQueryCache } from '@/firebase/firestore/use-collection';
import { clearGlobalDocCache } from '@/firebase/firestore/use-doc';

export async function executeCachePurge(options: {
  clearLocalStorage?: boolean;
  clearSessionStorage?: boolean;
  clearCacheStorage?: boolean;
  clearServiceWorkers?: boolean;
  reloadAfterClear?: boolean;
} = {}) {
  const {
    clearLocalStorage = true,
    clearSessionStorage = true,
    clearCacheStorage = true,
    clearServiceWorkers = true,
    reloadAfterClear = true,
  } = options;

  let clearedCaches = 0;

  // Clear in-memory query & doc caches
  clearGlobalQueryCache();
  clearGlobalDocCache();
  clearedCaches++;

  // 1. Cache Storage API
  if (clearCacheStorage && typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
      clearedCaches += keys.length;
    } catch (e) {
      console.warn('Error clearing CacheStorage:', e);
    }
  }

  // 2. Service Workers
  if (clearServiceWorkers && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map(r => r.unregister()));
      clearedCaches += registrations.length;
    } catch (e) {
      console.warn('Error clearing ServiceWorkers:', e);
    }
  }

  // 3. SessionStorage
  if (clearSessionStorage && typeof window !== 'undefined') {
    try {
      sessionStorage.clear();
      clearedCaches++;
    } catch (e) {
      console.warn('Error clearing SessionStorage:', e);
    }
  }

  // 4. LocalStorage (Preserving critical auth session, theme, and user preferences)
  if (clearLocalStorage && typeof window !== 'undefined') {
    try {
      const preserved: Record<string, string | null> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (
          key &&
          (key.includes('firebase:authUser') ||
            key.includes('theme') ||
            key.includes('font') ||
            key.includes('sidebar'))
        ) {
          preserved[key] = localStorage.getItem(key);
        }
      }

      localStorage.clear();
      Object.entries(preserved).forEach(([k, v]) => {
        if (v !== null) localStorage.setItem(k, v);
      });
      clearedCaches++;
    } catch (e) {
      console.warn('Error clearing LocalStorage:', e);
    }
  }

  if (reloadAfterClear && typeof window !== 'undefined') {
    setTimeout(() => {
      window.location.reload();
    }, 1200);
  }

  return { success: true, clearedCaches };
}

export function ClearCacheDialog({
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  trigger,
  buttonVariant = 'outline',
  buttonClassName,
  showIconOnly = false,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
  buttonVariant?: 'default' | 'outline' | 'secondary' | 'ghost' | 'destructive';
  buttonClassName?: string;
  showIconOnly?: boolean;
}) {
  const { toast } = useToast();
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = isControlled ? (controlledOnOpenChange || (() => {})) : setUncontrolledOpen;

  const [isPurging, setIsPurging] = React.useState(false);
  const [purgeSuccess, setPurgeSuccess] = React.useState(false);

  const [purgeStorage, setPurgeStorage] = React.useState(true);
  const [purgeServiceWorkers, setPurgeServiceWorkers] = React.useState(true);
  const [purgeCacheAPI, setPurgeCacheAPI] = React.useState(true);
  const [autoReload, setAutoReload] = React.useState(true);

  const [cacheStats, setCacheStats] = React.useState({
    localStorageKeys: 0,
    sessionStorageKeys: 0,
    cachesCount: 0,
    estimatedSize: 'Calculating...',
  });

  const loadStats = React.useCallback(async () => {
    if (typeof window === 'undefined') return;
    try {
      const lsKeys = localStorage.length;
      const ssKeys = sessionStorage.length;
      let cacheCount = 0;
      if ('caches' in window) {
        const keys = await caches.keys();
        cacheCount = keys.length;
      }

      let bytes = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) {
          bytes += (localStorage.getItem(key) || '').length * 2;
        }
      }

      const sizeStr =
        bytes > 1024 * 1024
          ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
          : `${(bytes / 1024).toFixed(1)} KB`;

      setCacheStats({
        localStorageKeys: lsKeys,
        sessionStorageKeys: ssKeys,
        cachesCount: cacheCount,
        estimatedSize: sizeStr,
      });
    } catch (e) {
      console.error(e);
    }
  }, []);

  React.useEffect(() => {
    if (open) {
      setPurgeSuccess(false);
      loadStats();
    }
  }, [open, loadStats]);

  const handlePurge = async () => {
    setIsPurging(true);
    try {
      await executeCachePurge({
        clearLocalStorage: purgeStorage,
        clearSessionStorage: purgeStorage,
        clearCacheStorage: purgeCacheAPI,
        clearServiceWorkers: purgeServiceWorkers,
        reloadAfterClear: autoReload,
      });

      setPurgeSuccess(true);
      toast({
        title: 'System Cache Purged',
        description: autoReload
          ? 'Temporary buffers cleared. Optimizing memory & reloading app...'
          : 'App cache cleared successfully.',
      });

      if (!autoReload) {
        setTimeout(() => {
          setOpen(false);
          setIsPurging(false);
        }, 1500);
      }
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Purge Failed',
        description: (e instanceof Error ? e.message : String(e)) || 'Could not clear all cache items.',
      });
      setIsPurging(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger !== undefined ? (
        trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null
      ) : (
        <DialogTrigger asChild>
          <Button
            variant={buttonVariant}
            className={
              buttonClassName ||
              'rounded-2xl font-black text-xs uppercase tracking-wider h-11 px-5 flex items-center gap-2'
            }
          >
            <Sparkles className="h-4 w-4 text-amber-500 animate-pulse" />
            {!showIconOnly && <span>Clear Cache</span>}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-[560px] rounded-[2.5rem] border shadow-2xl p-0 overflow-hidden bg-background text-foreground">
        <DialogHeader className="p-8 pb-6 bg-gradient-to-br from-amber-500/10 via-primary/5 to-transparent border-b">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shadow-md">
              <Zap className="h-7 w-7" />
            </div>
            <div>
              <DialogTitle className="text-2xl font-black uppercase tracking-tight text-foreground flex items-center gap-2">
                System Cache Purge
                <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[9px] uppercase font-black px-2 py-0.5 border-none">
                  Speed Boost
                </Badge>
              </DialogTitle>
              <DialogDescription className="text-xs font-medium text-muted-foreground mt-1">
                Release browser memory, purge stale query buffers, and boost app responsiveness.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-8 space-y-6 text-foreground">
          {/* Cache Metrics Display */}
          <div className="grid grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-muted/40 border text-center">
              <Label className="text-[9px] font-black uppercase text-muted-foreground block mb-1">
                Local Storage
              </Label>
              <p className="text-xl font-black text-foreground">{cacheStats.localStorageKeys} keys</p>
            </div>
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-center">
              <Label className="text-[9px] font-black uppercase text-amber-700 dark:text-amber-400 block mb-1">
                Cache Storage
              </Label>
              <p className="text-xl font-black text-amber-600 dark:text-amber-400">
                {cacheStats.cachesCount} caches
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-primary/10 border border-primary/20 text-center">
              <Label className="text-[9px] font-black uppercase text-primary block mb-1">
                Estimated Size
              </Label>
              <p className="text-xl font-black text-primary">{cacheStats.estimatedSize}</p>
            </div>
          </div>

          {/* Purge Options */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">
                Optimization Targets
              </Label>
              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <ShieldCheck className="h-3 w-3" /> Auth Session Preserved
              </span>
            </div>
            <div className="space-y-2 rounded-2xl bg-muted/20 border p-4">
              <div className="flex items-center justify-between py-1.5">
                <div className="space-y-0.5 pr-3">
                  <Label className="text-xs font-black uppercase flex items-center gap-2 text-foreground">
                    <Database className="h-3.5 w-3.5 text-primary" /> Application Data & Local Storage
                  </Label>
                  <p className="text-[10px] text-muted-foreground font-medium">
                    Purges stale query logs, temporary offline data, and table view states (keeps login active).
                  </p>
                </div>
                <Switch
                  checked={purgeStorage}
                  onCheckedChange={setPurgeStorage}
                  className="data-[state=checked]:bg-primary"
                />
              </div>

              <div className="h-px bg-border/60 my-1" />

              <div className="flex items-center justify-between py-1.5">
                <div className="space-y-0.5 pr-3">
                  <Label className="text-xs font-black uppercase flex items-center gap-2 text-foreground">
                    <Layers className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" /> Cache Storage & Static Assets
                  </Label>
                  <p className="text-[10px] text-muted-foreground font-medium">
                    Forces fresh retrieval of stylesheets, scripts, and media buffers.
                  </p>
                </div>
                <Switch
                  checked={purgeCacheAPI}
                  onCheckedChange={setPurgeCacheAPI}
                  className="data-[state=checked]:bg-primary"
                />
              </div>

              <div className="h-px bg-border/60 my-1" />

              <div className="flex items-center justify-between py-1.5">
                <div className="space-y-0.5 pr-3">
                  <Label className="text-xs font-black uppercase flex items-center gap-2 text-foreground">
                    <RefreshCw className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" /> Auto-Reload Application
                  </Label>
                  <p className="text-[10px] text-muted-foreground font-medium">
                    Restarts the runtime context cleanly after purge for maximum execution speed.
                  </p>
                </div>
                <Switch
                  checked={autoReload}
                  onCheckedChange={setAutoReload}
                  className="data-[state=checked]:bg-primary"
                />
              </div>
            </div>
          </div>

          {purgeSuccess && (
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-3 text-emerald-700 dark:text-emerald-300 animate-in fade-in slide-in-from-top-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="text-xs font-bold">
                Cache purge complete! Reloading application with optimized memory buffers...
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="p-6 bg-muted/30 border-t flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="ghost"
            className="rounded-2xl font-bold px-6 h-12"
            onClick={() => setOpen(false)}
            disabled={isPurging}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="rounded-2xl font-black px-8 h-12 shadow-xl bg-amber-500 hover:bg-amber-600 text-slate-950 uppercase tracking-wider text-xs gap-2 active:scale-95 transition-all"
            onClick={handlePurge}
            disabled={isPurging || purgeSuccess}
          >
            {isPurging ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" /> Purging Memory Buffers...
              </>
            ) : (
              <>
                <Zap className="h-4 w-4 fill-current" /> Purge Cache & Boost Speed
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

