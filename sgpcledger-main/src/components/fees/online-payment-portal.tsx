'use client';

import * as React from 'react';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { doc, setDoc, getDoc, collection, query, where, getDocs, updateDoc, deleteDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { 
  QrCode, Copy, CheckCircle2, XCircle, Clock, IndianRupee, 
  Settings2, ExternalLink, RefreshCw, Smartphone, Share2,
  AlertTriangle, User, Calendar, Hash
} from 'lucide-react';
import type { OnlineFeePayment, Student } from '@/lib/types';

const INR = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 }).format(n);

function generateQrUrl(upiLink: string, size = 200) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(upiLink)}&margin=2`;
}

function generateUpiLink(vpa: string, name: string, amount = 0, note = '') {
  const params = new URLSearchParams({ pa: vpa, pn: name, tn: note, cu: 'INR' });
  if (amount > 0) params.set('am', amount.toFixed(2));
  return `upi://pay?${params.toString()}`;
}

export function OnlinePaymentPortal() {
  const db = useFirestore();
  const { currentUserProfile, students } = useData();
  const { toast } = useToast();

  // UPI config state
  const [upiVpa, setUpiVpa] = useState('');
  const [instituteName, setInstituteName] = useState('');
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);

  // Payments state
  const [payments, setPayments] = useState<OnlineFeePayment[]>([]);
  const [isLoadingPayments, setIsLoadingPayments] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // Selected student for payment link
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);

  const branchId = currentUserProfile?.branchId || currentUserProfile?.uid;

  React.useEffect(() => {
    if (!db || !branchId) return;
    getDoc(doc(db, 'system_settings', 'upi_config')).then(snap => {
      if (snap.exists()) {
        const data = snap.data();
        setUpiVpa(data?.branches?.[branchId]?.vpa || data?.globalVpa || '');
        setInstituteName(data?.branches?.[branchId]?.name || data?.globalName || '');
      }
      setConfigLoaded(true);
    }).catch(() => setConfigLoaded(true));
  }, [db, branchId]);

  const loadPayments = React.useCallback(async () => {
    if (!db || !branchId) return;
    setIsLoadingPayments(true);
    try {
      const q = query(collection(db, 'online_fee_payments'), where('branchId', '==', branchId));
      const snap = await getDocs(q);
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as OnlineFeePayment));
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setPayments(list);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Error', description: 'Could not load payments.' });
    } finally {
      setIsLoadingPayments(false);
    }
  }, [db, branchId, toast]);

  React.useEffect(() => { loadPayments(); }, [loadPayments]);

  const saveConfig = async () => {
    if (!db || !branchId || !upiVpa.trim()) {
      toast({ variant: 'destructive', title: 'UPI VPA required', description: 'Please enter your UPI VPA (e.g. institution@sbi).' });
      return;
    }
    setIsSavingConfig(true);
    try {
      const ref = doc(db, 'system_settings', 'upi_config');
      const snap = await getDoc(ref);
      const existing = snap.exists() ? snap.data() : {};
      await setDoc(ref, {
        ...existing,
        branches: {
          ...(existing.branches || {}),
          [branchId]: { vpa: upiVpa.trim(), name: instituteName.trim() || 'SGPC Institution' },
        },
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      toast({ title: '✅ UPI Config Saved', description: `Parents can now pay to ${upiVpa.trim()}` });
    } catch {
      toast({ variant: 'destructive', title: 'Save Failed', description: 'Could not save UPI configuration.' });
    } finally {
      setIsSavingConfig(false);
    }
  };

  const updatePaymentStatus = async (paymentId: string, status: 'verified' | 'rejected', payment: OnlineFeePayment) => {
    if (!db) return;
    setUpdatingId(paymentId);
    try {
      const verifier = currentUserProfile?.displayName || currentUserProfile?.email || 'Branch';
      const now = new Date().toISOString();

      // 1. Update online_fee_payments document
      await updateDoc(doc(db, 'online_fee_payments', paymentId), {
        status,
        verifiedBy: verifier,
        verifiedAt: now,
      });

      // 2. Synchronize with student_receipts to automatically update student fee data by ID
      if (status === 'verified') {
        if (payment.receiptId) {
          await updateDoc(doc(db, 'student_receipts', payment.receiptId), {
            onlinePaymentStatus: 'verified',
            chequeStatus: 'Cleared',
            authorizedBy: verifier,
          });
        } else {
          const newReceiptRef = doc(collection(db, 'student_receipts'));
          await setDoc(newReceiptRef, {
            id: newReceiptRef.id,
            studentId: payment.studentId,
            branchId: payment.branchId,
            receiptNo: `UPI-${(payment.utrNumber || 'REC').slice(-6)}`,
            amount: payment.amount,
            balanceAmount: 0,
            mode: 'UPI',
            receivedOn: now,
            transactionDate: now,
            period: payment.period || 'Current Cycle',
            items: [{ headId: 'online-tuition', headName: 'Tuition Fee', dueAmount: payment.amount, paidAmount: payment.amount }],
            transactionId: payment.utrNumber,
            narration: `Verified Online UPI Payment — UTR: ${payment.utrNumber}, Payer: ${payment.payerName} (${payment.payerPhone})`,
            source: 'online_upi',
            utrNumber: payment.utrNumber,
            onlinePaymentStatus: 'verified',
            authorizedBy: verifier,
          });
          await updateDoc(doc(db, 'online_fee_payments', paymentId), { receiptId: newReceiptRef.id });
        }
      } else if (status === 'rejected') {
        if (payment.receiptId) {
          try {
            await deleteDoc(doc(db, 'student_receipts', payment.receiptId));
          } catch {
            await updateDoc(doc(db, 'student_receipts', payment.receiptId), {
              onlinePaymentStatus: 'rejected',
              amount: 0,
              items: [],
            });
          }
        }
      }

      toast({
        title: status === 'verified' ? '✅ Payment Verified & Posted' : '❌ Payment Rejected',
        description: `${payment.studentName} — ${INR(payment.amount)} fee record updated.`,
      });
      await loadPayments();
    } catch (err: any) {
      console.error('Update payment error:', err);
      toast({ variant: 'destructive', title: 'Update Failed', description: 'Could not update payment status.' });
    } finally {
      setUpdatingId(null);
    }
  };

  const copyLink = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    toast({ title: 'Link Copied!', description: 'Share this link with the parent.' });
    setTimeout(() => setCopied(null), 2500);
  };

  const filteredStudents = React.useMemo(() => {
    if (!searchQuery) return [];
    const q = searchQuery.toLowerCase();
    return (students || []).filter(s => s.name.toLowerCase().includes(q) || s.admissionNo.toLowerCase().includes(q)).slice(0, 6);
  }, [students, searchQuery]);

  const getPaymentLink = (student: Student) => `${typeof window !== 'undefined' ? window.location.origin : ''}/pay/${student.id}`;

  const pendingCount = payments.filter(p => p.status === 'pending').length;

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-amber-600 font-black uppercase tracking-[0.2em] text-[10px]">
            <QrCode className="h-3 w-3" />Online Fee Gateway
          </div>
          <h2 className="text-3xl font-black tracking-tighter text-slate-900">
            UPI Payment Portal
          </h2>
          <p className="text-muted-foreground font-medium">Free, instant UPI payments. Parents pay via QR, you verify in one click.</p>
        </div>
        <div className="flex items-center gap-3">
          {pendingCount > 0 && (
            <Badge className="bg-amber-500 text-slate-950 font-black text-sm px-4 py-2 rounded-2xl animate-pulse">
              {pendingCount} Pending Verification
            </Badge>
          )}
          <Button variant="outline" size="sm" onClick={loadPayments} disabled={isLoadingPayments} className="rounded-2xl h-10 gap-2 font-black uppercase text-[10px] tracking-widest">
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingPayments ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left: Config + Link Generator */}
        <div className="xl:col-span-1 space-y-5">
          {/* UPI Config Card */}
          <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden">
            <CardHeader className="bg-gradient-to-br from-amber-50 to-orange-50 border-b pb-4">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-xl bg-amber-500 flex items-center justify-center">
                  <Settings2 className="h-4 w-4 text-white" />
                </div>
                <div>
                  <CardTitle className="text-sm font-black">UPI Configuration</CardTitle>
                  <CardDescription className="text-xs">Set your institution's UPI VPA</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">UPI VPA / ID</Label>
                <Input
                  value={upiVpa}
                  onChange={e => setUpiVpa(e.target.value)}
                  placeholder="institution@sbi or 9876543210@upi"
                  className="h-11 rounded-2xl font-mono font-bold text-sm"
                />
                <p className="text-[10px] text-muted-foreground">Your UPI handle from your bank app</p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Institution Name</Label>
                <Input
                  value={instituteName}
                  onChange={e => setInstituteName(e.target.value)}
                  placeholder="e.g. SGPC Senior Secondary School"
                  className="h-11 rounded-2xl font-medium text-sm"
                />
              </div>
              {upiVpa && (
                <div className="flex justify-center p-4 bg-white rounded-3xl border-2 border-dashed border-orange-200">
                  <img src={generateQrUrl(generateUpiLink(upiVpa, instituteName || 'Institution'), 160)} alt="Your UPI QR" width={160} height={160} className="rounded-2xl" />
                </div>
              )}
              <Button onClick={saveConfig} disabled={isSavingConfig || !configLoaded} className="w-full h-11 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-black uppercase text-xs tracking-wider">
                {isSavingConfig ? 'Saving...' : '💾 Save UPI Config'}
              </Button>
            </CardContent>
          </Card>

          {/* Payment Link Generator */}
          <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden">
            <CardHeader className="bg-gradient-to-br from-slate-50 to-blue-50 border-b pb-4">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-xl bg-slate-900 flex items-center justify-center">
                  <Share2 className="h-4 w-4 text-white" />
                </div>
                <div>
                  <CardTitle className="text-sm font-black">Send Payment Link</CardTitle>
                  <CardDescription className="text-xs">Search student → copy link → share with parent</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              <Input
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setSelectedStudent(null); }}
                placeholder="Search by name or admission no..."
                className="h-11 rounded-2xl text-sm"
              />
              {filteredStudents.length > 0 && !selectedStudent && (
                <div className="bg-muted/30 rounded-2xl overflow-hidden divide-y">
                  {filteredStudents.map(s => (
                    <button key={s.id} onClick={() => { setSelectedStudent(s); setSearchQuery(s.name); }} className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white transition-colors text-left">
                      <div className="h-8 w-8 rounded-xl bg-orange-100 flex items-center justify-center shrink-0">
                        <User className="h-4 w-4 text-orange-600" />
                      </div>
                      <div>
                        <p className="text-sm font-black text-slate-800">{s.name}</p>
                        <p className="text-[10px] text-muted-foreground font-mono">{s.admissionNo}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
              {selectedStudent && (
                <div className="space-y-3">
                  <div className="bg-orange-50 border border-orange-100 rounded-2xl p-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-orange-600" />
                      <span className="text-sm font-black text-slate-800">{selectedStudent.name}</span>
                    </div>
                    <p className="text-xs text-muted-foreground font-mono pl-6">{selectedStudent.admissionNo}</p>
                  </div>
                  <div className="bg-muted/50 rounded-2xl p-3 font-mono text-xs text-slate-600 break-all">
                    {getPaymentLink(selectedStudent)}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={() => copyLink(getPaymentLink(selectedStudent), selectedStudent.id)}
                      className="flex-1 h-10 rounded-2xl bg-orange-500 hover:bg-orange-400 text-white font-black text-xs uppercase tracking-wider"
                    >
                      {copied === selectedStudent.id ? <><CheckCircle2 className="h-3.5 w-3.5 mr-1.5" /> Copied!</> : <><Copy className="h-3.5 w-3.5 mr-1.5" /> Copy Link</>}
                    </Button>
                    <a href={getPaymentLink(selectedStudent)} target="_blank" rel="noopener noreferrer">
                      <Button variant="outline" size="icon" className="h-10 w-10 rounded-2xl">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Payments Table */}
        <div className="xl:col-span-2">
          <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden h-full">
            <CardHeader className="bg-muted/30 border-b py-6 px-8 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg font-black">Incoming Payments</CardTitle>
                <CardDescription className="font-medium">Parent UPI submissions awaiting verification</CardDescription>
              </div>
              <div className="flex gap-2">
                {[
                  { label: 'Pending', count: payments.filter(p => p.status === 'pending').length, color: 'bg-amber-500' },
                  { label: 'Verified', count: payments.filter(p => p.status === 'verified').length, color: 'bg-emerald-500' },
                  { label: 'Rejected', count: payments.filter(p => p.status === 'rejected').length, color: 'bg-red-500' },
                ].map(({ label, count, color }) => (
                  <div key={label} className="text-center">
                    <div className={`text-lg font-black text-white ${color} rounded-xl px-3 py-1`}>{count}</div>
                    <p className="text-[9px] font-black uppercase tracking-wider text-muted-foreground mt-0.5">{label}</p>
                  </div>
                ))}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {isLoadingPayments ? (
                <div className="flex items-center justify-center h-64">
                  <div className="flex flex-col items-center gap-3">
                    <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">Loading payments...</p>
                  </div>
                </div>
              ) : payments.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-center text-muted-foreground">
                  <Smartphone className="h-16 w-16 opacity-10 mb-4" />
                  <p className="font-black text-lg uppercase tracking-tight">No Payments Yet</p>
                  <p className="text-sm mt-1">Share payment links with parents to get started.</p>
                </div>
              ) : (
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow className="border-none">
                      <TableHead className="pl-8 py-4 text-[10px] font-black uppercase tracking-widest">Student</TableHead>
                      <TableHead className="text-[10px] font-black uppercase tracking-widest">Amount</TableHead>
                      <TableHead className="text-[10px] font-black uppercase tracking-widest">UTR / Ref</TableHead>
                      <TableHead className="text-[10px] font-black uppercase tracking-widest">Period</TableHead>
                      <TableHead className="text-[10px] font-black uppercase tracking-widest">Status</TableHead>
                      <TableHead className="pr-8 text-right text-[10px] font-black uppercase tracking-widest">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payments.map(payment => (
                      <TableRow key={payment.id} className="border-muted/50 hover:bg-orange-50/20 transition-all">
                        <TableCell className="pl-8 py-5">
                          <div className="font-black text-sm uppercase tracking-tight text-slate-800">{payment.studentName}</div>
                          <div className="text-[10px] font-mono text-muted-foreground">{payment.admissionNo}</div>
                          <div className="text-[10px] text-muted-foreground">{payment.payerName} · {payment.payerPhone}</div>
                        </TableCell>
                        <TableCell>
                          <span className="text-base font-black text-emerald-600">{INR(payment.amount)}</span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <code className="text-xs font-black bg-muted px-2 py-0.5 rounded-lg text-slate-700">{payment.utrNumber}</code>
                            <button onClick={() => { navigator.clipboard.writeText(payment.utrNumber); toast({ title: 'UTR Copied' }); }} className="text-muted-foreground/40 hover:text-orange-500 transition-colors">
                              <Copy className="h-3 w-3" />
                            </button>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-xs font-bold text-muted-foreground">{payment.period || '—'}</span>
                        </TableCell>
                        <TableCell>
                          {payment.status === 'pending' && <Badge className="bg-amber-100 text-amber-700 border-amber-200 font-black text-[10px] uppercase"><Clock className="h-3 w-3 mr-1" />Pending</Badge>}
                          {payment.status === 'verified' && <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 font-black text-[10px] uppercase"><CheckCircle2 className="h-3 w-3 mr-1" />Verified</Badge>}
                          {payment.status === 'rejected' && <Badge className="bg-red-100 text-red-700 border-red-200 font-black text-[10px] uppercase"><XCircle className="h-3 w-3 mr-1" />Rejected</Badge>}
                        </TableCell>
                        <TableCell className="pr-8 text-right">
                          {payment.status === 'pending' && (
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                size="sm"
                                disabled={updatingId === payment.id}
                                onClick={() => updatePaymentStatus(payment.id, 'verified', payment)}
                                className="h-8 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-black text-[10px] uppercase tracking-wider px-3"
                              >
                                {updatingId === payment.id ? <RefreshCw className="h-3 w-3 animate-spin" /> : <><CheckCircle2 className="h-3 w-3 mr-1" />Verify</>}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={updatingId === payment.id}
                                onClick={() => updatePaymentStatus(payment.id, 'rejected', payment)}
                                className="h-8 rounded-xl border-red-200 text-red-500 hover:bg-red-50 font-black text-[10px] uppercase tracking-wider px-3"
                              >
                                <XCircle className="h-3 w-3 mr-1" />Reject
                              </Button>
                            </div>
                          )}
                          {payment.status !== 'pending' && (
                            <div className="text-[10px] text-muted-foreground text-right">
                              <p className="font-bold">{payment.verifiedBy}</p>
                              <p>{payment.verifiedAt ? new Date(payment.verifiedAt).toLocaleDateString('en-IN') : ''}</p>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
