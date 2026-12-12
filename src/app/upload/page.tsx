"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useHoAuth } from "@/components/layout/ho-app-shell";
import { AlertBanner } from "@/components/ui/alert-banner";
import { PageLoader } from "@/components/ui/page-loader";
import { UploadWorkspace } from "@/components/upload/upload-workspace";
import { readDeviceCache, writeDeviceCache } from "@/lib/device-cache";
import type { FriendlyError } from "@/lib/error-messages";
import type { TodayUploadSchedule } from "@/types/database";

interface UploadInitPayload {
  cabangPicMap: Record<string, string>;
  masterTokoCount: number;
  todaySchedule: TodayUploadSchedule | null;
}

const UPLOAD_CACHE_KEY = "ho:upload_init_v2";
const UPLOAD_CACHE_TTL_MS = 3 * 60 * 1000;

function UploadPageContent() {
  const { user, refreshAuth } = useHoAuth();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") ?? "tickets";
  const initialTab =
    rawTab === "schedule"
      ? "schedule"
      : rawTab === "contacts"
        ? "contacts"
        : "tickets";

  const [data, setData] = useState<UploadInitPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FriendlyError | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (cancelled) return;
      const cached = readDeviceCache<UploadInitPayload>(
        UPLOAD_CACHE_KEY,
        UPLOAD_CACHE_TTL_MS
      );
      if (cached) {
        setData(cached);
        setLoading(false);
      }

      fetch("/api/upload/init", { cache: "no-store" })
        .then(async (res) => {
          if (res.status === 401) {
            await refreshAuth();
            return null;
          }
          return res.json();
        })
        .then((resData) => {
          if (cancelled || !resData) return;
          if (!resData.ok) {
            setError(
              resData.error ?? {
                title: "Gagal Memuat Referensi Upload",
                reason: "Server belum mengembalikan data cabang & toko.",
                action: "Muat ulang halaman.",
              }
            );
            return;
          }
          const payload: UploadInitPayload = {
            cabangPicMap: resData.cabangPicMap ?? {},
            masterTokoCount: Number(resData.masterTokoCount ?? 0),
            todaySchedule: resData.todaySchedule ?? null,
          };
          setData(payload);
          setError(null);
          writeDeviceCache<UploadInitPayload>(UPLOAD_CACHE_KEY, payload);
        })
        .catch(() => {
          if (!cancelled && !cached) {
            setError({
              title: "Koneksi Terputus",
              reason: "Gagal menghubungi server upload.",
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
  }, [user, refreshAuth]);

  if (!user || (loading && !data)) {
    return <PageLoader variant="upload" withHeaderSkeleton={false} />;
  }

  return (
    <main className="w-full space-y-5 px-3 py-4 sm:px-5 lg:px-6">
      <h1 className="text-lg font-black uppercase tracking-tight text-zinc-900 sm:text-xl">
        Upload Data Monitoring, Jadwal Piket PIC &amp; Kontak AC/AM
      </h1>

      {error && !data ? (
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      ) : data ? (
        <UploadWorkspace
          key={initialTab}
          userRole={user.role}
          currentUserName={user.nama}
          cabangPicMap={data.cabangPicMap}
          masterTokoCount={data.masterTokoCount}
          todaySchedule={data.todaySchedule}
          initialTab={initialTab}
        />
      ) : null}
    </main>
  );
}

export default function UploadPage() {
  return (
    <Suspense fallback={<PageLoader variant="upload" withHeaderSkeleton={false} />}>
      <UploadPageContent />
    </Suspense>
  );
}