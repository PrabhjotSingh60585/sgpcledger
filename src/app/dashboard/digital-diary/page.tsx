"use client";

import React, { Suspense } from "react";
import { DigitalDiaryHub } from "@/components/academics/digital-diary-hub";
import { Loader2 } from "lucide-react";

export default function DigitalDiaryPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-96 w-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <DigitalDiaryHub />
    </Suspense>
  );
}
