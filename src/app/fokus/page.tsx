"use client";

import { Suspense } from "react";
import { FocusWorkspace } from "@/components/fokus/focus-workspace";
import { useHoAuth } from "@/components/layout/ho-app-shell";
import { PageLoader } from "@/components/ui/page-loader";

function FokusPageContent() {
  const { user } = useHoAuth();
  if (!user) return <PageLoader variant="monitoring" withHeaderSkeleton={false} />;
  return <FocusWorkspace user={user} />;
}

export default function FokusPage() {
  return (
    <Suspense fallback={<PageLoader variant="monitoring" withHeaderSkeleton={false} />}>
      <FokusPageContent />
    </Suspense>
  );
}
