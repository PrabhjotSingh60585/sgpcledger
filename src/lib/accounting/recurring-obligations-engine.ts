import { Expense } from '@/lib/types';

export type RecurringCadence = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'half_yearly' | 'annually';

export type RecurringCategory = 
  | 'utility' 
  | 'contract' 
  | 'lease' 
  | 'insurance' 
  | 'subscription' 
  | 'maintenance' 
  | 'langar_supplies'
  | 'other';

export interface RecurringObligationSchedule {
  id: string;
  name: string;
  category: RecurringCategory;
  vendorId: string;
  vendorName: string;
  budgetHeadId: string;
  budgetHeadName: string;
  cadence: RecurringCadence;
  dayOfPeriod: number; // e.g. 5th of month, or 1 for Monday
  estimatedAmount: number;
  autoDraftDaysBefore: number; // days before nextDueDate to create draft (default 5)
  lastGeneratedDate?: string;
  nextDueDate: string; // YYYY-MM-DD
  status: 'active' | 'paused' | 'expired';
  branchId: string;
  approvalTier: 'principal' | 'bursar' | 'directorate';
  requirePhysicalVerification?: boolean;
  notes?: string;
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
}

const RECURRING_STORAGE_KEY = 'sgpc_recurring_obligations_v1';

/**
 * Computes the subsequent due date based on cadence and designated day of period
 */
export function computeNextDueDate(
  currentDueDate: string,
  cadence: RecurringCadence,
  dayOfPeriod = 1
): string {
  const parts = currentDueDate.split('-').map(Number);
  const year = parts[0] || new Date().getFullYear();
  const month = (parts[1] || 1) - 1; // 0-indexed
  const day = parts[2] || 1;

  const date = new Date(Date.UTC(year, month, day));

  switch (cadence) {
    case 'daily':
      date.setUTCDate(date.getUTCDate() + 1);
      break;

    case 'weekly':
      date.setUTCDate(date.getUTCDate() + 7);
      break;

    case 'monthly': {
      date.setUTCMonth(date.getUTCMonth() + 1);
      const targetDay = Math.min(dayOfPeriod || day, 28);
      date.setUTCDate(targetDay);
      break;
    }

    case 'quarterly': {
      date.setUTCMonth(date.getUTCMonth() + 3);
      const targetDay = Math.min(dayOfPeriod || day, 28);
      date.setUTCDate(targetDay);
      break;
    }

    case 'half_yearly': {
      date.setUTCMonth(date.getUTCMonth() + 6);
      const targetDay = Math.min(dayOfPeriod || day, 28);
      date.setUTCDate(targetDay);
      break;
    }

    case 'annually': {
      date.setUTCFullYear(date.getUTCFullYear() + 1);
      const targetDay = Math.min(dayOfPeriod || day, 28);
      date.setUTCDate(targetDay);
      break;
    }
  }

  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Default Institutional SGPC Recurring Schedules for instant branch onboarding
 */
export const DEFAULT_SGPC_RECURRING_SCHEDULES: Omit<RecurringObligationSchedule, 'id' | 'branchId' | 'createdAt' | 'createdBy'>[] = [
  {
    name: 'PSPCL Electricity Supply (Main Substation)',
    category: 'utility',
    vendorId: 'vnd-pspcl',
    vendorName: 'Punjab State Power Corporation Limited (PSPCL)',
    budgetHeadId: 'bgt-elec',
    budgetHeadName: 'Electricity & Power Charges',
    cadence: 'monthly',
    dayOfPeriod: 5,
    estimatedAmount: 65000,
    autoDraftDaysBefore: 5,
    nextDueDate: '2026-12-05',
    status: 'active',
    approvalTier: 'principal',
    requirePhysicalVerification: true,
    notes: 'Standing monthly power grid supply. Physical verification of meter reading required before payment approval.',
  },
  {
    name: 'BSNL / Airtel Leased Line Broadband',
    category: 'utility',
    vendorId: 'vnd-airtel',
    vendorName: 'Bharti Airtel Enterprise Services',
    budgetHeadId: 'bgt-internet',
    budgetHeadName: 'Internet & Telecommunication',
    cadence: 'monthly',
    dayOfPeriod: 10,
    estimatedAmount: 4800,
    autoDraftDaysBefore: 5,
    nextDueDate: '2026-12-10',
    status: 'active',
    approvalTier: 'bursar',
    requirePhysicalVerification: false,
    notes: 'High-speed campus fiber line for administration and computer laboratories.',
  },
  {
    name: 'Campus Water & Sanitation Maintenance Contract',
    category: 'maintenance',
    vendorId: 'vnd-sanitation',
    vendorName: 'Majha Sanitation & Plumbing Services',
    budgetHeadId: 'bgt-maintenance',
    budgetHeadName: 'Campus Repairs & Maintenance',
    cadence: 'monthly',
    dayOfPeriod: 1,
    estimatedAmount: 14500,
    autoDraftDaysBefore: 3,
    nextDueDate: '2026-12-01',
    status: 'active',
    approvalTier: 'principal',
    requirePhysicalVerification: true,
    notes: 'Routine water supply, filtration and sanitation maintenance.',
  },
  {
    name: 'Campus CCTV Surveillance System AMC',
    category: 'contract',
    vendorId: 'vnd-cctv',
    vendorName: 'Amritsar Security Tech Solutions',
    budgetHeadId: 'bgt-security',
    budgetHeadName: 'Security & Surveillance Maintenance',
    cadence: 'quarterly',
    dayOfPeriod: 15,
    estimatedAmount: 18500,
    autoDraftDaysBefore: 7,
    nextDueDate: '2027-01-15',
    status: 'active',
    approvalTier: 'principal',
    requirePhysicalVerification: true,
    notes: 'Quarterly maintenance and inspection of all 64 campus CCTV camera channels.',
  },
  {
    name: 'School Bus Fleet Annual Motor Insurance',
    category: 'insurance',
    vendorId: 'vnd-insurance',
    vendorName: 'National Insurance Company Limited',
    budgetHeadId: 'bgt-transport',
    budgetHeadName: 'Vehicle Fleet Insurance & Tax',
    cadence: 'annually',
    dayOfPeriod: 1,
    estimatedAmount: 165000,
    autoDraftDaysBefore: 15,
    nextDueDate: '2027-04-01',
    status: 'active',
    approvalTier: 'directorate',
    requirePhysicalVerification: false,
    notes: 'Comprehensive annual motor insurance policy for institutional transport buses.',
  },
];

/**
 * Retrieve saved recurring schedules from local persistence
 */
export function getStoredRecurringSchedules(branchId?: string): RecurringObligationSchedule[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECURRING_STORAGE_KEY);
    if (!raw) {
      // Seed default schedules for current branch
      const seeded: RecurringObligationSchedule[] = DEFAULT_SGPC_RECURRING_SCHEDULES.map((tpl, idx) => ({
        ...tpl,
        id: `rec-sched-${Date.now()}-${idx + 1}`,
        branchId: branchId || 'NABHA_MAIN',
        createdAt: new Date().toISOString(),
        createdBy: 'System Provisioning',
      }));
      localStorage.setItem(RECURRING_STORAGE_KEY, JSON.stringify(seeded));
      return branchId ? seeded.filter(s => !s.branchId || s.branchId === branchId) : seeded;
    }
    const parsed: RecurringObligationSchedule[] = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    if (!branchId) return parsed;
    return parsed.filter(s => !s.branchId || s.branchId === branchId);
  } catch (err) {
    console.warn('[RecurringObligations] Failed to read stored schedules:', err);
    return [];
  }
}

