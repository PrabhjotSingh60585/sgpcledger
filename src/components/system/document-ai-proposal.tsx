'use client';
import {useState} from 'react';
import {useUser} from '@/firebase/auth/use-user';
import {Dialog,DialogContent,DialogTitle,DialogTrigger} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
export function DocumentAiProposal({kind,current,target,apply}:{kind:'formula'|'layout';current:string;target:string;apply:(v:string)=>boolean}){
  const {user}=useUser();
  const [open,setOpen]=useState(false),[instruction,setInstruction]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [proposal,setProposal]=useState<{value:string;explanation:string}>();
  async function suggest(){
    setBusy(true);setError('');setProposal(undefined);
    try{
      const res=await fetch('/api/documents/ai',{method:'POST',headers:{Authorization:'Bearer '+await user?.getIdToken(),'Content-Type':'application/json'},body:JSON.stringify({kind,current,instruction})});
      const data=await res.json();if(!res.ok) throw new Error(data.error);setProposal(data);
    }catch(e){setError(e instanceof Error?e.message:'Proposal unavailable.');}finally{setBusy(false);}
  }
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><button className="rounded border px-2 py-1 text-xs">{kind==='formula'?'Formula AI':'Layout AI'}</button></DialogTrigger>
    <DialogContent><DialogTitle>{kind==='formula'?'Review formula':'Review orientation'} · {target}</DialogTitle>
      <label>Current value<pre className="overflow-auto rounded bg-muted p-2">{current||'(empty)'}</pre></label>
      <textarea maxLength={1000} aria-label="Requested change" placeholder={kind==='formula'?'Describe the formula using cell references':'Describe the page orientation you need'} className="rounded border p-2" value={instruction} onChange={e=>{setInstruction(e.target.value);setProposal(undefined);}} disabled={busy}/>
      <Button disabled={busy||!instruction.trim()} onClick={suggest}>{busy?'Requesting proposal…':'Suggest change'}</Button>
      {proposal && <><p>{proposal.explanation}</p><pre className="overflow-auto rounded border p-2">{proposal.value}</pre><Button onClick={()=>{if(apply(proposal.value))setOpen(false);else setError('The editor rejected this proposal. Check the cell and its validation rules.');}}>Apply proposed change</Button></>}
      <p role="status">{error}</p>
    </DialogContent></Dialog>;
}