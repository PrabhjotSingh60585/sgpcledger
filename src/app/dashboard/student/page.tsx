'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useUser, firestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { GraduationCap, Wallet, CalendarDays, BookOpen, Clock, FileText, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import Link from 'next/link';

export default function StudentDashboardPage() {
  const { user, loading } = useUser();
  const { students, classFees } = useData();
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<any>(null);

  // Fetch user profile to get branchCode, classId, etc.
  useEffect(() => {
    if (user?.uid) {
      getDoc(doc(firestore, 'users', user.uid)).then(snap => {
        if (snap.exists()) setUserProfile(snap.data());
      });
    }
  }, [user]);

  // Find students linked to this profile
  const myStudents = useMemo(() => {
    if (!userProfile || !students) return [];
    
    // Exact match based on provided branchCode, classId, and section
    const profileMatch = students.filter(s => 
      s.branchId === userProfile.branchCode && 
      (s.classId === userProfile.classId || s.className === userProfile.classId) &&
      s.section?.toLowerCase() === userProfile.section?.toLowerCase()
    );

    // Or match by email
    const emailMatch = user.email ? students.filter(s => 
      s.fatherEmail?.toLowerCase() === user.email?.toLowerCase() ||
      s.parentEmail?.toLowerCase() === user.email?.toLowerCase()
    ) : [];

    // Combine and deduplicate
    const combined = [...profileMatch, ...emailMatch];
    return Array.from(new Set(combined.map(s => s.id)))
      .map(id => combined.find(s => s.id === id)!);

  }, [userProfile, user, students]);

  // Set default selected student
  useEffect(() => {
    if (myStudents.length > 0 && !selectedStudentId) {
      setSelectedStudentId(myStudents[0].id);
    }
  }, [myStudents, selectedStudentId]);

  if (loading || !students || !userProfile) {
    return <div className="p-8 text-center animate-pulse text-blue-400">Loading Student Portal...</div>;
  }

  const currentStudent = myStudents.find(s => s.id === selectedStudentId) || myStudents[0];

  return (
    <div className="space-y-6 md:space-y-10 animate-in fade-in duration-500 text-slate-900 dark:text-slate-100 max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
      
      {/* 1. STUDENT WELCOME BANNER */}
      <div className="p-6 md:p-8 rounded-[2.5rem] bg-gradient-to-br from-[#0f172a] via-[#1e3a8a] to-[#0f172a] text-white shadow-2xl relative overflow-hidden border border-white/10">
        <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 opacity-10 pointer-events-none">
          <GraduationCap className="h-64 w-64 text-white" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-3 w-full">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-500/30 text-[10px] font-black uppercase tracking-wider text-blue-300">
                <span className="h-2 w-2 rounded-full bg-blue-400 animate-pulse" />
                <span>Student Academic Portal</span>
              </div>

              {myStudents.length > 1 && (
                <div className="flex items-center gap-2 bg-white/5 p-1.5 rounded-xl border border-white/10 backdrop-blur-md">
                  <span className="text-[10px] uppercase font-bold text-blue-200 px-2">Viewing Profile:</span>
                  <Select value={selectedStudentId || ''} onValueChange={setSelectedStudentId}>
                    <SelectTrigger className="h-8 w-[180px] bg-blue-600/20 border-blue-500/30 text-xs font-bold text-white rounded-lg">
                      <SelectValue placeholder="Select Student" />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-900 border-slate-700 text-white">
                      {myStudents.map(s => (
                        <SelectItem key={s.id} value={s.id} className="text-xs font-semibold focus:bg-blue-600/30">
                          {s.name} ({s.className || 'Class'} {s.section})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            {currentStudent ? (
              <>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight text-white mt-2">
                  Welcome, {currentStudent.name}
                </h1>
                <p className="text-blue-100/80 text-sm font-medium max-w-xl leading-relaxed flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className="border-blue-400/30 bg-blue-500/10 text-blue-300">Class {currentStudent.className || currentStudent.classId} {currentStudent.section}</Badge>
                  <Badge variant="outline" className="border-blue-400/30 bg-blue-500/10 text-blue-300">Roll No: {currentStudent.rollNo || 'N/A'}</Badge>
                  <Badge variant="outline" className="border-blue-400/30 bg-blue-500/10 text-blue-300">Admission: {currentStudent.admissionNo}</Badge>
                </p>
              </>
            ) : (
               <div>
                  <h1 className="text-2xl font-black text-white">No Student Record Found</h1>
                  <p className="text-blue-200 text-sm mt-2">We couldn't find a student record linked to your email ({user?.email}) or the Branch/Class/Section provided during signup. Please contact the administration.</p>
               </div>
            )}
          </div>
        </div>
      </div>

      {currentStudent && (
        <>
          {/* 2. STATS AT A GLANCE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            
            <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Outstanding Dues</p>
                  <h3 className="text-2xl font-black mt-1 text-slate-900 dark:text-white">
                    ₹0
                  </h3>
                  <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> All Dues Cleared
                  </p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                  <Wallet className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Attendance</p>
                  <h3 className="text-2xl font-black mt-1 text-slate-900 dark:text-white">
                    92.5%
                  </h3>
                  <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                    Present Today
                  </p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <CalendarDays className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Next Exam</p>
                  <h3 className="text-xl font-black mt-1 text-slate-900 dark:text-white truncate">
                    Term 1 Mains
                  </h3>
                  <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-1">
                    Starts in 14 days
                  </p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                  <FileText className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Pending Assignments</p>
                  <h3 className="text-2xl font-black mt-1 text-slate-900 dark:text-white">
                    3
                  </h3>
                  <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" /> 1 Due Tomorrow
                  </p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                  <BookOpen className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

          </div>

          {/* 3. CORE MODULES */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            {/* Fee Receipts Card */}
            <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
              <CardHeader className="p-6 md:p-8 pb-4 flex flex-row items-center justify-between border-b border-slate-100 dark:border-slate-800">
                <div>
                  <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                    <Wallet className="h-5 w-5 text-blue-500" />
                    <span>Fee Ledger & Receipts</span>
                  </CardTitle>
                  <CardDescription className="text-xs">Your payment history and pending installments.</CardDescription>
                </div>
                <Button variant="default" size="sm" className="h-9 px-4 rounded-xl text-xs font-bold gap-1 bg-blue-600 hover:bg-blue-700 text-white shadow-md">
                  Pay Now
                </Button>
              </CardHeader>
              <CardContent className="p-6 md:p-8 space-y-3">
                {(!currentStudent.receipts || currentStudent.receipts.length === 0) ? (
                  <div className="p-8 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                    <Wallet className="h-8 w-8 mx-auto mb-2 opacity-40" />
                    <p className="text-xs font-bold">No fee receipts found.</p>
                  </div>
                ) : (
                  currentStudent.receipts.slice(0, 5).map((r, idx) => (
                    <div key={r.id || idx} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <div className="space-y-0.5">
                        <p className="text-xs font-black uppercase text-slate-900 dark:text-white">
                          Receipt #{r.receiptNumber || 'N/A'}
                        </p>
                        <p className="text-[10px] text-muted-foreground font-medium">
                          Date: {r.date || r.createdAt?.slice(0, 10)} • Term: {r.term || 'General'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                          ₹{(Number(r.amount) || 0).toLocaleString('en-IN')}
                        </p>
                        <Badge className="text-[9px] uppercase px-2 py-0 border-none font-black bg-emerald-500/15 text-emerald-600 mt-1">
                          Paid
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Upcoming Features (Timetable, Diary, Quizzes) */}
            <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
              <CardHeader className="p-6 md:p-8 pb-4 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-br from-indigo-50/50 to-purple-50/50 dark:from-indigo-950/20 dark:to-purple-950/20">
                <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                  <Clock className="h-5 w-5 text-indigo-500" />
                  <span>Academic Center <Badge variant="secondary" className="ml-2 text-[9px] bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300">Coming Soon</Badge></span>
                </CardTitle>
                <CardDescription className="text-xs">Timetable, Digital Diary, and AI-Generated Quizzes are being rolled out.</CardDescription>
              </CardHeader>
              <CardContent className="p-6 md:p-8">
                <div className="grid grid-cols-1 gap-3">
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between group cursor-not-allowed opacity-70">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
                        <CalendarDays className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">Class Timetable</h4>
                        <p className="text-[10px] text-slate-500">View daily schedule and subjects.</p>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between group cursor-not-allowed opacity-70">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">Digital Diary</h4>
                        <p className="text-[10px] text-slate-500">Homework, teacher notes, and remarks.</p>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between group cursor-not-allowed opacity-70">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-xl bg-fuchsia-500/10 text-fuchsia-500 flex items-center justify-center">
                        <BookOpen className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">Online Surveys & AI Quizzes</h4>
                        <p className="text-[10px] text-slate-500">Take tests and give feedback online.</p>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}

    </div>
  );
}