/**
 * Persist recurring obligation schedules
 */
export function saveStoredRecurringSchedules(schedules: RecurringObligationSchedule[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(RECURRING_STORAGE_KEY, JSON.stringify(schedules));
    window.dispatchEvent(new CustomEvent('sgpc:recurring-schedules-updated', { detail: { count: schedules.length } }));
  } catch (err) {
    console.warn('[RecurringObligations] Failed to save schedules:', err);
  }
}

/**
 * Evaluates active recurring schedules against the reference date and generates pending draft bills
 */
export function evaluateAndGenerateScheduledBills(params: {
  schedules: RecurringObligationSchedule[];
  currentDate?: string;
  currentBranchId?: string;
  createdBy?: string;
  existingExpenses?: Expense[];
}): {
  generatedExpenses: Expense[];
  updatedSchedules: RecurringObligationSchedule[];
  processedCount: number;
} {
  const { schedules, currentDate, currentBranchId, createdBy, existingExpenses = [] } = params;
  const today = currentDate || new Date().toISOString().split('T')[0];
  const todayTime = new Date(today).getTime();

  const generatedExpenses: Expense[] = [];
  const updatedSchedules: RecurringObligationSchedule[] = [];

  for (const schedule of schedules) {
    if (schedule.status !== 'active') {
      updatedSchedules.push(schedule);
      continue;
    }

    const dueTime = new Date(schedule.nextDueDate).getTime();
    const thresholdDays = schedule.autoDraftDaysBefore || 5;
    const triggerTime = dueTime - thresholdDays * 24 * 60 * 60 * 1000;

    // Check if the current date has reached the trigger window
    if (todayTime >= triggerTime) {
      // Prevent duplicate generation for the exact same due date
      const alreadyGeneratedForDate = 
        schedule.lastGeneratedDate === schedule.nextDueDate ||
        existingExpenses.some(
          e => (e as any).recurringScheduleId === schedule.id && e.date === schedule.nextDueDate
        );

      if (!alreadyGeneratedForDate) {
        const expenseId = `rec-exp-${schedule.id}-${schedule.nextDueDate.replace(/-/g, '')}`;
        const newExpense: Expense = {
          id: expenseId,
          partyId: schedule.vendorId,
          firmName: schedule.vendorName,
          budgetHeadId: schedule.budgetHeadId,
          budgetHeadName: schedule.budgetHeadName,
          date: schedule.nextDueDate,
          description: `[RECURRING SCHEDULE] ${schedule.name} · Cadence: ${schedule.cadence.toUpperCase()}${schedule.notes ? ` · Note: ${schedule.notes}` : ''}`,
          amount: schedule.estimatedAmount,
          baseAmount: schedule.estimatedAmount,
          billIds: [],
          adjustments: [],
          billStatus: 'Unpassed Bill',
          paymentMode: 'To be Paid',
          status: 'Pending',
          category: schedule.category,
          userId: createdBy || 'usr_recurring_engine',
          branchId: schedule.branchId || currentBranchId || 'NABHA_MAIN',
          createdBy: createdBy || 'Automated Recurring Service',
          approvalHistory: [
            {
              fromStatus: 'Scheduled',
              toStatus: 'Pending',
              actorUid: 'system_recurring',
              actorRole: 'system',
              actorName: 'Recurring Obligations Generator',
              remarks: `Draft bill generated automatically per ${schedule.cadence} contract schedule. Approval tier: ${schedule.approvalTier}.`,
              createdAt: new Date().toISOString(),
            },
          ],
        };

        // Attach recurring metadata
        (newExpense as any).isRecurringDraft = true;
        (newExpense as any).recurringScheduleId = schedule.id;

        generatedExpenses.push(newExpense);

        // Advance schedule to next cadence
        const nextNextDueDate = computeNextDueDate(schedule.nextDueDate, schedule.cadence, schedule.dayOfPeriod);
        updatedSchedules.push({
          ...schedule,
          lastGeneratedDate: schedule.nextDueDate,
          nextDueDate: nextNextDueDate,
          updatedAt: new Date().toISOString(),
        });
        continue;
      }
    }

    updatedSchedules.push(schedule);
  }

  return {
    generatedExpenses,
    updatedSchedules,
    processedCount: generatedExpenses.length,
  };
}

