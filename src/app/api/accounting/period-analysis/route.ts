import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'];
const BRANCH_ROLES = ['branch', 'branch_manager', 'principal'];

/**
 * GET /api/accounting/period-analysis
 * Comparative metrics between two periods + deterministic transaction comparison.
 */
export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const role = String(principal.role || '').toLowerCase();
  const isBranch = BRANCH_ROLES.includes(role);
  const isCentral = CENTRAL_ROLES.includes(role);
  if (!isBranch && !isCentral) return jsonError('Unauthorized to view period analysis.', 403);

  const db = getAdminDb();
  if (!db) return jsonError('Database unavailable.', 503);

  const { searchParams } = new URL(request.url);
  const branchId = isBranch ? (principal.branchId || principal.profile?.branchId || '') : (searchParams.get('branchId') || '');

  // 1. Transaction side-by-side comparison mode
  const compareEventA = searchParams.get('eventIdA');
  const compareEventB = searchParams.get('eventIdB');

  if (compareEventA && compareEventB) {
    try {
      const [docASnap, docBSnap] = await Promise.all([
        db.collection('accounting_source_events').doc(compareEventA).get(),
        db.collection('accounting_source_events').doc(compareEventB).get(),
      ]);

      if (!docASnap.exists || !docBSnap.exists) {
        return jsonError('One or both events could not be found.', 404);
      }

      const eventA = { id: docASnap.id, ...docASnap.data() } as any;
      const eventB = { id: docBSnap.id, ...docBSnap.data() } as any;

      // Deterministic diff
      const differences: Array<{ field: string; eventAValue: any; eventBValue: any; explanation: string }> = [];

      if (eventA.sourceModule !== eventB.sourceModule) {
        differences.push({
          field: 'sourceModule',
          eventAValue: eventA.sourceModule,
          eventBValue: eventB.sourceModule,
          explanation: 'Different source modules invoke distinct accounting rules.',
        });
      }

      if (eventA.ruleVersion !== eventB.ruleVersion) {
        differences.push({
          field: 'ruleVersion',
          eventAValue: eventA.ruleVersion || 'v1.0 (default)',
          eventBValue: eventB.ruleVersion || 'v1.0 (default)',
          explanation: 'Events were processed under different rule versions.',
        });
      }

      if (eventA.accountingDate?.slice(0, 7) !== eventB.accountingDate?.slice(0, 7)) {
        differences.push({
          field: 'accountingPeriod',
          eventAValue: eventA.accountingDate?.slice(0, 7),
          eventBValue: eventB.accountingDate?.slice(0, 7),
          explanation: 'Events fall into different monthly accounting periods.',
        });
      }

      const linesA = eventA.lines || [];
      const linesB = eventB.lines || [];
      const accountsA = linesA.map((l: any) => l.accountId).sort().join(',');
      const accountsB = linesB.map((l: any) => l.accountId).sort().join(',');

      if (accountsA !== accountsB) {
        differences.push({
          field: 'affectedAccounts',
          eventAValue: linesA.map((l: any) => l.accountId),
          eventBValue: linesB.map((l: any) => l.accountId),
          explanation: 'Different account heads were debited/credited based on the approved mappings.',
        });
      }

      return NextResponse.json({
        success: true,
        comparison: {
          eventA,
          eventB,
          differences,
          verdict: differences.length === 0
            ? 'Both events received identical accounting treatment.'
            : `${differences.length} structural differences identified between these postings.`,
        },
      });
    } catch (err: unknown) {
      console.error('[Period Analysis] Comparison failed', err);
      return jsonError('Failed to compare events.', 500);
    }
  }

  // 2. Period Aggregate Comparison Mode
  const baseFrom = searchParams.get('baseFrom') || '2026-10-01';
  const baseTo = searchParams.get('baseTo') || '2026-10-31';
  const compFrom = searchParams.get('compFrom') || '2026-09-01';
  const compTo = searchParams.get('compTo') || '2026-09-30';

  try {
    let baseEventsQuery: any = db.collection('accounting_source_events')
      .where('accountingDate', '>=', baseFrom)
      .where('accountingDate', '<=', baseTo);

    let compEventsQuery: any = db.collection('accounting_source_events')
      .where('accountingDate', '>=', compFrom)
      .where('accountingDate', '<=', compTo);

    if (branchId && branchId !== 'all') {
      baseEventsQuery = baseEventsQuery.where('branchId', '==', branchId);
      compEventsQuery = compEventsQuery.where('branchId', '==', branchId);
    }

    const [baseSnap, compSnap] = await Promise.all([
      baseEventsQuery.get(),
      compEventsQuery.get(),
    ]);

    const aggregatePeriod = (docs: any[]) => {
      const total = docs.length;
      const posted = docs.filter(d => d.data().postingStatus === 'posted').length;
      const exceptions = docs.filter(d => Boolean(d.data().exception)).length;
      const totalVolume = docs.reduce((sum, d) => sum + (Number(d.data().amount) || 0), 0);
      const autoPostedRate = total > 0 ? Number(((posted / total) * 100).toFixed(1)) : 100;
      return { total, posted, exceptions, totalVolume, autoPostedRate };
    };

    const baseMetrics = aggregatePeriod(baseSnap.docs);
    const compMetrics = aggregatePeriod(compSnap.docs);

    return NextResponse.json({
      success: true,
      analysis: {
        basePeriod: { label: `${baseFrom} to ${baseTo}`, ...baseMetrics },
        comparisonPeriod: { label: `${compFrom} to ${compTo}`, ...compMetrics },
        variance: {
          volumeChange: baseMetrics.totalVolume - compMetrics.totalVolume,
          eventsChange: baseMetrics.total - compMetrics.total,
          successRateDelta: Number((baseMetrics.autoPostedRate - compMetrics.autoPostedRate).toFixed(1)),
        },
      },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: unknown) {
    console.error('[Period Analysis] Query failed', err);
    return jsonError('Failed to calculate period comparative analytics.', 500);
  }
}
