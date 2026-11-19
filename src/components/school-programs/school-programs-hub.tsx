'use client';
import * as React from 'react';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';

const modules = [
 ['laboratory','Laboratory Management','Experiments, equipment and practical schedules'],
 ['sports','Sports & Physical Education','Teams, fitness and competitions'],
 ['career','Career Guidance','Career sessions and stream selection'],
 ['alumni','Alumni Management','Alumni directory and reunions'],
 ['clubs','School Clubs','Memberships and club activities'],
 ['events','School Events','Annual functions and event planning'],
 ['lost_found','Lost & Found','Claims and item handover'],
 ['canteen','School Canteen','Menus, meal service and food safety'],
 ['scholarships','Student Scholarships','Eligibility and awards'],
 ['discipline','Student Discipline','Restricted behaviour and intervention cases'],
 ['volunteering','Community Service','Seva and volunteer activities']
] as const;
type Module = typeof modules[number][0];
type RecordItem = {id:string;title:string;description:string;category:string;owner:string;date:string;status:string;branchId:string};
export function SchoolProgramsHub() {
 const {currentUser,currentBranchId,currentUserProfile,currentUserRole}=useData();
 const {toast}=useToast();
 const [module,setModule]=React.useState<Module>('laboratory');
 const [branchId,setBranchId]=React.useState(String(currentBranchId||currentUserProfile?.branchId||''));
 const [records,setRecords]=React.useState<RecordItem[]>([]);
 const [loading,setLoading]=React.useState(false);
 const [saving,setSaving]=React.useState(false);
 const [title,setTitle]=React.useState(''),[description,setDescription]=React.useState(''),[category,setCategory]=React.useState(''),[owner,setOwner]=React.useState(''),[date,setDate]=React.useState(''),[reason,setReason]=React.useState('');
 const central=['admin','auditor','executive','secretary_education','assistant_director','head_office','superadmin','super-admin','developer'].includes(String(currentUserRole||'').toLowerCase());
 const token=React.useCallback(async()=>{if(!currentUser)throw new Error('Sign in required');return currentUser.getIdToken();},[currentUser]);
 const load=React.useCallback(async()=>{
  if(!branchId.trim()){setRecords([]);return;}
  setLoading(true);
  try{const t=await token();const params=new URLSearchParams({module,branchId});const r=await fetch('/api/school-programs?'+params,{headers:{Authorization:'Bearer '+t},cache:'no-store'});const j=await r.json();if(!r.ok)throw new Error(j.error);setRecords(j.records||[]);}
  catch(e:any){setRecords([]);toast({title:'Unable to load',description:e.message,variant:'destructive'});}finally{setLoading(false);}
 },[module,branchId,token,toast]);
 React.useEffect(()=>{load();},[load]);
 async function create(e:React.FormEvent){e.preventDefault();setSaving(true);try{
  const t=await token();const r=await fetch('/api/school-programs',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({module,branchId,title,description,category,owner,date})});const j=await r.json();if(!r.ok)throw new Error(j.error);setTitle('');setDescription('');setCategory('');setOwner('');setDate('');toast({title:'Record created'});await load();
 }catch(e:any){toast({title:'Save failed',description:e.message,variant:'destructive'});}finally{setSaving(false);}}
 async function update(item:RecordItem,status:string){try{
  const t=await token();const r=await fetch('/api/school-programs',{method:'PATCH',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({module,id:item.id,status,reason})});const j=await r.json();if(!r.ok)throw new Error(j.error);setReason('');await load();
 }catch(e:any){toast({title:'Update failed',description:e.message,variant:'destructive'});}}
 const selected=modules.find(x=>x[0]===module)!;
 return <div className="mx-auto max-w-[1800px] space-y-5 p-4 md:p-8">
  <div><h1 className="text-3xl font-bold">School Programs & Services</h1><p className="text-muted-foreground">Eleven new branch-scoped school registers. Hostel excluded.</p></div>
  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{modules.map(m=><button key={m[0]} onClick={()=>setModule(m[0])} className={'rounded-xl border p-4 text-left '+(module===m[0]?'border-primary bg-primary/10':'hover:bg-muted')}><div className="font-semibold">{m[1]}</div><div className="mt-1 text-xs text-muted-foreground">{m[2]}</div></button>)}</div>
  <Card><CardHeader><CardTitle>{selected[1]}</CardTitle></CardHeader><CardContent className="space-y-4">
   {central&&<label className="block text-sm">Branch ID<Input value={branchId} onChange={e=>setBranchId(e.target.value)} placeholder="Select branch ID"/></label>}
   <form onSubmit={create} className="grid gap-3 md:grid-cols-2">
    <Input required minLength={3} maxLength={160} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Record title"/>
    <Input value={category} onChange={e=>setCategory(e.target.value)} placeholder="Category / activity type"/>
    <Input value={owner} onChange={e=>setOwner(e.target.value)} placeholder="Coordinator / responsible person"/>
    <Input type="date" value={date} onChange={e=>setDate(e.target.value)}/>
    <div className="md:col-span-2"><Textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="Details and notes" maxLength={2000}/></div>
    <Button disabled={saving||!branchId} type="submit">{saving?'Saving…':'Create record'}</Button>
   </form>
   <div className="border-t pt-4"><Input value={reason} onChange={e=>setReason(e.target.value)} placeholder="Reason for changing a record status (minimum 8 characters)"/></div>
   {loading?<p>Loading records…</p>:records.length===0?<p className="text-muted-foreground">No records for this branch and module.</p>:<div className="space-y-2">{records.map(item=><div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"><div><div className="font-semibold">{item.title}</div><p className="text-sm text-muted-foreground">{item.category} · {item.status} {item.date&&'· '+item.date}</p><p className="text-sm">{item.description}</p></div>{!['completed','cancelled'].includes(item.status)&&<div className="flex gap-2"><Button variant="outline" size="sm" disabled={reason.trim().length<8} onClick={()=>update(item,'in_progress')}>In progress</Button><Button size="sm" disabled={reason.trim().length<8} onClick={()=>update(item,'completed')}>Complete</Button></div>}</div>)}</div>}
  </CardContent></Card>
 </div>;
}
