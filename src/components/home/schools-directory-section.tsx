'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { 
  Building2, 
  Search, 
  MapPin, 
  Phone, 
  Mail, 
  User, 
  GraduationCap, 
  CreditCard, 
  ExternalLink, 
  ChevronRight, 
  Sparkles, 
  ShieldCheck, 
  Filter,
  CheckCircle2,
  X
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SGPC_SCHOOLS_DIRECTORY, SGPC_DISTRICTS, SgpcSchoolDirectoryItem } from '@/lib/sgpc-schools-directory';

export function SchoolsDirectorySection() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('ALL');
  const [displayLimit, setDisplayLimit] = useState<number>(12);

  // Filter schools based on search query and selected district
  const filteredSchools = useMemo(() => {
    return SGPC_SCHOOLS_DIRECTORY.filter((school) => {
      const query = searchQuery.trim().toLowerCase();
      const matchesSearch = 
        !query ||
        school.name.toLowerCase().includes(query) ||
        school.address.toLowerCase().includes(query) ||
        school.district.toLowerCase().includes(query) ||
        school.principal.toLowerCase().includes(query) ||
        school.email.toLowerCase().includes(query) ||
        school.mobile.toLowerCase().includes(query) ||
        school.branchId.toLowerCase().includes(query);

      const matchesDistrict = 
        selectedDistrict === 'ALL' || 
        school.district.toLowerCase() === selectedDistrict.toLowerCase();

      return matchesSearch && matchesDistrict;
    });
  }, [searchQuery, selectedDistrict]);

  const visibleSchools = filteredSchools.slice(0, displayLimit);
  const hasMore = filteredSchools.length > displayLimit;

  return (
    <section id="schools-directory" className="relative z-10 py-24 bg-gradient-to-b from-[#00171f] via-[#021d28] to-[#00171f] border-y border-amber-500/25">
      <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
        
        {/* Section Header */}
        <div className="text-center space-y-4 max-w-4xl mx-auto mb-14">
          <Badge className="bg-amber-500/15 border-amber-500/30 text-amber-300 uppercase tracking-widest text-[10px] py-1 px-3 font-bold">
            SGPC Institutional Network • 53 Schools &amp; Colleges • ਸਕੂਲ ਡਾਇਰੈਕਟਰੀ
          </Badge>
          <h2 className="text-3xl sm:text-5xl font-black uppercase text-white tracking-tight">
            Our Educational <span className="text-amber-400">Institutions Directory</span>
          </h2>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Explore the comprehensive directory of 53 Senior Secondary, High, and Public Schools managed under the Directorate of Education, Shiromani Gurdwara Parbandhak Committee. Click any school to open its direct <span className="text-amber-300 font-semibold">Admission Enquiry</span> or access the <span className="text-sky-300 font-semibold">Online Fee Payment Portal</span>.
          </p>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="bg-slate-900/80 backdrop-blur-md border border-amber-500/20 rounded-3xl p-5 sm:p-7 shadow-2xl mb-10 max-w-6xl mx-auto">
          <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
            
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="absolute left-4 top-3.5 h-4 w-4 text-amber-400" />
              <Input
                type="text"
                placeholder="Search school name, principal, city, email or phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-11 bg-slate-950/90 border-slate-700 text-white placeholder:text-slate-400 h-11 text-sm focus-visible:ring-amber-500 rounded-2xl"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-3 text-slate-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>

            {/* Quick Count Badge */}
            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
              <div className="text-xs text-slate-400 font-medium">
                Showing <strong className="text-amber-400">{filteredSchools.length}</strong> of {SGPC_SCHOOLS_DIRECTORY.length} institutions
              </div>
              {(searchQuery || selectedDistrict !== 'ALL') && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedDistrict('ALL');
                  }}
                  className="text-xs text-slate-400 hover:text-amber-300 h-8 px-2"
                >
                  Reset filters
                </Button>
              )}
            </div>
          </div>

          {/* District Filter Badges */}
          <div className="mt-5 pt-4 border-t border-slate-800">
            <div className="flex items-center gap-2 mb-2 text-xs font-semibold text-slate-400">
              <Filter className="h-3.5 w-3.5 text-amber-400" />
              <span>Filter by District / Region:</span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-700">
              <button
                type="button"
                onClick={() => setSelectedDistrict('ALL')}
                className={`text-xs px-3 py-1 rounded-full font-medium transition-all ${
                  selectedDistrict === 'ALL'
                    ? 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                    : 'bg-slate-950 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800'
                }`}
              >
                All Regions ({SGPC_SCHOOLS_DIRECTORY.length})
              </button>
              {SGPC_DISTRICTS.map((dist) => {
                const count = SGPC_SCHOOLS_DIRECTORY.filter(s => s.district === dist).length;
                return (
                  <button
                    key={dist}
                    type="button"
                    onClick={() => setSelectedDistrict(dist)}
                    className={`text-xs px-3 py-1 rounded-full font-medium transition-all ${
                      selectedDistrict === dist
                        ? 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                        : 'bg-slate-950 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800'
                    }`}
                  >
                    {dist} ({count})
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Directory Grid */}
        {visibleSchools.length === 0 ? (
          <div className="text-center py-16 bg-slate-900/40 border border-dashed border-slate-800 rounded-3xl max-w-xl mx-auto space-y-3">
            <Building2 className="h-10 w-10 text-slate-600 mx-auto" />
            <h3 className="text-lg font-bold text-white">No schools matched your search</h3>
            <p className="text-xs text-slate-400">Try adjusting your keyword or reset the district filter.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setSelectedDistrict('ALL');
              }}
              className="text-amber-400 border-amber-500/30 hover:bg-amber-500/10"
            >
              Show all 53 institutions
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-4 gap-5">
            {visibleSchools.map((school) => {
              const enquiryUrl = `/school-enquiry?school=${encodeURIComponent(school.name)}&branchId=${school.branchId}`;
              const feePortalUrl = `/pay?branchId=${school.branchId}&school=${encodeURIComponent(school.name)}`;

              return (
                <div
                  key={school.id}
                  className="group relative flex flex-col justify-between rounded-3xl bg-slate-900/80 border border-slate-800 hover:border-amber-400/50 p-5 transition-all duration-300 hover:shadow-xl hover:shadow-amber-500/5 hover:-translate-y-1"
                >
                  {/* Top Bar: Badge & District */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <Badge className="bg-amber-500/15 border-amber-500/30 text-amber-300 text-[10px] font-semibold py-0.5 px-2 truncate max-w-[170px]">
                        {school.badge || 'SGPC Institution'}
                      </Badge>
                      <span className="text-[10px] font-bold text-slate-400 bg-slate-950 px-2 py-0.5 rounded-full border border-slate-800 shrink-0">
                        {school.district}
                      </span>
                    </div>

                    {/* School Name with Click to Enquiry */}
                    <Link
                      href={enquiryUrl}
                      className="block group-hover:text-amber-300 transition-colors"
                      title={`Click to open Admission Enquiry for ${school.name}`}
                    >
                      <h3 className="text-sm font-black text-white leading-snug line-clamp-2">
                        {school.name}
                      </h3>
                    </Link>

                    {/* Address */}
                    <div className="flex items-start gap-1.5 mt-2 text-slate-400 text-xs">
                      <MapPin className="h-3.5 w-3.5 text-amber-400/80 shrink-0 mt-0.5" />
                      <span className="line-clamp-2 text-[11px] leading-relaxed">
                        {school.address}
                      </span>
                    </div>

                    {/* Metadata Compact Rows */}
                    <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-2 text-xs">
                      
                      {/* Principal */}
                      <div className="flex items-center gap-2 text-slate-300">
                        <User className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                        <span className="text-[11px] font-medium truncate" title={school.principal}>
                          {school.principal || 'Principal / Incharge'}
                        </span>
                      </div>

                      {/* Email */}
                      {school.email && (
                        <div className="flex items-center gap-2 text-slate-300">
                          <Mail className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                          <a
                            href={`mailto:${school.email}`}
                            className="text-[11px] text-slate-400 hover:text-amber-300 truncate transition-colors"
                            title={`Email: ${school.email}`}
                          >
                            {school.email.toLowerCase()}
                          </a>
                        </div>
                      )}

                      {/* Mobile Phone */}
                      {school.mobile && (
                        <div className="flex items-center gap-2 text-slate-300">
                          <Phone className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                          <a
                            href={`tel:${school.mobile.replace(/[^0-9+]/g, '')}`}
                            className="text-[11px] text-slate-400 hover:text-emerald-300 font-mono transition-colors"
                            title={`Call: ${school.mobile}`}
                          >
                            {school.mobile}
                          </a>
                        </div>
                      )}

                      {/* Branch ID */}
                      <div className="text-[10px] text-slate-500 font-mono pt-1">
                        Ref: <span className="text-slate-400">{school.branchId}</span>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-5 pt-3 border-t border-slate-800/80 flex flex-col gap-2">
                    <Link href={enquiryUrl} className="w-full">
                      <Button
                        size="sm"
                        className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs h-9 gap-1.5 shadow-md shadow-amber-500/10"
                      >
                        <GraduationCap className="h-3.5 w-3.5" /> Admission Enquiry
                      </Button>
                    </Link>

                    <Link href={feePortalUrl} className="w-full">
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full border-slate-700 bg-slate-950 text-slate-300 hover:border-sky-500/50 hover:bg-slate-800 hover:text-sky-300 text-xs h-8 gap-1.5 font-medium transition-colors"
                      >
                        <CreditCard className="h-3.5 w-3.5 text-sky-400" /> Fee Payment Portal
                      </Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Load More or Show All Toggle */}
        {hasMore && (
          <div className="mt-12 text-center">
            <Button
              onClick={() => setDisplayLimit((prev) => prev + 16)}
              className="bg-slate-900 border border-amber-500/30 text-amber-300 hover:bg-amber-500 hover:text-slate-950 font-bold px-8 h-12 rounded-2xl shadow-xl transition-all"
            >
              Load More Institutions ({filteredSchools.length - displayLimit} remaining)
            </Button>
          </div>
        )}

        {/* Quick Institutional Callout Footer */}
        <div className="mt-16 bg-gradient-to-r from-amber-950/20 via-slate-900/60 to-amber-950/20 border border-amber-500/20 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 max-w-5xl mx-auto">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-300">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <div>
              <h4 className="text-base font-bold text-white">Central Directorate Oversight</h4>
              <p className="text-xs text-slate-300 mt-1 max-w-xl leading-relaxed">
                All 53 institutions follow the standardized SGPC curriculum, double-entry financial audit norms, and automated digital fee settlement ledgers.
              </p>
            </div>
          </div>
          <Link href="/school-enquiry">
            <Button className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider px-6 h-11 shrink-0">
              General Admission Desk &rarr;
            </Button>
          </Link>
        </div>

      </div>
    </section>
  );
}

