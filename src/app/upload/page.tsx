"use client";

import { useEffect, useState } from "react";
import { useHoAuth } from "@/components/layout/ho-app-shell";
import { AlertBanner } from "@/components/ui/alert-banner";
import { PageLoader } from "@/components/ui/page-loader";
import { UploadWorkspace } from "@/components/upload/upload-workspace";
import { readDeviceCache, writeDeviceCache } from "@/lib/device-cache";
import type { FriendlyError } from "@/lib/error-messages";

interface UploadInitPayload {
  cabangPicMap: Record<string, string>;
  masterTokoCount: number;
}

const UPLOAD_CACHE_KEY = "ho:upload_init_v1";
const UPLOAD_CACHE_TTL_MS = 5 * 60 * 1000;

export default function UploadPage() {
  const { user, refreshAuth } = useHoAuth();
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
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <h1 className="text-xl font-black uppercase tracking-tight text-zinc-900 sm:text-2xl">
        Upload Data Monitoring &amp; Kontak AC/AM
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
          userRole={user.role}
          cabangPicMap={data.cabangPicMap}
          masterTokoCount={data.masterTokoCount}
        />
      ) : null}
    </main>
  );
}
