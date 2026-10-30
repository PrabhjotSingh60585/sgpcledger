'use client';

import * as React from 'react';
import { getAuth } from 'firebase/auth';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CreditCard, RefreshCw, ShieldCheck, Plus, MonitorSmartphone, Clock3, AlertTriangle } from 'lucide-react';

type Device = {id:string;branchId:string;providerId:string;displayName:string;model?:string;connectionType:string;enabled:boolean;merchantId?:string;terminalId?:string};
type Order = {id:string;transactionId:string;branchId:string;studentId:string;amountPaise:number;status:string;providerId:string;createdAt:string;independentlyVerified:boolean};
type Provider = {id:string;displayName:string;supportedConnections:string[];capabilities:string[]};

const CONNECTIONS = ['ANDROID_SDK','APP_TO_APP','LAN_ECR','WIFI_ECR','USB','SERIAL','CLOUD_API','MANUAL'];

export default function PosManagementPage() {
  const { currentUserProfile, isAdmin, isSuperAdmin, isExecutive } = useData();
  const { toast } = useToast();
  const [devices,setDevices] = React.useState<Device[]>([]);
  const [orders,setOrders] = React.useState<Order[]>([]);
  const [providers,setProviders] = React.useState<Provider[]>([]);
  const [loading,setLoading] = React.useState(false);
  const [saving,setSaving] = React.useState(false);
  const [branchId,setBranchId] = React.useState(String(currentUserProfile?.branchId || currentUserProfile?.branchCode || ''));
  const [displayName,setDisplayName] = React.useState('');
  const [providerId,setProviderId] = React.useState('hdfc');
  const [model,setModel] = React.useState('');
  const [connectionType,setConnectionType] = React.useState('ANDROID_SDK');
  const [merchantId,setMerchantId] = React.useState('');
  const [terminalId,setTerminalId] = React.useState('');
  const [desktopBridge,setDesktopBridge] = React.useState<{available:boolean;appVersion:string;platform:string;capabilities:string[]}|null>(null);

  const token = React.useCallback(async () => {
    const user = getAuth().currentUser;
    if (!user) throw new Error('Please sign in again.');
    return user.getIdToken();
  },[]);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const auth = await token();
      const query = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
      const headers = {Authorization:`Bearer ${auth}`};
      const [d,o] = await Promise.all([
        fetch(`/api/pos/devices${query}`,{headers,cache:'no-store'}),
        fetch(`/api/pos/orders${query}`,{headers,cache:'no-store'}),
      ]);
      const dj = await d.json(); const oj = await o.json();
      if (!d.ok || !dj.success) throw new Error(dj.error || 'Could not load devices.');
      if (!o.ok || !oj.success) throw new Error(oj.error || 'Could not load transactions.');
      setDevices(dj.devices || []); setProviders(dj.providers || []); setOrders(oj.orders || []);
    } catch(e) { toast({variant:'destructive',title:'POS data unavailable',description:e instanceof Error?e.message:'Unable to load POS data.'}); }
    finally { setLoading(false); }
  },[branchId,token,toast]);

  React.useEffect(()=>{ setBranchId(String(currentUserProfile?.branchId || currentUserProfile?.branchCode || '')); },[currentUserProfile?.branchId,currentUserProfile?.branchCode]);
  React.useEffect(()=>{ if(currentUserProfile) void load(); },[currentUserProfile,load]);
  React.useEffect(()=>{ let active=true; if(typeof window!=='undefined' && window.sgpcPosBridge){ window.sgpcPosBridge.getStatus().then(status=>{if(active)setDesktopBridge(status);}).catch(()=>{if(active)setDesktopBridge(null);}); } return ()=>{active=false;}; },[]);

  async function changeDeviceStatus(device:Device,enabled:boolean) {
    try {
      const auth=await token();
      const response=await fetch('/api/pos/devices',{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:`Bearer ${auth}`},body:JSON.stringify({deviceId:device.id,enabled})});
      const data=await response.json();
      if(!response.ok || !data.success) throw new Error(data.error || 'Device status update failed.');
      toast({title:enabled?'POS terminal enabled':'POS terminal disabled',description:data.message});
      await load();
    } catch(e) { toast({variant:'destructive',title:'Device status unchanged',description:e instanceof Error?e.message:'Unable to update device.'}); }
  }

  async function registerDevice(e:React.FormEvent) {
    e.preventDefault(); setSaving(true);
    try {
      const auth = await token();
      const response = await fetch('/api/pos/devices',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${auth}`},body:JSON.stringify({branchId,displayName,providerId,model,connectionType,merchantId,terminalId})});
      const data = await response.json();
      if(!response.ok || !data.success) throw new Error(data.error || 'Device registration failed.');
      toast({title:'POS device registered',description:'Device is safely disabled until its official provider adapter is certified.'});
      setDisplayName(''); setModel(''); setMerchantId(''); setTerminalId('');
      await load();
    } catch(e) { toast({variant:'destructive',title:'Registration failed',description:e instanceof Error?e.message:'Unable to register device.'}); }
    finally { setSaving(false); }
  }

  const central = Boolean(isAdmin || isSuperAdmin || isExecutive);
  const money = (paise:number) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format((Number(paise)||0)/100);

  return <div className="mx-auto max-w-7xl space-y-6 pb-12">
    <div className="rounded-3xl border bg-gradient-to-r from-slate-950 to-slate-800 p-6 text-white">
      <div className="flex items-center gap-3"><CreditCard className="h-7 w-7 text-cyan-300"/><div><h1 className="text-2xl font-black">Universal POS Connect</h1><p className="text-sm text-slate-300">Branch terminal registry, payment intents and transaction monitoring</p></div></div>
      <div className="mt-4 flex flex-wrap gap-2"><Badge variant="secondary">Provider-neutral engine</Badge><Badge variant="outline" className="border-amber-400 text-amber-300">Live charging disabled pending certification</Badge></div>
    </div>

    <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">Electron bridge</p><p className="text-xs text-muted-foreground">{desktopBridge ? `Host connected · ${desktopBridge.platform} · v${desktopBridge.appVersion}` : 'Web mode or desktop bridge not available'}</p></div><Badge variant={desktopBridge?'default':'secondary'}>{desktopBridge?'Bridge loaded':'Not connected'}</Badge></CardContent></Card>

    <div className="grid gap-4 md:grid-cols-3">
      <Card><CardHeader className="pb-2"><CardDescription>Registered terminals</CardDescription><CardTitle className="text-3xl">{devices.length}</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">All new registrations start disabled.</CardContent></Card>
      <Card><CardHeader className="pb-2"><CardDescription>Enabled terminals</CardDescription><CardTitle className="text-3xl">{devices.filter(d=>d.enabled).length}</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">Requires a certified provider adapter.</CardContent></Card>
      <Card><CardHeader className="pb-2"><CardDescription>Payment intents</CardDescription><CardTitle className="text-3xl">{orders.length}</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">No receipt is posted until independent verification.</CardContent></Card>
    </div>

    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><MonitorSmartphone className="h-5 w-5"/> Register POS terminal</CardTitle><CardDescription>Register HDFC, bank, Android Smart POS, LAN ECR or another supported terminal. Credentials and cardholder data must never be entered here.</CardDescription></CardHeader>
      <CardContent>
        <form onSubmit={registerDevice} className="grid gap-4 md:grid-cols-2">
          {central && <div className="space-y-2"><Label>Branch ID</Label><Input value={branchId} onChange={e=>setBranchId(e.target.value)} placeholder="Exact branch ID" required/></div>}
          <div className="space-y-2"><Label>Device display name</Label><Input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="e.g. Main Fee Counter POS" required maxLength={80}/></div>
          <div className="space-y-2"><Label>Provider ID</Label><Input value={providerId} onChange={e=>setProviderId(e.target.value)} placeholder="hdfc / pine-labs / bank-name" required/></div>
          <div className="space-y-2"><Label>Terminal model</Label><Input value={model} onChange={e=>setModel(e.target.value)} placeholder="Exact model from terminal label"/></div>
          <div className="space-y-2"><Label>Connection type</Label><Select value={connectionType} onValueChange={setConnectionType}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{CONNECTIONS.map(v=><SelectItem key={v} value={v}>{v.replaceAll('_',' ')}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-2"><Label>Merchant ID (MID) – optional</Label><Input value={merchantId} onChange={e=>setMerchantId(e.target.value)} autoComplete="off"/></div>
          <div className="space-y-2"><Label>Terminal ID (TID) – optional</Label><Input value={terminalId} onChange={e=>setTerminalId(e.target.value)} autoComplete="off"/></div>
          <div className="md:col-span-2 flex flex-wrap gap-2"><Button type="submit" disabled={saving || !branchId || !displayName.trim()}><Plus className="mr-2 h-4 w-4"/>{saving?'Registering…':'Register disabled terminal'}</Button><Button type="button" variant="outline" onClick={()=>void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4"/>Refresh</Button></div>
        </form>
      </CardContent>
    </Card>

    <Card><CardHeader><CardTitle>Registered terminals</CardTitle><CardDescription>A terminal can be enabled only when its provider adapter is registered and supports the selected connection type. Currently registered adapters: {providers.length}.</CardDescription></CardHeader><CardContent className="space-y-3">
      {devices.length===0?<p className="text-sm text-muted-foreground">No terminals registered for this branch yet.</p>:devices.map(d=><div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"><div><p className="font-semibold">{d.displayName}</p><p className="text-xs text-muted-foreground">{d.providerId} · {d.model || 'Model not specified'} · {d.connectionType.replaceAll('_',' ')}</p><p className="text-xs text-muted-foreground">MID {d.merchantId || '—'} · TID {d.terminalId || '—'}</p></div><div className="flex items-center gap-2"><Badge variant={d.enabled?'default':'secondary'}>{d.enabled?'Enabled':'Disabled'}</Badge><Button size="sm" variant="outline" disabled={!d.enabled && !providers.some(p=>p.id===d.providerId && p.capabilities.includes('INITIATE') && p.supportedConnections.includes(d.connectionType))} onClick={()=>void changeDeviceStatus(d,!d.enabled)}>{d.enabled?'Disable':'Enable'}</Button></div></div>)}
    </CardContent></Card>

    <Card><CardHeader><CardTitle className="flex items-center gap-2"><Clock3 className="h-5 w-5"/> Recent POS payment intents</CardTitle><CardDescription>Only server-validated outstanding fee amounts can be placed in an intent. A timeout must be reconciled before retrying a charge.</CardDescription></CardHeader><CardContent className="space-y-3">
      {orders.length===0?<p className="text-sm text-muted-foreground">No POS payment intents yet.</p>:orders.map(o=><div key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"><div><p className="font-semibold">{money(o.amountPaise)}</p><p className="text-xs text-muted-foreground">Student {o.studentId} · {o.providerId} · {o.createdAt?new Date(o.createdAt).toLocaleString('en-IN'):'—'}</p><p className="text-xs text-muted-foreground">Ref {o.transactionId || o.id}</p></div><Badge variant={o.status==='SUCCESS'?'default':'secondary'}>{o.status}</Badge></div>)}
    </CardContent></Card>

    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950/20 dark:text-amber-100"><div className="flex gap-2 font-bold"><ShieldCheck className="h-5 w-5 shrink-0"/> Production safety</div><p className="mt-1">Terminal registration does not authorize payments. No terminal is activated and no card charge is sent until the exact bank SDK/ECR interface, authenticated bridge, callback verification and settlement reconciliation are tested.</p></div>
  </div>;
}
