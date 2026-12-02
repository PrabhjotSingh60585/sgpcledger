import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  getDefaultDesktopRelease,
  normalizeGoogleDriveLinks,
  type DesktopReleaseRecord,
} from '@/lib/desktop-distribution';

export const dynamic = 'force-dynamic';

const DEVELOPER_EMAILS = new Set(['prabhjotsinghmusic@gmail.com', 'prabhjotsinghmusis@gmail.com']);

function isDeveloperPrincipal(principal: Awaited<ReturnType<typeof getRequestPrincipal>>): boolean {
  if (!principal) return false;
  const role = String(principal.role || '').toLowerCase();
  const email = String(principal.profile?.email || '').toLowerCase();
  return role === 'developer' || role === 'superadmin' || DEVELOPER_EMAILS.has(email);
}

export async function GET() {
  const db = getAdminDb();
  const fallback = getDefaultDesktopRelease();

  if (!db) {
    return NextResponse.json(
      { success: true, activeRelease: fallback, history: [], source: 'manifest-fallback' },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const [currentSnap, historySnap] = await Promise.all([
      db.collection('system_desktop_releases').doc('current').get(),
      db.collection('system_desktop_releases_history').orderBy('publishedAt', 'desc').limit(15).get(),
    ]);

    const activeRelease = currentSnap.exists
      ? ({ id: currentSnap.id, ...currentSnap.data() } as DesktopReleaseRecord)
      : fallback;

    const history = historySnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    return NextResponse.json(
      {
        success: true,
        activeRelease,
        history,
        source: currentSnap.exists ? 'firestore' : 'manifest-fallback',
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.warn('[desktop-releases GET] fallback:', err);
    return NextResponse.json(
      { success: true, activeRelease: fallback, history: [], source: 'manifest-fallback' },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal || !isDeveloperPrincipal(principal)) {
    return NextResponse.json({ error: 'Developer Portal authorization required.' }, { status: 403 });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const action = String(body.action || 'publish');
  const now = new Date().toISOString();

  if (action === 'rollback') {
    const historyId = String(body.historyId || '').trim();
    if (!historyId || historyId.includes('/')) {
      return NextResponse.json({ error: 'Invalid history release ID.' }, { status: 400 });
    }
    const targetSnap = await db.collection('system_desktop_releases_history').doc(historyId).get();
    if (!targetSnap.exists) {
      return NextResponse.json({ error: 'Target release not found in history.' }, { status: 404 });
    }
    const restored: DesktopReleaseRecord = {
      ...(targetSnap.data() as DesktopReleaseRecord),
      status: 'published',
      publishedAt: now,
      publishedBy: principal.profile?.email || principal.uid,
    };
    await db.collection('system_desktop_releases').doc('current').set(restored);
    await db.collection('audit_logs').doc().set({
      action: 'DESKTOP_RELEASE_ROLLBACK',
      module: 'desktop_distribution',
      version: restored.version,
      actorUid: principal.uid,
      createdAt: now,
    });
    return NextResponse.json({ success: true, activeRelease: restored });
  }

  if (action === 'publish') {
    const version = String(body.version || '').trim();
    if (!/^\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?$/.test(version)) {
      return NextResponse.json({ error: 'Enter a valid semantic version (e.g. 4.1.0).' }, { status: 400 });
    }
    const driveLinks = normalizeGoogleDriveLinks(String(body.googleDriveUrl || ''));
    if (!driveLinks.valid) {
      return NextResponse.json(
        { error: 'Enter a valid HTTPS or Google Drive shareable installer link.' },
        { status: 400 }
      );
    }

    const sha256Checksum = String(body.sha256Checksum || '').trim().toLowerCase();
    if (sha256Checksum && !/^[a-f0-9]{64}$/.test(sha256Checksum)) {
      return NextResponse.json({ error: 'SHA-256 checksum must be 64 hexadecimal characters.' }, { status: 400 });
    }

    const existingCurrent = await db.collection('system_desktop_releases').doc('current').get();
    if (existingCurrent.exists) {
      await db.collection('system_desktop_releases_history').add({
        ...existingCurrent.data(),
        status: 'archived',
        archivedAt: now,
      });
    }

    const record: DesktopReleaseRecord = {
      id: `v${version}`,
      version,
      releaseDate: String(body.releaseDate || now.slice(0, 10)).trim(),
      installerSize: String(body.installerSize || '300 MB').trim(),
      sha256Checksum,
      googleDriveUrl: driveLinks.googleDriveUrl,
      directDownloadUrl: driveLinks.directDownloadUrl,
      confirmDownloadUrl: driveLinks.confirmDownloadUrl,
      alternateUrl: driveLinks.alternateUrl,
      releaseNotes: String(body.releaseNotes || '').trim(),
      minimumSupportedVersion: String(body.minimumSupportedVersion || '4.0.0').trim(),
      publisherName: String(body.publisherName || 'Shiromani Gurdwara Parbandhak Committee / Prabhjot Singh').trim(),
      codeSigned: Boolean(body.codeSigned),
      publishedBy: principal.profile?.email || principal.uid,
      publishedAt: now,
      status: 'published',
    };

    await db.collection('system_desktop_releases').doc('current').set(record);
    await db.collection('system_desktop_releases_history').add(record);
    await db.collection('audit_logs').doc().set({
      action: 'DESKTOP_RELEASE_PUBLISH',
      module: 'desktop_distribution',
      version: record.version,
      actorUid: principal.uid,
      createdAt: now,
    });

    return NextResponse.json({ success: true, activeRelease: record });
  }

  return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
}
