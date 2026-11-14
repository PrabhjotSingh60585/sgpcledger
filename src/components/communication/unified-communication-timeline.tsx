'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  FileText,
  Mail,
  Send,
  ArrowUpRight,
  Inbox,
  Clock,
  CheckCircle2,
  AlertCircle,
  Building2,
  Calendar,
  Filter,
  Search,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

export type TimelineItemType = 'dak' | 'dispatch' | 'email' | 'duty' | 'grievance';

export interface UnifiedTimelineItem {
  id: string;
  type: TimelineItemType;
  referenceNo: string;
  title: string;
  senderOrRecipient: string;
  department: string;
  date: string;
  status: 'Pending' | 'In Progress' | 'Completed' | 'Sent' | 'Failed' | 'Draft';
  priority?: 'Normal' | 'Important' | 'Urgent';
  actionUrl?: string;
  raw?: any;
}

interface UnifiedCommunicationTimelineProps {
  items: UnifiedTimelineItem[];
  onOpenItem?: (item: UnifiedTimelineItem) => void;
  onComposeClick?: () => void;
  onDispatchClick?: () => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  filterType?: string;
  onFilterTypeChange?: (type: string) => void;
}

export function UnifiedCommunicationTimeline({
  items,
  onOpenItem,
  onComposeClick,
  onDispatchClick,
  searchQuery = '',
  onSearchChange,
  filterType = 'ALL',
  onFilterTypeChange,
}: UnifiedCommunicationTimelineProps) {
  const getTypeBadge = (type: TimelineItemType) => {
    switch (type) {
      case 'dak':
        return (
          <Badge className="bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300 text-[10px] font-bold gap-1">
            <Inbox className="w-3 h-3" /> Received DAK
          </Badge>
        );
      case 'dispatch':
        return (
          <Badge className="bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950 dark:text-sky-300 text-[10px] font-bold gap-1">
            <Send className="w-3 h-3" /> Outward Dispatch
          </Badge>
        );
      case 'email':
        return (
          <Badge className="bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950 dark:text-blue-300 text-[10px] font-bold gap-1">
            <Mail className="w-3 h-3" /> Gmail Activity
          </Badge>
        );
      case 'duty':
        return (
          <Badge className="bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950 dark:text-purple-300 text-[10px] font-bold gap-1">
            <FileText className="w-3 h-3" /> Official Duty
          </Badge>
        );
      case 'grievance':
        return (
          <Badge className="bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300 text-[10px] font-bold gap-1">
            <AlertCircle className="w-3 h-3" /> Grievance
          </Badge>
        );
    }
  };

  const getStatusBadge = (status: UnifiedTimelineItem['status']) => {
    switch (status) {
      case 'Completed':
      case 'Sent':
        return (
          <Badge className="bg-emerald-500 text-white font-black text-[10px] gap-1">
            <CheckCircle2 className="w-3 h-3" /> {status}
          </Badge>
        );
      case 'Pending':
        return (
          <Badge className="bg-amber-500 text-slate-950 font-black text-[10px] gap-1">
            <Clock className="w-3 h-3" /> Pending
          </Badge>
        );
      case 'In Progress':
        return (
          <Badge className="bg-blue-500 text-white font-bold text-[10px]">
            In Progress
          </Badge>
        );
      case 'Failed':
        return (
          <Badge className="bg-rose-600 text-white font-bold text-[10px]">
            Failed
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-[10px]">
            {status}
          </Badge>
        );
    }
  };

  return (
    <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
      <CardHeader className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-black flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-600" />
              Unified Institutional Communication Timeline
            </CardTitle>
            <CardDescription className="text-xs">
              Live consolidated stream across incoming DAK, outward dispatches, Gmail correspondence, and official duties.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-400">Total: {items.length} records</span>
          </div>
        </div>

        {/* Filter / Search Bar */}
        <div className="flex flex-col sm:flex-row items-center gap-2 pt-3">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search reference, subject, party..."
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              className="pl-9 h-9 text-xs rounded-xl"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
            {['ALL', 'dak', 'dispatch', 'email', 'duty', 'grievance'].map((f) => (
              <Button
                key={f}
                variant={filterType === f ? 'default' : 'outline'}
                size="sm"
                onClick={() => onFilterTypeChange?.(f)}
                className={cn(
                  'h-8 text-[11px] font-bold rounded-xl capitalize',
                  filterType === f ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'text-slate-600'
                )}
              >
                {f === 'ALL' ? 'All Channels' : f}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {items.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-full w-12 h-12 mx-auto flex items-center justify-center text-slate-400">
              <Inbox className="w-6 h-6 text-slate-400" />
            </div>
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              No correspondence found
            </h4>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              There is no activity matching your search criteria. Incoming DAK and outgoing letters will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((item) => (
              <div
                key={`${item.type}-${item.id}`}
                onClick={() => onOpenItem?.(item)}
                className="p-4 sm:p-5 hover:bg-slate-50/80 dark:hover:bg-slate-900/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="mt-0.5">{getTypeBadge(item.type)}</div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-black text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                        {item.referenceNo}
                      </span>
                      {item.priority && item.priority !== 'Normal' && (
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[9px] font-black uppercase',
                            item.priority === 'Urgent'
                              ? 'border-rose-400 text-rose-600 bg-rose-50'
                              : 'border-amber-400 text-amber-600 bg-amber-50'
                          )}
                        >
                          {item.priority}
                        </Badge>
                      )}
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate group-hover:text-primary transition-colors">
                      {item.title}
                    </h4>
                    <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                      <span>
                        <strong className="text-slate-700 dark:text-slate-300">Party:</strong> {item.senderOrRecipient}
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Building2 className="w-3 h-3 text-slate-400" /> {item.department}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-0 border-slate-100">
                  <div className="text-left sm:text-right">
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center sm:justify-end gap-1">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      {item.date}
                    </div>
                    <div className="mt-1">{getStatusBadge(item.status)}</div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-primary transition-colors shrink-0" />
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
