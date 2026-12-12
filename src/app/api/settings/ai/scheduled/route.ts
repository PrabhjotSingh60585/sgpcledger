import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Daily operations digest. Reads completed activity and never calls a model. */
export async function GET(request:Request) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(request.headers.get('authorization') || '');
  const expected = Buffer.from('Bearer '+(secret || ''));
  if (!secret || actual.length!==expected.length || !timingSafeEqual(actual,expected))
    return NextResponse.json({error:'Unauthorized'},{status:401});
  const db = getAdminDb();
  if (!db) return NextResponse.json({error:'Database unavailable'},{status:503});
  const root = db.doc('ai_private/policy');
  const today = new Date().toISOString().slice(0,10);
  const day = new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
  try {
    const enabled = await root.collection('institutions').where('dailyDigest','==',true).get();
    if (enabled.empty || (await root.get()).get('paused')) return NextResponse.json({generated:0});
    const summaries = new Map(enabled.docs.filter(d=>!d.get('paused')).map(d=>[d.id,{
      day,attempts:0,failed:0,reads:0,estimatedUsd:0,unpriced:0,
    }]));
    const events = root.collection('activity').where('at','>=',day).where('at','<',today).orderBy('at').limit(500);
    let page = await events.get();
    while (!page.empty) {
      for (const event of page.docs) {
        const row = event.data();
        const summary = summaries.get(row.institution);
        if (!summary) continue;
        if (row.module==='registry') summary.reads++;
        else if (['healthy','degraded','unavailable'].includes(row.status)) {
          summary.attempts++;
          if (row.status!=='healthy') summary.failed++;
          if (typeof row.estimatedUsd==='number') summary.estimatedUsd+=row.estimatedUsd;
          else summary.unpriced++;
        }
      }
      if (page.size < 500) break;
      page = await events.startAfter(page.docs[page.size-1]).get();
    }
    let generated = 0;
    for (const [id,summary] of summaries) {
      const ref = root.collection('institutions').doc(id);
      const saved = await db.runTransaction(async tx=>{
        const [global,scope] = await tx.getAll(root,ref);
        if (global.get('paused') || scope.get('paused') || !scope.get('dailyDigest')) return false;
        tx.set(ref.collection('usageDigests').doc(day),summary);
        return true;
      });
      if (saved) generated++;
    }
    return NextResponse.json({day,generated});
  } catch { return NextResponse.json({error:'Digest generation failed'},{status:503}); }
}
