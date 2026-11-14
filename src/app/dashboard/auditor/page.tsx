'use client';

import * as React from 'react';
import { AuditorControlCentreView } from '@/components/dashboard/auditor-control-centre-view';

/**
 * Read-first institutional audit landing page & Accounting Inspector.
 * The authenticated portal role remains "admin"; Auditor is the portal label.
 */
export default function AuditorControlCentrePage() {
  return <AuditorControlCentreView />;
}
