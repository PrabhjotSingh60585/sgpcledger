'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import { CapabilityOffCard } from '@/components/nextgen/capability-off-card';
import {
  ASSET_CUSTODY_EVENT_TYPES,
  addCustodyEvent,
  buildAssetToken,
  currentAssetCustodian,
  normaliseAssetCode,
  summariseAssetCustody,
  type AssetCustodyEventType,
} from '@/lib/nextgen/asset-registry';
import type { FixedAsset } from '@/lib/types';
import { QrCode, ScanLine, ShieldCheck, UserCheck } from 'lucide-react';

function formatWhen(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export function AssetQrDesk() {
  const { fixedAssets = [], updateFixedAsset, currentUser, currentUserProfile } = useData();
  const { toast } = useToast();
  const { flags, loading: capabilityLoading, error: capabilityError } = useNextgenCapabilities();

  const [code, setCode] = React.useState('');
  const [searchError, setSearchError] = React.useState<string | null>(null);
  const [foundId, setFoundId] = React.useState<string | null>(null);
  const [eventOpen, setEventOpen] = React.useState(false);
  const [eventType, setEventType] = React.useState<AssetCustodyEventType>('Verified');
  const [custodian, setCustodian] = React.useState('');
  const [location, setLocation] = React.useState('');
  const [note, setNote] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [eventErrors, setEventErrors] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);

  const found: FixedAsset | null = React.useMemo(
    () => (fixedAssets || []).find((asset) => asset.id === foundId) || null,
    [fixedAssets, foundId]
  );

  const events = React.useMemo(
    () => [...(found?.custodyEvents || [])].sort((left, right) => String(right.at).localeCompare(String(left.at))),
    [found]
  );
  const summary = React.useMemo(() => summariseAssetCustody(found?.custodyEvents), [found]);

  const findAsset = () => {
    const parsed = normaliseAssetCode(code);
    if (parsed.kind === 'invalid') {
      setSearchError('This is not a valid asset QR code or asset tag. Scan the printed label or type the full tag.');
      setFoundId(null);
      return;
    }
    const match = (fixedAssets || []).find((asset) => {
      const stored = normaliseAssetCode(asset.qrCodeData || '');
      if (parsed.kind === 'token') {
        return asset.qrCodeData === parsed.token || stored.token === parsed.token;
      }
      return (
        String(asset.assetTag || '').toUpperCase() === parsed.legacyTag ||
        stored.legacyTag === parsed.legacyTag ||
        String(asset.serialNumber || '').toUpperCase() === parsed.legacyTag
      );
    });
    if (!match) {
      setSearchError('No asset in this register matches that code. Check the label or the institution scope.');
      setFoundId(null);
      return;
    }
    setSearchError(null);
    setFoundId(match.id);
    setCustodian(currentAssetCustodian(match.custodyEvents) || '');
    setLocation(match.location || '');
  };

  const issueToken = async () => {
    if (!found) return;
    try {
      await updateFixedAsset(found.id, { qrCodeData: buildAssetToken(found.id || found.assetTag) });
      toast({ title: 'QR token issued', description: 'The label now carries an opaque token, not the asset details.' });
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Token could not be saved',
        description: error instanceof Error ? error.message : 'Try again.',
      });
    }
  };

  const openEvent = (type: AssetCustodyEventType) => {
    setEventType(type);
    setCustodian(type === 'Returned' ? found?.custodianName || '' : currentAssetCustodian(found?.custodyEvents) || '');
    setLocation(found?.location || '');
    setNote('');
    setAmount('');
    setEventErrors([]);
    setEventOpen(true);
  };

  const saveEvent = async () => {
    if (!found) return;
    const result = addCustodyEvent(found.custodyEvents, {
      type: eventType,
      custodianName: custodian,
      location,
      note,
      amount: eventType === 'Disposal Proposed' ? Number(amount || 0) : null,
      actorUid: currentUser?.uid || '',
      actorName: currentUserProfile?.displayName || currentUser?.displayName || '',
    });
    if (!result.valid) {
      setEventErrors(result.errors);
      return;
    }
    setSaving(true);
    try {
      await updateFixedAsset(found.id, { custodyEvents: result.events });
      toast({ title: 'Custody event saved', description: `${eventType} recorded for ${found.assetTag}.` });
      setEventOpen(false);
    } catch (error) {
      setEventErrors([error instanceof Error ? error.message : 'The custody event could not be saved.']);
    } finally {
      setSaving(false);
    }
  };

  if (capabilityLoading || flags.asset !== true) {
    return (
      <CapabilityOffCard
        title="QR Asset Desk"
        capabilityId="asset"
        loading={capabilityLoading}
        error={capabilityError}
      />
    );
  }

  return (
    <Card className="border border-slate-200 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <QrCode className="h-4 w-4 text-teal-700" /> QR Scan and Custody Desk
            </CardTitle>
            <CardDescription className="text-xs">
              The printed QR code holds an opaque token. A scan shows the asset and its custody history from the same
              register.
            </CardDescription>
          </div>
          <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] font-bold text-amber-900">
            Phase 4 · asset off by default
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') findAsset();
            }}
            placeholder="Scan or paste the asset QR token / asset tag"
            className="h-9 min-w-[220px] flex-1 font-mono text-xs"
          />
          <Button type="button" size="sm" className="h-9" onClick={findAsset}>
            <ScanLine className="mr-1.5 h-3.5 w-3.5" /> Find asset
          </Button>
        </div>
        {searchError && <p className="text-[11px] text-rose-700">{searchError}</p>}

        {found && (
          <div className="space-y-3 rounded-xl border bg-slate-50/70 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-slate-900">{found.name}</div>
                <div className="text-[11px] text-slate-600">
                  {found.assetTag} · {found.category} · {found.location || 'Location not recorded'}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                  <Badge variant="outline" className="text-[9px]">{found.status}</Badge>
                  <span className="flex items-center gap-1">
                    <UserCheck className="h-3 w-3" /> {currentAssetCustodian(found.custodyEvents) || found.custodianName || 'No custodian'}
                  </span>
                  {!summary.verifiedInLastYear && (
                    <span className="flex items-center gap-1 text-amber-800">
                      <ShieldCheck className="h-3 w-3" /> No physical verification in the last year
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase text-slate-500">QR token</div>
                <div className="break-all font-mono text-[10px] text-slate-700">{found.qrCodeData || 'Not issued'}</div>
                {!found.qrCodeData?.startsWith('asset_') && (
                  <Button type="button" size="sm" variant="outline" className="mt-1 h-7 text-[10px]" onClick={() => void issueToken()}>
                    Issue opaque token
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(['Issued', 'Returned', 'Transferred', 'Verified', 'Disposal Proposed'] as AssetCustodyEventType[]).map((type) => (
                <Button
                  key={type}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[10px]"
                  onClick={() => openEvent(type)}
                >
                  {type}
                </Button>
              ))}
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-bold text-slate-700">Custody history</div>
              {events.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">No custody event yet for this asset.</p>
              ) : (
                <ul className="space-y-1">
                  {events.map((event) => (
                    <li key={event.id} className="rounded-lg border bg-white p-2 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-bold text-slate-800">{event.type}</span>
                        <span className="text-slate-500">{formatWhen(event.at)}</span>
                      </div>
                      <div className="text-slate-600">
                        {event.custodianName || 'No custodian'} · {event.location || 'Location not recorded'}
                        {event.amount !== undefined ? ` · Expected ₹${event.amount.toLocaleString('en-IN')}` : ''}
                      </div>
                      {event.note && <div className="text-slate-500">{event.note}</div>}
                      <div className="text-[10px] text-slate-400">By {event.actorName || event.actorUid || 'unknown'}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        <p className="text-[11px] text-muted-foreground">
          A disposal proposal is recorded on the asset. It does not sell or remove the asset; that stays in the normal
          asset edit and approval process.
        </p>
      </CardContent>

      <Dialog open={eventOpen} onOpenChange={setEventOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">{eventType} custody event</DialogTitle>
            <DialogDescription className="text-xs">{found?.name} ({found?.assetTag})</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Event type</Label>
              <Select value={eventType} onValueChange={(value) => setEventType(value as AssetCustodyEventType)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ASSET_CUSTODY_EVENT_TYPES.map((type) => (
                    <SelectItem key={type} value={type} className="text-xs">{type}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Custodian</Label>
                <Input value={custodian} onChange={(event) => setCustodian(event.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Location</Label>
                <Input value={location} onChange={(event) => setLocation(event.target.value)} className="h-9 text-xs" />
              </div>
            </div>
            {eventType === 'Disposal Proposed' && (
              <div className="space-y-1">
                <Label className="text-xs font-bold">Expected amount (₹)</Label>
                <Input type="number" min={0} value={amount} onChange={(event) => setAmount(event.target.value)} className="h-9 text-xs" />
              </div>
            )}
            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Note {eventType === 'Disposal Proposed' ? '(reason, at least 10 characters)' : '(optional)'}
              </Label>
              <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} className="text-xs" />
            </div>
            {eventErrors.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800">
                {eventErrors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            )}
            <DialogFooter>
              <Button type="button" size="sm" variant="outline" onClick={() => setEventOpen(false)}>Cancel</Button>
              <Button type="button" size="sm" disabled={saving} onClick={() => void saveEvent()}>Save event</Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
