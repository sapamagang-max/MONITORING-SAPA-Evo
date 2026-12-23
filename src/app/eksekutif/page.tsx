"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ExecutiveWorkspace } from "@/components/executive/executive-workspace";
import { useHoAuth } from "@/components/layout/ho-app-shell";
import { PageLoader } from "@/components/ui/page-loader";

export default function EksekutifPage() {
  const { user, authStatus } = useHoAuth();
  const router = useRouter();

  useEffect(() => {
    if (authStatus === "authenticated" && user && user.role !== "executive") {
      router.replace("/?error=forbidden");
    }
  }, [authStatus, user, router]);

  if (!user || user.role !== "executive") {
    return <PageLoader variant="home" withHeaderSkeleton={false} />;
  }

  return (
    <ExecutiveWorkspace
      currentUserId={user.userId}
      currentUserName={user.nama}
    />
  );
}
