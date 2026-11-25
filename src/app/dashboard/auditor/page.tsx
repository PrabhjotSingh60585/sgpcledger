'use client';

import * as React from 'react';
import { AuditorControlCentreView } from '@/components/dashboard/auditor-control-centre-view';

export const dynamic = 'force-dynamic';

/**
 * Read-first institutional audit landing page & Accounting Inspector.
 * The authenticated portal role remains "admin"; Auditor is the portal label.
 */
export default function AuditorControlCentrePage() {
  return (
    <React.Suspense
      fallback={
        <div className="p-8 text-sm text-muted-foreground">
          Loading Internal Audit Control Centre…
        </div>
      }
    >
      <AuditorControlCentreView />
    </React.Suspense>
  );
}
