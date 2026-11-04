'use client';

import * as React from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Building2, CheckCircle2, GraduationCap, Loader2, Phone, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export const dynamic = 'force-dynamic';

function SchoolEnquiryForm() {
  const params = useSearchParams();
  const [form, setForm] = React.useState({
    studentName: '',
    parentName: '',
    phone: '',
    email: '',
    schoolName: params?.get('school') || '',
    branchId: params?.get('branchId') || '',
    classApplyingFor: '',
    city: '',
    message: '',
    consentToContact: true,
    website: '',
  });
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState('');
  const [error, setError] = React.useState('');

  const update = (key: string, value: string | boolean) => setForm(prev => ({ ...prev, [key]: value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/school-inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Submission failed.');
      setDone(result.inquiryNo || 'Submitted');
      setForm(prev => ({
        ...prev,
        studentName: '',
        parentName: '',
        phone: '',
        email: '',
        classApplyingFor: '',
        city: '',
        message: '',
      }));
    } catch (e: any) {
      setError(e.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href="/" className="inline-flex items-center gap-2 text-sm text-amber-300 hover:text-amber-200">
          <ArrowLeft className="h-4 w-4" /> Back to SGPC Ledger
        </Link>
        <div className="rounded-3xl border border-amber-400/20 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/50 p-6 md:p-9">
          <div className="flex items-center gap-3 text-amber-300">
            <GraduationCap className="h-8 w-8" />
            <span className="text-xs font-black uppercase tracking-[.2em]">School Admission Enquiry</span>
          </div>
          <h1 className="mt-4 text-3xl font-black md:text-4xl">Find the right SGPC school</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
            Share your contact details and the school you are interested in. The selected school office can follow up with you about admissions and visits.
          </p>
        </div>

        {done ? (
          <Card className="border-emerald-500/30 bg-emerald-950/30 text-white">
            <CardContent className="p-8 text-center space-y-3">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
              <h2 className="text-2xl font-black">Enquiry submitted</h2>
              <p className="text-slate-300">
                Your reference number is <strong>{done}</strong>. Please keep it for future communication.
              </p>
              <Button onClick={() => setDone('')} className="mt-3">
                Submit another enquiry
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-white/10 bg-white text-slate-900">
            <CardHeader>
              <CardTitle>Student &amp; Parent Details</CardTitle>
              <CardDescription>
                Fields marked * are required. The school may contact you using the details provided.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Student name *</Label>
                  <Input
                    required
                    minLength={2}
                    maxLength={120}
                    value={form.studentName}
                    onChange={e => update('studentName', e.target.value)}
                    placeholder="Student full name"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Parent / Guardian name *</Label>
                  <Input
                    required
                    minLength={2}
                    maxLength={120}
                    value={form.parentName}
                    onChange={e => update('parentName', e.target.value)}
                    placeholder="Parent or guardian"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Mobile number *</Label>
                  <Input
                    required
                    type="tel"
                    minLength={10}
                    maxLength={20}
                    value={form.phone}
                    onChange={e => update('phone', e.target.value)}
                    placeholder="10-digit contact number"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Email address</Label>
                  <Input
                    type="email"
                    maxLength={160}
                    value={form.email}
                    onChange={e => update('email', e.target.value)}
                    placeholder="name@example.com"
                  />
                </div>
                <div className="space-y-2">
                  <Label>School of interest *</Label>
                  <Input
                    required
                    maxLength={180}
                    value={form.schoolName}
                    onChange={e => update('schoolName', e.target.value)}
                    placeholder="Select the school from the directory"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Class applying for *</Label>
                  <Input
                    required
                    maxLength={60}
                    value={form.classApplyingFor}
                    onChange={e => update('classApplyingFor', e.target.value)}
                    placeholder="e.g. Nursery, Class 6"
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>City / Village</Label>
                  <Input
                    maxLength={100}
                    value={form.city}
                    onChange={e => update('city', e.target.value)}
                    placeholder="Your city or village"
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>Message / Admission requirement</Label>
                  <Textarea
                    maxLength={1500}
                    rows={4}
                    value={form.message}
                    onChange={e => update('message', e.target.value)}
                    placeholder="Tell the school about your enquiry, preferred visit date or any question."
                  />
                </div>
                <div className="hidden">
                  <Label>Website</Label>
                  <Input
                    tabIndex={-1}
                    autoComplete="off"
                    value={form.website}
                    onChange={e => update('website', e.target.value)}
                  />
                </div>
                <label className="sm:col-span-2 flex items-start gap-3 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={form.consentToContact}
                    onChange={e => update('consentToContact', e.target.checked)}
                    className="mt-0.5"
                  />{' '}
                  I agree that the selected school may contact me regarding this enquiry.
                </label>
                {error && (
                  <p role="alert" className="sm:col-span-2 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                    {error}
                  </p>
                )}
                <div className="sm:col-span-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
                  <Button
                    type="submit"
                    disabled={busy}
                    className="h-12 gap-2 bg-amber-500 font-bold text-slate-950 hover:bg-amber-400"
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Submit enquiry
                  </Button>
                  <p className="flex items-center gap-2 text-xs text-slate-500">
                    <Phone className="h-4 w-4" /> School office follow-up
                  </p>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
        <p className="text-center text-xs text-slate-500">
          Submitting this form is an enquiry only and does not confirm admission or reserve a seat.
        </p>
      </div>
    </main>
  );
}

export default function SchoolEnquiryPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100 flex items-center justify-center">
          <div className="flex items-center gap-3 text-amber-300">
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="text-sm font-bold">Loading admission enquiry...</span>
          </div>
        </main>
      }
    >
      <SchoolEnquiryForm />
    </Suspense>
  );
}
