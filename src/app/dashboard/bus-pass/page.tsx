"use client";

import React, { Suspense } from "react";
import { BusPassHub } from "@/components/academics/bus-pass-hub";
import { Loader2 } from "lucide-react";

export default function BusPassPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-96 w-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <BusPassHub />
    </Suspense>
  );
}
