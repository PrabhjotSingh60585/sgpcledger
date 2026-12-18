'use client';

import { useSearchParams } from 'next/navigation';

/** URL is the single source of truth, including history traversal. */
export function useWorkspaceTab<T extends string>(keys: readonly T[], fallback: T) {
  const requested = useSearchParams().get('tab');
  const active = keys.find(key => key === requested) ?? fallback;
  function select(next: string) {
    if (active === next || !keys.some(key => key === next)) return;
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.pushState(null, '', url.pathname + url.search + url.hash);
  }
  return [active, select] as const;
}
