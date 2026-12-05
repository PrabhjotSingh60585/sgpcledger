/** Parse a dashboard's visibility preferences, restricted to the widgets it currently exposes. */
export function parseDashboardWidgetVisibility(raw: unknown, allowedIds: readonly string[]): Record<string, boolean> {
  let candidate = raw;
  if (typeof raw === 'string') {
    try { candidate = JSON.parse(raw); } catch { candidate = null; }
  }
  const value = candidate && typeof candidate === 'object' && !Array.isArray(candidate)
    ? candidate as Record<string, unknown>
    : {};
  return Object.fromEntries(allowedIds.map((id) => [id, typeof value[id] === 'boolean' ? value[id] : true]));
}
