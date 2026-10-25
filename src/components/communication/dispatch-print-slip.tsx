'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Printer, X, Download } from 'lucide-react';
import type { DispatchLetter } from '@/lib/types';
import { format, isValid } from 'date-fns';

interface DispatchPrintSlipProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dispatch: DispatchLetter | null;
}

export function DispatchPrintSlip({ open, onOpenChange, dispatch }: DispatchPrintSlipProps) {
  if (!dispatch) return null;

  const handlePrint = () => {
    window.print();
  };

  const dispatchDate = isValid(new Date(dispatch.date)) ? format(new Date(dispatch.date), 'dd MMMM yyyy') : dispatch.date;
  const dueDate = dispatch.dueDate && isValid(new Date(dispatch.dueDate)) ? format(new Date(dispatch.dueDate), 'dd MMMM yyyy') : dispatch.dueDate;
  const completedDate = dispatch.completedAt && isValid(new Date(dispatch.completedAt)) ? format(new Date(dispatch.completedAt), 'dd MMMM yyyy, HH:mm') : dispatch.completedAt;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto p-0 border-none shadow-2xl rounded-3xl">
        <DialogHeader className="bg-slate-900 text-white p-4 rounded-t-3xl flex flex-row items-center justify-between print:hidden">
          <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
            <Printer className="h-4 w-4" /> Official Outward Dispatch Sheet &amp; Duty Action Slip
          </DialogTitle>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              onClick={handlePrint}
              size="sm"
              className="bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-bold gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" /> Print Slip (A4)
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onOpenChange(false)}
              className="h-8 w-8 text-white/80 hover:text-white rounded-xl"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </DialogHeader>

        {/* Printable Official Document Body */}
        <div id="printable-dispatch-slip" className="p-8 space-y-6 text-slate-900 bg-white min-h-[600px] text-xs font-sans">
          {/* Institutional Header */}
          <div className="text-center border-b-2 border-slate-900 pb-4 space-y-1">
            <p className="text-[11px] font-black tracking-widest uppercase text-slate-600">ੴ ਸ੍ਰੀ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹਿ</p>
            <h2 className="text-xl font-black uppercase tracking-tight text-slate-900">
              Shiromani Gurdwara Parbandhak Committee
            </h2>
            <p className="text-[11px] font-bold text-slate-700">
              {dispatch.senderOffice || 'Directorate of Education / General Administration'}
            </p>
            <p className="text-[10px] text-slate-500 font-medium">
              Teja Singh Samundri Hall, Sri Amritsar (Punjab) - 143001 | Web: sgpcledger.org
            </p>
            <div className="pt-2">
              <span className="inline-block bg-slate-900 text-white font-black text-[10px] tracking-widest uppercase px-4 py-1 rounded">
                Official Outward Dispatch &amp; Duty Compliance Sheet
              </span>
            </div>
          </div>

          {/* Reference Block */}
          <div className="grid grid-cols-2 gap-4 border p-3 rounded-lg bg-slate-50/50">
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-500">Dispatch Number</p>
              <p className="text-sm font-black font-mono text-primary">{dispatch.dispatchNo}</p>
              <p className="text-[10px] text-slate-600 mt-1">
                Letter Ref: <span className="font-semibold">{dispatch.letterRefNo || dispatch.dispatchNo}</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase text-slate-500">Dispatch Date &amp; Time</p>
              <p className="text-xs font-black">{dispatchDate} {dispatch.dispatchTime || ''}</p>
              <p className="text-[10px] text-slate-600 mt-1">
                Priority: <span className="font-bold uppercase text-amber-700">{dispatch.priority || 'Normal'}</span> | Category: {dispatch.category || 'Official'}
              </p>
            </div>
          </div>

          {/* Sender & Recipient Box */}
          <div className="grid grid-cols-2 gap-4 border p-4 rounded-lg">
            <div className="space-y-1">
              <p className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Sending Office</p>
              <p className="font-black text-xs text-slate-900">{dispatch.senderOffice || 'SGPC Authority'}</p>
              <p className="text-slate-700">{dispatch.senderDesignation || 'Authorized Officer'}</p>
              <p className="text-slate-600">{dispatch.senderName || ''}</p>
            </div>
            <div className="space-y-1 border-l pl-4">
              <p className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Recipient Details</p>
              <p className="font-black text-xs text-slate-900">{dispatch.recipient}</p>
              {dispatch.recipientDesignation && <p className="text-slate-700">{dispatch.recipientDesignation}</p>}
              {dispatch.recipientOffice && <p className="text-slate-700">{dispatch.recipientOffice}</p>}
              {dispatch.recipientAddress && <p className="text-slate-600 text-[11px] leading-tight">{dispatch.recipientAddress}</p>}
            </div>
          </div>

          {/* Postal & Consignment Details */}
          <div className="grid grid-cols-3 gap-2 border p-3 rounded-lg bg-slate-50/30 text-[11px]">
            <div>
              <span className="font-bold text-slate-500 uppercase text-[9px]">Dispatch Method:</span>
              <p className="font-bold text-slate-900">{dispatch.dispatchMethod || 'Speed Post'}</p>
            </div>
            <div>
              <span className="font-bold text-slate-500 uppercase text-[9px]">Postal / Tracking No:</span>
              <p className="font-bold font-mono text-slate-900">{dispatch.trackingNumber || 'Hand Delivery / Internal'}</p>
            </div>
            <div>
              <span className="font-bold text-slate-500 uppercase text-[9px]">Classification:</span>
              <p className="font-bold text-slate-900">{dispatch.confidential ? 'Confidential' : 'General Office Order'}</p>
            </div>
          </div>

          {/* Subject & Description */}
          <div className="space-y-2 border-t pt-3">
            <div>
              <span className="font-bold text-[10px] uppercase text-slate-500">Subject:</span>
              <h3 className="text-sm font-black text-slate-900 leading-snug">{dispatch.subject}</h3>
            </div>
            {dispatch.content && (
              <div className="pt-1">
                <span className="font-bold text-[10px] uppercase text-slate-500">Summary / Abstract:</span>
                <p className="text-[11px] text-slate-700 leading-relaxed whitespace-pre-wrap">{dispatch.content}</p>
              </div>
            )}
          </div>

          {/* Head Office Duty Status Section */}
          <div className="border-2 border-slate-900 p-4 rounded-lg space-y-2">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="font-black uppercase tracking-wider text-xs">
                Head Office Duty Tracking &amp; Compliance Record
              </span>
              <Badge variant="outline" className="font-bold uppercase text-[10px]">
                Status: {dispatch.dutyStatus || 'No Action Required'}
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px] pt-1">
              <div>
                <span className="text-[9px] uppercase font-bold text-slate-500">HO Department:</span>
                <p className="font-bold">{dispatch.hoDepartment || 'General Administration'}</p>
              </div>
              <div>
                <span className="text-[9px] uppercase font-bold text-slate-500">Assigned Officer:</span>
                <p className="font-bold">{dispatch.assignedOfficerName || 'Department Officer'}</p>
              </div>
              <div>
                <span className="text-[9px] uppercase font-bold text-slate-500">Target Due Date:</span>
                <p className="font-bold font-mono">{dueDate || 'Standard SLA'}</p>
              </div>
            </div>

            {dispatch.dutyStatus === 'Completed' && (
              <div className="mt-2 bg-emerald-50 p-2.5 rounded border border-emerald-300 text-[11px] space-y-1">
                <p className="font-black text-emerald-900">
                  Duty Formally Executed &amp; Completed: {completedDate}
                </p>
                <p className="text-emerald-800">
                  <b>Action Taken:</b> {dispatch.completionRemarks || dispatch.actionTakenReport}
                </p>
                <p className="text-[10px] text-emerald-700">
                  Signed off by: {dispatch.completedByName || 'Head Office Officer'}
                </p>
              </div>
            )}
          </div>

          {/* Signature & Seal Block */}
          <div className="pt-10 grid grid-cols-3 gap-6 text-center border-t border-slate-300">
            <div>
              <div className="h-12" />
              <p className="border-t border-slate-400 pt-1 font-bold text-[10px] uppercase">Dispatch Clerk / Operator</p>
            </div>
            <div>
              <div className="h-12" />
              <p className="border-t border-slate-400 pt-1 font-bold text-[10px] uppercase">Principal / Branch Head</p>
            </div>
            <div>
              <div className="h-12" />
              <p className="border-t border-slate-400 pt-1 font-bold text-[10px] uppercase">Head Office / Authorized Signatory</p>
            </div>
          </div>

          {/* Footer Timestamp */}
          <div className="text-center text-[9px] text-slate-400 pt-4 border-t">
            Generated via SGPC Ledger Digital Dispatch Registry on {format(new Date(), 'dd/MM/yyyy HH:mm:ss')} | Document Ref: {dispatch.id}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
