'use client';

import * as React from 'react';

const STORAGE_KEY = 'institutional_sticky_desk_hidden';
const CHANGE_EVENT = 'institutional-sticky-desk-visibility';

export const isStickyDeskHidden = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

export const setStickyDeskHidden = (hidden: boolean): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, hidden ? '1' : '0');
  } catch {
    /* storage blocked — the in-memory event still keeps this tab in sync */
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
};

/**
 * Keeps the floating paper and the header chip in step: hiding the paper shows
 * the chip in the dashboard header, and clicking the chip brings the paper back.
 */
export function useStickyDeskHidden(): [boolean, (hidden: boolean) => void] {
  const [hidden, setHidden] = React.useState(false);

  React.useEffect(() => {
    const sync = () => setHidden(isStickyDeskHidden());
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return [hidden, setStickyDeskHidden];
}
