import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminRequestContext } from '@/lib/api-auth';
import { canManageDocumentTemplates,writeDocumentAudit } from '@/lib/server-document-workspace';
import { getAdminDb } from '@/lib/firebase-admin';
import { getInstitutionalWorkbookToken, GOOGLE_SPREADSHEET_ID } from '@/lib/google-workbook.server';
import { requestAdvisoryChatCompletion } from '@/lib/ai/provider-router';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
const input=z.object({action:z.enum(['suggest','apply']),kind:z.enum(['document','spreadsheets']),branchId:z.string().max(180),
  id:z.string().regex(GOOGLE_SPREADSHEET_ID),selection:z.string().min(1).max(4000),instruction:z.string().max(1000),
  original:z.string().max(8192).optional(),revision:z.string().max(200).optional(),value:z.string().min(1).max(8192).optional()});
type Paragraph={elements?:{startIndex:number;textRun?:{content:string}}[]};
type Sheet={properties:{sheetId:number;title:string};protectedRanges?:unknown[];data?:{rowData?:{values?:{userEnteredValue?:{formulaValue?:string}}[]}[]}[]};
const fail=(error:string,status:number)=>NextResponse.json({error},{status});
export async function POST(req:Request) {
  if (process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT) {
    const {forwardDesktopAiRequest} = await import('@/lib/ai/desktop-gateway');
    const remote = await forwardDesktopAiRequest(req, '/api/documents/google-ai');
    if (remote) return remote;
  }

  const caller=await getAdminRequestContext(req);
  const parsed=input.safeParse(await req.json().catch(()=>null));
  if (!parsed.success) return fail('Select an existing file and text or formula.',400);
  const p=parsed.data;
  if(!caller || !canManageDocumentTemplates(caller,p.branchId) || !await hasCompletedAccountingTwoFactor(req,caller)) return fail('Institution document access required.',403);
  try {
    const token=await getInstitutionalWorkbookToken(p.branchId,p.action==='apply'?'write':'read');
    if(!token) return fail('Connect an authorized institutional Google account.',409);
    const doc=p.kind==='document';
    const base=(doc?'https://docs.googleapis.com/v1/documents/':'https://sheets.googleapis.com/v4/spreadsheets/')+p.id;
    const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
    let before='', revision='', start=0;
    let rect:{sheetId:number;startRowIndex:number;endRowIndex:number;startColumnIndex:number;endColumnIndex:number}|undefined;
    if(doc){
      const res=await fetch(base+'?fields=documentId,revisionId,body(content(paragraph(elements(startIndex,textRun(content)))) )'.replace(/ /g,''),{headers,cache:'no-store',signal:AbortSignal.timeout(12000)});
      if(!res.ok) return fail('Cannot read this existing Google document.',res.status===403?403:502);
      const data=await res.json(); revision=data.revisionId;
      const runs=(data.body?.content??[]).flatMap((b:{paragraph?:Paragraph})=>b.paragraph?.elements??[]) as NonNullable<Paragraph['elements']>;
      const matches=runs.filter(r=>r.textRun?.content.includes(p.selection));
      if(matches.length!==1 || matches[0].textRun!.content.split(p.selection).length!==2) return fail('Select unique text within one paragraph text run on the first tab.',409);
      before=p.selection; start=matches[0].startIndex+matches[0].textRun!.content.indexOf(before);
      if(!revision || !Number.isInteger(start) || start<1 || /[\r\n]/.test(before)) return fail('Select editable text within a paragraph.',422);
    }else{
      const match=/^(.{1,100})!([A-Z]{1,3})([1-9]\d{0,6})$/i.exec(p.selection);
      if(!match) return fail('Use a worksheet and cell such as Payroll!E2.',400);
      const range="'"+match[1].replace(/'/g,"''")+"'!"+match[2]+match[3];
      const res=await fetch(base+'?'+new URLSearchParams({ranges:range,fields:'sheets(properties(sheetId,title),protectedRanges(protectedRangeId),data(rowData(values(userEnteredValue))))'}),{headers,cache:'no-store',signal:AbortSignal.timeout(12000)});
      if(!res.ok)return fail('Check the worksheet name and cell reference.',400);
      const sheet=(await res.json()).sheets?.[0] as Sheet;
      if(!sheet || sheet.protectedRanges?.length)return fail('Use an unprotected worksheet.',403);
      before=sheet.data?.[0]?.rowData?.[0]?.values?.[0]?.userEnteredValue?.formulaValue || '';
      if(!before.startsWith('='))return fail('Select a cell containing an existing formula.',422);
      const col=[...match[2].toUpperCase()].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);
      rect={sheetId:sheet.properties.sheetId,startRowIndex:Number(match[3])-1,endRowIndex:Number(match[3]),startColumnIndex:col-1,endColumnIndex:col};
      revision=JSON.stringify(rect);
    }
    if(p.action==='suggest'){
      const result=await requestAdvisoryChatCompletion({actor:caller.uid,institution:p.branchId,module:'documents',systemPrompt:doc?'Proofread the selected text. Return only the revised text without line breaks.':'Suggest a corrected local spreadsheet formula. Return just the formula starting with =.',userPayload:JSON.stringify({current:before,instruction:p.instruction})});
      if(!result.text)return fail(result.fallbackReason||'Provider unavailable.',503);
      return NextResponse.json({original:before,revision,value:result.text});
    }
    if(!p.value || /[\r\n\x00-\x08]/.test(p.value) || before!==p.original || p.revision!==revision)return fail('The source changed or the proposal is invalid. Review a fresh proposal.',409);
    if(!doc && (!p.value.startsWith('=') || /\b(?:IMPORT\w*|IMAGE|HYPERLINK|GOOGLEFINANCE|WEBSERVICE|INDIRECT)\s*\(/i.test(p.value)))return fail('Only local formulas can be applied.',422);
    const db=getAdminDb();if(!db)return fail('Audit service unavailable.',503);
    await writeDocumentAudit(db,caller,p.branchId,'ai_google_change_requested',doc?'Document text':'Worksheet formula',p.id);
    const payload=doc ? {writeControl:{requiredRevisionId:revision},requests:[{deleteContentRange:{range:{startIndex:start,endIndex:start+before.length}}},{insertText:{location:{index:start},text:p.value}}]}
      : {requests:[{findReplace:{range:rect,find:before,replacement:p.value,matchCase:true,matchEntireCell:true,includeFormulas:true,searchByRegex:false}}]};
    const saved=await fetch(base+':batchUpdate',{method:'POST',headers,body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)});
    if(!saved.ok)return fail('Google declined the change. Reload the original and review it again.',409);
    if(!doc && !(await saved.json()).replies?.[0]?.findReplace?.occurrencesChanged)return fail('The selected formula changed. Review a fresh proposal.',409);
    return NextResponse.json({saved:true});
  }catch{return fail('Could not confirm the operation. Check the original Google file before retrying.',502);}
}
