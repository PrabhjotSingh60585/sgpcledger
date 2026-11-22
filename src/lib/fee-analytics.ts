/**
 * SGPC Ledger — Fee Hub analytics
 * ─────────────────────────────────────────────────────────────────────────────
 * Builds the numbers behind the fee intelligence dashboard: class-wise demand
 * and realization, payment-channel split and month-wise collection.
 *
 * Two rules matter here:
 *  1. Every figure comes from the canonical fee engine, so the dashboard can
 *     never disagree with the ledgers, receipts or the fee reports.
 *  2. Classes are listed in the same order configured in Class Management
 *     (the "Sort Order (SR)" set when a class section is created), then by
 *     natural class name (Class 1, Class 2, … Class 10) and section.
 */

import type { ClassFee, FeeDiscount, FeeStructure, Student, StudentReceipt } from '@/lib/types';
import { FISCAL_MONTHS, isCountableReceipt, resolveStudentFeePosition } from '@/lib/fee-calculation';

export type ClassOrderInput = {
  name?: string;
  className?: string;
  section?: string;
  srNo?: number | string | null;
};

export type FeeClassAnalytics = {
  id: string;
  label: string;
  name: string;
  section: string;
  sortOrder: number;
  students: number;
  demand: number;
  collected: number;
  outstanding: number;
  recoveryRate: number;
  shareOfCollection: number;
};

export type FeeModeAnalytics = {
  mode: string;
  amount: number;
  receipts: number;
  share: number;
};

export type FeeMonthAnalytics = {
  month: string;
  shortMonth: string;
  collected: number;
  receipts: number;
};

export type FeeAnalytics = {
  totals: {
    students: number;
    demand: number;
    collected: number;
    outstanding: number;
    concessions: number;
    recoveryRate: number;
    receiptCount: number;
    averageReceipt: number;
    classesWithDues: number;
  };
  breakdown: {
    transportDemand: number;
    transportCollected: number;
    transportOutstanding: number;
    transportDiscount: number;
    tuitionDiscount: number;
    fineApplied: number;
    fineWaived: number;
    fineCollected: number;
    fineOutstanding: number;
    otherCollected: number;
    unallocatedReceipts: number;
  };
  classes: FeeClassAnalytics[];
  modes: FeeModeAnalytics[];
  months: FeeMonthAnalytics[];
  buckets: {
    fullyPaid: number;
    partial: number;
    unpaid: number;
    noDues: number;
  };
};

export type FeeAnalyticsInput = {
  students?: Student[];
  studentReceipts?: StudentReceipt[];
  classFees?: ClassFee[];
  feeStructures?: FeeStructure[];
  feeDiscounts?: FeeDiscount[];
};

const UNASSIGNED_ID = '__unassigned__';

/**
 * Canonical educational rank for school classes:
 * Pre-Nursery (-4) -> Nursery (-3) -> LKG / Prep 1 (-2) -> UKG / Prep 2 (-1)
 * -> 1st (1) -> 2nd (2) -> 3rd (3) ... -> 10th (10) -> 11th (11) -> 12th (12)
 */
export function getCanonicalClassRank(name: string): number {
  const clean = String(name || '').toLowerCase().trim();
  if (!clean || clean === 'unassigned') return 999;

  // Pre-school progression
  if (/pre[\s-]?nursery|play[\s-]?group|toddler/i.test(clean)) return -4;
  if (/nursery/i.test(clean)) return -3;
  if (/lkg|lower[\s-]?kg|prep[\s-]?1|kindergarten[\s-]?1|kg[\s-]?1/i.test(clean)) return -2;
  if (/ukg|upper[\s-]?kg|prep[\s-]?2|kindergarten[\s-]?2|kg[\s-]?2|\bkg\b/i.test(clean)) return -1;
  if (/prep/i.test(clean)) return -2;

  // Standard numeric classes: "1st", "Class 2", "3rd - A", "10th"
  const numMatch = clean.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/) || clean.match(/(\d{1,2})/);
  if (numMatch) {
    const val = Number(numMatch[1]);
    if (val >= 1 && val <= 12) return val;
  }

  // Roman numerals
  if (/\b(xii)\b/i.test(clean)) return 12;
  if (/\b(xi)\b/i.test(clean)) return 11;
  if (/\b(x)\b/i.test(clean)) return 10;
  if (/\b(ix)\b/i.test(clean)) return 9;
  if (/\b(viii)\b/i.test(clean)) return 8;
  if (/\b(vii)\b/i.test(clean)) return 7;
  if (/\b(vi)\b/i.test(clean)) return 6;
  if (/\b(v)\b/i.test(clean)) return 5;
  if (/\b(iv)\b/i.test(clean)) return 4;
  if (/\b(iii)\b/i.test(clean)) return 3;
  if (/\b(ii)\b/i.test(clean)) return 2;
  if (/\b(i)\b/i.test(clean)) return 1;

  return 100;
}

