'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default function StudentManagementPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/dashboard/academics?tab=students');
  }, [router]);

  return (
    <div className="flex h-96 w-full items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );
}
