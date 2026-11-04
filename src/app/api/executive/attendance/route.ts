import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

const isDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const minutesOf = (value: string) => {
  const match = /^(\d{1,2}):(\d{2})/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
};

export async function GET(request: Request) {
  const context = await getAdminRequestContext(request);
  if (!context || (!context.isExecutive && !context.isSuperAdmin)) {
    return NextResponse.json({ success: false, error: 'Secretary Education access is required.' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const date = searchParams.get('date') || new Date().toISOString().slice(0, 10);
  const requestedBranchId = (searchParams.get('branchId') || '').trim();
  if (!isDate(date)) {
    return NextResponse.json({ success: false, error: 'Date must use YYYY-MM-DD.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Attendance storage is unavailable.' }, { status: 503 });

  try {
    const nextDay = new Date(`${date}T00:00:00.000Z`);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    const endDate = nextDay.toISOString().slice(0, 10);
    const branchSnapshot = await db.collection('branches').limit(2000).get();
    const schools = branchSnapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((branch: any) => /school|college/i.test(String(branch.branchType || branch.type || branch.institutionType || '')));

    if (requestedBranchId && !schools.some((branch: any) => branch.id === requestedBranchId)) {
      return NextResponse.json({ success: false, error: 'Select a registered school branch.' }, { status: 400 });
    }

    const selectedSchools = requestedBranchId
      ? schools.filter((branch: any) => branch.id === requestedBranchId)
      : schools;
    const schoolIds = new Set(selectedSchools.map((branch: any) => branch.id));
    const [employeeSnapshot, punchSnapshot] = await Promise.all([
      db.collection('employees').limit(10000).get(),
      db.collection('attendance_logs')
        .where('punchTime', '>=', `${date}T00:00:00`)
        .where('punchTime', '<', `${endDate}T00:00:00`)
        .limit(30000)
        .get(),
    ]);

    const employees = employeeSnapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((employee: any) => schoolIds.has(String(employee.branchId || '')))
      .map((employee: any) => ({
        id: employee.id,
        branchId: String(employee.branchId),
        employeeCode: String(employee.employeeId || employee.staffId || employee.biometricId || ''),
        biometricId: String(employee.biometricId || ''),
        name: String(employee.name || employee.displayName || 'Unnamed staff member'),
        designation: String(employee.designation || employee.position || ''),
        status: String(employee.status || 'active'),
      }));

    const employeeByPunchId = new Map<string, (typeof employees)[number]>();
    employees.forEach((employee) => {
      [employee.id, employee.employeeCode, employee.biometricId]
        .filter(Boolean)
        .forEach((value) => employeeByPunchId.set(value.trim(), employee));
    });

    const attendanceByEmployee = new Map<string, { firstPunch: string; lastPunch: string; count: number }>();
    const unmatchedByBranch = new Map<string, number>();
    punchSnapshot.docs.forEach((doc) => {
      const log = doc.data();
      const branchId = String(log.branchId || '');
      if (!schoolIds.has(branchId)) return;
      const punchId = String(log.employeeId || log.biometricId || log.employeeCode || '').trim();
      const employee = employeeByPunchId.get(punchId);
      if (!employee) {
        unmatchedByBranch.set(branchId, (unmatchedByBranch.get(branchId) || 0) + 1);
        return;
      }

      const timeValue = String(log.logTime || log.punchTime || '');
      const time = timeValue.match(/^\d{1,2}:\d{2}(?::\d{2})?/)?.[0] ||
        timeValue.match(/(?:T|\s)(\d{1,2}:\d{2}(?::\d{2})?)/)?.[1] || '';
      if (!time) return;
      const [hour, minute, second = '00'] = time.split(':');
      const normalizedTime = `${hour.padStart(2, '0')}:${minute}:${second}`;
      const existing = attendanceByEmployee.get(employee.id);
      if (!existing) {
        attendanceByEmployee.set(employee.id, { firstPunch: normalizedTime, lastPunch: normalizedTime, count: 1 });
      } else {
        if (normalizedTime < existing.firstPunch) existing.firstPunch = normalizedTime;
        if (normalizedTime > existing.lastPunch) existing.lastPunch = normalizedTime;
        existing.count += 1;
      }
    });

    const settings = await Promise.all(selectedSchools.map(async (branch: any) => {
      const snapshot = await db.collection('system_settings').doc(`biometric_config_${branch.id}`).get();
      return [branch.id, snapshot.data()?.timeLimits?.maxInTime || '09:30'] as const;
    }));
    const lateThresholdByBranch = new Map(settings);
    const branchNames = new Map(selectedSchools.map((branch: any) => [
      branch.id,
      String(branch.branchName || branch.name || branch.id),
    ]));

    const records = employees.map((employee) => {
      const attendance = attendanceByEmployee.get(employee.id);
      const threshold = lateThresholdByBranch.get(employee.branchId) || '09:30';
      const firstPunch = attendance?.firstPunch || '';
      const thresholdMinutes = minutesOf(threshold);
      const punchMinutes = minutesOf(firstPunch);
      const lateMinutes = thresholdMinutes !== null && punchMinutes !== null
        ? Math.max(0, punchMinutes - thresholdMinutes)
        : 0;
      return {
        ...employee,
        branchName: branchNames.get(employee.branchId) || employee.branchId,
        attendanceStatus: attendance ? 'Punch received' : 'No punch received',
        firstPunch,
        lastPunch: attendance?.lastPunch || '',
        punchCount: attendance?.count || 0,
        lateMinutes,
        lateThreshold: threshold,
      };
    }).sort((a, b) =>
      Number(b.lateMinutes > 0) - Number(a.lateMinutes > 0) ||
      a.branchName.localeCompare(b.branchName) ||
      a.name.localeCompare(b.name)
    );

    return NextResponse.json({
      success: true,
      date,
      refreshedAt: new Date().toISOString(),
      totalSchools: selectedSchools.length,
      totalStaff: records.length,
      punchReceived: records.filter((record) => record.punchCount > 0).length,
      lateArrivals: records.filter((record) => record.lateMinutes > 0).length,
      unmatchedPunches: Array.from(unmatchedByBranch.values()).reduce((sum, count) => sum + count, 0),
      records,
      branches: selectedSchools.map((branch: any) => ({
        id: branch.id,
        name: branchNames.get(branch.id),
      })),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Executive attendance overview]', error);
    return NextResponse.json({ success: false, error: 'Unable to load school attendance.' }, { status: 500 });
  }
}
