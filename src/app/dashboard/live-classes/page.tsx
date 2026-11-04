"use client";

import React, { Suspense } from "react";
import { LiveZoomClassroomHub } from "@/components/academics/live-zoom-classroom-hub";
import { Loader2 } from "lucide-react";

export default function LiveClassesPage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 p-4 pb-10 md:p-8">
      <Suspense fallback={<div className="flex h-96 w-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
        <LiveZoomClassroomHub />
      </Suspense>
    </div>
  );
}

