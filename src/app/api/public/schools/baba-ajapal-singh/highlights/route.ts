import { getAdminDb } from '@/lib/firebase-admin';
import {
  BASKPS_PRIMARY_BRANCH_ID,
  checkRateLimit,
  cleanText,
  getRequestClientIp,
  publicJson,
  publicOptions,
} from '@/lib/public-school-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS(req: Request) {
  return publicOptions(req);
}

export async function GET(req: Request) {
  const ip = getRequestClientIp(req);
  const rl = checkRateLimit(`baskps_highlights_${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return publicJson(req, { success: false, error: 'Too many requests.' }, 429, 'no-store');
  }

  const db = getAdminDb();
  if (!db) {
    return publicJson(req, { success: true, faqs: [], timeline: [], achievements: [] });
  }

  try {
    const [faqSnap, tlSnap, achSnap] = await Promise.all([
      db.collection('website_faqs').where('branchId', '==', BASKPS_PRIMARY_BRANCH_ID).limit(100).get(),
      db.collection('website_timeline').where('branchId', '==', BASKPS_PRIMARY_BRANCH_ID).limit(100).get(),
      db.collection('website_achievements').where('branchId', '==', BASKPS_PRIMARY_BRANCH_ID).limit(100).get(),
    ]);

    const faqs = faqSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() || {}) }))
      .filter((x: any) => x.published === true)
      .map((x: any) => ({
        id: x.id,
        category: cleanText(x.category || 'General', 60),
        questionEn: cleanText(x.questionEn, 240),
        questionPa: cleanText(x.questionPa, 240),
        answerEn: cleanText(x.answerEn, 1200),
        answerPa: cleanText(x.answerPa, 1200),
      }));

    const timeline = tlSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() || {}) }))
      .filter((x: any) => x.published === true)
      .map((x: any) => ({
        id: x.id,
        year: cleanText(x.year, 20),
        titleEn: cleanText(x.titleEn, 180),
        titlePa: cleanText(x.titlePa, 180),
        descriptionEn: cleanText(x.descriptionEn, 800),
        descriptionPa: cleanText(x.descriptionPa, 800),
      }))
      .sort((a, b) => a.year.localeCompare(b.year));

    const achievements = achSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() || {}) }))
      .filter((x: any) => x.published === true)
      .map((x: any) => ({
        id: x.id,
        year: cleanText(x.year, 20),
        category: cleanText(x.category || 'Academic', 60),
        titleEn: cleanText(x.titleEn, 180),
        titlePa: cleanText(x.titlePa, 180),
        descriptionEn: cleanText(x.descriptionEn, 800),
        descriptionPa: cleanText(x.descriptionPa, 800),
      }))
      .sort((a, b) => b.year.localeCompare(a.year));

    return publicJson(req, { success: true, faqs, timeline, achievements });
  } catch (err) {
    console.error('[Public API /baba-ajapal-singh/highlights]', err);
    return publicJson(req, { success: false, error: 'Highlights temporarily unavailable.' }, 503, 'no-store');
  }
}
