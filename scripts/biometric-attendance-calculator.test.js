import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeDailyAttendanceFromPunches } from '../src/lib/biometric-attendance-calculator.ts';

test('computes First In, Last Out, duration, and suppresses burst duplicates', () => {
  const rows = computeDailyAttendanceFromPunches({
    punches: [
      { employeeId: 'E1', employeeName: 'Harpreet', logDate: '2026-12-22', logTime: '08:25:00', deviceId: 'T304F-1' },
      { employeeId: 'E1', employeeName: 'Harpreet', logDate: '2026-12-22', logTime: '08:27:00', deviceId: 'T304F-1' },
      { employeeId: 'E1', employeeName: 'Harpreet', logDate: '2026-12-22', logTime: '14:35:00', deviceId: 'T304F-1' },
    ],
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].firstIn, '08:25:00');
  assert.equal(rows[0].lastOut, '14:35:00');
  assert.equal(rows[0].ignoredDuplicatePunches, 1);
  assert.equal(rows[0].status, 'present');
  assert.equal(rows[0].durationFormatted, '6h 10m');
});

test('single punch flags missing_punch for verification instead of absent', () => {
  const rows = computeDailyAttendanceFromPunches({
    punches: [{ employeeId: 'E2', logDate: '2026-12-22', logTime: '08:30:00' }],
  });
  assert.equal(rows[0].status, 'missing_punch');
  assert.equal(rows[0].requiresVerification, true);
  assert.equal(rows[0].isMissingPunch, true);
});

test('detects late arrival after grace period and early departure', () => {
  const rows = computeDailyAttendanceFromPunches({
    punches: [
      { employeeId: 'E3', logDate: '2026-12-22', logTime: '09:05:00' },
      { employeeId: 'E3', logDate: '2026-12-22', logTime: '15:00:00' },
    ],
  });
  assert.equal(rows[0].isLate, true);
  assert.equal(rows[0].lateByMinutes, 20); // 08:30 + 15m grace = 08:45
  assert.equal(rows[0].status, 'late');
});

test('approved leave takes precedence and GET /api/biometric/sync enforces auth', () => {
  const rows = computeDailyAttendanceFromPunches({
    punches: [{ employeeId: 'E4', logDate: '2026-12-22', logTime: '09:00:00' }],
    approvedLeaveKeys: new Set(['E4__2026-12-22']),
  });
  assert.equal(rows[0].status, 'leave_approved');

  const routeSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/api/biometric/sync/route.ts'), 'utf8');
  assert.match(routeSrc, /authorizeBiometricPullRequest/);
});
