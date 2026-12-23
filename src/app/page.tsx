"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PicBentoGrid } from "@/components/home/pic-bento-grid";
import { useHoAuth } from "@/components/layout/ho-app-shell";
import { AlertBanner } from "@/components/ui/alert-banner";
import { PageLoader } from "@/components/ui/page-loader";
import { readDeviceCache, writeDeviceCache } from "@/lib/device-cache";
import type { FriendlyError } from "@/lib/error-messages";
import type { PicBentoSummary, PicProfileDetail } from "@/types/database";

interface CachedBentoPayload {
  summary: PicBentoSummary;
  profile: PicProfileDetail | null;
}

const BENTO_CACHE_TTL_MS = 3 * 60 * 1000;

function HomeContent() {
  const { user, refreshAuth } = useHoAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const forbiddenNotice = searchParams.get("error") === "forbidden";

  useEffect(() => {
    if (user?.role === "executive") {
      router.replace("/eksekutif/");
    }
  }, [user, router]);

  const [summary, setSummary] = useState<PicBentoSummary | null>(null);
  const [myProfile, setMyProfile] = useState<PicProfileDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FriendlyError | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const cacheKey = `ho:bento:${user.userId}`;
    let sseConnected = false;
    let lastFetchAt = 0;
    let sseDebounceTimer: number | null = null;
    let cleanupListeners: (() => void) | null = null;

    void Promise.resolve().then(() => {
      if (cancelled) return;
      const cached = readDeviceCache<CachedBentoPayload>(
        cacheKey,
        BENTO_CACHE_TTL_MS
      );
      if (cached?.summary) {
        setSummary(cached.summary);
        setMyProfile(cached.profile ?? null);
        setLoading(false);
      }

      const fetchFresh = () => {
        lastFetchAt = Date.now();
        fetch("/api/home/bento", { cache: "no-cache" })
          .then(async (res) => {
            if (res.status === 401) {
              await refreshAuth();
              return null;
            }
            return res.json();
          })
          .then((data) => {
            if (cancelled || !data) return;
            if (!data.ok || !data.summary) {
              setError(
                data.error ?? {
                  title: "Gagal Memuat Ringkasan Bento",
                  reason: "Server belum mengembalikan data ringkasan.",
                  action: "Muat ulang halaman.",
                }
              );
              return;
            }
            const nextSummary = data.summary as PicBentoSummary;
            const nextProfile = (data.profile ?? null) as PicProfileDetail | null;
            setSummary(nextSummary);
            setMyProfile(nextProfile);
            setError(null);
            writeDeviceCache<CachedBentoPayload>(cacheKey, {
              summary: nextSummary,
              profile: nextProfile,
            });
          })
          .catch(() => {
            if (!cancelled && !cached?.summary) {
              setError({
                title: "Koneksi Terputus",
                reason: "Gagal menghubungi server untuk memuat menu utama.",
                action: "Cek koneksi lalu muat ulang halaman.",
              });
            }
          })
          .finally(() => {
            if (!cancelled) setLoading(false);
          });
      };

      const onSseStatus = (ev: Event) => {
        sseConnected = Boolean((ev as CustomEvent<boolean>).detail);
      };

      const onSseUpdate = () => {
        sseConnected = true;
        if (document.visibilityState !== "visible") return;
        if (sseDebounceTimer !== null) {
          window.clearTimeout(sseDebounceTimer);
        }
        sseDebounceTimer = window.setTimeout(() => {
          sseDebounceTimer = null;
          if (!cancelled && document.visibilityState === "visible") {
            fetchFresh();
          }
        }, 400);
      };

      const onVisibilityChange = () => {
        if (
          document.visibilityState === "visible" &&
          Date.now() - lastFetchAt >= 60_000
        ) {
          fetchFresh();
        }
      };

      fetchFresh();
      window.addEventListener("sapa:sse-status", onSseStatus);
      window.addEventListener("sapa:sse-update", onSseUpdate);
      document.addEventListener("visibilitychange", onVisibilityChange);

      // Fallback ringan (3 menit) HANYA jika SSE sedang terputus agar mode idle backoff server tetap efektif
      const pollId = window.setInterval(() => {
        if (document.visibilityState === "visible" && !sseConnected) {
          fetchFresh();
        }
      }, 180_000);

      cleanupListeners = () => {
        window.removeEventListener("sapa:sse-status", onSseStatus);
        window.removeEventListener("sapa:sse-update", onSseUpdate);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        window.clearInterval(pollId);
        if (sseDebounceTimer !== null) {
          window.clearTimeout(sseDebounceTimer);
        }
      };
    });

    return () => {
      cancelled = true;
      cleanupListeners?.();
    };
  }, [user, refreshAuth]);

  if (!user || (loading && !summary)) {
    return <PageLoader variant="home" withHeaderSkeleton={false} />;
  }

  return (
    <main className="w-full px-3 py-4 sm:px-5 lg:px-6">
      {error && !summary ? (
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      ) : summary ? (
        <PicBentoGrid
          summary={summary}
          profile={myProfile}
          userRole={user.role}
          forbiddenNotice={forbiddenNotice}
        />
      ) : null}
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<PageLoader variant="home" withHeaderSkeleton={false} />}>
      <HomeContent />
    </Suspense>
  );
}
