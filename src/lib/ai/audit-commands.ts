import { summarizeContinuousAudit, type ContinuousAuditFinding } from '@/lib/continuous-audit';
import { getAdminDb } from '@/lib/firebase-admin';
import type { PortalCapabilities } from '@/lib/portal-registry';

const modules: {module:ContinuousAuditFinding['module']; topic:RegExp; cap:keyof PortalCapabilities}[] = [
  {module:'fee',topic:/fees?/i,cap:'canManageFees'},
  {module:'salary',topic:/salary|payroll/i,cap:'canManageSalary'},
  {module:'budget',topic:/budget/i,cap:'canManageBudgets'},
  {module:'bank',topic:/bank/i,cap:'canManageBankReconciliation'},
  {module:'tally',topic:/tally/i,cap:'canManageBankReconciliation'},
  {module:'purchase',topic:/purchas|procurement/i,cap:'canManagePurchaseOrders'},
  {module:'inventory',topic:/stock|inventory/i,cap:'canManageStock'},
];
export const auditFunctions = modules.map(m=>({id:'audit.'+m.module,label:'Summarize recorded '+m.module+' audit findings'}));

export async function runAuditCommand(request:Request, query:string, branch:string, caps:PortalCapabilities, actor:string) {
  if (!/audit|anomal|discrepanc|mismatch|risk/i.test(query)) return null;
  const target = modules.find(m=>m.topic.test(query));
  if (!target || !caps[target.cap]) return null;
  const source = 'audit.'+target.module;
  if (!branch || ['consolidated','global','central','all-branches','unassigned-branch','all'].includes(branch.toLowerCase()))
    return {source,answer:'Select an institution to review its audit findings.'};
  try {
    const url = new URL('https://ledger.invalid/api/internal-audit/findings');
    url.searchParams.set('branchId',branch);
    const { GET: readAuditFindings } = await import('@/app/api/internal-audit/findings/route');
    const res = await readAuditFindings(new Request(url,{headers:request.headers}));
    if (!res.ok) throw new Error();
    const {findings} = await res.json() as {findings:ContinuousAuditFinding[]};
    if (findings.length >= 500) return {source,answer:'Open the audit register to review the full set of findings.'};
    const month = /this month/i.test(query) ? new Date().toISOString().slice(0,7) : null;
    const scoped = findings.filter(f=>f.branchId===branch && f.module===target.module && (!month || f.detectedAt?.startsWith(month)));
    const audit = summarizeContinuousAudit(scoped);
    const db = getAdminDb();
    if (!db) throw new Error();
    await db.doc('ai_private/policy').collection('activity').add({actor,institution:branch,module:'registry',
      functionId:source,status:'completed',at:new Date().toISOString()});
    return {source,answer:'Recorded '+target.module+' audit findings · '+(month || 'all periods')+
      '\n'+audit.total+' findings · '+audit.open+' open · '+audit.acknowledged+' acknowledged · '+audit.resolved+' resolved'+
      '\n'+audit.warnings+' warnings · '+audit.critical+' critical · '+audit.blockers+' blockers'};
  } catch { return {source,answer:'The audit register is unavailable for this institution and account.'}; }
}
