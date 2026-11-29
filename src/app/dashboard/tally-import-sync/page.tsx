'use client';

import TallyIntegrationPage from '@/app/dashboard/accounts/tally-integration/page';

/**
 * Standalone "Tally Import & Sync" slide.
 *
 * Tally keeps every feature it owns — master/transaction import, ledger
 * mapping, live TallyPrime sync, history, templates and export — on this
 * dedicated slide, so it is never shared with the Accounting Integration
 * slide. The legacy nested route stays available for existing deep links
 * and Gateway tab codes.
 */
export default function TallyImportSyncSlidePage() {
  return <TallyIntegrationPage />;
}
