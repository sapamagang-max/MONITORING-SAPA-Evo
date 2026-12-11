"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MonitoringDashboard } from "@/components/dashboard/monitoring-dashboard";
import { useHoAuth } from "@/components/layout/ho-app-shell";
import { AlertBanner } from "@/components/ui/alert-banner";
import { PageLoader } from "@/components/ui/page-loader";
import { readDeviceCache, writeDeviceCache } from "@/lib/device-cache";
import type { FriendlyError } from "@/lib/error-messages";
import type {
  GroupedDropdownOptions,
  InitialDashboardData,
  QuickPicProfile,
} from "@/types/database";

interface MonitoringInitPayload {
  tanggal: string;
  dropdowns: GroupedDropdownOptions;
  activePics: string[];
  profile: QuickPicProfile | null;
}

const MON_INIT_CACHE_TTL_MS = 5 * 60 * 1000;

function MonitoringPageContent() {
  const { user, refreshAuth } = useHoAuth();
  const searchParams = useSearchParams();

  const urlPic = searchParams.get("pic")?.trim() || "";
  const initialSla = searchParams.get("sla")?.trim() || "ALL";
  const initialQuery = searchParams.get("q")?.trim() || "";
  const forbiddenNotice = searchParams.get("error") === "forbidden";

  const [initPayload, setInitPayload] = useState<MonitoringInitPayload | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FriendlyError | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const cacheKey = `ho:mon_init:${user.userId}`;

    void Promise.resolve().then(() => {
      if (cancelled) return;
      const cached = readDeviceCache<MonitoringInitPayload>(
        cacheKey,
        MON_INIT_CACHE_TTL_MS
      );
      if (cached) {
        setInitPayload(cached);
        setLoading(false);
      }

      fetch("/api/monitoring/init", { cache: "no-store" })
        .then(async (res) => {
          if (res.status === 401) {
            await refreshAuth();
            return null;
          }
          return res.json();
        })
        .then((data) => {
          if (cancelled || !data) return;
          if (!data.ok) {
            setError(
              data.error ?? {
                title: "Gagal Memuat Monitoring",
                reason: "Tidak dapat mengambil konfigurasi dropdown & PIC.",
                action: "Muat ulang halaman.",
              }
            );
            return;
          }
          const payload: MonitoringInitPayload = {
            tanggal: data.tanggal,
            dropdowns: data.dropdowns ?? {},
            activePics: data.activePics ?? [],
            profile: data.profile ?? null,
          };
          setInitPayload(payload);
          setError(null);
          writeDeviceCache<MonitoringInitPayload>(cacheKey, payload);
        })
        .catch(() => {
          if (!cancelled && !cached) {
            setError({
              title: "Koneksi Terputus",
              reason: "Gagal menghubungi server monitoring.",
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

  if (!user || (loading && !initPayload)) {
    return <PageLoader variant="monitoring" withHeaderSkeleton={false} />;
  }

  if (error && !initPayload) {
    return (
      <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6">
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      </main>
    );
  }

  if (!initPayload) return null;

  const profileData = initPayload.profile;
  const initialViewMode = initialQuery
    ? "shipment"
    : (profileData?.preferensi?.default_monitoring_view ?? "shipment");
  const initialPageSize = profileData?.preferensi?.default_page_size ?? 50;
  const initialPic = initialQuery
    ? "ALL"
    : urlPic ||
      (profileData?.preferensi?.auto_filter_my_pic ? user.nama : "ALL");

  const initialData: InitialDashboardData = {
    tanggal: initPayload.tanggal,
    tickets: [],
    totalCount: 0,
    pageSize: initialPageSize,
    totalPages: 1,
    recap: [],
    dropdowns: initPayload.dropdowns,
    activePics: initPayload.activePics,
  };

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6">
      <MonitoringDashboard
        key={`${urlPic}:${initialSla}:${initialQuery}:${initPayload.tanggal}`}
        initialData={initialData}
        initialPicFilter={initialPic}
        initialSlaFilter={initialSla}
        initialSearchQuery={initialQuery}
        initialViewMode={initialViewMode}
        initialPageSize={initialPageSize}
        initialPreferences={profileData?.preferensi ?? null}
        picDisplayName={profileData?.nama_panggilan || undefined}
        picOfficePhone={profileData?.no_kantor ?? null}
        picSignature={profileData?.preferensi?.wa_signature ?? null}
        forbiddenNotice={forbiddenNotice}
        userId={user.userId}
        userName={user.nama}
      />
    </main>
  );
}

export default function MonitoringPage() {
  return (
    <Suspense
      fallback={<PageLoader variant="monitoring" withHeaderSkeleton={false} />}
    >
      <MonitoringPageContent />
    </Suspense>
  );
}
