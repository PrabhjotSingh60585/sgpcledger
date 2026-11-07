'use client';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { GraduationCap, MapPin, Phone, Mail, Search } from 'lucide-react';

type College = { id:string; branchName?:string; name?:string; city?:string; district?:string; state?:string; region?:string; universityAffiliation?:string; mainHead?:string; address?:string; contactPhone?:string; phone?:string; contactEmail?:string; email?:string; principalName?:string; headOfBranch?:string; website?:string };

export function CollegesDirectorySection() {
  const [colleges,setColleges] = useState<College[]>([]);
  const [loading,setLoading] = useState(true);
  const [query,setQuery] = useState('');
  const [selectedRegion,setSelectedRegion] = useState('ALL');
  const [selectedUniversity,setSelectedUniversity] = useState('ALL');
  const regions = useMemo(() => Array.from(new Set(colleges.map(x => x.region || x.state || x.district).filter(Boolean))).sort(),[colleges]);
  const universities = useMemo(() => Array.from(new Set(colleges.map(x => x.universityAffiliation || x.mainHead).filter(Boolean))).sort(),[colleges]);
  useEffect(() => {
    let active = true;
    fetch('/api/colleges-directory',{cache:'no-store'})
      .then(r => r.ok ? r.json() : Promise.reject(new Error('Load failed')))
      .then(data => { if(active && Array.isArray(data.colleges)) setColleges(data.colleges); })
      .catch(error => console.error('[CollegesDirectorySection]',error))
      .finally(() => { if(active) setLoading(false); });
    return () => { active = false; };
  },[]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return colleges.filter(x => (!q || [x.branchName,x.name,x.city,x.district,x.address,x.region,x.state,x.universityAffiliation,x.mainHead].some(v => String(v || '').toLowerCase().includes(q))) && (selectedRegion === 'ALL' || (x.region || x.state || x.district) === selectedRegion) && (selectedUniversity === 'ALL' || (x.universityAffiliation || x.mainHead) === selectedUniversity));
  },[colleges,query,selectedRegion,selectedUniversity]);
  return (
    <section id="colleges-directory" className="relative z-10 py-20 bg-gradient-to-b from-sky-50 via-white to-indigo-50 dark:from-[#001923] dark:via-[#00171f] dark:to-[#001923] border-y border-sky-200/70 dark:border-sky-900/40">
      <div className="mx-auto w-full max-w-[2560px] px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
        <div className="mx-auto mb-12 max-w-4xl space-y-4 text-center">
          <Badge className="border border-sky-300 bg-sky-100 px-4 py-1 text-[11px] font-bold uppercase tracking-widest text-sky-900">SGPC Higher Education Network · {colleges.length} Colleges</Badge>
          <h2 className="text-3xl font-black uppercase tracking-tight text-slate-950 dark:text-white sm:text-5xl">Our <span className="text-sky-700 dark:text-sky-400">Colleges</span></h2>
          <p className="text-sm font-semibold leading-relaxed text-slate-700 dark:text-slate-300 sm:text-base">Browse SGPC colleges by region and university affiliation. Search by college, location, or university.</p>
          <div className="mx-auto flex max-w-xl items-center gap-2 rounded-2xl border border-sky-200 bg-white p-2 shadow-sm dark:border-white/10 dark:bg-slate-900">
            <Search className="ml-2 h-4 w-4 text-sky-600" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search college, city or district..." className="h-10 min-w-0 flex-1 bg-transparent px-2 text-sm text-slate-900 outline-none dark:text-white" />
          </div>
          <div className="mx-auto mt-3 grid max-w-2xl grid-cols-1 gap-2 sm:grid-cols-2">
            <select aria-label="Filter colleges by region" value={selectedRegion} onChange={e => setSelectedRegion(e.target.value)} className="h-11 rounded-xl border border-sky-200 bg-white px-3 text-sm font-semibold text-slate-800 dark:border-white/10 dark:bg-slate-900 dark:text-white">
              <option value="ALL">All Regions</option>{regions.map(region => <option key={region} value={region}>{region}</option>)}
            </select>
            <select aria-label="Filter colleges by university" value={selectedUniversity} onChange={e => setSelectedUniversity(e.target.value)} className="h-11 rounded-xl border border-sky-200 bg-white px-3 text-sm font-semibold text-slate-800 dark:border-white/10 dark:bg-slate-900 dark:text-white">
              <option value="ALL">All Universities</option>{universities.map(university => <option key={university} value={university}>{university}</option>)}
            </select>
          </div>
          <p className="mt-3 text-xs font-bold text-slate-500">{filtered.length} of {colleges.length} colleges</p>
        </div>
        {loading ? <p className="py-10 text-center text-sm font-semibold text-slate-500">Loading registered colleges…</p> :
          filtered.length === 0 ? <div className="mx-auto max-w-2xl rounded-3xl border border-dashed border-sky-300 bg-white/80 p-10 text-center dark:bg-slate-900/70">
            <GraduationCap className="mx-auto mb-3 h-10 w-10 text-sky-500" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">{colleges.length ? 'No colleges match your search' : 'College directory is being updated'}</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Try changing the search, region, or university filters.</p>
          </div> :
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map(college => {
              const name = college.branchName || college.name || 'SGPC College';
              const phone = college.contactPhone || college.phone;
              const email = college.contactEmail || college.email;
              const location = college.address || [college.city,college.district].filter(Boolean).join(', ');
              const enquiry = '/school-enquiry?school=' + encodeURIComponent(name) + '&branchId=' + encodeURIComponent(college.id) + '&institutionType=college';
              return <article key={college.id} className="overflow-hidden rounded-3xl border border-sky-200 bg-white shadow-lg transition hover:-translate-y-1 hover:shadow-xl dark:border-white/10 dark:bg-slate-900">
                <div className="space-y-3 p-5">
                  <h3 className="text-lg font-black leading-snug text-slate-950 dark:text-white">{name}</h3>
                  {location && <p className="flex items-start gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />{location}</p>}
                  {(college.region || college.state) && <p className="text-xs font-bold text-slate-500">Region: {college.region || college.state}</p>}
                  {(college.universityAffiliation || college.mainHead) && <p className="text-xs font-bold text-sky-700 dark:text-sky-300">University: {college.universityAffiliation || college.mainHead}</p>}
                  {(college.principalName || college.headOfBranch) && <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Principal / Head: {college.principalName || college.headOfBranch}</p>}
                  {phone && <a href={'tel:' + phone.replace(/[^0-9+]/g,'')} className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300"><Phone className="h-4 w-4 text-emerald-600" />{phone}</a>}
                  {email && <a href={'mailto:' + email} className="flex items-center gap-2 break-all text-xs font-semibold text-slate-700 dark:text-slate-300"><Mail className="h-4 w-4 text-sky-600" />{email}</a>}
                  <Link href={enquiry} className="block pt-2"><Button className="w-full bg-sky-700 font-bold text-white hover:bg-sky-800"><GraduationCap className="mr-2 h-4 w-4" />College Admission Enquiry</Button></Link>
                  {college.website && <a href={college.website} target="_blank" rel="noreferrer" className="block text-center text-xs font-bold text-sky-700 hover:underline dark:text-sky-300">Visit college website</a>}
                </div>
              </article>;
            })}
          </div>}
      </div>
    </section>
  );
}
