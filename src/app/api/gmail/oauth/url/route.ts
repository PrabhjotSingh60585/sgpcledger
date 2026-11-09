import { NextRequest, NextResponse } from 'next/server';
import { generateAuthUrl } from '@/lib/gmail/gmail-oauth-service';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || 'central';
    const purpose = (searchParams.get('purpose') as any) || 'both';
    const institutionName = searchParams.get('institutionName') || 'SGPC Institution';
    const userId = searchParams.get('userId') || 'system-admin';

    const result = generateAuthUrl({
      branchId,
      purpose,
      institutionName,
      userId,
    });

    return NextResponse.json({ success: true, url: result.url, isConfigured: result.isConfigured });
  } catch (err: any) {
    console.error('[API /api/gmail/oauth/url] Error:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to generate OAuth URL.' },
      { status: 500 }
    );
  }
}

