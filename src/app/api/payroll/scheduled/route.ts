import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { getAdminDb } from '@/lib/firebase-admin';
import { calculateSalaryForEmployee } from '@/lib/payroll/attendance-salary-calculator';
import {
  buildCalcInputFingerprint,
  resolveServiceWindow,
  shouldRecalculatePayroll,
} from '@/lib/payroll/payroll-policy';
import type { Employee, SalaryStructure } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET || process.env.PAYROLL_CRON_SECRET;
  const actual = Buffer.from(request.headers.get('authorization') || '');
  const expected = Buffer.from('Bearer ' + (secret || ''));
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (process.env.PAYROLL_SCHEDULER_ENABLED === 'false')
    return NextResponse.json({ enabled: false });
  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
  // Only explicitly queued, verified attendance drafts are eligible.
  const candidates = await db.collection('salaries').where('payrollQueueRequested','==',true).limit(20).get();
  for (const candidate of candidates.docs) {
    await db.runTransaction(async tx => {
      const snap = await tx.get(candidate.ref);
      const s = snap.data();
      if (!s || s.payrollQueueRequested !== true) return;
      if (s.status !== 'draft' || s.isLocked || !s.attendanceSavedAt || !s.branchId || !s.employeeId) {
        tx.update(candidate.ref,{payrollQueueRequested:false}); return;
      }
      if (s.attendanceVerificationStatus === 'unverified' || s.attendanceVerificationStatus === 'missing') {
        tx.update(candidate.ref,{payrollQueueRequested:false}); return;
      }
      const id = candidate.id + '-' + encodeURIComponent(String(s.attendanceSavedAt));
      const ref = db.collection('payroll_draft_jobs').doc(id);
      const existing = await tx.get(ref);
      if (!existing.exists) tx.create(ref,{salaryId:candidate.id,branchId:s.branchId,employeeId:s.employeeId,attendanceSavedAt:s.attendanceSavedAt,state:'pending',attempts:0,nextAttemptAt:0});
      tx.update(candidate.ref,{payrollQueueRequested:false});
    });
  }
  const jobs = await db.collection('payroll_draft_jobs').where('state', 'in', ['pending', 'retry']).where('nextAttemptAt','<=',Date.now()).limit(20).get();
  let completed = 0, failed = 0;
  for (const job of jobs.docs) {
    try {
      const done = await db.runTransaction(async tx => {
        const latest = await tx.get(job.ref);
        const j = latest.data();
        if (!j || !['pending', 'retry'].includes(j.state) || Number(j.nextAttemptAt || 0) > Date.now()) return false;
        if (Number(j.attempts || 0) >= 5) { tx.update(job.ref, { state: 'failed' }); return false; }
        if (!j.salaryId || !j.branchId || !j.employeeId || !j.attendanceSavedAt) throw new Error('Invalid job identity');
        const ref = db.collection('salaries').doc(String(j.salaryId));
        const snap = await tx.get(ref);
        const s = snap.data();
        if (!s || s.branchId !== j.branchId || s.employeeId !== j.employeeId || s.status !== 'draft' || s.isLocked || s.attendanceSavedAt !== j.attendanceSavedAt) {
          tx.update(job.ref, { state: 'skipped', reason: 'Protected or stale salary' }); return false;
        }
        const employeeSnap = await tx.get(db.collection('employees').doc(String(j.employeeId)));
        const employee = employeeSnap.data() as Employee | undefined;
        if (!employee || employee.branchId !== j.branchId) throw new Error('Employee scope mismatch');
        const month = Number(s.month), year = Number(s.year);
        if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000) throw new Error('Invalid period');
        const today = new Date().toISOString().slice(0,10);
        const payrollDate = year + '-' + String(month).padStart(2,'0') + '-01';
        const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
        if (payrollDate.slice(0,7) + '-' + String(totalDays).padStart(2,'0') >= today) throw new Error('Period not closed');
        const values = [s.cl, s.ml, s.lwp, s.breakDays].map(v => Number(v || 0));
        if (values.some(v => !Number.isFinite(v) || v < 0) || values.reduce((a,b)=>a+b,0)>totalDays) throw new Error('Invalid attendance totals');
        const assignment = [...(employee.salaryStructureAssignments || [])].sort((a,b)=>b.fromDate.localeCompare(a.fromDate)).find(a=>payrollDate>=a.fromDate && (!a.toDate || payrollDate<=a.toDate));
        const structuresSnap = await tx.get(db.collection('salary_structures').where('branchId','==',j.branchId));
        const structures = structuresSnap.docs.map(d=>({...d.data(),id:d.id} as SalaryStructure));
        const structureId = assignment?.salaryStructureId || employee.salaryStructureId;
        const structure = structures.find(v=>v.id===structureId);
        if (structureId && !structure) throw new Error('Missing salary structure');
        const [cl,ml,lwp,breakDays] = values;
        const calcInputFingerprint = buildCalcInputFingerprint({
          employeeId: j.employeeId,
          month,
          year,
          amount: employee.amount,
          calculationSource: employee.calculationSource,
          salaryStructureId: structureId,
          structure,
          totalDays,
          cl,
          ml,
          lwp,
          breakDays,
          od: 0,
          hd: 0,
          attendanceSavedAt: s.attendanceSavedAt,
          payrollDate,
        });
        const decision = shouldRecalculatePayroll(s, {
          fingerprint: calcInputFingerprint,
          attendanceSavedAt: s.attendanceSavedAt,
        });
        if (!decision.recalculate) {
          tx.update(job.ref,{state:'completed',completedAt:new Date().toISOString(),reason:`skipped:${decision.reason}`});
          return false;
        }
        const serviceWindow = resolveServiceWindow(employee, year, month);
        const { od, hd, ...amounts } = calculateSalaryForEmployee(employee,structure,{totalDays,cl,ml,lwp,breakDays,od:0,hd:0},structures,true,payrollDate);
        if (![amounts.netSalary, amounts.grossSalary, amounts.payableDays].every(v=>typeof v==='number' && Number.isFinite(v))) throw new Error('Invalid calculation');
        tx.update(ref,{...amounts,calcInputFingerprint,exemptDays:serviceWindow.exemptDays,attendanceVerificationStatus:'verified',attendanceLocked:true,status:'draft',isLocked:true,payrollQueueRequested:false,payrollPreparedAt:new Date().toISOString()});
        tx.update(job.ref,{state:'completed',completedAt:new Date().toISOString()});
        return true;
      });
      if (done) completed++;
    } catch {
      failed++;
      await db.runTransaction(async tx=>{
        const snap=await tx.get(job.ref); const j=snap.data();
        if (!j || !['pending','retry'].includes(j.state)) return;
        const attempts=Number(j.attempts||0)+1;
        tx.update(job.ref,{attempts,state:attempts>=5?'failed':'retry',nextAttemptAt:Date.now()+Math.min(3600000,60000*2**attempts),lastError:'Payroll preparation failed; inspect source records'});
      });
    }
  }
  return NextResponse.json({enabled:true,completed,failed});
}
