'use client';

import * as React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { QrCode, Copy, CheckCircle2, Share2, ExternalLink, IndianRupee, Smartphone, ShieldCheck } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useFirestore } from '@/firebase/provider';
import { doc, getDoc } from 'firebase/firestore';
import type { Student } from '@/lib/types';
import Image from 'next/image';

interface StudentPaymentQrDialogProps {
  student: Student;
  trigger?: React.ReactNode;
  defaultAmount?: number;
}

export function StudentPaymentQrDialog({ student, trigger, defaultAmount = 0 }: StudentPaymentQrDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [upiVpa, setUpiVpa] = React.useState('');
  const [instituteName, setInstituteName] = React.useState('SGPC Institution');
  const [customAmount, setCustomAmount] = React.useState<number>(defaultAmount);
  const { toast } = useToast();
  const db = useFirestore();

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const paymentUrl = `${origin}/pay/${student.id}`;

  React.useEffect(() => {
    if (!db || !open) return;
    getDoc(doc(db, 'system_settings', 'upi_config'))
      .then(snap => {
        if (snap.exists()) {
          const data = snap.data();
          const branchConfig = data?.branches?.[student.branchId];
          setUpiVpa(branchConfig?.vpa || data?.globalVpa || '');
          setInstituteName(branchConfig?.name || data?.globalName || 'SGPC Institution');
        }
      })
      .catch(() => {});
  }, [db, open, student.branchId]);

  const upiLink = React.useMemo(() => {
    const vpa = upiVpa || 'institution@upi';
    const params = new URLSearchParams({
      pa: vpa,
      pn: instituteName,
      tn: `Fee ${student.admissionNo}`,
      cu: 'INR',
    });
    if (customAmount > 0) params.set('am', customAmount.toFixed(2));
    return `upi://pay?${params.toString()}`;
  }, [upiVpa, instituteName, student.admissionNo, customAmount]);

  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(upiLink)}&margin=2`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(paymentUrl);
    setCopied(true);
    toast({ title: '📋 Payment Link Copied', description: 'Link copied to clipboard.' });
    setTimeout(() => setCopied(false), 2500);
  };

  const handleWhatsAppShare = () => {
    const parentPhone = student.fatherPhone || student.phoneNumber || student.parentPhone || '';
    const cleanPhone = parentPhone.replace(/\D/g, '');
    const phoneParam = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const msg = encodeURIComponent(
      `Dear Parent, please pay the fee for ${student.name} (Admission No: ${student.admissionNo}) using this secure online link:\n${paymentUrl}\n\nScan UPI QR or pay directly via Google Pay / PhonePe / Paytm.`
    );
    const waUrl = phoneParam ? `https://wa.me/${phoneParam}?text=${msg}` : `https://wa.me/?text=${msg}`;
    window.open(waUrl, '_blank');
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm" className="h-8 rounded-xl font-black text-xs gap-1.5 border-orange-500/20 text-orange-600 hover:bg-orange-50">
            <QrCode className="h-3.5 w-3.5" />
            <span>UPI Link</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[480px] rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden text-slate-900 bg-white">
        <DialogHeader className="p-6 bg-gradient-to-r from-orange-500 to-amber-500 text-white shrink-0">
          <div className="flex items-center justify-between">
            <Badge className="bg-white/20 text-white border-none text-[10px] font-black uppercase tracking-wider">
              Zero-Fee Real UPI Gateway
            </Badge>
            <span className="text-[10px] font-mono text-white/80">{student.admissionNo}</span>
          </div>
          <DialogTitle className="text-xl font-black tracking-tight text-white mt-1">
            {student.name}
          </DialogTitle>
          <DialogDescription className="text-xs font-medium text-white/80">
            {student.fatherName ? `S/D/O ${student.fatherName} • ` : ''}Instant parent payment portal
          </DialogDescription>
        </DialogHeader>

        <div className="p-6 space-y-5">
          {/* QR Code box */}
          <div className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
            <div className="bg-white p-3 rounded-2xl shadow-md border">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrUrl} alt="UPI QR Code" width={220} height={220} className="rounded-xl" />
            </div>
            <p className="text-[11px] font-bold text-slate-500 mt-2 flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5 text-orange-500" />
              Scan with GPay, PhonePe, Paytm, BHIM, or any UPI app
            </p>
            {upiVpa && (
              <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                VPA: <span className="font-bold text-slate-700">{upiVpa}</span>
              </p>
            )}
          </div>

          {/* Amount input */}
          <div className="space-y-1.5">
            <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Preset Amount (Optional - ₹)</Label>
            <div className="relative">
              <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                type="number"
                placeholder="Parent can enter custom amount if empty"
                className="pl-9 h-10 rounded-xl font-bold bg-slate-50 border-slate-200"
                value={customAmount > 0 ? customAmount : ''}
                onChange={e => setCustomAmount(parseFloat(e.target.value) || 0)}
              />
            </div>
          </div>

          {/* Payment Link URL */}
          <div className="space-y-1.5">
            <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Parent Direct Payment URL</Label>
            <div className="flex gap-2">
              <Input
                readOnly
                value={paymentUrl}
                className="h-10 rounded-xl font-mono text-xs bg-slate-50 border-slate-200 truncate"
              />
              <Button
                variant="outline"
                size="icon"
                onClick={handleCopyLink}
                className="h-10 w-10 shrink-0 rounded-xl hover:bg-orange-50 hover:text-orange-600"
              >
                {copied ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
          </div>

          {/* Action buttons */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Button
              onClick={handleWhatsAppShare}
              className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider gap-2 shadow-md"
            >
              <Share2 className="h-4 w-4" />
              WhatsApp Parent
            </Button>
            <Button
              variant="outline"
              onClick={() => window.open(paymentUrl, '_blank')}
              className="h-11 rounded-xl border-slate-200 font-black text-xs uppercase tracking-wider gap-2 hover:bg-slate-50"
            >
              <ExternalLink className="h-4 w-4" />
              Open Gateway
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
