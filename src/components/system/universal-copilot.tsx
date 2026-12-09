'use client';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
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
  async function submit(){
    setBusy(true);setReply('');
    try {
      const token=await currentUser?.getIdToken();
      const workspace=getActiveDocumentWorkspaceState();
      const res=await fetch('/api/desktop-copilot',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({query:question,context:{screen,year:selectedFinancialYear,branchId:selectedUserIdForAdmin || undefined,report:workspace.open?workspace.reportId:undefined}})});
      const data=await res.json();
      setReply(data.answer ? data.answer+'\n\n'+(data.provider==='deterministic'?'Local guidance · '+data.fallbackReason:data.model) : data.error || 'Copilot unavailable.');
    }catch{setReply('Connect to Ledger to ask Copilot.');}finally{setBusy(false);}
  }
  return <Dialog><DialogTrigger asChild><Button className="fixed bottom-4 right-4 z-40 print:hidden">Ask Copilot</Button></DialogTrigger>
    <DialogContent><DialogTitle>SGPC Copilot 2.0</DialogTitle><p className="text-sm text-muted-foreground">{screen} · {selectedFinancialYear}</p>
      <form className="grid gap-3" onSubmit={e=>{e.preventDefault();void submit();}}>
        <textarea required maxLength={1000} className="rounded border p-3" aria-label="Question about this workspace" placeholder="What would you like to check?" value={question} onChange={e=>ask(e.target.value)}/>
        <Button disabled={busy || !question.trim()}>{busy?'Checking…':'Ask about this workspace'}</Button>
      </form><div role="status" className="max-h-72 overflow-auto whitespace-pre-wrap text-sm">{reply}</div>
    </DialogContent></Dialog>;
}