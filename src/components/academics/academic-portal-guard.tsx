'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { resolvePortalId } from '@/lib/portal-registry';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ShieldAlert, Wallet, BarChart3 } from 'lucide-react';

export function AcademicPortalGuard({ children }: { children: React.ReactNode }) {
  const { currentUserRole, currentUserProfile } = useData();
  const portalId = resolvePortalId(currentUserRole, currentUserProfile?.role);
  const isAdminOrAuditor =
    portalId === 'auditor' ||
    currentUserRole === 'admin';

  if (isAdminOrAuditor) {
    return (
      <div className="max-w-2xl mx-auto my-12 px-4">
        <Card className="rounded-3xl border-amber-300 shadow-lg">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-lg font-black">Academic Management Separated from Admin Portal</CardTitle>
                <CardDescription>
                  Timetable, Examinations, Question Papers, Syllabus, and Student Promotion are managed exclusively in Branch, Principal, and Staff portals.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-slate-600">
            <p>
              For financial governance, student strength statistics, class-wise fee realization, employee attendance audit, and salary/budget oversight, use the Finance & Audit workspaces:
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" className="rounded-xl font-bold">
                <Link href="/dashboard/fee-management"><Wallet className="h-4 w-4 mr-1.5" /> Fee & Strength Audit</Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="rounded-xl font-bold">
                <Link href="/dashboard/reports"><BarChart3 className="h-4 w-4 mr-1.5" /> Consolidated Reports</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
