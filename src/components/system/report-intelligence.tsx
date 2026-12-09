'use client';
import {useMemo,useState} from 'react';
import type {ReportTableData} from '@/lib/reporting/report-types';
import {Dialog,DialogTrigger,DialogContent,DialogTitle} from '@/components/ui/dialog';
import {useUser} from '@/firebase/auth/use-user';

export function ReportIntelligence({table}:{table:ReportTableData}) {
  const [open,setOpen]=useState(false),[answer,setAnswer]=useState(''),[busy,setBusy]=useState(false);
  const {user}=useUser();
  const summary=useMemo(()=>{
    if(!open)return [];
    return table.columns.map((column,index)=>{
      const read=(row:Record<string,unknown>|unknown[])=>Array.isArray(row)?row[index]:row[column.id];
      let missing=0,numeric=0,sum=0,min=Infinity,max=-Infinity;
      for(const row of table.rows){
        const value=read(row);
        if(value==null || value==='')missing++;
        if(typeof value==='number' && Number.isFinite(value)){
          numeric++;sum+=value;min=Math.min(min,value);max=Math.max(max,value);
        }
      }
      const total=table.totalsRow && read(table.totalsRow);
      return {heading:column.header,missing,numeric,
        ...(numeric && ['number','currency'].includes(column.type || '')?{min,max,sum:Math.round(sum*100)/100}:{}),
        ...(typeof total==='number'?{printedTotal:total}:{})};
    });
  },[table,open]);
  async function explain(){
    setBusy(true);setAnswer('');
    try{
      const response=await fetch('/api/documents/ai',{method:'POST',headers:{Authorization:'Bearer '+await user?.getIdToken(),'Content-Type':'application/json'},
        body:JSON.stringify({kind:'analysis',current:JSON.stringify({rows:table.rows.length,columns:summary.slice(0,40)}),instruction:'Review missing values and differences between printed totals and numeric column sums. Distinguish possible issues from verified errors.'})});
      const result=await response.json();setAnswer(result.explanation || result.error);
    }catch{setAnswer('AI analysis unavailable. The local column checks are shown above.');}finally{setBusy(false);}
  }
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><button className="rounded border px-2 py-1 text-xs">Analyze report</button></DialogTrigger>
    <DialogContent><DialogTitle>Report checks</DialogTitle><p>{table.rows.length} rows · {table.columns.length} columns</p>
      <div className="max-h-48 overflow-auto text-sm"><table className="w-full text-left"><thead><tr><th>Column</th><th>Empty</th><th>Sum</th><th>Report total</th></tr></thead><tbody>{summary.map((c,i)=><tr key={i}><td>{c.heading}</td><td>{c.missing}</td><td>{c.sum??'—'}</td><td>{c.printedTotal??'—'}</td></tr>)}</tbody></table></div>
      <button disabled={busy} className="rounded border p-2" onClick={explain}>{busy?'Analyzing…':'Analyze summaries of the first 40 columns with AI'}</button><p role="status" className="max-h-48 overflow-auto whitespace-pre-wrap">{answer}</p>
    </DialogContent></Dialog>;
}