import { getAdminDb } from '@/lib/firebase-admin';
import { isRealizedFeeReceipt, resolveStudentFeePosition } from '@/lib/fee-calculation';
import type { ClassFee, Student, StudentReceipt, FeeDiscount, FeeStructure } from '@/lib/types';

function gradeName(value:string) {
  return value.toLowerCase().replace(/^(class|grade)\s*/,'').replace(/(\d+)(st|nd|rd|th)$/,'$1').trim();
}

/** Called only after the branch, finance role and 2FA checks in Copilot. */
export async function getFeeOutstanding(branch:string, year:number, grade?:string) {
  const db = getAdminDb();
  if (!db) throw new Error('Fee register unavailable');
  const load = async <T>(collection:string) => {
    const rows = await db.collection(collection).where('branchId','==',branch).limit(12001).get();
    if (rows.size > 12000) throw new Error('Use the full Fee Hub report for this register');
    return rows.docs.map(d=>({...d.data(),id:d.id} as T));
  };
  const [classes,students,receipts,structures,discounts] = await Promise.all([
    load<ClassFee>('class_fees'),load<Student>('students'),load<StudentReceipt>('student_receipts'),
    load<FeeStructure>('fee_structures'),load<FeeDiscount>('fee_discounts'),
  ]);
  const classIds = new Set(classes.filter(c=>!grade || gradeName(c.name)===gradeName(grade)).map(c=>c.id));
  if (grade && !classIds.size) return 'No matching class was found in this institution.';
  const roster = students.filter(s=>(!grade || classIds.has(s.classId)) && s.status==='Active' &&
    (!s.academicYear || s.academicYear.slice(0,4)===String(year)));
  if (!roster.length) return 'No active students match this institution, class and financial year.';
  const byStudent = new Map<string,StudentReceipt[]>();
  for (const r of receipts) {
    const date = (r.transactionDate || '').slice(0,10);
    if (!isRealizedFeeReceipt(r) || date < year+'-04-01' || date > (year+1)+'-03-31') continue;
    const list = byStudent.get(r.studentId);
    if (list) list.push(r); else byStudent.set(r.studentId,[r]);
  }
  let outstanding = 0;
  for (const student of roster) {
    const position = resolveStudentFeePosition({student,studentReceipts:byStudent.get(student.id) || [],
      classFees:classes,feeStructures:structures,feeDiscounts:discounts,monthsElapsed:12});
    if (!position.summary.hasFeeStructure && !classes.some(c=>c.id===student.classId))
      throw new Error('Incomplete fee configuration');
    outstanding += position.outstanding;
  }
  if (!Number.isFinite(outstanding)) throw new Error('Invalid fee summary');
  return 'Annual outstanding fees · '+new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(outstanding)+
    '\n'+roster.length+(roster.length===1 ? ' active student' : ' active students')+(grade ? ' in class '+grade : '')+' · '+year+'–'+(year+1)+' · branch '+branch;
}
