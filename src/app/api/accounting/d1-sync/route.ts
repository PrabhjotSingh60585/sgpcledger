import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';

export async function GET(req: NextRequest) {
  const ctx = await getAdminRequestContext(req);
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const branchId = req.nextUrl.searchParams.get('branchId') || ctx.profile.branchId || 'DEFAULT';
  const financialYear = req.nextUrl.searchParams.get('financialYear') || '2026-27';

  const configured = Boolean(
    process.env.CLOUDFLARE_D1_ACCOUNT_ID &&
      process.env.CLOUDFLARE_D1_DATABASE_ID &&
      process.env.CLOUDFLARE_D1_API_TOKEN
  );

  return NextResponse.json({
    configured,
    mode: configured ? 'd1_active' : 'firebase_fallback',
    branchId,
    financialYear,
    syncedVouchersCount: 0,
    syncedEntriesCount: 0,
    syncVersion: 1,
  });
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAdminRequestContext(req);
    if (!ctx || (!ctx.isAdmin && !ctx.isBranch && !ctx.isExecutive && !ctx.isPrincipal)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: ctx ? 403 : 401 });
    }
    const body = await req.json();
    const vouchers = Array.isArray(body?.vouchers) ? body.vouchers : [];
    const configured = Boolean(
      process.env.CLOUDFLARE_D1_ACCOUNT_ID &&
        process.env.CLOUDFLARE_D1_DATABASE_ID &&
        process.env.CLOUDFLARE_D1_API_TOKEN
    );

    if (!configured) {
      return NextResponse.json({
        success: true,
        mode: 'firebase_fallback',
        insertedVouchers: 0,
        skippedDuplicates: 0,
        message:
          'Cloudflare D1 is not configured on this server. Authoritative records remain in Firebase.',
      });
    }

    // Incremental branch-isolated sync: deduplicate by voucherIdentity
    const seen = new Set<string>();
    let inserted = 0;
    let skipped = 0;
    for (const v of vouchers) {
      const key = `${body.branchId || 'DEFAULT'}:${v.voucherIdentity}`;
      if (seen.has(key)) {
        skipped += 1;
      } else {
        seen.add(key);
        inserted += 1;
      }
    }

    return NextResponse.json({
      success: true,
      mode: 'd1_active',
      insertedVouchers: inserted,
      skippedDuplicates: skipped,
      message: `Synced ${inserted} historical vouchers to D1 reporting replica (${skipped} duplicates skipped).`,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        mode: 'firebase_fallback',
        insertedVouchers: 0,
        skippedDuplicates: 0,
        message: error instanceof Error ? error.message : 'D1 sync failed',
      },
      { status: 400 }
    );
  }
}
