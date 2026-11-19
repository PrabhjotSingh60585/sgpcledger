'use client';
import * as React from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { FileDown, FileSpreadsheet, Search, GraduationCap, ExternalLink, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { DEFAULT_ACADEMIC_SUBJECTS } from '@/lib/academic-subjects';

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
type RecordItem = {id:string;title:string;description:string;category:string;owner:string;date:string;status:string;branchId:string;details?:Record<string,string>};
const fields: Record<Module, {key:string;label:string}[]> = {
 laboratory:[{key:'labRoom',label:'Lab room'},{key:'equipmentId',label:'Equipment ID'},{key:'experiment',label:'Experiment'},{key:'className',label:'Class'},{key:'safetyCheck',label:'Safety check'}],
 sports:[{key:'sport',label:'Sport'},{key:'team',label:'Team'},{key:'competition',label:'Competition'},{key:'venue',label:'Venue'},{key:'result',label:'Result'}],
 career:[{key:'studentId',label:'Student ID'},{key:'stream',label:'Stream'},{key:'careerPath',label:'Career path'},{key:'sessionType',label:'Session type'},{key:'followUp',label:'Follow-up'}],
 alumni:[{key:'graduationYear',label:'Graduation year'},{key:'contactConsent',label:'Contact consent'},{key:'profession',label:'Profession'},{key:'city',label:'City'},{key:'event',label:'Alumni event'}],
 clubs:[{key:'clubName',label:'Club'},{key:'memberId',label:'Member ID'},{key:'activity',label:'Activity'},{key:'coordinator',label:'Coordinator'},{key:'meetingDate',label:'Meeting date'}],
 events:[{key:'venue',label:'Venue'},{key:'participants',label:'Participants'},{key:'eventType',label:'Event type'},{key:'rehearsalDate',label:'Rehearsal date'},{key:'approvalRef',label:'Approval reference'}],
 lost_found:[{key:'itemType',label:'Item type'},{key:'foundAt',label:'Found at'},{key:'claimant',label:'Claimant'},{key:'verification',label:'Verification'},{key:'handoverDate',label:'Handover date'}],
 canteen:[{key:'menu',label:'Menu'},{key:'mealDate',label:'Meal date'},{key:'foodSafety',label:'Food safety'},{key:'quantity',label:'Quantity'},{key:'supplier',label:'Supplier'}],
 scholarships:[{key:'studentId',label:'Student ID'},{key:'scheme',label:'Scheme'},{key:'eligibility',label:'Eligibility'},{key:'awardAmount',label:'Award amount'},{key:'decision',label:'Decision'}],
 discipline:[{key:'studentId',label:'Student ID'},{key:'incidentDate',label:'Incident date'},{key:'intervention',label:'Intervention'},{key:'guardianNotified',label:'Guardian notified'},{key:'reviewDate',label:'Review date'}],
 volunteering:[{key:'activity',label:'Activity'},{key:'participant',label:'Participant'},{key:'hours',label:'Hours'},{key:'location',label:'Location'},{key:'certificateRef',label:'Certificate reference'}]
};
export function SchoolProgramsHub() {
 const {currentUser,currentBranchId,currentUserProfile,currentUserRole,classFees,employees,students}=useData();
 const classes=React.useMemo(()=>[...new Set((classFees||[]).map(c=>String(c.className||c.name||'').trim()).filter(Boolean))].sort(),[classFees]);
 const teachers=React.useMemo(()=>(employees||[]).filter(e=>e.isTeacher===true||/teacher|lecturer|professor|instructor/i.test(String(e.designation||''))||String(e.employeeCategory||e.facultyType||'').toLowerCase()==='teaching').map(e=>({id:String(e.id),name:String(e.name||e.id)})).sort((a,b)=>a.name.localeCompare(b.name)),[employees]);
 const subjects=React.useMemo(()=>[...new Set(DEFAULT_ACADEMIC_SUBJECTS.map(s=>s.name))].sort(),[]);
 const {toast}=useToast();
 const searchParams=useSearchParams();
 const pathname=usePathname();
 const routeGroup=pathname?.match(/^\/dashboard\/school-programs\/([a-z-]+)$/)?.[1];
 const groups: Record<string, {title:string; tabs:Module[]}> = {
  'academic-enrichment':{title:'Academic Enrichment & Student Services',tabs:['laboratory','sports','career','clubs','scholarships','discipline','lost_found']},
  'student-services':{title:'Academic Enrichment & Student Services',tabs:['laboratory','sports','career','clubs','scholarships','discipline','lost_found']},
  'campus-events':{title:'Campus, Events & Alumni',tabs:['events','canteen','volunteering','alumni']},
  'alumni-relations':{title:'Campus, Events & Alumni',tabs:['events','canteen','volunteering','alumni']}
 };
 const group=routeGroup?groups[routeGroup]:undefined;
 const standalone=Boolean(group);
 const [activeTab,setActiveTab]=React.useState('overview');
 const [module,setModule]=React.useState<Module>('laboratory');
 React.useEffect(()=>{const requested=searchParams.get('module');const fallback=routeGroup==='student-services'?'scholarships':routeGroup==='alumni-relations'?'alumni':group?.tabs[0];const target=requested&&group?.tabs.includes(requested as Module)?requested:fallback;if(target&&modules.some(m=>m[0]===target))setModule(target as Module);},[searchParams,routeGroup]);
 const [branchId,setBranchId]=React.useState(String(currentBranchId||currentUserProfile?.branchId||''));
 const [records,setRecords]=React.useState<RecordItem[]>([]);
 const [loading,setLoading]=React.useState(false);
 const [saving,setSaving]=React.useState(false);
 const canApprove=['principal','branch_head','branch_admin','admin','executive','secretary_education','assistant_director','superadmin','developer'].includes(String(currentUserRole||'').toLowerCase());
 const [details,setDetails]=React.useState<Record<string,string>>({});
 const [query,setQuery]=React.useState('');
 const [ownerFilter,setOwnerFilter]=React.useState('');
 const [categoryFilter,setCategoryFilter]=React.useState('');
 const [sortOrder,setSortOrder]=React.useState<'newest'|'oldest'|'title'>('newest');
 const [statusFilter,setStatusFilter]=React.useState('all');
 const [fromDate,setFromDate]=React.useState('');
 const [toDate,setToDate]=React.useState('');
 const filtered=React.useMemo(()=>records.filter(item=>(statusFilter==='all'||item.status===statusFilter)&&(!ownerFilter||item.owner.toLowerCase().includes(ownerFilter.toLowerCase()))&&(!categoryFilter||item.category.toLowerCase().includes(categoryFilter.toLowerCase()))&&(!fromDate||item.date>=fromDate)&&(!toDate||item.date<=toDate)&&(!query||[item.title,item.description,item.category,item.owner,...Object.values(item.details||{})].join(' ').toLowerCase().includes(query.toLowerCase()))).sort((a,b)=>sortOrder==='title'?a.title.localeCompare(b.title):sortOrder==='oldest'?a.date.localeCompare(b.date):b.date.localeCompare(a.date)),[records,statusFilter,ownerFilter,categoryFilter,fromDate,toDate,query,sortOrder]);
 const exportRows=()=>filtered.map(item=>({Title:item.title,Category:item.category,Coordinator:item.owner,Date:item.date,Status:item.status,Description:item.description,...Object.fromEntries(Object.entries(item.details||{}).map(([k,v])=>[fields[module].find(f=>f.key===k)?.label||k,v]))}));
 async function exportExcel(){const XLSX=await import('xlsx');const sheet=XLSX.utils.json_to_sheet(exportRows());const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,sheet,'Records');XLSX.writeFile(book,`sgpc-${module}-${new Date().toISOString().slice(0,10)}.xlsx`);}
 async function exportPdf(){const {default:jsPDF}=await import('jspdf');const {default:autoTable}=await import('jspdf-autotable');const pdf=new jsPDF({orientation:'landscape'});pdf.setFontSize(16);pdf.text(`${selected[1]} - Branch ${branchId}`,14,16);pdf.setFontSize(9);pdf.text(`Filtered records: ${filtered.length} | Generated ${new Date().toLocaleDateString()}`,14,23);const rows=exportRows();const columns=['Title','Category','Coordinator','Date','Status','Description'];autoTable(pdf,{startY:29,head:[columns],body:rows.map(row=>columns.map(key=>String((row as Record<string,unknown>)[key]??''))),styles:{fontSize:8},headStyles:{fillColor:[49,46,129]}});pdf.save(`sgpc-${module}-${new Date().toISOString().slice(0,10)}.pdf`);}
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
  const t=await token();const r=await fetch('/api/school-programs',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({module,branchId,title,description,category,owner,date,details})});const j=await r.json();if(!r.ok)throw new Error(j.error);setTitle('');setDescription('');setCategory('');setOwner('');setDate('');setDetails({});toast({title:'Record created'});await load();
 }catch(e:any){toast({title:'Save failed',description:e.message,variant:'destructive'});}finally{setSaving(false);}}
 async function update(item:RecordItem,status:string){try{
  const t=await token();const r=await fetch('/api/school-programs',{method:'PATCH',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({module,id:item.id,status,reason})});const j=await r.json();if(!r.ok)throw new Error(j.error);setReason('');await load();
 }catch(e:any){toast({title:'Update failed',description:e.message,variant:'destructive'});}}
 const selected=modules.find(x=>x[0]===module)!;
 const counts={total:records.length,pending:records.filter(r=>r.status==='pending_approval').length,completed:records.filter(r=>r.status==='completed').length};
 return <div className="mx-auto max-w-[1800px] space-y-5 p-4 md:p-8">
  <div className="rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 p-6 text-white shadow-xl md:p-8"><div className="flex items-center gap-2 text-indigo-200"><GraduationCap className="h-6 w-6"/><span className="text-xs font-black uppercase tracking-widest">SGPC Academic Operations</span></div><h1 className="mt-2 text-2xl font-black md:text-4xl">{standalone?group?.title:'School Programs & Services'}</h1><p className="mt-2 text-sm text-slate-300">{selected[2]} · Branch-scoped records, approvals and exports</p></div>
  {!standalone&&<div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{modules.map(m=><button key={m[0]} onClick={()=>{setModule(m[0]);setDetails({});}} className={'rounded-xl border p-4 text-left '+(module===m[0]?'border-primary bg-primary/10':'hover:bg-muted')}><div className="font-semibold">{m[1]}</div><div className="mt-1 text-xs text-muted-foreground">{m[2]}</div></button>)}</div>}
  {standalone&&<div className="grid gap-3 sm:grid-cols-3">{[['Records',counts.total],['Pending approvals',counts.pending],['Completed',counts.completed]].map(([label,value])=><Card key={label}><CardContent className="p-5"><p className="text-sm text-muted-foreground">{label}</p><p className="text-3xl font-black">{value}</p></CardContent></Card>)}</div>}
  {standalone&&<div className="flex flex-wrap gap-2">{group?.tabs.map(k=><Button key={k} size="sm" variant={module===k?'default':'outline'} onClick={()=>{setModule(k);setDetails({});setActiveTab('overview');}}>{modules.find(m=>m[0]===k)?.[1]}</Button>)}</div>}
  {standalone&&<Card><CardHeader><CardTitle className="text-base">Connected ERP workspaces</CardTitle><p className="text-xs text-muted-foreground">Open related modules using your existing access permissions. These links do not automatically copy or modify records.</p></CardHeader><CardContent className="flex flex-wrap gap-2">{([['Academic Management','/dashboard/academics'],['Examinations','/dashboard/examinations'],['Academic Planner','/dashboard/academic-planner'],['Student Ranking','/dashboard/student-ranking'],['Library','/dashboard/library'],['Communication','/dashboard/communication'],['Staff Management','/dashboard/staff-documents'],['Inventory','/dashboard/inventory'],['Purchase Management','/dashboard/bill-management'],['Fee Management','/dashboard/fee-management']] as const).map(([label,href])=><Button key={href} asChild variant="outline" size="sm"><Link href={href}>{label}<ExternalLink className="ml-2 h-3 w-3"/></Link></Button>)}</CardContent></Card>}
  {standalone&&<div className="flex flex-wrap gap-2 border-b pb-3">{[['overview','Overview'],['create','New Entry'],['register','Register'],['approvals','Approvals'],['reports','Reports'],['connections','Connections']].map(([id,label])=><Button key={id} size="sm" variant={activeTab===id?'default':'outline'} onClick={()=>setActiveTab(id)}>{label}</Button>)}</div>}
  {standalone&&activeTab==='connections'&&<Card><CardHeader><CardTitle>Integration guide</CardTitle></CardHeader><CardContent className="space-y-2 text-sm"><p>Use the related ERP workspaces above to verify student, class, employee, inventory and event information before creating or approving a program record.</p><p>Student IDs, equipment IDs, approval references and certificate references can be recorded in the module-specific fields. They remain references until a verified cross-module synchronization service is introduced.</p><Button variant="outline" onClick={load} disabled={loading}><RefreshCw className="mr-2 h-4 w-4"/>Refresh current module</Button></CardContent></Card>}
  {standalone&&<Card><CardContent className="grid gap-3 p-4 md:grid-cols-2 lg:grid-cols-4"><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><Input className="pl-9" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search records"/></div><select aria-label="Filter status" className="h-10 rounded-md border bg-background px-3 text-sm" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}>{['all','open','pending_approval','approved','in_progress','completed','rejected','cancelled'].map(v=><option key={v} value={v}>{v.replaceAll('_',' ')}</option>)}</select><Input aria-label="From date" type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)}/><Input aria-label="To date" type="date" min={fromDate||undefined} value={toDate} onChange={e=>setToDate(e.target.value)}/><Input aria-label="Coordinator filter" value={ownerFilter} onChange={e=>setOwnerFilter(e.target.value)} placeholder="Filter coordinator"/><Input aria-label="Category filter" value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)} placeholder="Filter category"/><select aria-label="Sort records" className="h-10 rounded-md border bg-background px-3 text-sm" value={sortOrder} onChange={e=>setSortOrder(e.target.value as 'newest'|'oldest'|'title')}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option></select><div className="flex flex-wrap items-center gap-2 md:col-span-2 lg:col-span-4"><span className="mr-auto text-sm text-muted-foreground">Showing {filtered.length} of {records.length} records</span><Button size="sm" variant="outline" onClick={()=>{setQuery('');setStatusFilter('all');setOwnerFilter('');setCategoryFilter('');setSortOrder('newest');setFromDate('');setToDate('');}}>Clear filters</Button><Button size="sm" variant="outline" disabled={!filtered.length} onClick={exportPdf}><FileDown className="mr-2 h-4 w-4"/>PDF</Button><Button size="sm" variant="outline" disabled={!filtered.length} onClick={exportExcel}><FileSpreadsheet className="mr-2 h-4 w-4"/>Excel</Button></div></CardContent></Card>}
  <Card><CardHeader><CardTitle>{selected[1]}</CardTitle><p className="text-sm text-muted-foreground">Total {counts.total} · Pending approval {counts.pending} · Completed {counts.completed}</p></CardHeader><CardContent className="space-y-4">
   {central&&<label className="block text-sm">Branch ID<Input value={branchId} onChange={e=>setBranchId(e.target.value)} placeholder="Select branch ID"/></label>}
   {(!standalone||activeTab==='create')&&<form onSubmit={create} className="grid gap-3 md:grid-cols-2">
    <Input required minLength={3} maxLength={160} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Record title"/>
    <Input value={category} onChange={e=>setCategory(e.target.value)} placeholder="Category / activity type"/>
    <Input value={owner} onChange={e=>setOwner(e.target.value)} placeholder="Coordinator / responsible person"/>
    <Input type="date" value={date} onChange={e=>setDate(e.target.value)}/>
    {fields[module].map(f=>f.key==='className'?<select key={f.key} aria-label={f.label} className="h-10 rounded-md border bg-background px-3 text-sm" value={details[f.key]||''} onChange={e=>setDetails(prev=>({...prev,[f.key]:e.target.value}))}><option value="">Select class from Academic Management</option>{classes.map(name=><option key={name} value={name}>{name}</option>)}</select>:f.key==='studentId'?<div key={f.key} className="space-y-1"><Input list={`school-program-students-${module}`} maxLength={300} value={details[f.key]||''} onChange={e=>setDetails(prev=>({...prev,[f.key]:e.target.value}))} placeholder="Student ID (select existing)"/><datalist id={`school-program-students-${module}`}>{(students||[]).slice(0,1000).map(student=><option key={String(student.id)} value={String(student.id)}>{String(student.name||'')}</option>)}</datalist></div>:<Input key={f.key} maxLength={300} value={details[f.key]||''} onChange={e=>setDetails(prev=>({...prev,[f.key]:e.target.value}))} placeholder={f.label}/>)}
    <div className="space-y-1"><label className="text-xs font-medium text-muted-foreground">Subject / activity category</label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={subjects.includes(category)?category:''} onChange={e=>setCategory(e.target.value)}><option value="">Choose a subject</option>{subjects.map(name=><option key={name} value={name}>{name}</option>)}</select></div>
    <div className="space-y-1"><label className="text-xs font-medium text-muted-foreground">Teacher / coordinator (shared staff list)</label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={teachers.some(t=>t.name===owner)?owner:''} onChange={e=>setOwner(e.target.value)}><option value="">Choose teacher</option>{teachers.map(t=><option key={t.id} value={t.name}>{t.name}</option>)}</select></div>
    <div className="md:col-span-2"><Textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="Details and notes" maxLength={2000}/></div>
    <Button disabled={saving||!branchId} type="submit">{saving?'Saving…':'Create record'}</Button>
   </form>}
   {(!standalone||activeTab==='register'||activeTab==='approvals')&&<div className="border-t pt-4"><Input value={reason} onChange={e=>setReason(e.target.value)} placeholder="Reason for changing a record status (minimum 8 characters)"/></div>}
   {(!standalone||activeTab==='register'||activeTab==='approvals')&&(loading?<p>Loading records…</p>:filtered.length===0?<p className="text-muted-foreground">No matching records for this branch and module.</p>:<div className="space-y-2">{filtered.filter(item=>activeTab!=='approvals'||item.status==='pending_approval').map(item=><div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"><div><div className="font-semibold">{item.title}</div><p className="text-sm text-muted-foreground">{item.category} · {item.status} {item.date&&'· '+item.date}</p><p className="text-sm">{item.description}</p>{item.details&&<div className="mt-2 flex flex-wrap gap-2">{Object.entries(item.details).map(([k,v])=><span key={k} className="rounded bg-muted px-2 py-1 text-xs">{fields[module].find(f=>f.key===k)?.label||k}: {v}</span>)}</div>}</div>{!['completed','cancelled','rejected'].includes(item.status)&&<div className="flex gap-2">{item.status==='pending_approval'?canApprove&&<><Button variant="outline" size="sm" disabled={reason.trim().length<8} onClick={()=>update(item,'rejected')}>Reject</Button><Button size="sm" disabled={reason.trim().length<8} onClick={()=>update(item,'approved')}>Approve</Button></>:<Button variant="outline" size="sm" disabled={reason.trim().length<8} onClick={()=>update(item,'in_progress')}>In progress</Button>}{item.status!=='pending_approval'&&<Button size="sm" disabled={reason.trim().length<8} onClick={()=>update(item,'completed')}>Complete</Button>}</div>}</div>)}</div>)}
  {standalone&&activeTab==='overview'&&<div className="grid gap-3 sm:grid-cols-3">{[['Total records',counts.total],['Pending approval',counts.pending],['Completed',counts.completed]].map(([label,value])=><div key={label} className="rounded-lg border p-5"><p className="text-sm text-muted-foreground">{label}</p><p className="text-3xl font-semibold">{value}</p></div>)}</div>}
  {standalone&&activeTab==='reports'&&<div className="space-y-3"><p className="text-sm text-muted-foreground">Branch-specific module summary</p><p>Filtered: {filtered.length} · Total: {counts.total} · Pending: {counts.pending} · Completed: {counts.completed}</p><Button variant="outline" onClick={()=>window.print()}>Print report</Button></div>}
  </CardContent></Card>
 </div>;
}
