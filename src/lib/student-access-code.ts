export function generateStudentAccessCode(branchId: string | undefined, admissionNo: string | undefined) {
  const branch = String(branchId || 'BRANCH').replace(/[^a-z0-9]/gi, '').slice(-6).toUpperCase() || 'BRANCH';
  const admission = String(admissionNo || 'STUDENT').replace(/[^a-z0-9]/gi, '').slice(-8).toUpperCase() || 'STUDENT';
  const random = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `STU-${branch}-${admission}-${random}`;
}

