/** Parse AI API responses without exposing HTML error pages or raw response bodies. */
export async function readAiApiJson(response: Response) {
  const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const fallback = response.status === 401
    ? 'Your session is missing or has expired. Sign in again.'
    : response.status === 403
      ? 'Access denied. Check your portal permissions and two-factor verification.'
      : response.status === 404
        ? 'The AI service endpoint is unavailable in this app version. Update or refresh the app.'
        : response.status === 429
          ? 'The AI service is busy. Please retry shortly.'
          : response.status >= 500
            ? 'The AI service is temporarily unavailable. Please retry.'
            : response.redirected
              ? 'The AI service redirected the request. Sign in again and retry.'
              : 'The AI service returned an invalid response. Please retry.';
  const error = () => new Error(fallback + ' (HTTP ' + response.status + ')');
  if (type !== 'application/json' && !type.endsWith('+json')) throw error();
  let data;
  try {
    data = await response.json();
  } catch {
    throw error();
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw error();
  if (!response.ok) {
    const message = typeof data.error === 'string' && data.error.trim() ? data.error
      : typeof data.message === 'string' && data.message.trim() ? data.message : null;
    throw message ? new Error(message) : error();
  }
  return data;
}
