'use client';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Lock } from 'lucide-react';

/**
 * Shown by a NextGen builder while its capability is switched off.
 * The builder never renders its controls in that state.
 */
export function CapabilityOffCard({
  title,
  capabilityId,
  loading,
  error,
}: {
  title: string;
  capabilityId: string;
  loading: boolean;
  error: string | null;
}) {
  return (
    <Card className="border border-slate-200 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base font-bold">{title}</CardTitle>
          <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] font-bold text-amber-900">
            Off by default
          </Badge>
        </div>
        <CardDescription className="text-xs">
          This builder is a NextGen capability. Each one is off until an administrator turns it on.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Checking the institution switches…
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 rounded-xl border bg-slate-50 p-3 text-xs font-bold text-slate-800">
              <Lock className="h-4 w-4 shrink-0" /> The {capabilityId} capability is off for the institution.
            </div>
            <p className="text-xs text-muted-foreground">
              An administrator can switch it on in Settings, under Institutional Feature Switches. You need no other
              permission to view this message.
            </p>
          </>
        )}
        {error && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
            {error} The capability stays off until the switches load.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
