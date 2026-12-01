import type { User } from 'firebase/auth';

type DesktopExternalApi = {
  openExternalUrl?: (url: string) => Promise<{ success?: boolean; error?: string }>;
  googleIntegrationRequest?: (request: { path: string; method: string; idToken: string; body?: unknown }) => Promise<{
    ok: boolean; status: number; data: unknown;
  }>;
};

export async function googleIntegrationFetch(path: string, init: RequestInit = {}): Promise<Pick<Response, 'ok' | 'status' | 'json'>> {
  const api = (window as Window & { electronAPI?: DesktopExternalApi }).electronAPI;
  if (!api?.googleIntegrationRequest) return fetch(path, init);

  const headers = new Headers(init.headers || {});
  const authorization = headers.get('Authorization') || '';
  const idToken = authorization.replace(/^Bearer\s+/i, '');
  let body: unknown;
  if (typeof init.body === 'string' && init.body.length) {
    try { body = JSON.parse(init.body); } catch { throw new Error('Google integration request body must be JSON.'); }
  }
  const result = await api.googleIntegrationRequest({
    path,
    method: String(init.method || 'GET').toUpperCase(),
    idToken,
    ...(body === undefined ? {} : { body }),
  });
  return {
    ok: result.ok,
    status: result.status,
    json: async () => result.data,
  };
}

export async function launchDesktopGoogleOAuth(
  user: User | null | undefined,
  branchId: string,
  purpose: 'banking' | 'communication' | 'both' | 'forms' = 'both',
): Promise<void> {
  if (!user) throw new Error('Sign in is required before connecting Google.');
  const api = (window as Window & { electronAPI?: DesktopExternalApi }).electronAPI;
  if (!api?.openExternalUrl) throw new Error('The desktop browser integration is unavailable. Restart the desktop app and try again.');

  const params = new URLSearchParams({ branchId, purpose });
  const response = await googleIntegrationFetch(`/api/gmail/oauth/url?${params}`, {
    headers: { Authorization: `Bearer ${await user.getIdToken()}` },
  });
  const data = await response.json();
  if (!response.ok || !data?.success || data.isConfigured !== true || !data.url) {
    throw new Error(data?.error || 'Google Workspace OAuth is not configured for this institution.');
  }

  const result = await api.openExternalUrl(String(data.url));
  if (!result?.success) throw new Error(result?.error || 'Could not open Google authorization in your default browser.');
}

export async function resolveDesktopGoogleDriveToken(user: User | null | undefined) {
  if (!user) throw new Error('Your desktop session has expired. Sign in again.');
  const response = await googleIntegrationFetch('/api/google-drive/token', {
    headers: { Authorization: `Bearer ${await user.getIdToken()}` },
    cache: 'no-store',
  });
  const data = await response.json();
  if (!response.ok || !data?.success || !data.accessToken) {
    throw new Error(data?.error || 'Google has not completed the account connection yet.');
  }
  return { accessToken: String(data.accessToken), email: String(data.email || '') };
}
