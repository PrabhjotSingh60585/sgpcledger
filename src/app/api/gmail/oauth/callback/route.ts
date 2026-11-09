import { NextRequest, NextResponse } from 'next/server';
import { exchangeCodeForTokens } from '@/lib/gmail/gmail-oauth-service';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const error = searchParams.get('error');

  const baseUrl = new URL('/dashboard/communication', request.url);

  if (error) {
    baseUrl.searchParams.set('tab', 'gmail_settings');
    baseUrl.searchParams.set('status', 'error');
    baseUrl.searchParams.set('error_message', error);
    return NextResponse.redirect(baseUrl);
  }

  if (!code || !state) {
    baseUrl.searchParams.set('tab', 'gmail_settings');
    baseUrl.searchParams.set('status', 'error');
    baseUrl.searchParams.set('error_message', 'Missing OAuth authorization code or state.');
    return NextResponse.redirect(baseUrl);
  }

  const result = await exchangeCodeForTokens(code, state);

  baseUrl.searchParams.set('tab', 'gmail_settings');
  if (result.success && result.connection) {
    baseUrl.searchParams.set('status', 'connected');
    baseUrl.searchParams.set('email', result.connection.email);
    baseUrl.searchParams.set('branch', result.connection.branchId);
  } else {
    baseUrl.searchParams.set('status', 'error');
    baseUrl.searchParams.set('error_message', result.error || 'OAuth token exchange failed.');
  }

  return NextResponse.redirect(baseUrl);
}

