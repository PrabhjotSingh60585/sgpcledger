'use client';

import * as React from 'react';
import { Suspense, useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { 
  ArrowLeft, 
  Building2, 
  CheckCircle2, 
  GraduationCap, 
  Loader2, 
  Phone, 
  Send,
  CreditCard,
  MapPin,
  User,
  Mail,
  Lock,
  ExternalLink
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { SGPC_SCHOOLS_DIRECTORY, isSchoolPortalActive, fetchLiveSchoolsDirectory, SgpcSchoolDirectoryItem } from '@/lib/sgpc-schools-directory';

export const dynamic = 'force-dynamic';

function SchoolEnquiryForm({ forceCollege = false }: { forceCollege?: boolean }) {
  const params = useSearchParams();
  const prefilledSchool = params?.get('school') || '';
  const prefilledBranchId = params?.get('branchId') || '';

  const [schools, setSchools] = React.useState<SgpcSchoolDirectoryItem[]>(SGPC_SCHOOLS_DIRECTORY);

  const isCollegeEnquiry = forceCollege || params?.get('institutionType') === 'college';

  React.useEffect(() => {
    Promise.all([
      fetchLiveSchoolsDirectory(),
      fetch('/api/colleges-directory', { cache: 'no-store' }).then((response) => response.ok ? response.json() : { colleges: [] }).catch(() => ({ colleges: [] })),
    ]).then(([schoolList, collegeData]) => {
      const collegeOptions = (Array.isArray(collegeData?.colleges) ? collegeData.colleges : []).map((college: any) => ({
        id: college.id,
        name: college.branchName || college.name || 'SGPC College',
        branchId: college.id,
        address: college.address || '',
        district: college.district || college.city || '',
        state: 'Punjab',
        principal: college.principalName || college.headOfBranch || '',
        email: college.contactEmail || college.email || '',
        mobile: college.contactPhone || college.phone || '',
        badge: 'SGPC College',
        hasActiveFeePortal: false,
      })) as SgpcSchoolDirectoryItem[];
      setSchools(isCollegeEnquiry ? collegeOptions : (Array.isArray(schoolList) ? schoolList : []));
    });
  }, [isCollegeEnquiry]);

  const [form, setForm] = React.useState({
    studentName: '',
    parentName: '',
    phone: '',
    email: '',
    schoolName: prefilledSchool,
    branchId: prefilledBranchId,
    classApplyingFor: '',
    previousQualification: '',
    universityAffiliation: '',
    institutionType: isCollegeEnquiry ? 'college' : 'school',
    city: '',
    message: '',
    consentToContact: true,
    website: '',
  });
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState('');
  const [error, setError] = React.useState('');

  // Find matching school in directory
  const matchedSchool = useMemo(() => {
    if (form.branchId) {
      const match = schools.find(s => s.branchId === form.branchId);
      if (match) return match;
    }
    if (form.schoolName) {
      const clean = form.schoolName.trim().toLowerCase();
      return schools.find(s => s.name.toLowerCase().includes(clean)) || null;
    }
    return null;
  }, [form.branchId, form.schoolName]);

  const hasPortal = isSchoolPortalActive(matchedSchool);

  const update = (key: string, value: string | boolean) => setForm(prev => ({ ...prev, [key]: value }));

  const onSelectSchool = (schoolName: string) => {
    const found = schools.find(s => s.name === schoolName);
    setForm(prev => ({
      ...prev,
      schoolName: schoolName,
      branchId: (found && found.branchId) ? found.branchId : '',
    }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/school-inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, institutionType: isCollegeEnquiry ? 'college' : 'school', courseInterest: isCollegeEnquiry ? form.classApplyingFor : '' }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Submission failed.');
      setDone(result.inquiryNo || 'Submitted');
    } catch (e: any) {
      setError(e.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100">
      <div className="mx-auto max-w-3xl space-y-6">
        
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between">
          <Link href={isCollegeEnquiry ? "/#colleges-directory" : "/#schools-directory"} className="inline-flex items-center gap-2 text-sm text-amber-300 hover:text-amber-200">
            <ArrowLeft className="h-4 w-4" /> Back to {isCollegeEnquiry ? "Colleges" : "Schools"} Directory
          </Link>
          {hasPortal ? (
            <Link href={`/pay?branchId=${matchedSchool?.branchId}&school=${encodeURIComponent(form.schoolName)}`} className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1 font-semibold">
              <CreditCard className="h-3.5 w-3.5" /> Fee Payment Portal &rarr;
            </Link>
          ) : (
            <span className="text-xs text-slate-500 flex items-center gap-1">
              <Lock className="h-3 w-3" /> Fee Portal Pending Branch Setup
            </span>
          )}
        </div>

        {/* Hero Banner */}
        <div className="rounded-3xl border border-amber-400/20 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/50 p-6 md:p-9 shadow-xl">
          <div className="flex items-center gap-3 text-amber-300">
            <GraduationCap className="h-8 w-8" />
            <span className="text-xs font-black uppercase tracking-[.2em]">{isCollegeEnquiry ? "College Admission Enquiry Desk" : "School Admission Enquiry Desk"}</span>
          </div>
          <h1 className="mt-4 text-3xl font-black md:text-4xl text-white">{isCollegeEnquiry ? "Find the right SGPC college" : "Find the right SGPC school"}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
            Share your contact details and the institution you are interested in. The selected institution office can follow up with you about admissions, visits, and session schedules.
          </p>
        </div>

        {/* Selected School Highlight Card */}
        {matchedSchool && (
          <div className="bg-gradient-to-r from-amber-950/30 via-slate-900 to-amber-950/20 border border-amber-500/30 rounded-2xl p-4 sm:p-5 shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-300">
                <Building2 className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge className="bg-amber-500/20 text-amber-300 border-amber-400/30 text-[9px] font-bold uppercase py-0 px-2">
                    {isCollegeEnquiry ? "Preselected College" : "Preselected School"}
                  </Badge>
                  <span className="text-[10px] text-slate-400">{matchedSchool.district}</span>
                </div>
                <h2 className="text-sm sm:text-base font-bold text-white">{matchedSchool.name}</h2>
                <p className="text-xs text-slate-300 flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-amber-400" /> {matchedSchool.address}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-amber-200/80 pt-0.5">
                  <span>Principal: {matchedSchool.principal}</span>
                  {matchedSchool.mobile && <span>• Tel: {matchedSchool.mobile}</span>}
                </div>
              </div>
            </div>

            {/* Fee portal button ONLY if branch has an active registered ID */}
            {hasPortal ? (
              <Link 
                href={`/pay?branchId=${matchedSchool.branchId}&school=${encodeURIComponent(matchedSchool.name)}`}
                className="shrink-0"
              >
                <Button size="sm" variant="outline" className="border-sky-500/30 text-sky-300 hover:bg-sky-500/10 text-xs gap-1.5 h-8">
                  <CreditCard className="h-3.5 w-3.5" /> Pay School Fees
                </Button>
              </Link>
            ) : (
              <div className="shrink-0 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-400 flex items-center gap-1.5">
                <Lock className="h-3 w-3 text-slate-400" />
                <span>Portal Pending Branch ID</span>
              </div>
            )}
          </div>
        )}

        {done ? (
          <Card className="border-emerald-500/30 bg-emerald-950/30 text-white shadow-2xl">
            <CardContent className="p-8 text-center space-y-4">
              <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-400" />
              <h2 className="text-2xl font-black">Enquiry Submitted Successfully</h2>
              <p className="text-slate-300 max-w-md mx-auto text-sm leading-relaxed">
                Your official enquiry reference number is <strong className="text-emerald-300 font-mono text-base">{done}</strong>. The {isCollegeEnquiry ? 'college admissions' : 'school admissions'} desk has received your request.
              </p>

              {/* Action buttons following submission */}
              <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
                {hasPortal ? (
                  <Link href={`/pay?branchId=${matchedSchool?.branchId}&school=${encodeURIComponent(form.schoolName)}`}>
                    <Button className="w-full sm:w-auto bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase tracking-wider h-11 gap-2 shadow-lg shadow-amber-500/20">
                      <CreditCard className="h-4 w-4" /> Register &amp; Pay Fees via Portal
                    </Button>
                  </Link>
                ) : (
                  <div className="text-xs text-slate-400 italic">
                    Fee portal features will become available once this branch receives its registered portal ID.
                  </div>
                )}

                <Button 
                  onClick={() => {
                    setDone('');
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
                  }} 
                  variant="outline"
                  className="w-full sm:w-auto border-slate-700 text-slate-300 hover:bg-slate-800 text-xs h-11"
                >
                  Submit Another Enquiry
                </Button>
              </div>

              <div className="pt-2">
                <Link href={isCollegeEnquiry ? "/#colleges-directory" : "/#schools-directory"} className="text-xs text-amber-300 hover:underline">
                  &larr; Back to {isCollegeEnquiry ? "colleges" : "all 53 schools"} directory
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-white/10 bg-white text-slate-900 shadow-2xl">
            <CardHeader className="border-b border-slate-100 pb-4">
              <CardTitle className="text-xl font-bold">{isCollegeEnquiry ? 'Student &amp; Guardian Details' : 'Student &amp; Parent Details'}</CardTitle>
              <CardDescription>
                Fields marked * are required. The {isCollegeEnquiry ? 'college' : 'school'} office will contact you using the details provided.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase text-slate-700">Student name *</Label>
                  <Input
                    required
                    minLength={2}
                    maxLength={120}
                    value={form.studentName}
                    onChange={e => update('studentName', e.target.value)}
                    placeholder="Student full name"
                    className="h-10 text-sm"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase text-slate-700">Parent / Guardian name *</Label>
                  <Input
                    required
                    minLength={2}
                    maxLength={120}
                    value={form.parentName}
                    onChange={e => update('parentName', e.target.value)}
                    placeholder="Parent or guardian name"
                    className="h-10 text-sm"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase text-slate-700">Mobile number *</Label>
                  <Input
                    required
                    type="tel"
                    minLength={10}
                    maxLength={20}
                    value={form.phone}
                    onChange={e => update('phone', e.target.value)}
                    placeholder="10-digit mobile number"
                    className="h-10 text-sm"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase text-slate-700">Email address</Label>
                  <Input
                    type="email"
                    maxLength={160}
                    value={form.email}
                    onChange={e => update('email', e.target.value)}
                    placeholder="parent@example.com"
                    className="h-10 text-sm"
                  />
                </div>

                {/* School of Interest with Dropdown selection & text fallback */}
                <div className="space-y-2 sm:col-span-2">
                  <Label className="text-xs font-bold uppercase text-slate-700 flex items-center justify-between">
                    <span>{isCollegeEnquiry ? 'College of interest *' : 'School of interest *'}</span>
                    <span className="text-[11px] font-normal text-slate-500">{isCollegeEnquiry ? 'Choose from SGPC colleges' : 'Choose from SGPC schools'}</span>
                  </Label>
                  <select
                    value={form.schoolName}
                    onChange={(e) => onSelectSchool(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                  >
                    <option value="">{isCollegeEnquiry ? '-- Select an SGPC College --' : '-- Select an SGPC School --'}</option>
                    {schools.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name} ({s.district}){s.hasActiveFeePortal ? ' [Portal Active]' : ''}
                      </option>
                    ))}
                  </select>
                  {/* Or custom input if not matching */}
                  <Input
                    required
                    maxLength={180}
                    value={form.schoolName}
                    onChange={e => update('schoolName', e.target.value)}
                    placeholder={isCollegeEnquiry ? 'Or type college name' : 'Or type custom school name'}
                    className="h-10 text-sm mt-1"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase text-slate-700">{isCollegeEnquiry ? 'Course / Programme interested in *' : 'Class applying for *'}</Label>
                  <Input
                    required
                    maxLength={60}
                    value={form.classApplyingFor}
                    onChange={e => update('classApplyingFor', e.target.value)}
                    placeholder={isCollegeEnquiry ? 'e.g. B.A., B.Com, B.Ed, B.Sc, M.A., Diploma' : 'e.g. Nursery, Class 1, Class 11 (Commerce)'}
                    className="h-10 text-sm"
                  />
                </div>
                {isCollegeEnquiry && <>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase text-slate-700">Previous qualification *</Label>
                    <Input required maxLength={120} value={form.previousQualification} onChange={e => update('previousQualification', e.target.value)} placeholder="e.g. Class 12 (Arts), Graduation, Diploma" className="h-10 text-sm" />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase text-slate-700">University / Affiliation (if known)</Label>
                    <Input maxLength={160} value={form.universityAffiliation} onChange={e => update('universityAffiliation', e.target.value)} placeholder="Preferred university or affiliation" className="h-10 text-sm" />
                  </div>
                </>}
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase text-slate-700">City / Village / District</Label>
                  <Input
                    maxLength={100}
                    value={form.city}
                    onChange={e => update('city', e.target.value)}
                    placeholder="Your residential location"
                    className="h-10 text-sm"
                  />
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <Label className="text-xs font-bold uppercase text-slate-700">Message / Any specific query</Label>
                  <Textarea
                    maxLength={1000}
                    rows={3}
                    value={form.message}
                    onChange={e => update('message', e.target.value)}
                    placeholder={isCollegeEnquiry ? 'e.g. Course details, eligibility, hostel, fee structure, scholarship or admission process...' : 'e.g. Inquiring about transport facility, science stream subjects, hostel or fee schedule...'}
                    className="text-sm"
                  />
                </div>

                {/* Honeypot field for spam prevention */}
                <input
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={form.website}
                  onChange={e => update('website', e.target.value)}
                  className="hidden"
                  aria-hidden="true"
                />

                <div className="flex items-center gap-2 sm:col-span-2 text-xs text-slate-600">
                  <input
                    id="consent"
                    type="checkbox"
                    checked={Boolean(form.consentToContact)}
                    onChange={e => update('consentToContact', e.target.checked)}
                    className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                  />
                  <label htmlFor="consent">
                    I agree to be contacted by the SGPC {isCollegeEnquiry ? 'college' : 'school'} administration regarding this enquiry.
                  </label>
                </div>

                {error && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 sm:col-span-2">
                    {error}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 sm:col-span-2 border-t border-slate-100">
                  <Button
                    type="submit"
                    disabled={busy || !form.consentToContact}
                    className="w-full sm:w-auto bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-8 h-11 text-xs uppercase tracking-wider gap-2 shadow-lg shadow-amber-500/20"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Submitting...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" /> Submit {isCollegeEnquiry ? 'College' : 'School'} Admission Enquiry
                      </>
                    )}
                  </Button>
                  
                  {/* Secondary Option for Fee Payment: only if branch portal is active */}
                  {hasPortal ? (
                    <Link 
                      href={`/pay?branchId=${matchedSchool?.branchId}&school=${encodeURIComponent(form.schoolName)}`}
                      className="flex items-center gap-1.5 text-xs text-slate-600 hover:text-amber-600 font-medium"
                    >
                      <CreditCard className="h-4 w-4 text-amber-500" />
                      <span>Existing student? <strong>Proceed to Fee Portal &rarr;</strong></span>
                    </Link>
                  ) : (
                    <span className="text-xs text-slate-400 italic">
                      Portal setup pending branch ID
                    </span>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        <p className="text-center text-xs text-slate-500">
          Submitting this enquiry does not require an immediate fee payment. The {isCollegeEnquiry ? 'college' : 'school'} office will contact you with admission verification instructions.
        </p>
      </div>
    </main>
  );
}

export function CollegeEnquiryPage() {
  return <Suspense fallback={<main className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100 flex items-center justify-center"><div className="flex items-center gap-3 text-sky-300"><Loader2 className="h-6 w-6 animate-spin" /><span className="text-sm font-bold">Loading college admission enquiry desk...</span></div></main>}><SchoolEnquiryForm forceCollege /></Suspense>;
}

export default function SchoolEnquiryPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100 flex items-center justify-center">
          <div className="flex items-center gap-3 text-amber-300">
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="text-sm font-bold">Loading admission enquiry desk...</span>
          </div>
        </main>
      }
    >
      <SchoolEnquiryForm />
    </Suspense>
  );
}
