"use client";

import { Suspense } from "react";
import { useHoAuth } from "@/components/layout/ho-app-shell";
import { TokoReportsWorkspace } from "@/components/laporan-toko/toko-reports-workspace";
import { PageLoader } from "@/components/ui/page-loader";

function LaporanTokoContent() {
  const { user } = useHoAuth();
  if (!user) {
    return <PageLoader variant="monitoring" withHeaderSkeleton={false} />;
  }
  return <TokoReportsWorkspace user={user} />;
}

export default function LaporanTokoPage() {
  return (
    <Suspense
      fallback={<PageLoader variant="monitoring" withHeaderSkeleton={false} />}
    >
      <LaporanTokoContent />
    </Suspense>
  );
}
