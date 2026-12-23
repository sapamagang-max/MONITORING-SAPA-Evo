"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AdminWorkspace } from "@/components/admin/admin-workspace";
import type { BranchStoreStat } from "@/components/admin/branches-tab";
import { useHoAuth } from "@/components/layout/ho-app-shell";
import { AlertBanner } from "@/components/ui/alert-banner";
import { PageLoader } from "@/components/ui/page-loader";
import { readDeviceCache, writeDeviceCache } from "@/lib/device-cache";
import type { FriendlyError } from "@/lib/error-messages";
import type {
  DropdownOption,
  MasterCabangPic,
  UserPic,
  UserRole,
  WorkflowNode,
} from "@/types/database";

type AdminTab =
  | "users"
  | "branches"
  | "stores"
  | "dropdowns"
  | "cleanup"
  | "server";

const VALID_TABS = new Set<AdminTab>([
  "users",
  "branches",
  "stores",
  "dropdowns",
  "cleanup",
  "server",
]);

interface AdminInitPayload {
  users: UserPic[];
  branches: MasterCabangPic[];
  storeStats: BranchStoreStat[];
  dropdowns: DropdownOption[];
  workflowNodes: WorkflowNode[];
}

const ADMIN_CACHE_KEY = "ho:admin_init_v2";
const ADMIN_CACHE_TTL_MS = 3 * 60 * 1000;

function AdminPageContent() {
  const { user, refreshAuth } = useHoAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawTab = searchParams.get("tab") ?? "users";
  const initialTab: AdminTab = VALID_TABS.has(rawTab as AdminTab)
    ? (rawTab as AdminTab)
    : "users";

  const [data, setData] = useState<AdminInitPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FriendlyError | null>(null);

  useEffect(() => {
    if (!user) return;
    if (user.role !== "super_admin") {
      router.replace(
        user.role === "executive" ? "/eksekutif/?notice=admin_locked" : "/?error=forbidden"
      );
      return;
    }

    let cancelled = false;

    void Promise.resolve().then(() => {
      if (cancelled) return;
      const cached = readDeviceCache<AdminInitPayload>(
        ADMIN_CACHE_KEY,
        ADMIN_CACHE_TTL_MS
      );
      if (cached) {
        setData(cached);
        setLoading(false);
      }

      fetch("/api/admin/init", { cache: "no-store" })
        .then(async (res) => {
          if (res.status === 401) {
            await refreshAuth();
            return null;
          }
          if (res.status === 403) {
            router.replace("/?error=forbidden");
            return null;
          }
          return res.json();
        })
        .then((resData) => {
          if (cancelled || !resData) return;
          if (!resData.ok) {
            setError(
              resData.error ?? {
                title: "Gagal Memuat Panel Super Admin",
                reason: "Server tidak mengembalikan data admin.",
                action: "Muat ulang halaman.",
              }
            );
            return;
          }
          const payload: AdminInitPayload = {
            users: ((resData.users ?? []) as UserPic[]).map((u) => ({
              ...u,
              role: u.role as UserRole,
            })),
            branches: (resData.branches ?? []) as MasterCabangPic[],
            storeStats: (resData.storeStats ?? []) as BranchStoreStat[],
            dropdowns: (resData.dropdowns ?? []) as DropdownOption[],
            workflowNodes: (resData.workflowNodes ?? []) as WorkflowNode[],
          };
          setData(payload);
          setError(null);
          writeDeviceCache<AdminInitPayload>(ADMIN_CACHE_KEY, payload);
        })
        .catch(() => {
          if (!cancelled && !cached) {
            setError({
              title: "Koneksi Terputus",
              reason: "Gagal menghubungi server Panel Super Admin.",
              action: "Cek koneksi lalu muat ulang halaman.",
            });
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    });

    return () => {
      cancelled = true;
    };
  }, [user, router, refreshAuth]);

  if (!user || user.role !== "super_admin" || (loading && !data)) {
    return <PageLoader variant="admin" withHeaderSkeleton={false} />;
  }

  return (
    <main className="w-full space-y-5 px-3 py-4 sm:px-5 lg:px-6">
      <h1 className="text-xl font-black uppercase tracking-tight text-zinc-900 sm:text-2xl">
        Panel Super Admin
      </h1>

      {error && !data ? (
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      ) : data ? (
        <AdminWorkspace
          key={initialTab}
          currentUserId={user.userId}
          initialTab={initialTab}
          initialUsers={data.users}
          initialBranches={data.branches}
          initialStoreStats={data.storeStats}
          initialDropdowns={data.dropdowns}
          initialWorkflowNodes={data.workflowNodes ?? []}
        />
      ) : null}
    </main>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<PageLoader variant="admin" withHeaderSkeleton={false} />}>
      <AdminPageContent />
    </Suspense>
  );
}
