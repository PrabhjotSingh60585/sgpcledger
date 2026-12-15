import type { BiometricRecord } from '@/lib/types';

type PunchRecord = Pick<BiometricRecord, 'date' | 'status' | 'inTime' | 'outTime' | 'remarks'>;
const REVIEW_PREFIX = 'Attendance Matrix verified punch review: ';

export function normalizedPunch(value?: string): string {
    const raw = String(value ?? '').trim();
    const match = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i.exec(raw);
    if (!match) return '';
    let hour = Number(match[1]);
    const minute = Number(match[2]);
    if (match[3]) {
        if (hour < 1 || hour > 12) return '';
        hour = hour % 12 + (match[3].toUpperCase() === 'PM' ? 12 : 0);
    }
    if (hour > 23 || minute > 59 || (hour === 0 && minute === 0)) return '';
    return String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0');
}

export function attendancePunchIssue(record: PunchRecord): string | null {
    const inTime = normalizedPunch(record.inTime);
    const outTime = normalizedPunch(record.outTime);
    if (record.status === 'P') {
        if (!inTime && !outTime) return 'No punches recorded';
        if (!inTime) return 'Missing arrival';
        if (!outTime || inTime === outTime) return 'Missing departure / second distinct punch';
    }
    if (record.status === 'HD' && !inTime && !outTime) return 'No punches recorded for half day';
    return null;
}

export function verifiedPunchReview(record: PunchRecord): boolean {
    if (!record.remarks?.startsWith(REVIEW_PREFIX)) return false;
    try {
        const review = JSON.parse(record.remarks.slice(REVIEW_PREFIX.length));
        return review.date === record.date && review.status === record.status &&
            review.inTime === normalizedPunch(record.inTime) && review.outTime === normalizedPunch(record.outTime) &&
            typeof review.actor === 'string' && !!review.actor && typeof review.reviewedAt === 'string' &&
            Number.isFinite(Date.parse(review.reviewedAt)) && typeof review.reason === 'string' && review.reason.trim().length >= 10;
    } catch {
        return false;
    }
}

export function makePunchReviewRemarks(record: PunchRecord, actor: string, reason: string, reviewedAt = new Date().toISOString()): string {
    if (!actor.trim() || reason.trim().length < 10 || !attendancePunchIssue(record)) throw new Error('A verified attendance reason is required.');
    return REVIEW_PREFIX + JSON.stringify({
        date: record.date, status: record.status, inTime: normalizedPunch(record.inTime), outTime: normalizedPunch(record.outTime),
        actor, reason: reason.trim().slice(0, 500), reviewedAt,
        sourceRemarks: record.remarks?.startsWith(REVIEW_PREFIX) ? undefined : record.remarks,
    });
}

export function unresolvedPunch(record: PunchRecord): string | null {
    const issue = attendancePunchIssue(record);
    return issue && !verifiedPunchReview(record) ? issue : null;
}

/** Recover missing punches only from actual, distinct device times; never manufacture an exit. */
export function recoverSyncedPunches(record: BiometricRecord, liveTimes: string[]): BiometricRecord {
    const times = [...new Set(liveTimes.map(normalizedPunch).filter(Boolean))].sort();
    if (times.length < 2 || !['P', 'HD'].includes(String(record.status))) return record;
    const first = times[0], last = times[times.length - 1];
    const inTime = normalizedPunch(record.inTime), outTime = normalizedPunch(record.outTime);
    if (!inTime && !outTime) return { ...record, inTime: first, outTime: last };
    if (!inTime && outTime === last) return { ...record, inTime: first };
    if ((!outTime || inTime === outTime) && inTime === first) return { ...record, outTime: last };
    return record;
}
