import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  autoAdjustTimetableForDate,
  refreshAttendanceMatrix,
} from '@/lib/attendance-scheduled-sync';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function getIstDateParts() {
  const istNow = new Date(Date.now() + 330 * 60 * 1000);
  const iso = istNow.toISOString();
  return {
    date: iso.slice(0, 10),
    month: Number(iso.slice(5, 7)),
    year: Number(iso.slice(0, 4)),
  };
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET || process.env.ATTENDANCE_CRON_SECRET;
  const actual = Buffer.from(request.headers.get('authorization') || '');
  const expected = Buffer.from('Bearer ' + (secret || ''));
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (process.env.ATTENDANCE_SCHEDULER_ENABLED === 'false')
    return NextResponse.json({ enabled: false });

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const { date, month, year } = getIstDateParts();
  const branchIds = new Set<string>();
  const addId = (value: unknown) => {
    const id = String(value || '').trim();
    if (id && id !== 'ALL' && id !== 'central' && !id.includes('/')) branchIds.add(id);
  };

  const [branchesSnap, matricesSnap, configsSnap] = await Promise.all([
    db.collection('branches').get(),
    db.collection('biometricData').get(),
    db.collection('biometric_configs').get(),
  ]);
  branchesSnap.forEach((doc) => {
    addId(doc.id);
    addId((doc.data() as any)?.branchId);
  });
  matricesSnap.forEach((doc) => addId(doc.id));
  configsSnap.forEach((doc) => addId(doc.id));

  const results: any[] = [];
  for (const branchId of branchIds) {
    try {
      const attendance = await refreshAttendanceMatrix(branchId, month, year);
      const timetable = await autoAdjustTimetableForDate(branchId, date);
      results.push({ branchId, ok: true, attendance, timetable });
    } catch (error) {
      results.push({
        branchId,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return NextResponse.json({
    success: true,
    date,
    month,
    year,
    branchesProcessed: results.length,
    matrixRefreshed: results.filter((r) => r.ok).length,
    timetableSkipped: results.filter((r) => r.timetable?.skippedReason).length,
    timetableAdjusted: results.reduce((sum, r) => sum + (r.timetable?.adjusted || 0), 0),
    notificationsSent: results.reduce((sum, r) => sum + (r.timetable?.notifications || 0), 0),
    results,
  });
}
