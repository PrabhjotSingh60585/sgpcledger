'use client';

import { useEffect, useState } from 'react';
import {
  getStoredTallyErpMappings,
  TALLY_ERP_MAPPINGS_UPDATED_EVENT,
  type TallyErpMapping,
} from '@/lib/tally-erp-bridge';

/** Shared reactive source of the current Tally↔ERP reconciliation links. */
export function useTallyErpMappings(): TallyErpMapping[] {
  const [mappings, setMappings] = useState<TallyErpMapping[]>([]);
  useEffect(() => {
    const refresh = () => setMappings(getStoredTallyErpMappings());
    refresh();
    window.addEventListener(TALLY_ERP_MAPPINGS_UPDATED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(TALLY_ERP_MAPPINGS_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  return mappings;
}