function configuredOrder(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Comparator matching standard academic progression:
 * Nursery -> Prep 1 / LKG -> Prep 2 / UKG -> 1st -> 2nd ... -> 12th,
 * followed by Section (A -> B -> C).
 */
export function compareClassOrder(a: ClassOrderInput, b: ClassOrderInput): number {
  const aName = a.className || a.name || '';
  const bName = b.className || b.name || '';
  const aRank = getCanonicalClassRank(aName);
  const bRank = getCanonicalClassRank(bName);

  if (aRank !== bRank) return aRank - bRank;

  // Same class grade: compare section (A before B before C)
  const aSec = String(a.section || '').trim().toUpperCase();
  const bSec = String(b.section || '').trim().toUpperCase();
  const secComp = aSec.localeCompare(bSec);
  if (secComp !== 0) return secComp;

  // If still equal, check configured srNo as tiebreaker
  const aSr = configuredOrder(a.srNo);
  const bSr = configuredOrder(b.srNo);
  if (aSr !== null && bSr !== null && aSr !== bSr) return aSr - bSr;

  return String(aName).localeCompare(String(bName));
}

/** Returns class sections in the school's configured order. */
export function sortClassesByConfiguredOrder<T extends ClassOrderInput>(classes: T[]): T[] {
  return [...(classes || [])].sort(compareClassOrder);
}

export function classSectionLabel(name: string, section: string): string {
  const cleanName = String(name || 'Unassigned').trim() || 'Unassigned';
  const cleanSection = String(section || '').trim();
  return cleanSection ? `${cleanName} · ${cleanSection}` : cleanName;
}

const MODE_LABELS: Array<{ label: string; match: RegExp }> = [
  { label: 'Cash', match: /^cash$/i },
  { label: 'UPI', match: /^(upi|gpay|phonepe|paytm|online upi)$/i },
  { label: 'Card', match: /card/i },
  { label: 'Cheque', match: /cheque|check/i },
  { label: 'Bank / NEFT', match: /neft|rtgs|bank|imps/i },
  { label: 'Online Gateway', match: /razorpay|gateway|online/i },
];

function normaliseMode(mode: string | undefined): string {
  const value = String(mode || '').trim();
  if (!value) return 'Other';
  const known = MODE_LABELS.find(entry => entry.match.test(value));
  return known ? known.label : value;
}

/**
 * Builds every figure shown on the analytics dashboard from live records.
 * Cancelled and rejected receipts are excluded before any money is added up.
 */
export function buildFeeAnalytics(input: FeeAnalyticsInput): FeeAnalytics {
  const students = input.students || [];
  const classFees = input.classFees || [];
  const feeStructures = input.feeStructures || [];
  const feeDiscounts = input.feeDiscounts || [];
  const receipts = (input.studentReceipts || []).filter(isCountableReceipt);

  const classTotals = new Map<string, {
    demand: number;
    collected: number;
    outstanding: number;
    concessions: number;
    students: number;
  }>();

  const buckets = { fullyPaid: 0, partial: 0, unpaid: 0, noDues: 0 };

  let totalDemand = 0;
  let totalCollected = 0;
  let totalOutstanding = 0;
  let totalConcessions = 0;
  const breakdown = {
    transportDemand: 0,
    transportCollected: 0,
    transportOutstanding: 0,
    transportDiscount: 0,
    tuitionDiscount: 0,
    fineApplied: 0,
    fineWaived: 0,
    fineCollected: 0,
    fineOutstanding: 0,
    otherCollected: 0,
    unallocatedReceipts: 0,
  };

  students.forEach(student => {
    const position = resolveStudentFeePosition({
      student,
      studentReceipts: receipts,
      classFees,
      feeStructures,
      feeDiscounts,
      monthsElapsed: 12,
    });

    const key = student.classId || UNASSIGNED_ID;
    const entry = classTotals.get(key) || { demand: 0, collected: 0, outstanding: 0, concessions: 0, students: 0 };
    entry.demand += position.demand;
    entry.collected += position.paid;
    entry.outstanding += position.outstanding;
    entry.concessions += position.concession;
    entry.students += 1;
    classTotals.set(key, entry);

    totalDemand += position.demand;
    totalCollected += position.paid;
    totalOutstanding += position.outstanding;
    totalConcessions += position.concession;
    const detail = position.summary;
    breakdown.transportDemand += detail.heads.filter(h => h.isTransport).reduce((n,h) => n + h.dueAmount, 0);
    breakdown.transportDiscount += detail.transportDiscount;
    breakdown.tuitionDiscount += detail.tuitionDiscount;
    breakdown.fineApplied += Math.max(0, detail.fineAmount);
    breakdown.fineWaived += detail.fineWaived ? Math.max(0, detail.fineAmount) : 0;

    if (position.demand <= 0) buckets.noDues += 1;
    else if (position.paid >= position.demand) buckets.fullyPaid += 1;
    else if (position.paid > 0) buckets.partial += 1;
    else buckets.unpaid += 1;
  });

  const orderedClasses = sortClassesByConfiguredOrder(classFees);
  const seenClassIds = new Set<string>();

  const classes: FeeClassAnalytics[] = orderedClasses.map((classFee, index) => {
    seenClassIds.add(classFee.id);
    const totals = classTotals.get(classFee.id) || { demand: 0, collected: 0, outstanding: 0, concessions: 0, students: 0 };
    const className = classFee.className || classFee.name;
    return {
      id: classFee.id,
      label: classSectionLabel(className, classFee.section),
      name: className,
      section: classFee.section || '',
      sortOrder: index + 1,
      students: totals.students,
      demand: totals.demand,
      collected: totals.collected,
      outstanding: totals.outstanding,
      recoveryRate: totals.demand > 0 ? Math.round(Math.min(100, (totals.collected / totals.demand) * 100)) : 0,
      shareOfCollection: totalCollected > 0 ? Math.round((totals.collected / totalCollected) * 100) : 0,
    };
  });

  // Students whose class section no longer exists must still be counted, so the
  // dashboard totals always match the student registry.
  const orphanTotals = classTotals.get(UNASSIGNED_ID);
  if (orphanTotals && orphanTotals.students > 0) {
    classes.push({
      id: UNASSIGNED_ID,
      label: 'Unassigned class',
      name: 'Unassigned',
      section: '',
      sortOrder: classes.length + 1,
      students: orphanTotals.students,
      demand: orphanTotals.demand,
      collected: orphanTotals.collected,
      outstanding: orphanTotals.outstanding,
      recoveryRate: orphanTotals.demand > 0 ? Math.round(Math.min(100, (orphanTotals.collected / orphanTotals.demand) * 100)) : 0,
      shareOfCollection: totalCollected > 0 ? Math.round((orphanTotals.collected / totalCollected) * 100) : 0,
    });
  }

  const modeTotals = new Map<string, { amount: number; receipts: number }>();
  const monthTotals = new Map<string, { collected: number; receipts: number }>();
  FISCAL_MONTHS.forEach(month => monthTotals.set(month, { collected: 0, receipts: 0 }));

  receipts.forEach(receipt => {
    let allocated = 0;
    (receipt.items || []).forEach(item => {
      const paid = Math.max(0, Number(item.paidAmount) || 0);
      allocated += paid;
      const head = String(item.headName || '').toLowerCase();
      if (/transport|bus fee/.test(head)) breakdown.transportCollected += paid;
      else if (/fine|late fee|penalty/.test(head)) breakdown.fineCollected += paid;
      else breakdown.otherCollected += paid;
    });
    breakdown.unallocatedReceipts += Math.max(0, (Number(receipt.amount) || 0) - allocated);
    const amount = Number(receipt.amount) || 0;

    const mode = normaliseMode(receipt.mode);
    const modeEntry = modeTotals.get(mode) || { amount: 0, receipts: 0 };
    modeEntry.amount += amount;
    modeEntry.receipts += 1;
    modeTotals.set(mode, modeEntry);

    const rawDate = receipt.receivedOn || receipt.transactionDate;
    if (!rawDate) return;
    const date = new Date(rawDate);
    if (Number.isNaN(date.getTime())) return;
    const monthName = date.toLocaleString('en-IN', { month: 'long' });
    const monthEntry = monthTotals.get(monthName);
    if (!monthEntry) return;
    monthEntry.collected += amount;
    monthEntry.receipts += 1;
  });

  breakdown.transportOutstanding = Math.max(0, breakdown.transportDemand - breakdown.transportDiscount - breakdown.transportCollected);
  breakdown.fineOutstanding = Math.max(0, breakdown.fineApplied - breakdown.fineWaived - breakdown.fineCollected);
  const modes: FeeModeAnalytics[] = Array.from(modeTotals.entries())
    .map(([mode, value]) => ({
      mode,
      amount: value.amount,
      receipts: value.receipts,
      share: totalCollected > 0 ? Math.round((value.amount / totalCollected) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const months: FeeMonthAnalytics[] = FISCAL_MONTHS.map(month => ({
    month,
    shortMonth: month.slice(0, 3),
    collected: monthTotals.get(month)?.collected || 0,
    receipts: monthTotals.get(month)?.receipts || 0,
  }));

  return {
    totals: {
      students: students.length,
      demand: totalDemand,
      collected: totalCollected,
      outstanding: totalOutstanding,
      concessions: totalConcessions,
      recoveryRate: totalDemand > 0 ? Math.round(Math.min(100, (totalCollected / totalDemand) * 100)) : 0,
      receiptCount: receipts.length,
      averageReceipt: receipts.length > 0 ? Math.round(totalCollected / receipts.length) : 0,
      classesWithDues: classes.filter(row => row.outstanding > 0).length,
    },
    breakdown,
    classes,
    modes,
    months,
    buckets,
  };
}
