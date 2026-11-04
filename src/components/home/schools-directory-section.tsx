'use client';

import React, { useState, useMemo, useEffect } from 'react';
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
  Lock,
  X,
  Edit,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  SGPC_SCHOOLS_DIRECTORY,
  SGPC_DISTRICTS,
  isSchoolPortalActive,
  SgpcSchoolDirectoryItem,
  fetchLiveSchoolsDirectory,
} from '@/lib/sgpc-schools-directory';
import { useData } from '@/context/data-context';

export function SchoolsDirectorySection() {
  const { currentUser, currentUserProfile, currentUserRole, isSuperAdmin } = useData();

  const userEmail = (currentUser?.email || '').toLowerCase().trim();
  const isAdmin =
    currentUserRole === 'admin' ||
    currentUserProfile?.role === 'admin' ||
    userEmail === 'iadesgpc@gmail.com';

  const isDeveloper =
    Boolean(isSuperAdmin) ||
    String(currentUserProfile?.role || '') === 'developer' ||
    String(currentUserProfile?.role || '') === 'superadmin' ||
    userEmail.includes('prabhjot');

  const canManage = isDeveloper || isAdmin;

  const [schoolsList, setSchoolsList] = useState<SgpcSchoolDirectoryItem[]>(SGPC_SCHOOLS_DIRECTORY);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('ALL');
  const [displayLimit, setDisplayLimit] = useState<number>(12);

  // Load live dynamic schools directory from Firestore / server API
  useEffect(() => {
    let cancelled = false;
    fetchLiveSchoolsDirectory()
      .then((data) => {
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          setSchoolsList(data);
        }
      })
      .catch((err) => console.warn('[SchoolsDirectorySection] Using fallback baseline:', err));

    return () => {
      cancelled = true;
    };
  }, []);

  // Dynamically compute all districts present in directory
  const availableDistricts = useMemo(() => {
    const list = Array.from(new Set(schoolsList.map((s) => s.district).filter(Boolean)));
    return list.sort((a, b) => a.localeCompare(b));
  }, [schoolsList]);

  // Filter schools based on search query and selected district
  const filteredSchools = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return schoolsList.filter((school) => {
      // 1. Comprehensive multi-field search (including district, name, address, principal, email, mobile, branchId)
      const matchesSearch =
        !query ||
        school.name.toLowerCase().includes(query) ||
        school.district.toLowerCase().includes(query) ||
        school.address.toLowerCase().includes(query) ||
        (school.state && school.state.toLowerCase().includes(query)) ||
        school.principal.toLowerCase().includes(query) ||
        school.email.toLowerCase().includes(query) ||
        school.mobile.toLowerCase().includes(query) ||
        (school.branchId && school.branchId.toLowerCase().includes(query));

      // 2. District filter:
      // If user typed a search query targeting a district, allow it across all districts
      const queryMatchesAnyKnownDistrict =
        Boolean(query) &&
        availableDistricts.some(
          (d) => d.toLowerCase().includes(query) || query.includes(d.toLowerCase())
        );

      const matchesDistrict =
        selectedDistrict === 'ALL' ||
        queryMatchesAnyKnownDistrict ||
        school.district.toLowerCase() === selectedDistrict.toLowerCase();

      return matchesSearch && matchesDistrict;
    });
  }, [schoolsList, searchQuery, selectedDistrict, availableDistricts]);

  const visibleSchools = filteredSchools.slice(0, displayLimit);
  const hasMore = filteredSchools.length > displayLimit;

  return (
    <section id="schools-directory" className="relative z-10 py-24 bg-gradient-to-b from-slate-50 via-white to-slate-50 dark:from-[#00141c] dark:via-[#00171f] dark:to-[#00141c] text-slate-900 dark:text-slate-100 border-y border-slate-200/90 dark:border-white/10 shadow-sm">
      <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
        
        {/* Section Header (Light Institutional Theme) */}
        <div className="text-center space-y-4 max-w-4xl mx-auto mb-14">
          <Badge className="bg-amber-100 border border-amber-300 text-amber-900 uppercase tracking-widest text-[11px] py-1 px-3.5 font-bold shadow-sm">
            SGPC Institutional Network • {schoolsList.length} Schools &amp; Colleges • ਸਕੂਲ ਡਾਇਰੈਕਟਰੀ
          </Badge>
          <h2 className="text-3xl sm:text-5xl font-black uppercase text-slate-950 dark:text-white tracking-tight">
            Our Educational <span className="text-amber-700">Institutions Directory</span>
          </h2>
          <p className="text-slate-800 dark:text-slate-300 text-sm sm:text-base font-bold leading-relaxed">
            Explore the comprehensive directory of 53 Senior Secondary, High, and Public Schools managed under the Directorate of Education, Shiromani Gurdwara Parbandhak Committee. Each school operates its unique portal setup from its designated branch. Online fee portal services become accessible once the branch ID is registered in the institutional system.
          </p>

          {/* Admin & Developer Quick Management Banner */}
          {canManage && (
            <div className="pt-2 flex justify-center">
              <Link href="/dashboard/schools-directory">
                <Button className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl shadow-xl gap-2 h-10 px-5">
                  <SlidersHorizontal className="w-4 h-4" />
                  Admin &amp; Developer: Manage School Directory &amp; Branch IDs
                </Button>
              </Link>
            </div>
          )}
        </div>

        {/* Search & Filter Toolbar (All Districts Clearly Visible with High Contrast) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 rounded-3xl p-5 sm:p-7 shadow-2xl mb-10 max-w-6xl mx-auto text-slate-900 dark:text-slate-100">
          <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-center justify-between">
            
            {/* Search Input (Searches District, School Name, City, Principal, Phone, Branch ID) */}
            <div className="relative flex-1">
              <Search className="absolute left-4 top-3.5 h-4 w-4 text-amber-600 dark:text-amber-400" />
              <Input
                type="text"
                placeholder="Search by district (e.g. Amritsar, Patiala, Ludhiana), school name, city, principal, phone or branch ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-11 pr-10 bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 h-11 text-sm focus-visible:ring-amber-500 rounded-2xl"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="Clear search"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>

            {/* District Quick Dropdown & Count Badge */}
            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 flex-wrap">
              {/* Direct District Select Dropdown */}
              <div className="flex items-center gap-1.5">
                <Filter className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <select
                  value={selectedDistrict}
                  onChange={(e) => setSelectedDistrict(e.target.value)}
                  className="h-11 px-3 rounded-2xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-white/10 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-sm"
                  aria-label="Filter by district"
                >
                  <option value="ALL">All Districts ({schoolsList.length})</option>
                  {availableDistricts.map((dist) => {
                    const count = schoolsList.filter((s) => s.district === dist).length;
                    return (
                      <option key={dist} value={dist}>
                        {dist} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-400 font-bold whitespace-nowrap">
                Showing <strong className="text-amber-700 dark:text-amber-400 font-black">{filteredSchools.length}</strong> of {schoolsList.length}
              </div>

              {(searchQuery || selectedDistrict !== 'ALL') && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedDistrict('ALL');
                  }}
                  className="text-xs text-amber-800 dark:text-amber-400 hover:text-amber-900 dark:hover:text-amber-300 hover:bg-amber-100/60 dark:hover:bg-amber-950/40 font-bold h-9 px-3 rounded-xl"
                >
                  Clear Filters
                </Button>
              )}
            </div>
          </div>

          {/* District Pill Bar (All Districts Clearly Visible with Responsive Wrap - No Hidden Districts) */}
          <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                All Districts ({availableDistricts.length} Regions):
              </span>
              {selectedDistrict !== 'ALL' && (
                <button
                  onClick={() => setSelectedDistrict('ALL')}
                  className="text-xs font-bold text-amber-800 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  Reset to All Districts
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-0.5">
              <button
                onClick={() => setSelectedDistrict('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all border ${
                  selectedDistrict === 'ALL'
                    ? 'bg-amber-600 border-amber-600 text-white shadow-md shadow-amber-600/30 scale-[1.02]'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-white/10'
                }`}
              >
                All Regions ({schoolsList.length})
              </button>
              {availableDistricts.map((dist) => {
                const count = schoolsList.filter((s) => s.district === dist).length;
                const isSelected = selectedDistrict.toLowerCase() === dist.toLowerCase();
                const isQueryMatch =
                  Boolean(searchQuery.trim()) &&
                  dist.toLowerCase().includes(searchQuery.trim().toLowerCase());

                return (
                  <button
                    key={dist}
                    onClick={() => setSelectedDistrict(dist)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                      isSelected
                        ? 'bg-amber-600 border-amber-600 text-white shadow-md shadow-amber-600/30 scale-[1.02]'
                        : isQueryMatch
                        ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-400 ring-2 ring-amber-400/50'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/10'
                    }`}
                  >
                    {dist} ({count})
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Directory Grid (Light Crisp Cards with Deep Dark Typography) */}
        {visibleSchools.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-white/10 rounded-3xl max-w-xl mx-auto space-y-3 shadow-xl text-slate-900 dark:text-white">
            <Building2 className="h-10 w-10 text-slate-400 mx-auto" />
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">No schools matched your search</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Try adjusting your keyword or reset the district filter.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setSelectedDistrict('ALL');
              }}
              className="mt-2 text-xs border-amber-400 text-amber-800"
            >
              Reset Filters
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {visibleSchools.map((school) => {
              const hasActivePortal = isSchoolPortalActive(school);
              const hasBranchId = Boolean(school.branchId && school.branchId.trim().length > 0);
              const enquiryUrl = `/school-enquiry?school=${encodeURIComponent(school.name)}${
                school.branchId ? `&branchId=${encodeURIComponent(school.branchId)}` : ''
              }`;
              const payUrl = `/pay?branch=${encodeURIComponent(school.branchId || '')}&schoolName=${encodeURIComponent(school.name)}`;

              return (
                <div
                  key={school.id}
                  className="group relative flex flex-col justify-between rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-amber-400 p-5 transition-all duration-300 shadow-xl hover:shadow-2xl hover:-translate-y-1 text-slate-900 dark:text-slate-100"
                >
                  {/* Top Bar: Badge & District */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <Badge className={`text-[10px] font-bold py-0.5 px-2 truncate max-w-[170px] ${
                        hasActivePortal 
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-300' 
                          : 'bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-700/60 text-amber-800 dark:text-amber-300'
                      }`}>
                        {hasActivePortal ? 'Live Fee Portal' : (school.badge || 'SGPC Institution')}
                      </Badge>
                      
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full border border-slate-200 dark:border-white/10">
                          {school.district}
                        </span>
                        {canManage && (
                          <Link href="/dashboard/schools-directory" title="Edit this school record">
                            <span className="text-[10px] font-bold text-amber-800 bg-amber-100 hover:bg-amber-200 px-1.5 py-0.5 rounded-md border border-amber-300 flex items-center gap-0.5 cursor-pointer">
                              <Edit className="w-2.5 h-2.5" /> Edit
                            </span>
                          </Link>
                        )}
                      </div>
                    </div>

                    {/* School Name with Click to Enquiry */}
                    <Link
                      href={enquiryUrl}
                      className="block group-hover:text-amber-700 transition-colors"
                      title={`Click to open Admission Enquiry for ${school.name}`}
                    >
                      <h3 className="text-sm font-black text-slate-950 dark:text-white leading-snug line-clamp-2">
                        {school.name}
                      </h3>
                    </Link>

                    {/* Address */}
                    <div className="flex items-start gap-1.5 mt-2 text-slate-700 dark:text-slate-400 text-xs font-bold">
                      <MapPin className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span className="line-clamp-2 text-[11px] leading-relaxed">
                        {school.address}
                      </span>
                    </div>

                    {/* Metadata Compact Rows */}
                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/10 space-y-2 text-xs">
                      
                      {/* Principal */}
                      <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-bold">
                        <User className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                        <span className="text-[11px] font-bold truncate" title={school.principal}>
                          {school.principal || 'Principal / Incharge'}
                        </span>
                      </div>

                      {/* Email */}
                      {school.email && (
                        <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-bold">
                          <Mail className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                          <a
                            href={`mailto:${school.email}`}
                            className="text-[11px] text-slate-600 hover:text-amber-700 dark:text-slate-300 dark:hover:text-amber-400 truncate transition-colors font-bold"
                            title={`Email: ${school.email}`}
                          >
                            {school.email.toLowerCase()}
                          </a>
                        </div>
                      )}

                      {/* Mobile Phone */}
                      {school.mobile && (
                        <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-bold">
                          <Phone className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <a
                            href={`tel:${school.mobile.replace(/[^0-9+]/g, '')}`}
                            className="text-[11px] text-slate-700 hover:text-emerald-700 dark:text-slate-300 dark:hover:text-emerald-400 font-mono font-bold transition-colors"
                            title={`Call: ${school.mobile}`}
                          >
                            {school.mobile}
                          </a>
                        </div>
                      )}

                      {/* Branch Setup Status */}
                      <div className="text-[10px] font-mono pt-1">
                        {hasBranchId ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Branch ID: {school.branchId}
                          </span>
                        ) : (
                          <span className="text-slate-400">
                            Branch ID: <span className="italic">Pending Setup</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-5 pt-3 border-t border-slate-100 flex flex-col gap-2">
                    <Link href={enquiryUrl} className="w-full">
                      <Button
                        size="sm"
                        className="w-full bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs h-9 gap-1.5 shadow-md shadow-amber-600/15"
                      >
                        <GraduationCap className="h-3.5 w-3.5" /> Admission Enquiry
                      </Button>
                    </Link>

                    {hasActivePortal ? (
                      <Link href={payUrl} className="w-full">
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full border-emerald-400 text-emerald-900 bg-emerald-50/80 hover:bg-emerald-100 font-bold text-xs h-9 gap-1.5"
                        >
                          <CreditCard className="h-3.5 w-3.5 text-emerald-700" /> Pay Fees Online
                        </Button>
                      </Link>
                    ) : (
                      <div 
                        className="w-full text-center py-2 px-3 text-[11px] font-bold text-slate-500 bg-slate-100 border border-slate-200/90 rounded-xl flex items-center justify-center gap-1.5 cursor-not-allowed select-none"
                        title="Fee payment portal will be activated when this institution is assigned its branch ID by the Directorate"
                      >
                        <Lock className="h-3 w-3 text-slate-400" />
                        Online Fees: Branch Setup Pending
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Load More Button */}
        {hasMore && (
          <div className="mt-12 text-center">
            <Button
              onClick={() => setDisplayLimit((prev) => prev + 16)}
              className="bg-white border-2 border-amber-500 text-amber-800 hover:bg-amber-600 hover:text-white font-bold px-8 h-12 rounded-2xl shadow-xl transition-all"
            >
              Load More Institutions ({filteredSchools.length - displayLimit} remaining)
            </Button>
          </div>
        )}

        {/* Quick Institutional Callout Footer (Light Theme Card on Dark Background) */}
        <div className="mt-16 bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-amber-500/30 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 max-w-5xl mx-auto shadow-2xl text-slate-900 dark:text-slate-100">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="h-14 w-14 rounded-2xl bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0 text-amber-800 shadow-sm">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <div>
              <h4 className="text-base font-black text-slate-950 dark:text-white">
                Official SGPC Directorate of Education Verification
              </h4>
              <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 font-bold leading-relaxed">
                All 53 constituent institutions follow centralized curriculum guidelines, certified staff salary scales, and authorized banking clearance under SGPC Guru Nanak Dev Bhawan, Amritsar.
              </p>
            </div>
          </div>

          <Link href="/dashboard/schools-directory" className="shrink-0">
            <Button className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs h-10 px-5 rounded-xl gap-2 shadow-lg shadow-amber-600/20">
              Manage Directory <ChevronRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>

      </div>
    </section>
  );
}
