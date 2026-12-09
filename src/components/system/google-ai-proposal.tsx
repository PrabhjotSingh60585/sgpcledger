'use client';
import {useState} from 'react';
import {useUser} from '@/firebase/auth/use-user';
import {Dialog,DialogTrigger,DialogContent,DialogTitle} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
export function GoogleAiProposal({branchId}:{branchId:string}) {
  const {user}=useUser();
  const [link,setLink]=useState(''),[selection,select]=useState(''),[instruction,ask]=useState('');
  const [proposal,setProposal]=useState<{original:string;value:string;revision:string}>(),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  async function run(apply:boolean){
    const m=/^https:\/\/docs\.google\.com\/(document|spreadsheets)\/d\/([\w-]+)(?:\/|$)/.exec(link.trim());
    if(!m){setNotice('Paste the link to an existing Google Doc or Sheet.');return;}
    setBusy(true);setNotice('');
    try{const res=await fetch('/api/documents/google-ai',{method:'POST',headers:{Authorization:'Bearer '+await user?.getIdToken(),'Content-Type':'application/json'},body:JSON.stringify({action:apply?'apply':'suggest',kind:m[1],id:m[2],branchId,selection,instruction,...(apply?proposal:{})})});
      const data=await res.json();if(!res.ok)throw new Error(data.error);
      if(apply){setProposal(undefined);setNotice('Saved to the original Google file.');}else setProposal(data);
    }catch(e){setNotice(e instanceof Error?e.message:'Request failed.');setProposal(undefined);}finally{setBusy(false);}
  }
  return <Dialog><DialogTrigger asChild><Button variant="outline" className="h-8 text-slate-900">Google file AI</Button></DialogTrigger><DialogContent><DialogTitle>Review a Google file edit</DialogTitle>
    <fieldset className="grid gap-3" disabled={busy} onChange={()=>{setProposal(undefined);setNotice('');}}>
      <label>Existing Google file URL<Input value={link} onChange={e=>setLink(e.target.value)}/></label>
      <label>{link.includes('/spreadsheets/')?'Formula cell (worksheet!address)':'Exact text from the document'}<Input value={selection} maxLength={4000} onChange={e=>select(e.target.value)}/></label>
      <label>Requested change<Input value={instruction} maxLength={1000} onChange={e=>ask(e.target.value)}/></label></fieldset>
    <Button disabled={busy||!selection||!instruction} onClick={()=>run(false)}>Suggest change</Button>
    {proposal && <><div className="max-h-56 overflow-auto text-sm"><strong>Original</strong><p>{proposal.original}</p><strong>Proposed</strong><p>{proposal.value}</p></div><Button disabled={busy} onClick={()=>run(true)}>Apply to original</Button></>}
    <p role="status">{busy?'Contacting service…':notice}</p></DialogContent></Dialog>;
}