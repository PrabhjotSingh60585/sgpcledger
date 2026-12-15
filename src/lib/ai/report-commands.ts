import { ENHANCED_FEE_REPORT_DEFINITIONS } from '@/lib/fee-reconciliation-report-definitions';
import { getAdminDb } from '@/lib/firebase-admin';

export const reportFunctions = [{id:'getFeeOutstanding',label:'Outstanding fees by class and financial year'},...ENHANCED_FEE_REPORT_DEFINITIONS.map(report=>({
  id:'report.'+report.id,label:report.title,
}))];

/** Invoke the normal authorized read handler, then return only its deterministic KPIs. */
export async function runFeeReport(request:Request, query:string, branch:string, year:unknown, actor:string) {
  const normalized = query.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const report = ENHANCED_FEE_REPORT_DEFINITIONS.find(r=>
    normalized.includes(r.title.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()) ||
    normalized.includes(r.id.replaceAll('-',' ')));
  const outstanding = /\boutstanding fees?\b|\bfees? outstanding\b/.test(normalized);
  if (!report && !outstanding) return null;
  const source = report ? 'report.'+report.id : 'getFeeOutstanding';
  const title = report?.title || 'the outstanding fees report';
  if (!branch || branch.length>120 || ['consolidated','central','all','all-branches','unassigned-branch'].includes(branch.toLowerCase()))
    return {source,answer:'Select an institution to run '+title+'.'};
  const selected = /^(\d{4})[-–](\d{2}|\d{4})$/.exec(String(year));
  if (!selected || !String(Number(selected[1])+1).endsWith(selected[2]))
    return {source,answer:'Select the financial year for '+title+'.'};
  const db = getAdminDb();
  if (!db) return {source,answer:'The fee register is unavailable.'};
  const record = {module:'registry',provider:'deterministic',actor,institution:branch,functionId:source,status:'completed'};
  if (!report) {
    try {
      const grade = /\b(?:class|grade)\s+([a-z0-9]+)/.exec(normalized)?.[1];
      const { getFeeOutstanding } = await import('./fee-outstanding');
      const answer = await getFeeOutstanding(branch,Number(selected[1]),grade);
      await db.doc('ai_private/policy').collection('activity').add({...record,at:new Date().toISOString()});
      return {source,answer};
    } catch { return {source,answer:'Outstanding fees could not be verified. Open the Fee Hub for the full register.'}; }
  }
  const url = new URL('https://ledger.invalid/api/fees/reconciliation-reports');
  url.search = new URLSearchParams({branchId:branch,reportId:report.id,
    session:selected[1]+'-'+(Number(selected[1])+1),includeStudentName:'false',pageSize:'10'}).toString();
  try {
    const { GET: generateReport } = await import('@/app/api/fees/reconciliation-reports/route');
    const result = await generateReport(new Request(url,{headers:request.headers}));
    if (!result.ok) throw new Error('Report unavailable');
    const data = await result.json();
    await db.doc('ai_private/policy').collection('activity').add({...record,at:new Date().toISOString()});
    const kpis = data.report.kpis.map((k:{label:string,value:string|number})=>k.label+' · '+k.value);
    return {source,answer:[data.report.title+' · '+data.report.session,...kpis].join('\n')};
  } catch { return {source,answer:'The report is unavailable for this institution and account.'}; }
}
