import { NextRequest, NextResponse } from 'next/server';
import { exchangeCodeForTokens } from '@/lib/gmail/gmail-oauth-service';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const error = searchParams.get('error');

  let desktop = false;
  try {
    desktop = JSON.parse(Buffer.from(String(state || '').split('.')[0], 'base64url').toString('utf8'))?.desktop === true;
  } catch { /* malformed state is handled by the normal callback */ }
  // The unverified desktop hint changes presentation only; token exchange still
  // validates the signed state before reporting a successful connection.
  const desktopResult = (success: boolean) => new NextResponse(
    '<!doctype html><html lang="en"><meta charset="utf-8"><title>SGPC Ledger Google connection</title><main style="font:18px system-ui;max-width:580px;margin:60px auto;padding:24px"><h1>' +
    (success ? 'Google account connected' : 'Google connection not completed') +
    '</h1><p>' + (success ? 'Return to SGPC Ledger Desktop. Your institutional connection will refresh when you return.' : 'Return to SGPC Ledger Desktop and retry the authorization. No success has been recorded.') +
    '</p></main></html>', { status: success ? 200 : 400, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } }
  );
  const baseUrl = new URL('/dashboard/communication', request.url);

  if (error) {
    if (desktop) return desktopResult(false);
    let formsError = false;
    try {
      const encodedState = String(state || '').split('.')[0];
      formsError = JSON.parse(Buffer.from(encodedState, 'base64url').toString('utf8'))?.purpose === 'forms';
    } catch { /* Malformed OAuth state uses the existing safe fallback. */ }
    const errorUrl = formsError ? new URL('/dashboard/surveys', request.url) : baseUrl;
    if (!formsError) errorUrl.searchParams.set('tab', 'gmail_settings');
    errorUrl.searchParams.set('status', 'error');
    errorUrl.searchParams.set('error_message', error);
    if (formsError) errorUrl.searchParams.set('google', 'error');
    return NextResponse.redirect(errorUrl);
  }

  if (!code || !state) {
    if (desktop) return desktopResult(false);
    baseUrl.searchParams.set('tab', 'gmail_settings');
    baseUrl.searchParams.set('status', 'error');
    baseUrl.searchParams.set('error_message', 'Missing OAuth authorization code or state.');
    return NextResponse.redirect(baseUrl);
  }

  const result = await exchangeCodeForTokens(code, state);
  if (desktop) return desktopResult(result.success && Boolean(result.connection));

  if (result.success && result.connection?.lastAuthorizationPurpose === 'forms') {
    const formsUrl = new URL('/dashboard/surveys', request.url);
    formsUrl.searchParams.set('google', 'connected');
    formsUrl.searchParams.set('email', result.connection.email);
    return NextResponse.redirect(formsUrl);
  }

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

