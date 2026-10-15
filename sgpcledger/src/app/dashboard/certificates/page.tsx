"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CertificatesHub } from "@/components/academics/certificates-hub";
import { Loader2 } from "lucide-react";

function CertificatesPageContent() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") || "manage";

  return <CertificatesHub initialTab={tab} />;
}

export default function CertificatesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-96 w-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <CertificatesPageContent />
    </Suspense>
  );
}
