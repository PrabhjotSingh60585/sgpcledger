"use client";

import React, { Suspense } from "react";
import { IdCardsHub } from "@/components/academics/id-cards-hub";
import { Loader2 } from "lucide-react";

export default function IdCardsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-96 w-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <IdCardsHub />
    </Suspense>
  );
}
