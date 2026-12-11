"use client";

import { Suspense } from "react";
import { useHoAuth } from "@/components/layout/ho-app-shell";
import { SpecialRequestsWorkspace } from "@/components/pengajuan/special-requests-workspace";
import { PageLoader } from "@/components/ui/page-loader";

function PengajuanContent() {
  const { user } = useHoAuth();
  if (!user) {
    return <PageLoader variant="monitoring" withHeaderSkeleton={false} />;
  }
  return <SpecialRequestsWorkspace user={user} />;
}

export default function PengajuanPage() {
  return (
    <Suspense
      fallback={<PageLoader variant="monitoring" withHeaderSkeleton={false} />}
    >
      <PengajuanContent />
    </Suspense>
  );
}
