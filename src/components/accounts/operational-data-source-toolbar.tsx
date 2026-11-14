'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { 
  Database, 
  RefreshCw, 
  Download, 
  GitCompare, 
  CheckCircle2, 
  Bookmark, 
  Copy, 
  Layers, 
  ArrowRight,
  ShieldCheck,
  Eye,
  Calendar,
  Sparkles,
  Loader2
} from 'lucide-react';
import { format } from 'date-fns';

export type OperationalDataSource = 'ERP_ONLY' | 'TALLY_FETCHED' | 'COMPARISON';

interface OperationalDataSourceToolbarProps {
  currentSource: OperationalDataSource;
  onSourceChange: (source: OperationalDataSource) => void;
  onFetchTallyData?: () => Promise<void> | void;
  isFetching?: boolean;
  lastFetchedAt?: string;
  tallyRecordsCount?: number;
  erpRecordsCount?: number;
  onSaveSnapshot?: () => void;
  onCompare?: () => void;
  className?: string;
}

export function OperationalDataSourceToolbar({
  currentSource,
  onSourceChange,
  onFetchTallyData,
  isFetching = false,
  lastFetchedAt,
  tallyRecordsCount,
  erpRecordsCount,
  onSaveSnapshot,
  onCompare,
  className = '',
}: OperationalDataSourceToolbarProps) {
  const { toast } = useToast();
  const [snapshotDialogOpen, setSnapshotDialogOpen] = React.useState(false);
  const [snapshotNotes, setSnapshotNotes] = React.useState('');

  const handleFetchClick = async () => {
    if (onFetchTallyData) {
      await onFetchTallyData();
    }
    onSourceChange('TALLY_FETCHED');
    toast({
      title: 'Tally Data Fetched On-Demand',
      description: 'Loaded imported Tally records into operational view without modifying ERP database.',
    });
  };

  const handleSaveSnapshotConfirm = () => {
    onSaveSnapshot?.();
    setSnapshotDialogOpen(false);
    toast({
      title: 'Operational Snapshot Preserved',
      description: `Saved separate point-in-time snapshot with audit timestamp: ${format(new Date(), 'PP p')}`,
    });
  };

  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 p-2 bg-slate-50/80 dark:bg-slate-900/80 rounded-2xl border border-slate-200/80 dark:border-slate-800 ${className}`}>
      {/* 3 DISTINCT VIEW MODES */}
      <div className="flex items-center gap-1.5 p-1 bg-white dark:bg-slate-800 rounded-xl border shadow-inner">
        <span className="text-[10px] font-black uppercase text-muted-foreground px-2">DATA SOURCE:</span>
        <Button
          type="button"
          size="sm"
          variant={currentSource === 'ERP_ONLY' ? 'default' : 'ghost'}
          onClick={() => onSourceChange('ERP_ONLY')}
          className="h-8 rounded-lg font-bold text-xs gap-1.5"
        >
          <Database className="h-3.5 w-3.5" />
          ERP Only
          {erpRecordsCount !== undefined && (
            <Badge variant="outline" className="ml-1 text-[9px] py-0 px-1 border-none bg-slate-100 dark:bg-slate-700">
              {erpRecordsCount}
            </Badge>
          )}
        </Button>

        <Button
          type="button"
          size="sm"
          variant={currentSource === 'TALLY_FETCHED' ? 'default' : 'ghost'}
          onClick={handleFetchClick}
          className={`h-8 rounded-lg font-bold text-xs gap-1.5 ${currentSource === 'TALLY_FETCHED' ? 'bg-amber-600 hover:bg-amber-700 text-white' : 'text-amber-700 hover:bg-amber-50'}`}
        >
          {isFetching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Fetch Tally Data
          {tallyRecordsCount !== undefined && (
            <Badge variant="outline" className="ml-1 text-[9px] py-0 px-1 border-none bg-amber-500/20 text-amber-900 dark:text-amber-200">
              {tallyRecordsCount}
            </Badge>
          )}
        </Button>

        <Button
          type="button"
          size="sm"
          variant={currentSource === 'COMPARISON' ? 'default' : 'ghost'}
          onClick={() => {
            onSourceChange('COMPARISON');
            onCompare?.();
          }}
          className={`h-8 rounded-lg font-bold text-xs gap-1.5 ${currentSource === 'COMPARISON' ? 'bg-indigo-600 text-white' : 'text-indigo-700 hover:bg-indigo-50'}`}
        >
          <GitCompare className="h-3.5 w-3.5" />
          ERP vs Tally
        </Button>
      </div>

      {/* CONTEXTUAL ACTION BUTTONS (WHEN TALLY FETCHED) */}
      <div className="flex items-center gap-2">
        {currentSource === 'TALLY_FETCHED' && (
          <>
            <Badge className="bg-amber-500/15 text-amber-900 dark:text-amber-200 border-amber-300 text-[10px] font-black uppercase">
              <Sparkles className="h-3 w-3 mr-1 text-amber-600" /> Tally Imported View
            </Badge>

            {lastFetchedAt && (
              <span className="text-[10px] text-muted-foreground font-mono hidden md:inline">
                Fetched: {lastFetchedAt}
              </span>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSnapshotDialogOpen(true)}
              className="h-8 rounded-xl font-bold text-xs gap-1 border-amber-200 hover:bg-amber-50 text-amber-800"
            >
              <Bookmark className="h-3.5 w-3.5" /> Save Snapshot
            </Button>
          </>
        )}

        {currentSource === 'ERP_ONLY' && (
          <Badge variant="outline" className="text-[10px] font-bold text-slate-500 bg-white">
            <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-600" /> Native ERP Database
          </Badge>
        )}
      </div>

      {/* Snapshot Confirmation Dialog */}
      <Dialog open={snapshotDialogOpen} onOpenChange={setSnapshotDialogOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <Bookmark className="h-4 w-4 text-amber-600" />
              Save Tally Operational Snapshot
            </DialogTitle>
            <DialogDescription className="text-xs">
              This will create a distinct point-in-time report record with audit stamps, without altering any ERP operational records.
            </DialogDescription>
          </DialogHeader>

          <div className="py-2 space-y-3">
            <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-2xl border text-xs space-y-1">
              <p className="font-bold">Active Snapshot Scope:</p>
              <p className="text-muted-foreground">Source: Imported Tally Data</p>
              <p className="text-muted-foreground">Timestamp: {format(new Date(), 'PPpp')}</p>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSnapshotDialogOpen(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button size="sm" onClick={handleSaveSnapshotConfirm} className="rounded-xl font-bold bg-amber-600 hover:bg-amber-700 text-white gap-1.5">
              Confirm &amp; Save Snapshot
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
