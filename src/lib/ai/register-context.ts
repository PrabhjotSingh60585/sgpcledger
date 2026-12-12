import type { PortalCapabilities } from '@/lib/portal-registry';

type Register = { topic:RegExp; collection:string; label:string; capability:keyof PortalCapabilities; nested?:boolean };
const registers:Register[]=[
  {topic:/fee|collection trend/i,collection:'student_receipts',label:'Fee receipts',capability:'canManageFees'},
  {topic:/attendance|leave/i,collection:'leave_requests',label:'Leave requests',capability:'canManageLeaves'},
  {topic:/purchase|quotation/i,collection:'purchase_orders',label:'Purchase orders',capability:'canManagePurchaseOrders'},
  {topic:/budget|variance/i,collection:'budget_documents',label:'Budgets indexed by branch',capability:'canManageBudgets'},
  {topic:/inventory|stock/i,collection:'stock_items',label:'Stock items',capability:'canManageStock',nested:true},
  {topic:/transport|fuel|mileage/i,collection:'fleet_fuel_logs',label:'Fuel logs',capability:'canManageBudgets'},
  {topic:/timetable|substitution/i,collection:'academic_timetables',label:'Timetable entries',capability:'canViewStudentData'},
  {topic:/exam|question paper/i,collection:'examination_question_papers',label:'Question papers',capability:'canViewStudentData'},
  {topic:/student|academic progress/i,collection:'students',label:'Student records',capability:'canViewStudentData'},
  {topic:/audit|reconcil|account/i,collection:'accounting_audit_observations',label:'Accounting audit observations',capability:'canManageBankReconciliation'},
];
export const registeredFunctions = registers.map(r=>({id:'count.'+r.collection,label:'Count '+r.label.toLowerCase()}));

export async function readRegisterCounts(request:Request,branch:string,topics:string,caps:PortalCapabilities) {
  const project=process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if(!project || !branch || ['consolidated','global','central','all-branches','unassigned-branch'].includes(branch) || /[/\\]/.test(branch)) return [];
  const selected=registers.filter(r=>caps[r.capability] && r.topic.test(topics)).slice(0,3);
  return Promise.all(selected.map(async r=>{
    const parent='https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(project)+'/databases/(default)/documents'+(r.nested?'/users/'+encodeURIComponent(branch):'');
    // The caller's Firebase token keeps the query subject to the register's normal read rules.
    try {
      const res=await fetch(parent+':runAggregationQuery',{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000),
        headers:{Authorization:request.headers.get('Authorization') || '', 'Content-Type':'application/json'},
        body:JSON.stringify({structuredAggregationQuery:{structuredQuery:{from:[{collectionId:r.collection}],...(r.nested?{}:{where:{fieldFilter:{field:{fieldPath:'branchId'},op:'EQUAL',value:{stringValue:branch}}}})},aggregations:[{alias:'records',count:{}}]}})});
      const raw=res.ok?(await res.json())[0]?.result?.aggregateFields?.records?.integerValue:null;
      return {label:r.label,collection:r.collection,count:raw!=null && Number.isSafeInteger(Number(raw))?Number(raw):null};
    }catch{return {label:r.label,collection:r.collection,count:null};}
  }));
}
