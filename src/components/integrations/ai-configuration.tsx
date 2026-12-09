'use client';
import { useCallback, useEffect, useState } from 'react';
import { useUser } from '@/firebase/auth/use-user';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
const labels = {nvidia_nim:'NVIDIA NIM',openai:'OpenAI',groq:'GroqCloud',mistral:'Mistral AI',gemini:'Google Gemini'};
type Provider=keyof typeof labels;
const ids=Object.keys(labels) as Provider[];
type Settings={privacy:Partial<Record<Provider,string[]>>;primary:Provider;backup:Provider|null;models:Record<Provider,string>;rates:Partial<Record<Provider,number>>;daily:number;monthly:number;nimEndpoint:string;disabled:string[]};
type Entry={at:string;module:string;provider?:string;status:string;tokens?:number;estimatedUsd?:number};
type Health={status:string;at:string;latencyMs:number|null};
export function AiConfiguration() {
  const {user}=useUser();
  const [config,setConfig]=useState<Settings>(),[selected,select]=useState<Provider>('nvidia_nim'),[key,setKey]=useState('');
  const [modelIds,setModelIds]=useState<string[]>([]);
  const [enabled,setEnabled]=useState<Record<string,boolean>>({}),[logs,setLogs]=useState<Entry[]>([]);
  const [notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const [health,setHealth]=useState<Partial<Record<Provider,Health>>>({});
  const call=useCallback(async(body?:unknown)=>{
    const token=await user?.getIdToken();
    const res=await fetch('/api/settings/ai',{method:body?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    const data=await res.json();
    if(!res.ok) throw new Error(data.error || data.message || 'Configuration unavailable.');
    return data;
  },[user]);
  const refresh=useCallback(async()=>{const data=await call();setConfig(data.settings);setEnabled(data.configured);setLogs(data.activity);setHealth(data.health||{});},[call]);
  useEffect(()=>{if(user) void refresh().catch(e=>setNotice(e.message));},[user,refresh]);
  function patch(p:Partial<Settings>){setConfig(c=>c && {...c,...p});}
  async function run(test:boolean) {
    setBusy(true);
    try { const result=await call(test?{action:'test',provider:selected}:{action:'save',settings:config,...(key?{key:{provider:selected,value:key}}:{})});
      setNotice(result.message); if(!test)setKey(''); await refresh().catch(()=>{});
    } catch(e){setNotice(e instanceof Error?e.message:'Request failed.');} finally{setBusy(false);}
  }
  const options=ids.map(id=><option key={id} value={id}>{labels[id]}</option>);
  return <section id="ai-configuration" className="space-y-4 rounded-xl border bg-card p-6">
    <h2 className="text-lg font-semibold">Integrations · AI Configuration</h2>
    {config && <fieldset disabled={busy} className="grid gap-4 text-sm sm:grid-cols-2">
      <label>Primary provider<select className="block w-full border p-2" value={config.primary} onChange={e=>patch({primary:e.target.value as Provider})}>{options}</select></label>
      <label>Approved backup<select className="block w-full border p-2" value={config.backup||''} onChange={e=>patch({backup:(e.target.value||null) as Provider|null})}><option value="">Rules only</option>{options}</select></label>
      <label>Configure provider<select className="block w-full border p-2" value={selected} onChange={e=>{select(e.target.value as Provider);setModelIds([]);setKey('');setNotice('');}}>{options}</select></label>
      <label>Model ID<Input list="ai-models" value={config.models[selected]||''} onChange={e=>patch({models:{...config.models,[selected]:e.target.value}})}/></label>
      <datalist id="ai-models">{modelIds.map(m=><option key={m} value={m}/>)}</datalist>
      <Button variant="outline" onClick={async()=>{setBusy(true);try{const d=await call({action:'models',provider:selected});setModelIds(d.models);setNotice(d.models.length+' available models. Select a Model ID.');}catch(e){setNotice(e instanceof Error?e.message:'Discovery failed.');}finally{setBusy(false);}}}>Load available models</Button>
      <label>API key {enabled[selected]?'(configured)':'(missing)'}<Input type="password" autoComplete="new-password" placeholder="Enter a replacement key" value={key} onChange={e=>setKey(e.target.value)}/></label>
      {selected==='nvidia_nim' && <label>NIM endpoint<Input value={config.nimEndpoint} onChange={e=>patch({nimEndpoint:e.target.value})}/></label>}
      <label>Estimated USD per million tokens<Input type="number" step="any" min="0" value={config.rates[selected]??''} onChange={e=>patch({rates:{...config.rates,[selected]:e.target.value===''?undefined:Number(e.target.value)}})}/></label>
      {(['daily','monthly'] as const).map(k=><label key={k} className="capitalize">{k} request limit (UTC)<Input type="number" min="0" value={config[k]} onChange={e=>patch({[k]:Number(e.target.value)})}/></label>)}
      <div className="sm:col-span-2">Allow external processing for <div className="flex flex-wrap gap-4">{['copilot','ocr','examinations','documents'].map(m=><label key={m}><input type="checkbox" checked={!config.disabled.includes(m)} onChange={e=>patch({disabled:e.target.checked?config.disabled.filter(x=>x!==m):[...config.disabled,m]})}/> {m}</label>)}</div></div>
      <div className="sm:col-span-2">Data allowed for {labels[selected]}<div className="flex flex-wrap gap-4">{['copilot','ocr','examinations','documents'].map(m=>{
        const allowed=config.privacy[selected]??['copilot','ocr','examinations','documents'];
        return <label key={m}><input type="checkbox" checked={allowed.includes(m)} onChange={e=>patch({privacy:{...config.privacy,[selected]:e.target.checked?[...allowed,m]:allowed.filter(x=>x!==m)}})}/> {m}</label>;
      })}</div></div>
      <div className="sm:col-span-2 space-y-1 rounded-lg border p-3 text-xs">
        <p className="font-semibold">Credential and live connection state</p>
        {ids.map(id=><p key={id}>{labels[id]}: {enabled[id]?'credential saved':'no credential'} · {health[id]?`live test ${health[id]!.status} at ${health[id]!.at}${health[id]!.latencyMs==null?'':` · ${health[id]!.latencyMs} ms`}`:'live test not run'}</p>)}
        <p className="text-muted-foreground">A saved credential is not proof of a working connection. Run the test to record a live result.</p>
      </div>
      <Button onClick={()=>run(false)}>Save configuration</Button><Button variant="outline" onClick={()=>run(true)}>Test saved connection</Button>
    </fieldset>}
    <p role="status">{notice}</p>
    {logs.length>0 && <details><summary>Recent AI activity</summary><ul className="space-y-1 text-xs">{logs.map((l,i)=><li key={i}>{l.at} · {l.module} · {l.provider} · {l.status} · {l.tokens??'—'} tokens · {l.estimatedUsd==null?'cost unavailable':'$'+l.estimatedUsd.toFixed(6)}</li>)}</ul></details>}
  </section>;
}
