"use client";

import { useEffect, useState } from "react";
import { useHoAuth } from "@/components/layout/ho-app-shell";
import { PicProfileWorkspace } from "@/components/profile/pic-profile-workspace";
import { AlertBanner } from "@/components/ui/alert-banner";
import { PageLoader } from "@/components/ui/page-loader";
import { readDeviceCache, writeDeviceCache } from "@/lib/device-cache";
import type { FriendlyError } from "@/lib/error-messages";
import type { PicProfileDetail } from "@/types/database";

interface ProfilePayload {
  directory: PicProfileDetail[];
  profileColumnsMissing: boolean;
}

const PROFILE_CACHE_TTL_MS = 5 * 60 * 1000;

export default function ProfilPage() {
  const { user, refreshAuth } = useHoAuth();
  const [data, setData] = useState<ProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FriendlyError | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const cacheKey = `ho:profile:${user.userId}`;

    void Promise.resolve().then(() => {
      if (cancelled) return;
      const cached = readDeviceCache<ProfilePayload>(
        cacheKey,
        PROFILE_CACHE_TTL_MS
      );
      if (cached) {
        setData(cached);
        setLoading(false);
      }

      fetch("/api/profile", { cache: "no-store" })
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
                title: "Gagal Memuat Profil PIC",
                reason: "Server belum mengembalikan direktori PIC.",
                action: "Muat ulang halaman.",
              }
            );
            return;
          }
          const payload: ProfilePayload = {
            directory: (resData.directory ?? []) as PicProfileDetail[],
            profileColumnsMissing: Boolean(resData.profileColumnsMissing),
          };
          setData(payload);
          setError(null);
          writeDeviceCache<ProfilePayload>(cacheKey, payload);
        })
        .catch(() => {
          if (!cancelled && !cached) {
            setError({
              title: "Koneksi Terputus",
              reason: "Gagal menghubungi server profil PIC.",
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
    return <PageLoader variant="profil" withHeaderSkeleton={false} />;
  }

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6">
      {error && !data ? (
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      ) : data ? (
        <PicProfileWorkspace
          currentUserId={user.userId}
          currentUserRole={user.role}
          initialDirectory={data.directory}
          initialProfileColumnsMissing={data.profileColumnsMissing}
        />
      ) : null}
    </main>
  );
}
