'use client';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { getActiveDocumentWorkspaceState } from '@/lib/desktop-document-workspace';
import { Dialog,DialogContent,DialogTitle,DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
export function UniversalCopilot() {
  const screen=usePathname();
  const {currentUser,selectedUserIdForAdmin}=useData();
  const {selectedFinancialYear}=useFinancialYear();
  const [question,ask]=useState(''),[reply,setReply]=useState(''),[busy,setBusy]=useState(false);
  const [links,setLinks]=useState<{label:string;route:string}[]>([]);
  const [sources,setSources]=useState<string[]>([]);
  async function submit(){
    setBusy(true);setReply('');setLinks([]);setSources([]);
    try {
      const token=await currentUser?.getIdToken();
      const workspace=getActiveDocumentWorkspaceState();
      const res=await fetch('/api/desktop-copilot',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({query:question,context:{screen,year:selectedFinancialYear,branchId:selectedUserIdForAdmin || undefined,report:workspace.open?workspace.reportId:undefined}})});
      const data=await res.json();
      if (res.ok) {
        setLinks((Array.isArray(data.links) ? data.links : []).filter((l:{route?:string})=>l?.route?.startsWith('/dashboard/')));
        setSources(Array.isArray(data.sourceIds) ? data.sourceIds.filter((id:unknown)=>typeof id==='string') : []);
      }
      const attribution = data.provider==='deterministic' ? (data.fallbackReason || 'ERP report engine') : data.model;
      setReply(data.answer ? [data.answer,attribution].filter(Boolean).join('\n\n') : data.error || 'Copilot unavailable.');
    }catch{setReply('Connect to Ledger to ask Copilot.');}finally{setBusy(false);}
  }
  return <Dialog><DialogTrigger asChild><Button className="fixed bottom-4 right-4 z-40 print:hidden">Ask Copilot</Button></DialogTrigger>
    <DialogContent><DialogTitle>SGPC Ledger Copilot 2.0</DialogTitle><p className="text-sm text-muted-foreground">{screen} · {selectedFinancialYear}</p>
      <form className="grid gap-3" onSubmit={e=>{e.preventDefault();void submit();}}>
        <textarea required maxLength={1000} className="rounded border p-3" aria-label="Question about this workspace" placeholder="What would you like to check?" value={question} onChange={e=>ask(e.target.value)}/>
        <Button disabled={busy || !question.trim()}>{busy?'Checking…':'Ask about this workspace'}</Button>
      </form><div role="status" className="max-h-72 overflow-auto whitespace-pre-wrap text-sm">{reply}</div>
      {sources.length>0 && <details className="text-xs text-muted-foreground"><summary>Sources</summary><ul>{sources.map(id=><li key={id}>{id}</li>)}</ul></details>}
      {links.length>0 && <nav aria-label="Related ERP modules" className="flex flex-wrap gap-3">{links.map(l=><Link key={l.route} className="text-sm underline" href={l.route}>{l.label}</Link>)}</nav>}
    </DialogContent></Dialog>;
}
