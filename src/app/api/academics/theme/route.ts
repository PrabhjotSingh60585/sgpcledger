import { resolvePortalId } from '@/lib/portal-registry';
import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const authContext = await getAdminRequestContext(request);
    if (authContext && (authContext.isAdmin || resolvePortalId(authContext.canonicalRole, authContext.profile?.role) === 'auditor')) {
      return Response.json({ error: 'Academic operations are unavailable in the Admin portal.' }, { status: 403 });
    }
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || (authContext.isBranch ? authContext.profile.branchId : undefined);
    const moduleId = searchParams.get('moduleId') || 'global';

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    const docId = branchId ? `academic_theme_${branchId}_${moduleId}` : `academic_theme_global_${moduleId}`;
    const snap = await db.collection('system_settings').doc(docId).get();
    const data = snap.exists ? snap.data() : null;

    return NextResponse.json({
      success: true,
      theme: data?.theme || null,
      presets: [
        {
          id: 'sgpc-institutional-gold',
          name: 'Institutional Gold & Blue (Official SGPC)',
          primaryColor: '#1e3a8a',
          secondaryColor: '#f59e0b',
          accentColor: '#d97706',
          headerGradient: 'from-blue-950 via-indigo-950 to-slate-900',
          cardRadius: '1.5rem',
          fontFamily: 'Inter',
        },
        {
          id: 'modern-academic-emerald',
          name: 'Modern Academic Emerald & Teal',
          primaryColor: '#065f46',
          secondaryColor: '#10b981',
          accentColor: '#059669',
          headerGradient: 'from-emerald-950 via-teal-950 to-slate-900',
          cardRadius: '1.5rem',
          fontFamily: 'Inter',
        },
        {
          id: 'minimal-slate',
          name: 'Minimalist Monochrome Slate',
          primaryColor: '#0f172a',
          secondaryColor: '#64748b',
          accentColor: '#334155',
          headerGradient: 'from-slate-950 via-slate-900 to-zinc-900',
          cardRadius: '1rem',
          fontFamily: 'Inter',
        },
        {
          id: 'classic-royal-purple',
          name: 'Classic Royal Academy (Purple & Amber)',
          primaryColor: '#4c1d95',
          secondaryColor: '#f59e0b',
          accentColor: '#7c3aed',
          headerGradient: 'from-purple-950 via-indigo-950 to-slate-900',
          cardRadius: '1.5rem',
          fontFamily: 'Inter',
        },
        {
          id: 'high-contrast-amber',
          name: 'High Contrast Executive',
          primaryColor: '#000000',
          secondaryColor: '#f59e0b',
          accentColor: '#fbbf24',
          headerGradient: 'from-black via-zinc-950 to-neutral-900',
          cardRadius: '0.75rem',
          fontFamily: 'Inter',
        },
      ],
    });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const authContext = await getAdminRequestContext(request);
    if (authContext && (authContext.isAdmin || resolvePortalId(authContext.canonicalRole, authContext.profile?.role) === 'auditor')) {
      return Response.json({ error: 'Academic operations are unavailable in the Admin portal.' }, { status: 403 });
    }
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    if (!authContext.isSuperAdmin && !authContext.isAdmin && !authContext.isExecutive && !authContext.isBranch) {
      return NextResponse.json({ success: false, error: 'Forbidden: Insufficient permissions to manage themes' }, { status: 403 });
    }

    const body = await request.json();
    const { branchId, moduleId = 'global', theme } = body;

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    const targetBranch = branchId || (authContext.isBranch ? authContext.profile.branchId : 'GLOBAL');
    const docId = `academic_theme_${targetBranch}_${moduleId}`;

    await db.collection('system_settings').doc(docId).set(
      {
        theme,
        branchId: targetBranch,
        moduleId,
        updatedAt: new Date().toISOString(),
        updatedBy: authContext.authEmail || authContext.profile.email,
      },
      { merge: true }
    );

    return NextResponse.json({
      success: true,
      message: 'Theme preferences saved successfully.',
      theme,
    });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}
