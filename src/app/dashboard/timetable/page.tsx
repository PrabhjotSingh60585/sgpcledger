"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { TimetableHub } from "@/components/academics/timetable-hub";
import { Loader2 } from "lucide-react";

function TimetablePageContent() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") || "class";

  return <TimetableHub initialTab={tab} />;
}

export default function TimetablePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-96 w-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <TimetablePageContent />
    </Suspense>
  );
}
