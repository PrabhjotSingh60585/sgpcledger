'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default function StudentManagementPage() {
  const router = useRouter();
  const params = useSearchParams();
  const search = params.get('search');

  useEffect(() => {
    router.replace('/dashboard/academics?' + new URLSearchParams({ tab: 'students', ...(search ? { search } : {}) }));
  }, [router, search]);

  return (
    <div className="flex h-96 w-full items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );
}