/**
 * Calculates summary metrics for the recurring obligations dashboard
 */
export function calculateObligationMetrics(schedules: RecurringObligationSchedule[], currentDate?: string) {
  const today = currentDate || new Date().toISOString().split('T')[0];
  const activeSchedules = schedules.filter(s => s.status === 'active');
  const pausedCount = schedules.filter(s => s.status === 'paused').length;

  let totalMonthlyCommitted = 0;
  let upcomingCount = 0;
  let overdueCount = 0;

  for (const s of activeSchedules) {
    // Normalize to monthly equivalent for KPI cards
    switch (s.cadence) {
      case 'daily':
        totalMonthlyCommitted += s.estimatedAmount * 30;
        break;
      case 'weekly':
        totalMonthlyCommitted += s.estimatedAmount * 4.33;
        break;
      case 'monthly':
        totalMonthlyCommitted += s.estimatedAmount;
        break;
      case 'quarterly':
        totalMonthlyCommitted += s.estimatedAmount / 3;
        break;
      case 'half_yearly':
        totalMonthlyCommitted += s.estimatedAmount / 6;
        break;
      case 'annually':
        totalMonthlyCommitted += s.estimatedAmount / 12;
        break;
    }

    if (s.nextDueDate < today) {
      overdueCount++;
    } else {
      // Due within 15 days
      const daysDiff = (new Date(s.nextDueDate).getTime() - new Date(today).getTime()) / (1000 * 3600 * 24);
      if (daysDiff <= 15) {
        upcomingCount++;
      }
    }
  }

  return {
    totalSchedules: schedules.length,
    activeCount: activeSchedules.length,
    pausedCount,
    monthlyCommittedAmount: Math.round(totalMonthlyCommitted),
    upcomingCount,
    overdueCount,
  };
}
