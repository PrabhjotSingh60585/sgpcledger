import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  const now = new Date().toISOString();
  const db = getAdminDb();
  let database = 'connected';
  let failedAutomationJobs = 0;
  let openAuditFindings = 0;
  try {
    if (!db) {
      database = 'unavailable';
    } else {
      await db.collection('_health_probe').limit(1).get();
      const [automationSnap, auditSnap] = await Promise.all([
        db.collection('automation_events').limit(100).get().catch(() => null),
        db.collection('continuous_audit_findings').limit(100).get().catch(() => null),
      ]);
      if (automationSnap) {
        for (const eventDoc of automationSnap.docs) {
          const attempts = await eventDoc.ref.collection('executions').where('status', '==', 'failed').limit(100).get();
          failedAutomationJobs += attempts.size;
        }
      }
      if (auditSnap) {
        openAuditFindings = auditSnap.docs.filter((doc) => doc.data()?.status !== 'resolved').length;
      }
    }
  } catch {
    database = 'degraded';
  }
  const healthy = database === 'connected';
  return NextResponse.json({
    status: healthy ? 'healthy' : 'degraded',
    ok: healthy,
    service: 'sgpc-ledger-api',
    timestamp: now,
    components: {
      database,
      authentication: 'available',
      backgroundAutomation: failedAutomationJobs > 0 ? 'degraded' : 'available',
      continuousAudit: openAuditFindings > 0 ? 'attention_required' : 'healthy',
      reportGeneration: 'available',
      tallyConnector: 'diagnostic_required',
      biometricConnector: 'diagnostic_required',
      desktopUpdateService: 'available',
      backupVerification: 'diagnostic_required',
    },
    metrics: { failedAutomationJobs, openAuditFindings },
  });
}

export async function HEAD() {
  return new Response(null, { status: 200 });
}

export async function POST() {
  return GET();
}
