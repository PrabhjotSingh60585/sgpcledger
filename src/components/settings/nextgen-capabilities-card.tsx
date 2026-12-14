'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { doc, setDoc } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { AlertTriangle, Loader2, Save, ShieldCheck } from 'lucide-react';
import {
  CAPABILITIES,
  resolveCapabilityFlags,
  type CapabilityDefinition,
} from '@/lib/nextgen/capability-registry';
import {
  CAPABILITY_SETTINGS_COLLECTION,
  CAPABILITY_SETTINGS_DOC_ID,
  useNextgenCapabilities,
} from '@/hooks/use-nextgen-capabilities';

const PHASE_LABELS: Record<number, string> = {
  2: 'Phase 2',
  3: 'Phase 3',
  4: 'Phase 4',
  5: 'Phase 5',
  6: 'Phase 6',
};

function allOff(): Record<string, boolean> {
  const flags: Record<string, boolean> = {};
  CAPABILITIES.forEach((capability) => {
    flags[capability.id] = false;
  });
  return flags;
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error || '');
}

export function NextGenCapabilitiesCard() {
  const { currentUser } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  const { flags, loading, error } = useNextgenCapabilities();

  const [draft, setDraft] = React.useState<Record<string, boolean>>(allOff);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!loading) setDraft({ ...flags });
  }, [flags, loading]);

  const effective = React.useMemo(() => resolveCapabilityFlags(draft), [draft]);
  const changed = CAPABILITIES.some((capability) => Boolean(draft[capability.id]) !== Boolean(flags[capability.id]));
  const enabledCount = CAPABILITIES.filter((capability) => effective[capability.id]).length;

  const toggle = (id: string) => {
    setDraft((current) => ({ ...current, [id]: !current[id] }));
  };

  const save = async () => {
    if (!db || !currentUser) {
      toast({ variant: 'destructive', title: 'Sign in required', description: 'Please sign in again.' });
      return;
    }
    setSaving(true);
    try {
      await setDoc(
        doc(db, CAPABILITY_SETTINGS_COLLECTION, CAPABILITY_SETTINGS_DOC_ID),
        {
          flags: draft,
          updatedAt: new Date().toISOString(),
          updatedBy: currentUser.uid,
        },
        { merge: true }
      );
      toast({
        title: 'Feature switches saved',
        description: enabledCount === 0 ? 'All NextGen capabilities are off.' : `${enabledCount} capability(s) are on.`,
      });
    } catch (saveError) {
      toast({
        variant: 'destructive',
        title: 'Save failed',
        description: readErrorMessage(saveError) || 'The capability switches could not be saved.',
      });
    } finally {
      setSaving(false);
    }
  };

  const blockedBy = (capability: CapabilityDefinition): string | null => {
    const missing = capability.dependsOn.find((dependency) => !effective[dependency]);
    return missing ? missing : null;
  };

  return (
    <Card className="rounded-3xl border border-slate-200/80 shadow-sm">
      <CardHeader className="border-b bg-slate-50/70 py-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg font-black">
              <ShieldCheck className="h-4 w-4 text-primary" /> NextGen capability switches
            </CardTitle>
            <CardDescription className="text-xs">
              These switches apply to the whole institution. Every capability is off by default. Only an admin can change them.
            </CardDescription>
          </div>
          <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] font-bold text-amber-900">
            Off by default
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 p-5">
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading switches…
          </div>
        ) : (
          <>
            {error && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
                {error} Every capability stays off until the settings load.
              </div>
            )}
            <div className="grid gap-2 lg:grid-cols-2">
              {CAPABILITIES.map((capability) => {
                const blocked = blockedBy(capability);
                const on = Boolean(draft[capability.id]);
                return (
                  <div
                    key={capability.id}
                    className="flex items-start justify-between gap-3 rounded-xl border bg-white p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-900">
                        {capability.label}
                        <span className="font-mono text-[10px] font-normal text-slate-400">{capability.id}</span>
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {PHASE_LABELS[capability.phase] || '—'} · {capability.module}
                      </div>
                      {on && blocked && (
                        <div className="mt-1 flex items-start gap-1 text-[10px] text-amber-800">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          Needs {blocked} first, so it stays off.
                        </div>
                      )}
                    </div>
                    <Switch
                      checked={on}
                      onCheckedChange={() => toggle(capability.id)}
                      aria-label={`Enable ${capability.label}`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button type="button" size="sm" disabled={saving || !changed} onClick={() => void save()}>
                <Save className="mr-1.5 h-3.5 w-3.5" /> Save switches
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => setDraft(Object.fromEntries(CAPABILITIES.map((capability) => [capability.id, true])))}
              >
                Select all 15
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => setDraft(allOff())}
              >
                Turn all off
              </Button>
              <span className="text-[11px] text-muted-foreground">
                {enabledCount} of {CAPABILITIES.length} on after save.
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
